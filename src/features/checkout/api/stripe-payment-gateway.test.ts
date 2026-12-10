import { http, HttpResponse } from "msw/http";
import Stripe from "stripe";
import { describe, expect, it } from "vitest";

import { server } from "@test/msw/server";

import {
  describePaymentGatewayContract,
  makeLine,
} from "./payment-gateway.contract";
import { createStripePaymentGateway } from "./stripe-payment-gateway";
import { InvalidWebhookError, PaymentError } from "../model/payment-gateway";

const SECRET_KEY = "sk_test_unit";
const WEBHOOK_SECRET = "whsec_unit";
const SESSIONS_URL = "https://api.stripe.com/v1/checkout/sessions";

function gateway() {
  return createStripePaymentGateway({
    secretKey: SECRET_KEY,
    webhookSecret: WEBHOOK_SECRET,
  });
}

/** A Checkout Session as Stripe returns it, with the fields this shop reads. */
function stripeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: "cs_test_a1",
    object: "checkout.session",
    url: "https://checkout.stripe.com/c/pay/cs_test_a1",
    payment_status: "unpaid",
    amount_total: 3998,
    currency: "usd",
    metadata: { productId: "7", quantity: "2" },
    ...overrides,
  };
}

/** A small fake Stripe: it remembers sessions it created, as the real one does. */
function useFakeStripe() {
  const sessions = new Map<string, unknown>();
  server.use(
    http.post(SESSIONS_URL, async ({ request }) => {
      const form = new URLSearchParams(await request.text());
      const id = `cs_test_${String(sessions.size + 1)}`;
      const quantity = Number(form.get("line_items[0][quantity]"));
      const unitAmount = Number(
        form.get("line_items[0][price_data][unit_amount]"),
      );
      const session = stripeSession({
        id,
        url: `https://checkout.stripe.com/c/pay/${id}`,
        amount_total: unitAmount * quantity,
        metadata: {
          productId: form.get("metadata[productId]"),
          quantity: form.get("metadata[quantity]"),
        },
      });
      sessions.set(id, session);
      return HttpResponse.json(session);
    }),
    http.get(`${SESSIONS_URL}/:id`, ({ params }) => {
      const session = sessions.get(String(params.id));
      return session
        ? HttpResponse.json(session)
        : HttpResponse.json(
            {
              error: {
                type: "invalid_request_error",
                code: "resource_missing",
                message: "No such checkout.session",
              },
            },
            { status: 404 },
          );
    }),
  );
}

describePaymentGatewayContract("Stripe payment gateway", () => {
  useFakeStripe();
  return gateway();
});

describe("Stripe payment gateway", () => {
  it("prices the session from the line and tags it with what was bought", async () => {
    let form = new URLSearchParams();
    server.use(
      http.post(SESSIONS_URL, async ({ request }) => {
        form = new URLSearchParams(await request.text());
        return HttpResponse.json(stripeSession());
      }),
    );

    await gateway().createCheckoutSession({
      line: makeLine({ unitAmount: 1999, quantity: 2, title: "Headphones" }),
      successUrl: "https://shop.test/ok?session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "https://shop.test/cancel",
    });

    expect(Object.fromEntries(form)).toMatchObject({
      mode: "payment",
      "line_items[0][quantity]": "2",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": "1999",
      "line_items[0][price_data][product_data][name]": "Headphones",
      success_url: "https://shop.test/ok?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://shop.test/cancel",
      "metadata[productId]": "7",
      "metadata[quantity]": "2",
    });
  });

  it("reports a Stripe outage as a payment error", async () => {
    server.use(
      http.post(SESSIONS_URL, () =>
        HttpResponse.json({ error: { message: "boom" } }, { status: 500 }),
      ),
    );

    await expect(
      gateway().createCheckoutSession({
        line: makeLine(),
        successUrl: "https://shop.test/ok",
        cancelUrl: "https://shop.test/cancel",
      }),
    ).rejects.toBeInstanceOf(PaymentError);
  });

  it("does not trust a session id that cannot be one", async () => {
    // No handler is registered: reaching the network would fail the test.
    await expect(gateway().getSession("../customers")).rejects.toMatchObject({
      kind: "session-not-found",
    });
  });

  describe("webhooks", () => {
    const signer = new Stripe(SECRET_KEY);
    const event = (type: string, object: unknown) =>
      JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
    const signed = (payload: string) =>
      signer.webhooks.generateTestHeaderString({
        payload,
        secret: WEBHOOK_SECRET,
      });

    it("reads a signed checkout.session.completed event as a paid session", () => {
      const payload = event(
        "checkout.session.completed",
        stripeSession({ payment_status: "paid" }),
      );

      expect(gateway().parseWebhook(payload, signed(payload))).toEqual({
        type: "checkout-completed",
        eventId: "evt_1",
        session: {
          id: "cs_test_a1",
          paymentStatus: "paid",
          productId: 7,
          quantity: 2,
          amountTotal: 3998,
          currency: "usd",
        },
      });
    });

    it("rejects a body that was changed after it was signed", () => {
      const payload = event("checkout.session.completed", stripeSession());
      const header = signed(payload);

      expect(() =>
        gateway().parseWebhook(payload.replace("3998", "1"), header),
      ).toThrow(InvalidWebhookError);
    });

    it("rejects a delivery signed with another secret, or not signed at all", () => {
      const payload = event("checkout.session.completed", stripeSession());
      const forged = signer.webhooks.generateTestHeaderString({
        payload,
        secret: "whsec_attacker",
      });

      expect(() => gateway().parseWebhook(payload, forged)).toThrow(
        InvalidWebhookError,
      );
      expect(() => gateway().parseWebhook(payload, null)).toThrow(
        InvalidWebhookError,
      );
    });

    it("also reads the event that announces a delayed payment finally settled", () => {
      const payload = event(
        "checkout.session.async_payment_succeeded",
        stripeSession({ payment_status: "paid" }),
      );

      expect(gateway().parseWebhook(payload, signed(payload))).toMatchObject({
        type: "checkout-completed",
        session: { id: "cs_test_a1", paymentStatus: "paid" },
      });
    });

    it("acknowledges events it does not act on", () => {
      const payload = event("charge.refunded", { id: "ch_1" });

      expect(gateway().parseWebhook(payload, signed(payload))).toEqual({
        type: "ignored",
        eventType: "charge.refunded",
      });
    });

    it("ignores a session that was not created by this shop", () => {
      const payload = event(
        "checkout.session.completed",
        stripeSession({ metadata: {} }),
      );

      expect(gateway().parseWebhook(payload, signed(payload))).toEqual({
        type: "ignored",
        eventType: "checkout.session.completed",
      });
    });
  });
});
