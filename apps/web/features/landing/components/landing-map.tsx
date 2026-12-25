"use client";

import dynamic from "next/dynamic";

const Inner = dynamic(() => import("./landing-map-inner"), {
  ssr: false,
  loading: () => <div className="landing-map-box" />,
});

/** Small read-only map for the signed-out landing page; the full map is a view of search. */
export function LandingMap() {
  return <Inner />;
}
