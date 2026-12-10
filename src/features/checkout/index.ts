// Client-safe entry: what browser code may import. Server adapters live in
// `server.ts`, so the Stripe SDK can never end up in a client bundle.
export {
  CheckoutResponseSchema,
  MAX_QUANTITY,
  type CheckoutRequest,
} from "./model/checkout";
export { BuyButton, type BuyButtonProps } from "./ui/buy-button";
