import { VenueEditor } from "../../../../../features/venues/components/venue-editor";

export default async function EditVenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VenueEditor listingId={id} />;
}
