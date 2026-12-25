import { EarningsPage } from "../../../features/earnings/earnings-page";

export default function HostEarningsPage() {
  return (
    <>
      <div className="provider-head">
        <div>
          <h1>Earnings</h1>
          <p className="muted">From paid bookings of your experiences.</p>
        </div>
      </div>
      <EarningsPage />
    </>
  );
}
