import { BookingDetail } from "../../../features/bookings/components/booking-detail";
export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="browse">
      <BookingDetail id={id} />
    </main>
  );
}
