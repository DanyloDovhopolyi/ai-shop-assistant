import { type OrderStore, OrderStoreError } from "../model/order-store";
import {
  InvalidWebhookError,
  type PaymentGateway,
} from "../model/payment-gateway";
import { handlePaymentEvent } from "../model/record-payment";

/** The header Stripe signs each delivery with. */
const SIGNATURE_HEADER = "stripe-signature";

/**
 * Framework-agnostic POST handler for provider webhooks. A delivery that does
 * not verify is refused (400) before anything is read from it. A failure to
 * save answers 500, so the provider retries; a duplicate answers 200, so it stops.
 */
export function createWebhookHandler({
  gateway,
  orders,
}: {
  readonly gateway: PaymentGateway;
  readonly orders: OrderStore;
}) {
  return async function handleWebhook(request: Request): Promise<Response> {
    // The signature covers the exact bytes sent: read the raw text, never parsed JSON.
    const rawBody = await request.text();
    let event;
    try {
      event = gateway.parseWebhook(
        rawBody,
        request.headers.get(SIGNATURE_HEADER),
      );
    } catch (error) {
      if (!(error instanceof InvalidWebhookError)) throw error;
      return Response.json({ error: "Invalid signature" }, { status: 400 });
    }

    try {
      const outcome = await handlePaymentEvent(event, orders);
      return Response.json({ received: true, outcome });
    } catch (error) {
      if (!(error instanceof OrderStoreError)) throw error;
      console.error(error.message, error.cause);
      return Response.json(
        { error: "Could not record the order" },
        { status: 500 },
      );
    }
  };
}
