-- Not applied yet: apply through the Supabase MCP server or the SQL editor, then
-- keep this file's version in the header like the other migrations.

-- One row per paid Checkout Session. The session id is the primary key, which is
-- what makes recording idempotent: a second attempt for the same payment (a
-- webhook retry, or the success page racing the webhook) hits a unique violation
-- and is reported as a duplicate instead of creating a second order.
create table public.orders (
  stripe_session_id text primary key,
  product_id integer not null check (product_id > 0),
  quantity integer not null check (quantity between 1 and 10),
  -- Integer cents, in `currency`.
  amount_total integer not null check (amount_total >= 0),
  currency text not null,
  created_at timestamptz not null default now()
);

-- Only the server (secret key, which bypasses RLS) reads or writes orders.
alter table public.orders enable row level security;
revoke all on table public.orders from anon, authenticated;
grant select, insert on table public.orders to service_role;
