import type { ProductId } from "@/entities/product";
import { AppError } from "@/shared/lib";

import type { CheckoutLine } from "./checkout";

/** A Checkout Session as the shop sees it, whatever the provider calls its fields. */
export interface CheckoutSession {
  readonly id: string;
  readonly paymentStatus: "paid" | "unpaid";
  readonly productId: ProductId;
  readonly quantity: number;
  /** Integer cents. */
  readonly amountTotal: number;
  readonly currency: string;
}

/** What a verified webhook delivery means for the shop. */
export type PaymentEvent =
  | {
      readonly type: "checkout-completed";
      readonly eventId: string;
      readonly session: CheckoutSession;
    }
  | { readonly type: "ignored"; readonly eventType: string };

export class PaymentError extends AppError {
  readonly kind = "payment";
}

export class SessionNotFoundError extends AppError {
  readonly kind = "session-not-found";
}

/** The signature did not match, or the body is not an event we can read. */
export class InvalidWebhookError extends AppError {
  readonly kind = "invalid-webhook";
}

interface CallOptions {
  readonly signal?: AbortSignal | undefined;
}

/** Port: the payment provider. Adapters live in `api/`; only they know the provider's SDK. */
export interface PaymentGateway {
  /** Starts a hosted checkout for one line and returns where to send the buyer. */
  createCheckoutSession(
    input: {
      readonly line: CheckoutLine;
      readonly successUrl: string;
      readonly cancelUrl: string;
    },
    options?: CallOptions,
  ): Promise<{ readonly sessionId: string; readonly url: string }>;

  /** The provider's current record of a session. Throws `SessionNotFoundError` for an unknown id. */
  getSession(
    sessionId: string,
    options?: CallOptions,
  ): Promise<CheckoutSession>;

  /**
   * Verifies a webhook delivery against its signature and reads it.
   * Throws `InvalidWebhookError` when it is not authentic.
   */
  parseWebhook(rawBody: string, signature: string | null): PaymentEvent;
}
