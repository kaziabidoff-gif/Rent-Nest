import { LongTermForm } from "../../../../../features/host/components/long-term-form";

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LongTermForm listingId={id} />;
}
