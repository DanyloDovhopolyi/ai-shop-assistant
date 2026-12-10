import type { OrderStore } from "./order-store";
import type { CheckoutSession, PaymentEvent } from "./payment-gateway";

export type PaymentOutcome = "recorded" | "duplicate" | "not-paid";

/**
 * The one place an order comes into being. A webhook and the success page both
 * end here, in whatever order and as often as they arrive, and the order is
 * recorded exactly once.
 */
export async function recordPayment(
  session: CheckoutSession,
  orders: OrderStore,
): Promise<PaymentOutcome> {
  if (session.paymentStatus !== "paid") return "not-paid";
  const result = await orders.recordPaid({
    sessionId: session.id,
    productId: session.productId,
    quantity: session.quantity,
    amountTotal: session.amountTotal,
    currency: session.currency,
  });
  return result === "created" ? "recorded" : "duplicate";
}

/** What a verified webhook event leads to. Events we do not act on are acknowledged and dropped. */
export async function handlePaymentEvent(
  event: PaymentEvent,
  orders: OrderStore,
): Promise<PaymentOutcome | "ignored"> {
  switch (event.type) {
    case "checkout-completed":
      return recordPayment(event.session, orders);
    case "ignored":
      return "ignored";
  }
}
