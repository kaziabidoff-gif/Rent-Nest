import MapSearch from "../../features/map/explore/map-client";
export default function MapPage() {
  return (
    <main className="map-page">
      <div className="eyebrow">Explore by location</div>
      <h1>Find a place near what matters.</h1>
      <MapSearch />
    </main>
  );
}
