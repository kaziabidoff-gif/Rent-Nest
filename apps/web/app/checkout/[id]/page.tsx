import { CheckoutResult } from "../../../features/payments/components/checkout-result";
import { TestModeNote } from "../../../features/payments/components/test-mode-note";

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="browse">
      <TestModeNote />
      <CheckoutResult id={id} />
    </main>
  );
}
