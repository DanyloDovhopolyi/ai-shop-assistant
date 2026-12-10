import type { ProductCatalog } from "@/entities/product";
import { createCheckoutHandler } from "@/features/checkout/server";
import { withRateLimit } from "@/shared/api";
import { ConfigError } from "@/shared/config";

import { getCatalog } from "../../_lib/catalog";
import { getPaymentGateway } from "../../_lib/payments";
import { checkoutRateLimiter } from "../../_lib/rate-limits";

const catalog: ProductCatalog = { list: () => getCatalog() };

export const POST = withRateLimit(handleCheckout, {
  limiter: checkoutRateLimiter,
});

async function handleCheckout(request: Request): Promise<Response> {
  try {
    return await createCheckoutHandler({
      gateway: getPaymentGateway(),
      catalog,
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
