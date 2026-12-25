import Link from "next/link";
import { NewVenue } from "../../../../features/venues/components/new-venue";

export default function NewVenuePage() {
  return (
    <>
      <div className="provider-head">
        <div>
          <Link href="/host/venues">← Back to your venues</Link>
          <h1>List a venue or stay</h1>
          <p className="muted">
            Save a draft any time. When you submit for review, an admin checks the listing before it
            appears in search.
          </p>
        </div>
      </div>
      <NewVenue />
    </>
  );
}
