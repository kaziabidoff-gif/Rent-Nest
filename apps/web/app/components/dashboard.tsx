"use client";

import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import { useEffect, useMemo, useState } from "react";
import { getListings, type Listing } from "../../lib/api";
import { CATEGORY_LABELS } from "../../lib/listing-format";
import { ListingPhoto } from "./listing-photo";
import "../dashboard/dashboard.css";

const categories = [
  { label: "Homes", icon: "⌂", query: "?type=LONG_TERM" },
  { label: "Stays", icon: "▣", query: "?type=SHORT_TERM" },
  { label: "Venues", icon: "◇", query: "" },
  { label: "Activities", icon: "✦", query: "" },
  { label: "Sports", icon: "○", query: "" },
  { label: "Games", icon: "♢", query: "" },
];

export function Dashboard() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [listings, setListings] = useState<Listing[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    getListings().then((items) => { setListings(items); setState("ready"); }).catch(() => setState("error"));
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    if (isLoaded && !isSignedIn) window.location.replace("/sign-in?redirect_url=/dashboard");
  }, [isLoaded, isSignedIn]);

  const featured = useMemo(() => listings.slice(0, 3), [listings]);
  const popular = useMemo(() => listings.slice(3, 9), [listings]);
  if (!isLoaded || !isSignedIn) return <main className="dashboard-loading">Checking your account…</main>;
  const firstName = user?.firstName ?? "there";

  return <main className="dashboard">
    <div className="dashboard-header"><div><div className="eyebrow">Explore Rent & Nest</div><h1>Find your next experience.</h1><p>Discover places to stay, spaces to play and things to do.</p></div><div className="dashboard-user"><span>Hi, {firstName}</span><Link href="/profile">Profile</Link></div></div>
    <form className="dashboard-search" action="/listings"><label><span>Location</span><input name="q" placeholder="Search a city or neighbourhood" /></label><label><span>Category</span><select name="type" defaultValue=""><option value="">All spaces</option><option value="LONG_TERM">Homes</option><option value="SHORT_TERM">Stays</option></select></label><button className="button" type="submit">Search</button></form>
    <section className="dashboard-section"><div className="section-head"><div><div className="eyebrow">Browse by interest</div><h2>What are you looking for?</h2></div></div><div className="category-grid">{categories.map((category) => <Link className="category-card" href={`/listings${category.query}`} key={category.label}><span className="category-icon" aria-hidden="true">{category.icon}</span><span>{category.label}</span></Link>)}</div></section>
    <DashboardListingSection eyebrow="Curated for you" title="Featured discovery" listings={featured} state={state} />
    <DashboardListingSection eyebrow="Explore more" title="Popular near you" listings={popular.length ? popular : featured} state={state} />
  </main>;
}

function DashboardListingSection({ eyebrow, title, listings, state }: { eyebrow: string; title: string; listings: Listing[]; state: "loading" | "ready" | "error" }) {
  return <section className="dashboard-section"><div className="section-head"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div><Link href="/listings">View all →</Link></div>{state === "loading" && <div className="panel"><p className="muted">Loading listings…</p></div>}{state === "error" && <div className="panel"><h3>Discovery is temporarily unavailable.</h3><p className="muted">Please try again in a moment.</p></div>}{state === "ready" && !listings.length && <div className="panel"><h3>New listings are arriving soon.</h3><p className="muted">Check back soon as providers publish their spaces.</p></div>}{state === "ready" && listings.length > 0 && <div className="listing-grid">{listings.map((listing) => <Link className="card" href={`/listings/${listing.id}`} key={listing.id}><ListingPhoto media={listing.media} title={listing.title} label={listing.shortTermDetails ? CATEGORY_LABELS[listing.shortTermDetails.category] : listing.propertyType.replaceAll("_", " ")} /><div className="card-body"><h3>{listing.title}</h3><p>{listing.area ? `${listing.area}, ` : ""}{listing.city}</p><p className="price">৳{listing.price} <span className="muted">· {listing.listingType.replace("_", " ").toLowerCase()}</span></p></div></Link>)}</div>}</section>;
}
