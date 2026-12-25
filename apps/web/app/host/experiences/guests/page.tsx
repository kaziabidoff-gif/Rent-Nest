import Link from "next/link";
import { HostSessions } from "../../../../features/experiences/components/host-sessions";

export default function GuestsPage() {
  return (
    <>
      <div className="provider-head">
        <div>
          <Link href="/host/experiences">← Back to your experiences</Link>
          <h1>Who is coming</h1>
          <p className="muted">Your coming sessions and their guests. Times are Bangladesh time.</p>
        </div>
      </div>
      <HostSessions />
    </>
  );
}
