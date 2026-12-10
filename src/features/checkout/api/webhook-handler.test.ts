import { describe, expect, it, vi } from "vitest";

import { ProductIdSchema } from "@/entities/product";

import { createInMemoryOrderStore } from "./in-memory-order-store";
import { createInMemoryPaymentGateway } from "./in-memory-payment-gateway";
import { makeLine } from "./payment-gateway.contract";
import { createWebhookHandler } from "./webhook-handler";
import { OrderStoreError } from "../model/order-store";

async function setup() {
  const gateway = createInMemoryPaymentGateway();
  const orders = createInMemoryOrderStore();
  const { sessionId } = await gateway.createCheckoutSession({
    line: makeLine({
      productId: ProductIdSchema.parse(7),
      unitAmount: 1999,
      quantity: 1,
    }),
    successUrl: "https://shop.test/ok",
    cancelUrl: "https://shop.test/cancel",
  });
  const handle = createWebhookHandler({ gateway, orders });
  const deliver = (body: string, signature: string | null) =>
    handle(
      new Request("https://shop.test/api/stripe/webhook", {
        method: "POST",
        body,
        headers: signature === null ? {} : { "stripe-signature": signature },
      }),
    );
  return { gateway, orders, sessionId, handle, deliver };
}

describe("webhook handler", () => {
  it("records the order when a paid checkout is announced", async () => {
    const { gateway, orders, sessionId, deliver } = await setup();
    gateway.markPaid(sessionId);
    const { body, signature } = gateway.webhookFor(sessionId);

    const response = await deliver(body, signature);

    expect(response.status).toBe(200);
    await expect(orders.findBySession(sessionId)).resolves.toMatchObject({
      productId: 7,
      amountTotal: 1999,
    });
  });

  it("accepts the same delivery again without a second order, as Stripe retries", async () => {
    const { gateway, sessionId, deliver } = await setup();
    gateway.markPaid(sessionId);
    const { body, signature } = gateway.webhookFor(sessionId);

    const first = await deliver(body, signature);
    const second = await deliver(body, signature);

    expect(await first.json()).toMatchObject({ outcome: "recorded" });
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ outcome: "duplicate" });
  });

  it("refuses a delivery whose signature does not verify, and records nothing", async () => {
    const { gateway, orders, sessionId, deliver } = await setup();
    gateway.markPaid(sessionId);
    const { body } = gateway.webhookFor(sessionId);

    expect((await deliver(body, "forged")).status).toBe(400);
    expect((await deliver(body, null)).status).toBe(400);
    await expect(orders.findBySession(sessionId)).resolves.toBeNull();
  });

  it("does not record a checkout that has not been paid yet", async () => {
    const { gateway, orders, sessionId, deliver } = await setup();
    const { body, signature } = gateway.webhookFor(sessionId);

    const response = await deliver(body, signature);

    expect(await response.json()).toMatchObject({ outcome: "not-paid" });
    await expect(orders.findBySession(sessionId)).resolves.toBeNull();
  });

  it("answers 500 when the order cannot be saved, so Stripe delivers it again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { gateway, orders, sessionId, deliver } = await setup();
    gateway.markPaid(sessionId);
    vi.spyOn(orders, "recordPaid").mockRejectedValue(
      new OrderStoreError("database is down"),
    );
    const { body, signature } = gateway.webhookFor(sessionId);

    expect((await deliver(body, signature)).status).toBe(500);
  });
});
