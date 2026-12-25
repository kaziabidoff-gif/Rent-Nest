import type { LongTermDetails } from "../../listings/listings.types";
import { longTermFacts } from "../long-term-facts";

export function LongTermFactsPanel({ details }: { details: LongTermDetails }) {
  const facts = longTermFacts(details);
  if (!facts.length) return null;
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <h2>Home details</h2>
      <dl className="fact-grid">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
