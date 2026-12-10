import { describe, expect, it } from "vitest";

import { ProductIdSchema } from "@/entities/product";
import { AbortedError } from "@/shared/api";

import type { CheckoutLine } from "../model/checkout";
import {
  type PaymentGateway,
  SessionNotFoundError,
} from "../model/payment-gateway";

const successUrl =
  "https://shop.test/checkout/success?session_id={CHECKOUT_SESSION_ID}";
const cancelUrl = "https://shop.test/checkout/cancel";

export function makeLine(overrides: Partial<CheckoutLine> = {}): CheckoutLine {
  return {
    productId: ProductIdSchema.parse(7),
    title: "Wireless Headphones",
    imageUrl: "https://cdn.dummyjson.com/product-images/headphones/1.webp",
    unitAmount: 1999,
    quantity: 2,
    currency: "usd",
    ...overrides,
  };
}

/** Behaviour every PaymentGateway adapter must share (webhooks are tested per adapter). */
export function describePaymentGatewayContract(
  name: string,
  setup: () => PaymentGateway,
) {
  describe(`${name} (PaymentGateway contract)`, () => {
    it("starts a hosted checkout and returns where to send the buyer", async () => {
      const result = await setup().createCheckoutSession({
        line: makeLine(),
        successUrl,
        cancelUrl,
      });

      expect(result.sessionId).not.toBe("");
      expect(result.url).toMatch(/^https:\/\//);
    });

    it("reports a new session as unpaid, with what was asked for", async () => {
      const gateway = setup();
      const { sessionId } = await gateway.createCheckoutSession({
        line: makeLine({ unitAmount: 1999, quantity: 2 }),
        successUrl,
        cancelUrl,
      });

      await expect(gateway.getSession(sessionId)).resolves.toEqual({
        id: sessionId,
        paymentStatus: "unpaid",
        productId: 7,
        quantity: 2,
        amountTotal: 3998,
        currency: "usd",
      });
    });

    it("rejects an unknown session with SessionNotFoundError", async () => {
      await expect(
        setup().getSession("cs_test_missing"),
      ).rejects.toBeInstanceOf(SessionNotFoundError);
    });

    it("rejects with AbortedError when the caller has already aborted", async () => {
      await expect(
        setup().createCheckoutSession(
          { line: makeLine(), successUrl, cancelUrl },
          { signal: AbortSignal.abort() },
        ),
      ).rejects.toBeInstanceOf(AbortedError);
    });
  });
}
