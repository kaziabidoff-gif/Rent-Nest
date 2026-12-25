import type { ExtraCharge } from "../../listings/listings.types";
import { chargeSuffix, formatMoney } from "../../listings/listing-format";

export function ExtraChargeList({ charges }: { charges: ExtraCharge[] }) {
  if (charges.length === 0) return null;
  return (
    <div className="extra-charges">
      <h3>Extra charges</h3>
      <ul>
        {charges.map((charge) => (
          <li key={charge.id}>
            <span>
              {charge.name}
              {charge.isMandatory ? (
                <em className="mandatory"> · required</em>
              ) : (
                <em className="muted"> · optional</em>
              )}
            </span>
            <strong>
              {formatMoney(charge.amount)} {chargeSuffix(charge.chargeType)}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
