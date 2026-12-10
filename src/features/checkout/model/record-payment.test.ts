import { describe, expect, it } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import type { Order, OrderStore } from "./order-store";
import type { CheckoutSession } from "./payment-gateway";
import { handlePaymentEvent, recordPayment } from "./record-payment";

/** model/ may not import adapters, so the test brings its own store. */
function createInMemoryOrderStore(): OrderStore {
  const orders = new Map<string, Order>();
  return {
    recordPaid(order) {
      if (orders.has(order.sessionId)) return Promise.resolve("duplicate");
      orders.set(order.sessionId, order);
      return Promise.resolve("created");
    },
    findBySession: (sessionId) =>
      Promise.resolve(orders.get(sessionId) ?? null),
  };
}

function session(overrides: Partial<CheckoutSession> = {}): CheckoutSession {
  return {
    id: "cs_test_a1",
    paymentStatus: "paid",
    productId: ProductIdSchema.parse(7),
    quantity: 2,
    amountTotal: 3998,
    currency: "usd",
    ...overrides,
  };
}

describe("recordPayment", () => {
  it("records an order for a paid session", async () => {
    const orders = createInMemoryOrderStore();

    await expect(recordPayment(session(), orders)).resolves.toBe("recorded");
    await expect(orders.findBySession("cs_test_a1")).resolves.toEqual({
      sessionId: "cs_test_a1",
      productId: 7,
      quantity: 2,
      amountTotal: 3998,
      currency: "usd",
    });
  });

  it("records the order once when the webhook and the success page both report it", async () => {
    const orders = createInMemoryOrderStore();

    const outcomes = [
      await recordPayment(session(), orders),
      await recordPayment(session(), orders),
      await recordPayment(session(), orders),
    ];

    expect(outcomes).toEqual(["recorded", "duplicate", "duplicate"]);
  });

  it("does not record a session that was never paid", async () => {
    const orders = createInMemoryOrderStore();

    await expect(
      recordPayment(session({ paymentStatus: "unpaid" }), orders),
    ).resolves.toBe("not-paid");
    await expect(orders.findBySession("cs_test_a1")).resolves.toBeNull();
  });
});

describe("handlePaymentEvent", () => {
  it("turns a completed checkout into an order", async () => {
    const orders = createInMemoryOrderStore();

    await expect(
      handlePaymentEvent(
        { type: "checkout-completed", eventId: "evt_1", session: session() },
        orders,
      ),
    ).resolves.toBe("recorded");
  });

  it("drops events it has no use for", async () => {
    const orders = createInMemoryOrderStore();

    await expect(
      handlePaymentEvent(
        { type: "ignored", eventType: "charge.refunded" },
        orders,
      ),
    ).resolves.toBe("ignored");
  });
});
