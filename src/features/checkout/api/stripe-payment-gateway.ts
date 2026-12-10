import Stripe from "stripe";
import { z } from "zod";

import { ProductIdSchema } from "@/entities/product";
import { AbortedError } from "@/shared/api";

import type { CheckoutSession, PaymentGateway } from "../model/payment-gateway";
import {
  InvalidWebhookError,
  PaymentError,
  SessionNotFoundError,
} from "../model/payment-gateway";

const API_URL = "https://api.stripe.com/v1/checkout/sessions";
const REQUEST_TIMEOUT_MS = 10_000;

/** Session ids look like `cs_test_a1B2…`; anything else cannot exist and never reaches the API. */
const SESSION_ID = /^cs_(?:test|live)_[A-Za-z0-9]+$/;

/**
 * Events that carry a session whose payment may now be settled: card payments
 * complete at once, delayed methods (bank debits) settle later and announce it
 * with the async event. Either way `payment_status` says whether it is paid.
 */
const SETTLEMENT_EVENTS = new Set<string>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);

/** The part of a Stripe Checkout Session this shop reads, validated at the boundary. */
const StripeSessionSchema = z.object({
  id: z.string(),
  url: z.string().nullable(),
  payment_status: z.enum(["paid", "unpaid", "no_payment_required"]),
  amount_total: z.number().int().nonnegative(),
  currency: z.string().min(1),
  // We write the metadata ourselves when creating the session; it comes back as strings.
  metadata: z.object({
    productId: z.coerce.number().pipe(ProductIdSchema),
    quantity: z.coerce.number().int().positive(),
  }),
});

function toCheckoutSession(
  session: z.infer<typeof StripeSessionSchema>,
): CheckoutSession {
  return {
    id: session.id,
    paymentStatus: session.payment_status === "paid" ? "paid" : "unpaid",
    productId: session.metadata.productId,
    quantity: session.metadata.quantity,
    amountTotal: session.amount_total,
    currency: session.currency,
  };
}

/** PaymentGateway over Stripe Checkout. The only code that knows the Stripe SDK. */
export function createStripePaymentGateway({
  secretKey,
  webhookSecret,
}: {
  readonly secretKey: string;
  readonly webhookSecret: string;
}): PaymentGateway {
  const stripe = new Stripe(secretKey, {
    // fetch works the same on Node and edge runtimes, and tests can intercept it.
    httpClient: Stripe.createFetchHttpClient(),
    timeout: REQUEST_TIMEOUT_MS,
    // The SDK retries network failures and 5xx with the same idempotency key,
    // so a retried "create session" cannot create two sessions.
    maxNetworkRetries: 2,
  });

  function parse(raw: unknown): z.infer<typeof StripeSessionSchema> {
    const parsed = StripeSessionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new PaymentError("Stripe returned an unexpected session", {
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  return {
    async createCheckoutSession(
      { line, successUrl, cancelUrl },
      { signal } = {},
    ) {
      if (signal?.aborted) throw new AbortedError(API_URL);
      try {
        const session = parse(
          await stripe.checkout.sessions.create({
            mode: "payment",
            line_items: [
              {
                quantity: line.quantity,
                price_data: {
                  currency: line.currency,
                  unit_amount: line.unitAmount,
                  product_data: { name: line.title, images: [line.imageUrl] },
                },
              },
            ],
            success_url: successUrl,
            cancel_url: cancelUrl,
            // Read back by the webhook and the success page to know what was bought.
            metadata: {
              productId: String(line.productId),
              quantity: String(line.quantity),
            },
          }),
        );
        if (session.url === null) {
          throw new PaymentError("Stripe returned a session without a URL");
        }
        return { sessionId: session.id, url: session.url };
      } catch (error) {
        throw toPaymentError(error);
      }
    },

    async getSession(sessionId, { signal } = {}) {
      if (signal?.aborted) throw new AbortedError(API_URL);
      if (!SESSION_ID.test(sessionId)) {
        throw new SessionNotFoundError(`Not a session id: ${sessionId}`);
      }
      try {
        return toCheckoutSession(
          parse(await stripe.checkout.sessions.retrieve(sessionId)),
        );
      } catch (error) {
        if (
          error instanceof Stripe.errors.StripeError &&
          error.code === "resource_missing"
        ) {
          throw new SessionNotFoundError(`No session ${sessionId}`, {
            cause: error,
          });
        }
        throw toPaymentError(error);
      }
    },

    parseWebhook(rawBody, signature) {
      if (signature === null) {
        throw new InvalidWebhookError("Missing Stripe-Signature header");
      }
      let event: Stripe.Event;
      try {
        // Needs the exact bytes Stripe signed, so the body must not be parsed first.
        event = stripe.webhooks.constructEvent(
          rawBody,
          signature,
          webhookSecret,
        );
      } catch (error) {
        throw new InvalidWebhookError("Webhook signature verification failed", {
          cause: error,
        });
      }
      if (!SETTLEMENT_EVENTS.has(event.type)) {
        return { type: "ignored", eventType: event.type };
      }
      // A session created elsewhere in the same Stripe account has no metadata
      // of ours: acknowledge it instead of failing, or Stripe would retry forever.
      const session = StripeSessionSchema.safeParse(event.data.object);
      return session.success
        ? {
            type: "checkout-completed",
            eventId: event.id,
            session: toCheckoutSession(session.data),
          }
        : { type: "ignored", eventType: event.type };
    },
  };
}

function toPaymentError(error: unknown): Error {
  if (error instanceof PaymentError || error instanceof AbortedError) {
    return error;
  }
  return new PaymentError("Stripe request failed", { cause: error });
}
