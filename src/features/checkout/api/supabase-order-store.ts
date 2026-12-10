import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ProductIdSchema } from "@/entities/product";
import type { Database } from "@/shared/api";

import { OrderStoreError, type OrderStore } from "../model/order-store";

/** Postgres' unique_violation: the session already has an order. */
const UNIQUE_VIOLATION = "23505";

const OrderRowSchema = z.object({
  stripe_session_id: z.string(),
  product_id: ProductIdSchema,
  quantity: z.number().int().positive(),
  amount_total: z.number().int().nonnegative(),
  currency: z.string(),
});

/** OrderStore over the `orders` table. The primary key on the session id is the idempotency guard. */
export function createSupabaseOrderStore({
  db,
}: {
  readonly db: SupabaseClient<Database>;
}): OrderStore {
  return {
    async recordPaid(order) {
      const { error } = await db.from("orders").insert({
        stripe_session_id: order.sessionId,
        product_id: order.productId,
        quantity: order.quantity,
        amount_total: order.amountTotal,
        currency: order.currency,
      });
      if (!error) return "created";
      if (error.code === UNIQUE_VIOLATION) return "duplicate";
      throw new OrderStoreError(`Could not save the order: ${error.message}`, {
        cause: error,
      });
    },

    async findBySession(sessionId) {
      const { data, error } = await db
        .from("orders")
        .select(
          "stripe_session_id, product_id, quantity, amount_total, currency",
        )
        .eq("stripe_session_id", sessionId)
        .maybeSingle();
      if (error) {
        throw new OrderStoreError(
          `Could not read the order: ${error.message}`,
          {
            cause: error,
          },
        );
      }
      if (data === null) return null;

      const row = OrderRowSchema.safeParse(data);
      if (!row.success) {
        throw new OrderStoreError(
          "The orders table returned an unexpected row",
          {
            cause: row.error,
          },
        );
      }
      return {
        sessionId: row.data.stripe_session_id,
        productId: row.data.product_id,
        quantity: row.data.quantity,
        amountTotal: row.data.amount_total,
        currency: row.data.currency,
      };
    },
  };
}
