import { createClient } from "@supabase/supabase-js";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";

import type { Database } from "@/shared/api";

import { server } from "@test/msw/server";

import { describeOrderStoreContract, makeOrder } from "./order-store.contract";
import { createSupabaseOrderStore } from "./supabase-order-store";
import { OrderStoreError } from "../model/order-store";

const BASE = "https://project.supabase.test";
const ORDERS_URL = `${BASE}/rest/v1/orders`;

function store() {
  return createSupabaseOrderStore({
    db: createClient<Database>(BASE, "test-key", {
      auth: { persistSession: false },
    }),
  });
}

/** A small fake PostgREST over one table, enforcing the primary key like Postgres does. */
function useFakeOrdersTable() {
  const rows = new Map<string, Record<string, unknown>>();
  server.use(
    http.post(ORDERS_URL, async ({ request }) => {
      const row = (await request.json()) as Record<string, unknown>;
      const key = String(row.stripe_session_id);
      if (rows.has(key)) {
        return HttpResponse.json(
          {
            code: "23505",
            message: "duplicate key value violates unique constraint",
          },
          { status: 409 },
        );
      }
      rows.set(key, row);
      return new HttpResponse(null, { status: 201 });
    }),
    http.get(ORDERS_URL, ({ request }) => {
      const filter = new URL(request.url).searchParams.get("stripe_session_id");
      const row = rows.get(String(filter).replace(/^eq\./, ""));
      return HttpResponse.json(row ? [row] : []);
    }),
  );
}

describeOrderStoreContract("Supabase order store", () => {
  useFakeOrdersTable();
  return store();
});

describe("Supabase order store", () => {
  it("writes the order in the table's own column names", async () => {
    let body: unknown;
    server.use(
      http.post(ORDERS_URL, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 201 });
      }),
    );

    await store().recordPaid(makeOrder());

    expect(body).toEqual({
      stripe_session_id: "cs_test_a1",
      product_id: 7,
      quantity: 2,
      amount_total: 3998,
      currency: "usd",
    });
  });

  it("reports a database failure instead of pretending the order was saved", async () => {
    server.use(
      http.post(ORDERS_URL, () =>
        HttpResponse.json(
          { code: "42501", message: "permission denied for table orders" },
          { status: 403 },
        ),
      ),
    );

    await expect(store().recordPaid(makeOrder())).rejects.toBeInstanceOf(
      OrderStoreError,
    );
  });
});
