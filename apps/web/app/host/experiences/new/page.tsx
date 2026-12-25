import Link from "next/link";
import { NewExperience } from "../../../../features/experiences/components/new-experience";

export default function NewExperiencePage() {
  return (
    <>
      <div className="provider-head">
        <div>
          <Link href="/host/experiences">← Back to your experiences</Link>
          <h1>Create an experience</h1>
          <p className="muted">
            Save a draft any time. You choose the weekly times after the first save.
          </p>
        </div>
      </div>
      <NewExperience />
    </>
  );
}
