import { InquiryDetail } from "@/features/inquiries/components/inquiry-detail";
export default async function ProviderInquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InquiryDetail id={id} provider />;
}
