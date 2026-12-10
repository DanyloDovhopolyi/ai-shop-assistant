"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";

import type { ProductId } from "@/entities/product";
import { fetchJson } from "@/shared/api";
import { Button } from "@/shared/ui/button";

import { CheckoutResponseSchema } from "../model/checkout";

export interface BuyButtonProps {
  readonly productId: ProductId;
  readonly productTitle: string;
  /** Where to send the buyer once Stripe has a checkout for them. */
  readonly onRedirect?: (url: string) => void;
}

/** Asks the server for a Stripe Checkout for one unit, then sends the buyer there. */
export function BuyButton({
  productId,
  productTitle,
  onRedirect = (url) => {
    window.location.assign(url);
  },
}: BuyButtonProps) {
  const checkout = useMutation({
    mutationFn: () =>
      fetchJson("/api/checkout", CheckoutResponseSchema, {
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, quantity: 1 }),
        },
      }),
    onSuccess: ({ url }) => {
      onRedirect(url);
    },
  });

  // Stays disabled after success too: the page is about to be replaced by Stripe's.
  const busy = checkout.isPending || checkout.isSuccess;

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        aria-label={`Buy ${productTitle}`}
        onClick={() => {
          checkout.mutate();
        }}
      >
        {busy && <Loader2Icon aria-hidden className="animate-spin" />}
        {busy ? "Opening checkout…" : "Buy"}
      </Button>
      {checkout.isError && (
        <p role="alert" className="text-xs text-destructive">
          Payment is unavailable right now. Try again in a moment.
        </p>
      )}
    </div>
  );
}
