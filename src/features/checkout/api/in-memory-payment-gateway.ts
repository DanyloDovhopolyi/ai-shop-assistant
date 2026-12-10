import { z } from "zod";

import { AbortedError } from "@/shared/api";

import {
  type CheckoutSession,
  InvalidWebhookError,
  type PaymentGateway,
  SessionNotFoundError,
} from "../model/payment-gateway";

const VALID_SIGNATURE = "valid-signature";

const WebhookBodySchema = z.object({ id: z.string(), sessionId: z.string() });

export interface InMemoryPaymentGateway extends PaymentGateway {
  /** Test control: the buyer completes checkout, so the session becomes paid. */
  markPaid(sessionId: string): void;
  /** A delivery this gateway accepts, announcing that `sessionId` was completed. */
  webhookFor(sessionId: string): {
    readonly body: string;
    readonly signature: string;
  };
}

/** A payment provider that lives in memory: a test double with no network and no secrets. */
export function createInMemoryPaymentGateway(): InMemoryPaymentGateway {
  const sessions = new Map<string, CheckoutSession>();

  function get(sessionId: string): CheckoutSession {
    const session = sessions.get(sessionId);
    if (!session) throw new SessionNotFoundError(`No session ${sessionId}`);
    return session;
  }

  return {
    createCheckoutSession({ line }, { signal } = {}) {
      if (signal?.aborted) {
        return Promise.reject(new AbortedError("memory://checkout"));
      }
      const sessionId = `cs_test_${String(sessions.size + 1)}`;
      sessions.set(sessionId, {
        id: sessionId,
        paymentStatus: "unpaid",
        productId: line.productId,
        quantity: line.quantity,
        amountTotal: line.unitAmount * line.quantity,
        currency: line.currency,
      });
      return Promise.resolve({
        sessionId,
        url: `https://checkout.example.test/${sessionId}`,
      });
    },

    getSession(sessionId, { signal } = {}) {
      if (signal?.aborted) {
        return Promise.reject(new AbortedError("memory://checkout"));
      }
      try {
        return Promise.resolve(get(sessionId));
      } catch (error) {
        return Promise.reject(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    },

    parseWebhook(rawBody, signature) {
      if (signature !== VALID_SIGNATURE) {
        throw new InvalidWebhookError("Signature does not match");
      }
      const body = WebhookBodySchema.parse(JSON.parse(rawBody));
      return {
        type: "checkout-completed",
        eventId: body.id,
        session: get(body.sessionId),
      };
    },

    markPaid(sessionId) {
      sessions.set(sessionId, { ...get(sessionId), paymentStatus: "paid" });
    },

    webhookFor(sessionId) {
      return {
        body: JSON.stringify({ id: `evt_${sessionId}`, sessionId }),
        signature: VALID_SIGNATURE,
      };
    },
  };
}
