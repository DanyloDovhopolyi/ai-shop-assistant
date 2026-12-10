import { describe, expect, it } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import { confirmCheckout } from "./confirm-checkout";
import type { Order, OrderStore } from "./order-store";
import {
  type CheckoutSession,
  type PaymentGateway,
  SessionNotFoundError,
} from "./payment-gateway";

function fakeOrders(): OrderStore & { readonly saved: Order[] } {
  const saved: Order[] = [];
  return {
    saved,
    recordPaid(order) {
      saved.push(order);
      return Promise.resolve("created");
    },
    findBySession: () => Promise.resolve(null),
  };
}

function gatewayWith(session: CheckoutSession | undefined): PaymentGateway {
  return {
    getSession: () =>
      session
        ? Promise.resolve(session)
        : Promise.reject(new SessionNotFoundError("no such session")),
    createCheckoutSession: () => Promise.reject(new Error("not used")),
    parseWebhook: () => {
      throw new Error("not used");
    },
  };
}

const paid: CheckoutSession = {
  id: "cs_test_a1",
  paymentStatus: "paid",
  productId: ProductIdSchema.parse(7),
  quantity: 1,
  amountTotal: 1999,
  currency: "usd",
};

describe("confirmCheckout", () => {
  it("confirms a paid session and records its order without waiting for the webhook", async () => {
    const orders = fakeOrders();

    const result = await confirmCheckout("cs_test_a1", {
      gateway: gatewayWith(paid),
      orders,
    });

    expect(result).toEqual({ status: "paid", session: paid });
    expect(orders.saved).toHaveLength(1);
  });

  it("does not confirm, or record, a session the buyer abandoned", async () => {
    const orders = fakeOrders();
    const unpaid = { ...paid, paymentStatus: "unpaid" } as const;

    const result = await confirmCheckout("cs_test_a1", {
      gateway: gatewayWith(unpaid),
      orders,
    });

    expect(result).toEqual({ status: "unpaid", session: unpaid });
    expect(orders.saved).toEqual([]);
  });

  it("does not believe a session id the provider has never heard of", async () => {
    const orders = fakeOrders();

    await expect(
      confirmCheckout("cs_test_made_up", {
        gateway: gatewayWith(undefined),
        orders,
      }),
    ).resolves.toEqual({ status: "unknown" });
    expect(orders.saved).toEqual([]);
  });
});
