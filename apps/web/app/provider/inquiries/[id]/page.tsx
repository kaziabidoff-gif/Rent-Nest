import { InquiryDetail } from "../../../../features/inquiries/components/inquiry-detail";
export default async function ProviderInquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="browse">
      <InquiryDetail id={id} provider />
    </main>
  );
}
