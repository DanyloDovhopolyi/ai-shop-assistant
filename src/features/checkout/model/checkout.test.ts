import { describe, expect, it } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import { makeProduct } from "@test/fixtures/product";

import {
  buildCheckoutLine,
  CheckoutRequestSchema,
  ProductNotFoundError,
  toCents,
} from "./checkout";

describe("toCents", () => {
  it("turns dollars into whole cents without floating-point drift", () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.07)).toBe(7);
    expect(toCents(1.005 * 100)).toBe(10050);
  });
});

describe("buildCheckoutLine", () => {
  const products = [
    makeProduct({ id: 7, title: "Headphones", price: 19.99 }),
    makeProduct({ id: 8, title: "Laptop", price: 899 }),
  ];

  it("prices the order from the catalog, not from the request", () => {
    // A tampered request may carry any extra field; only id and quantity are read.
    const request = CheckoutRequestSchema.parse({
      productId: 7,
      quantity: 3,
      price: 0.01,
    });

    expect(buildCheckoutLine(request, products)).toMatchObject({
      productId: 7,
      title: "Headphones",
      unitAmount: 1999,
      quantity: 3,
      currency: "usd",
    });
  });

  it("buys one by default", () => {
    const request = CheckoutRequestSchema.parse({ productId: 8 });

    expect(buildCheckoutLine(request, products).quantity).toBe(1);
  });

  it("refuses a product that is not in the catalog", () => {
    const request = {
      productId: ProductIdSchema.parse(999),
      quantity: 1,
    };

    expect(() => buildCheckoutLine(request, products)).toThrow(
      ProductNotFoundError,
    );
  });

  it("limits how many a single order may hold", () => {
    expect(
      CheckoutRequestSchema.safeParse({ productId: 7, quantity: 11 }).success,
    ).toBe(false);
    expect(
      CheckoutRequestSchema.safeParse({ productId: 7, quantity: 0 }).success,
    ).toBe(false);
  });
});
