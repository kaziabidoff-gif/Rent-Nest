"use client";
import dynamic from "next/dynamic";
const MapSearch = dynamic(() => import("./map-search"), {
  ssr: false,
  loading: () => <div className="panel">Loading map…</div>,
});
export default MapSearch;
