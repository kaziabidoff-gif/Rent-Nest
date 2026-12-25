import { VisitsList } from "../../../features/visits/components/visits-list";
export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="browse">
      <VisitsList visitId={id} />
    </main>
  );
}
