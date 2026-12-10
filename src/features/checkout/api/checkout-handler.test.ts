import { describe, expect, it, vi } from "vitest";

import { createInMemoryProductCatalog } from "@/entities/product";

import { makeProduct } from "@test/fixtures/product";

import { createCheckoutHandler } from "./checkout-handler";
import { createInMemoryPaymentGateway } from "./in-memory-payment-gateway";
import { PaymentError } from "../model/payment-gateway";

const catalog = createInMemoryProductCatalog([
  makeProduct({ id: 7, title: "Headphones", price: 19.99 }),
]);

function post(body: unknown) {
  return new Request("https://shop.test/api/checkout", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("checkout handler", () => {
  it("starts a checkout priced from the catalog and returns its URL", async () => {
    const gateway = createInMemoryPaymentGateway();
    const create = vi.spyOn(gateway, "createCheckoutSession");

    const response = await createCheckoutHandler({ gateway, catalog })(
      // The buyer claims a one-cent price; only the id and quantity count.
      post({ productId: 7, quantity: 2, price: 0.01 }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      url: expect.stringMatching(/^https:\/\//) as unknown,
    });
    expect(create).toHaveBeenCalledWith(
      {
        line: expect.objectContaining({
          unitAmount: 1999,
          quantity: 2,
        }) as unknown,
        successUrl:
          "https://shop.test/checkout/success?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "https://shop.test/checkout/cancel",
      },
      expect.anything(),
    );
  });

  it.each([
    ["not JSON", "{oops"],
    ["no product", {}],
    ["too many items", { productId: 7, quantity: 99 }],
  ])("rejects a request with %s", async (_name, body) => {
    const gateway = createInMemoryPaymentGateway();
    const create = vi.spyOn(gateway, "createCheckoutSession");

    const response = await createCheckoutHandler({ gateway, catalog })(
      post(body),
    );

    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers 404 for a product that does not exist, without opening a checkout", async () => {
    const gateway = createInMemoryPaymentGateway();
    const create = vi.spyOn(gateway, "createCheckoutSession");

    const response = await createCheckoutHandler({ gateway, catalog })(
      post({ productId: 999 }),
    );

    expect(response.status).toBe(404);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers 502 when the payment provider fails, keeping its details out of the response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gateway = createInMemoryPaymentGateway();
    vi.spyOn(gateway, "createCheckoutSession").mockRejectedValue(
      new PaymentError("Stripe request failed", { cause: "secret detail" }),
    );

    const response = await createCheckoutHandler({ gateway, catalog })(
      post({ productId: 7 }),
    );

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret detail");
  });
});
