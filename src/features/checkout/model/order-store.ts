import type { ProductId } from "@/entities/product";
import { AppError } from "@/shared/lib";

/** A paid order. The session id is the natural key: one payment, one order. */
export interface Order {
  readonly sessionId: string;
  readonly productId: ProductId;
  readonly quantity: number;
  /** Integer cents. */
  readonly amountTotal: number;
  readonly currency: string;
}

export class OrderStoreError extends AppError {
  readonly kind = "order-store";
}

/** Port: where paid orders are kept. Adapters live in `api/`. */
export interface OrderStore {
  /**
   * Keeps the order unless one already exists for its session. Safe to call
   * any number of times with the same order: that is what makes webhook
   * retries and the success page harmless together.
   */
  recordPaid(order: Order): Promise<"created" | "duplicate">;

  findBySession(sessionId: string): Promise<Order | null>;
}
