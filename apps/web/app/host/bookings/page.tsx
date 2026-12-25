import { BookingsList } from "@/features/bookings/components/bookings-list";
import { HostCheckIn } from "@/features/experiences/components/host-check-in";

export default function HostBookingsPage() {
  return (
    <>
      <HostCheckIn />
      <BookingsList provider />
    </>
  );
}
