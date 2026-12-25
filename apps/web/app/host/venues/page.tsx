import { VenueList } from "../../../features/venues/components/venue-list";

export default async function ProviderVenuesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
  return <VenueList savedState={saved} />;
}
