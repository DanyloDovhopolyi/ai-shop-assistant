import { createWebhookHandler } from "@/features/checkout/server";
import { ConfigError } from "@/shared/config";

import { getOrderStore, getPaymentGateway } from "../../../_lib/payments";

// No rate limit: the signature proves the sender, and Stripe retries on failure.
export async function POST(request: Request): Promise<Response> {
  try {
    return await createWebhookHandler({
      gateway: getPaymentGateway(),
      orders: getOrderStore(),
    })(request);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    return Response.json(
      { error: "Payments are not configured." },
      { status: 503 },
    );
  }
}
