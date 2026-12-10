import { describe, expect, it } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import type { Order, OrderStore } from "../model/order-store";

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    sessionId: "cs_test_a1",
    productId: ProductIdSchema.parse(7),
    quantity: 2,
    amountTotal: 3998,
    currency: "usd",
    ...overrides,
  };
}

/** Behaviour every OrderStore adapter must share. */
export function describeOrderStoreContract(
  name: string,
  setup: () => OrderStore,
) {
  describe(`${name} (OrderStore contract)`, () => {
    it("keeps a paid order and finds it by its session", async () => {
      const store = setup();
      const order = makeOrder();

      await expect(store.recordPaid(order)).resolves.toBe("created");
      await expect(store.findBySession(order.sessionId)).resolves.toEqual(
        order,
      );
    });

    it("recognises the same payment arriving again and keeps the first order", async () => {
      const store = setup();
      await store.recordPaid(makeOrder({ quantity: 2 }));

      await expect(store.recordPaid(makeOrder({ quantity: 5 }))).resolves.toBe(
        "duplicate",
      );
      await expect(store.findBySession("cs_test_a1")).resolves.toMatchObject({
        quantity: 2,
      });
    });

    it("finds nothing for a session that was never paid", async () => {
      await expect(setup().findBySession("cs_test_none")).resolves.toBeNull();
    });
  });
}
