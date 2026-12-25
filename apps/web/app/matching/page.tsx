import MatchingForm from "../../features/matching/components/matching-form";

export default function MatchingPage() {
  return (
    <main className="browse">
      <div className="eyebrow">Commute Smart Match</div>
      <h1>Find a home that fits your commute</h1>
      <p className="muted">
        Compare published long-term rentals by estimated travel time to work, school, or another
        destination.
      </p>
      <MatchingForm />
    </main>
  );
}
