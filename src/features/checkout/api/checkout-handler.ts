import { type ProductCatalog } from "@/entities/product";

import {
  buildCheckoutLine,
  CheckoutRequestSchema,
  ProductNotFoundError,
} from "../model/checkout";
import { PaymentError, type PaymentGateway } from "../model/payment-gateway";

/**
 * Framework-agnostic POST handler: a product and a quantity in, a Stripe
 * Checkout URL out. The price never comes from the request.
 */
export function createCheckoutHandler({
  gateway,
  catalog,
}: {
  readonly gateway: PaymentGateway;
  readonly catalog: ProductCatalog;
}) {
  return async function handleCheckout(request: Request): Promise<Response> {
    const body: unknown = await request.json().catch(() => undefined);
    const parsed = CheckoutRequestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid checkout request" },
        { status: 400 },
      );
    }

    try {
      const line = buildCheckoutLine(
        parsed.data,
        await catalog.list({ signal: request.signal }),
      );
      const origin = new URL(request.url).origin;
      const session = await gateway.createCheckoutSession(
        {
          line,
          // Stripe replaces the placeholder with the real session id.
          successUrl: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}/checkout/cancel`,
        },
        { signal: request.signal },
      );
      return Response.json({ url: session.url });
    } catch (error) {
      if (error instanceof ProductNotFoundError) {
        return Response.json({ error: "Product not found" }, { status: 404 });
      }
      if (error instanceof PaymentError) {
        console.error(error.message, error.cause);
        return Response.json(
          { error: "Payment is unavailable" },
          { status: 502 },
        );
      }
      throw error;
    }
  };
}
