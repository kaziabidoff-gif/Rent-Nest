import { BookingDetail } from "../../components/booking-detail";
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <main className="detail"><BookingDetail id={id} /></main>; }
