import { VisitsList } from "@/features/visits/components/visits-list";
export default async function ProviderVisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VisitsList provider visitId={id} />;
}
