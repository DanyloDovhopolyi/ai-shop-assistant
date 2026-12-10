import { ResultCard } from "../_components/result-card";

export default function CheckoutCancelledPage() {
  return (
    <ResultCard title="Checkout cancelled">
      <p>No payment was taken. Your product is still in the catalog.</p>
    </ResultCard>
  );
}
