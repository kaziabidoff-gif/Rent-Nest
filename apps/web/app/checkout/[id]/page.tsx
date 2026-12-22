import { CheckoutResult } from "../../../features/payments/components/checkout-result";

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="browse"><CheckoutResult id={id} /></main>;
}
