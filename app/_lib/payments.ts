import "server-only";

import {
  createStripePaymentGateway,
  createSupabaseOrderStore,
  type OrderStore,
  type PaymentGateway,
} from "@/features/checkout/server";
import { createDbClient } from "@/features/semantic-search";
import { getStripeEnv, getSupabaseEnv } from "@/shared/config";

let gateway: PaymentGateway | undefined;
let orders: OrderStore | undefined;

/**
 * Composition root for payments: the only place that picks Stripe and the
 * order table. Each getter throws `ConfigError` without its settings, so only
 * checkout fails, not the app.
 */
export function getPaymentGateway(): PaymentGateway {
  if (!gateway) {
    const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = getStripeEnv();
    gateway = createStripePaymentGateway({
      secretKey: STRIPE_SECRET_KEY,
      webhookSecret: STRIPE_WEBHOOK_SECRET,
    });
  }
  return gateway;
}

export function getOrderStore(): OrderStore {
  if (!orders) {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = getSupabaseEnv();
    orders = createSupabaseOrderStore({
      db: createDbClient({ url: SUPABASE_URL, secretKey: SUPABASE_SECRET_KEY }),
    });
  }
  return orders;
}
