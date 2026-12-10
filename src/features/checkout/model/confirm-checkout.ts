import type { OrderStore } from "./order-store";
import {
  type CheckoutSession,
  type PaymentGateway,
  SessionNotFoundError,
} from "./payment-gateway";
import { recordPayment } from "./record-payment";

export type Confirmation =
  | { readonly status: "paid"; readonly session: CheckoutSession }
  | { readonly status: "unpaid"; readonly session: CheckoutSession }
  | { readonly status: "unknown" };

/**
 * What the buyer sees after returning from the payment page. The provider is
 * asked rather than the URL believed (anyone can type a `session_id`), and a
 * paid session is recorded here too, so the order exists even if the webhook
 * has not arrived yet. Recording is idempotent, so the webhook may still follow.
 */
export async function confirmCheckout(
  sessionId: string,
  { gateway, orders }: { gateway: PaymentGateway; orders: OrderStore },
): Promise<Confirmation> {
  let session: CheckoutSession;
  try {
    session = await gateway.getSession(sessionId);
  } catch (error) {
    if (error instanceof SessionNotFoundError) return { status: "unknown" };
    throw error;
  }
  const outcome = await recordPayment(session, orders);
  return outcome === "not-paid"
    ? { status: "unpaid", session }
    : { status: "paid", session };
}
