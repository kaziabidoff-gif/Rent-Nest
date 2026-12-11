import { VenueList } from "../../components/venues/venue-list";

export default async function ProviderVenuesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  return <VenueList savedState={saved} />;
}
