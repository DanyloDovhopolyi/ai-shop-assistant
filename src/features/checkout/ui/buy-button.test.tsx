import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it, vi } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import { server } from "@test/msw/server";
import { renderWithQuery } from "@test/react/render-with-query";

import { BuyButton } from "./buy-button";

const productId = ProductIdSchema.parse(7);

describe("BuyButton", () => {
  it("asks for a checkout for this product and sends the buyer to it", async () => {
    let body: unknown;
    server.use(
      http.post("/api/checkout", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          url: "https://checkout.stripe.com/c/pay/cs_test_1",
        });
      }),
    );
    const onRedirect = vi.fn();
    renderWithQuery(
      <BuyButton
        productId={productId}
        productTitle="Headphones"
        onRedirect={onRedirect}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Buy Headphones" }),
    );

    await vi.waitFor(() => {
      expect(onRedirect).toHaveBeenCalledWith(
        "https://checkout.stripe.com/c/pay/cs_test_1",
      );
    });
    // The browser names the product only; the price is the server's to decide.
    expect(body).toEqual({ productId: 7, quantity: 1 });
  });

  it("tells the buyer when payment is unavailable and lets them try again", async () => {
    server.use(
      http.post("/api/checkout", () =>
        HttpResponse.json({ error: "Payment is unavailable" }, { status: 502 }),
      ),
    );
    const onRedirect = vi.fn();
    renderWithQuery(
      <BuyButton
        productId={productId}
        productTitle="Headphones"
        onRedirect={onRedirect}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Buy Headphones" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Payment is unavailable",
    );
    expect(
      screen.getByRole("button", { name: "Buy Headphones" }),
    ).toBeEnabled();
    expect(onRedirect).not.toHaveBeenCalled();
  });

  it("never navigates to a URL that is not https", async () => {
    server.use(
      http.post("/api/checkout", () =>
        HttpResponse.json({ url: "javascript:alert(1)" }),
      ),
    );
    const onRedirect = vi.fn();
    renderWithQuery(
      <BuyButton
        productId={productId}
        productTitle="Headphones"
        onRedirect={onRedirect}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Buy Headphones" }),
    );

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onRedirect).not.toHaveBeenCalled();
  });
});
