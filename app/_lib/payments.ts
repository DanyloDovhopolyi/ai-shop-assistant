import "server-only";

import {
  createStripePaymentGateway,
  type PaymentGateway,
} from "@/features/checkout/server";
import { getStripeEnv } from "@/shared/config";

let gateway: PaymentGateway | undefined;

/**
 * Composition root for payments: the only place that picks Stripe. Throws
 * `ConfigError` without test keys, so only checkout fails, not the app.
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
