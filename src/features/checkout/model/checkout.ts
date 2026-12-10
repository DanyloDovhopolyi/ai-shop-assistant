import { z } from "zod";

import {
  type Product,
  type ProductId,
  ProductIdSchema,
} from "@/entities/product";
import { AppError } from "@/shared/lib";

/** One product at a time keeps the demo honest; a cart is a separate feature. */
export const MAX_QUANTITY = 10;

/**
 * What the browser may ask for. It names a product and a quantity, never a
 * price: the server prices the order from the catalog.
 */
export const CheckoutRequestSchema = z.object({
  productId: ProductIdSchema,
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
});
export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>;

/**
 * The checkout route's answer: where to send the buyer. Only https: the browser
 * navigates to this value, and `javascript:` is a valid URL too.
 */
export const CheckoutResponseSchema = z.object({
  url: z.url({ protocol: /^https$/ }),
});

/** What the payment provider is asked to charge for. Amounts are integer cents. */
export interface CheckoutLine {
  readonly productId: ProductId;
  readonly title: string;
  readonly imageUrl: string;
  readonly unitAmount: number;
  readonly quantity: number;
  readonly currency: "usd";
}

export class ProductNotFoundError extends AppError {
  readonly kind = "product-not-found";
}

/** 19.99 → 1999. Rounding absorbs floating-point noise (19.99 * 100 = 1998.9999…). */
export function toCents(price: number): number {
  return Math.round(price * 100);
}

/** Prices a request from the catalog's own data. Throws if the product does not exist. */
export function buildCheckoutLine(
  request: CheckoutRequest,
  products: readonly Product[],
): CheckoutLine {
  const product = products.find((item) => item.id === request.productId);
  if (!product) {
    throw new ProductNotFoundError(
      `No product with id ${String(request.productId)}`,
    );
  }
  return {
    productId: product.id,
    title: product.title,
    imageUrl: product.imageUrl,
    unitAmount: toCents(product.price),
    quantity: request.quantity,
    currency: "usd",
  };
}
