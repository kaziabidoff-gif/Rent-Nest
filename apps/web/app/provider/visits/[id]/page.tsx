import { VisitsList } from "../../../../features/visits/components/visits-list";
export default async function ProviderVisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="browse">
      <VisitsList provider visitId={id} />
    </main>
  );
}
