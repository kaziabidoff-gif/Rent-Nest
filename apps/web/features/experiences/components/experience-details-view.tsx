import { formatMinutes } from "@/features/listings/listing-format";
import { type ExperienceDetails } from "@/features/listings/listings.types";
import "../experiences.css";

function TextList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3>{title}</h3>
      <ul className="rule-list">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** What the guest will do and what to know, shown on the public page and to the reviewing admin. */
export function ExperienceDetailsView({ details }: { details: ExperienceDetails }) {
  return (
    <div className="experience-details">
      <h2>What you will do</h2>
      <ol className="itinerary">
        {details.itinerary.map((step, index) => (
          <li key={index}>
            <strong>{step.title}</strong>{" "}
            <span className="muted">{formatMinutes(step.minutes)}</span>
            {step.text && <p>{step.text}</p>}
          </li>
        ))}
      </ol>
      <h2>Your host</h2>
      <p className="preserve-lines">{details.hostStory}</p>
      <p className="muted">Speaks {details.languages.join(", ")}</p>
      <h2>Good to know</h2>
      <dl className="fact-grid">
        <div>
          <dt>Length</dt>
          <dd>{formatMinutes(details.durationMinutes)}</dd>
        </div>
        <div>
          <dt>Group size</dt>
          <dd>
            Up to {details.maxGuests} {details.maxGuests === 1 ? "guest" : "guests"}
          </dd>
        </div>
        <div>
          <dt>Booking closes</dt>
          <dd>{formatMinutes(details.cutoffMinutes)} before</dd>
        </div>
      </dl>
      <div className="experience-lists">
        <TextList title="Included" items={details.included} />
        <TextList title="Not included" items={details.notIncluded} />
        <TextList title="What to bring" items={details.whatToBring} />
        <TextList title="Please note" items={details.restrictions} />
      </div>
      <h2>Where you will meet</h2>
      <p>
        {details.meetingPoint ??
          "The exact meeting point is shared after your booking is confirmed."}
      </p>
    </div>
  );
}
