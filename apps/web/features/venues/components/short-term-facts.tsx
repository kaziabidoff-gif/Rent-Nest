import type { ShortTermDetails } from "../../listings/listings.types";
import { durationRange, formatMinutes } from "../../listings/listing-format";

export function ShortTermFacts({ details }: { details: ShortTermDetails }) {
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <h2>Good to know</h2>
      <dl className="fact-grid">
        <div>
          <dt>Capacity</dt>
          <dd>
            Up to {details.capacity} {details.capacity === 1 ? "person" : "people"}
          </dd>
        </div>
        {details.pricingUnit === "SESSION" && details.sessionDurationMinutes ? (
          <div>
            <dt>Session length</dt>
            <dd>{formatMinutes(details.sessionDurationMinutes)}</dd>
          </div>
        ) : (
          <div>
            <dt>Booking length</dt>
            <dd>
              {durationRange(
                details.durationUnit,
                details.minimumDuration,
                details.maximumDuration,
              )}
            </dd>
          </div>
        )}
        {details.checkInTime && (
          <div>
            <dt>Check-in / start</dt>
            <dd>{details.checkInTime}</dd>
          </div>
        )}
        {details.checkOutTime && (
          <div>
            <dt>Check-out / end</dt>
            <dd>{details.checkOutTime}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/** House rules and the cancellation policy; each panel appears only when the host filled it in. */
export function ShortTermRules({ details }: { details: ShortTermDetails }) {
  return (
    <>
      {details.rules.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h2>House rules</h2>
          <ul className="rule-list">
            {details.rules.map((rule, index) => (
              <li key={index}>{rule}</li>
            ))}
          </ul>
        </div>
      )}
      {details.cancellationPolicy && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h2>Cancellation policy</h2>
          <p className="preserve-lines">{details.cancellationPolicy}</p>
        </div>
      )}
    </>
  );
}
