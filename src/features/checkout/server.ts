import "server-only";

// Server entry: adapters and handlers. `server-only` makes a client import of
// this file fail the build instead of silently shipping the Stripe SDK.
export { createCheckoutHandler } from "./api/checkout-handler";
export { createInMemoryOrderStore } from "./api/in-memory-order-store";
export { createInMemoryPaymentGateway } from "./api/in-memory-payment-gateway";
export { createStripePaymentGateway } from "./api/stripe-payment-gateway";
export { createSupabaseOrderStore } from "./api/supabase-order-store";
export { createWebhookHandler } from "./api/webhook-handler";
export { CheckoutRequestSchema } from "./model/checkout";
export { confirmCheckout, type Confirmation } from "./model/confirm-checkout";
export {
  type Order,
  OrderStoreError,
  type OrderStore,
} from "./model/order-store";
export {
  type CheckoutSession,
  InvalidWebhookError,
  PaymentError,
  type PaymentEvent,
  type PaymentGateway,
  SessionNotFoundError,
} from "./model/payment-gateway";
export {
  handlePaymentEvent,
  type PaymentOutcome,
  recordPayment,
} from "./model/record-payment";
