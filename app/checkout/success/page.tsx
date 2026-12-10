import { connection } from "next/server";
import { Suspense } from "react";

import { confirmCheckout } from "@/features/checkout/server";
import { ConfigError } from "@/shared/config";
import { Skeleton } from "@/shared/ui/skeleton";

import { getCatalog } from "../../_lib/catalog";
import { getOrderStore, getPaymentGateway } from "../../_lib/payments";
import { ResultCard } from "../_components/result-card";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export default function CheckoutSuccessPage({
  searchParams,
}: PageProps<"/checkout/success">) {
  return (
    <Suspense
      fallback={<Skeleton className="mx-auto mt-16 h-48 w-full max-w-md" />}
    >
      <Confirmation searchParams={searchParams} />
    </Suspense>
  );
}

async function Confirmation({
  searchParams,
}: Pick<PageProps<"/checkout/success">, "searchParams">) {
  // Opt into request time before anything reads the clock: the Stripe SDK calls
  // `Date.now()`, which Cache Components forbids while prerendering. This also
  // guarantees the build never calls the Stripe API for this page.
  await connection();
  const { session_id } = await searchParams;
  const sessionId = typeof session_id === "string" ? session_id : undefined;
  if (sessionId === undefined) return <Unknown />;

  let confirmation;
  try {
    confirmation = await confirmCheckout(sessionId, {
      gateway: getPaymentGateway(),
      orders: getOrderStore(),
    });
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    return (
      <ResultCard title="Payments are not configured">
        <p>This demo has no Stripe test keys set up.</p>
      </ResultCard>
    );
  }

  switch (confirmation.status) {
    case "paid": {
      const { session } = confirmation;
      const product = (await getCatalog()).find(
        (item) => item.id === session.productId,
      );
      return (
        <ResultCard title="Thank you, payment received">
          <p>
            {String(session.quantity)} × {product?.title ?? "your product"}
          </p>
          <p className="tabular-nums">
            Total {usd.format(session.amountTotal / 100)}
          </p>
          <p className="text-xs">Order {session.id}</p>
          <p className="text-xs">Demo payment: no real money was charged.</p>
        </ResultCard>
      );
    }
    case "unpaid":
      return (
        <ResultCard title="Payment not completed">
          <p>Stripe has not received a payment for this checkout.</p>
        </ResultCard>
      );
    case "unknown":
      return <Unknown />;
  }
}

function Unknown() {
  return (
    <ResultCard title="Checkout not found">
      <p>We could not find this checkout. Start a new one from the catalog.</p>
    </ResultCard>
  );
}
