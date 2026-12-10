import type { Order, OrderStore } from "../model/order-store";

/** Keeps orders in a Map. A test double, and the store for local runs without a database. */
export function createInMemoryOrderStore(): OrderStore {
  const orders = new Map<string, Order>();
  return {
    recordPaid(order) {
      if (orders.has(order.sessionId)) return Promise.resolve("duplicate");
      orders.set(order.sessionId, order);
      return Promise.resolve("created");
    },
    findBySession(sessionId) {
      return Promise.resolve(orders.get(sessionId) ?? null);
    },
  };
}
