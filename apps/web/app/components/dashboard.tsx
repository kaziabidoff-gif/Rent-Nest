"use client";

import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import { useEffect, useMemo, useState } from "react";
import { getListings, type Listing } from "../../lib/api";
import { CATEGORIES } from "../../lib/categories";
import { ListingCard } from "./listing-card";
import { CATEGORY_LABELS } from "../../lib/listing-format";
import type { ShortTermCategory } from "../../lib/api";

const SHORT_TERM_CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[ShortTermCategory, string]>;
import "../dashboard/dashboard.css";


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
    <div className="dashboard-header"><div><div className="eyebrow">Explore Rent & Nest</div><h1>Find your next experience.</h1><p>Discover places to stay, spaces to play and things to do.</p></div><div className="dashboard-user"><span>Hi, {firstName}</span><Link href="/dashboard/listings">Manage Listings</Link><Link href="/profile">Profile</Link></div></div>
    <form className="dashboard-search" action="/listings" method="get" role="search" aria-label="Search listings"><label><span>Location</span><input name="q" placeholder="Search a city or neighbourhood" maxLength={100} /></label><label><span>Type</span><select name="type" defaultValue=""><option value="">All spaces</option><option value="LONG_TERM">Long-term homes</option><option value="SHORT_TERM">Short-term stays &amp; venues</option></select></label><label><span>Category</span><select name="category" defaultValue=""><option value="">Any category</option>{SHORT_TERM_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="button" type="submit">Search</button></form>
    <section className="dashboard-section"><div className="section-head"><div><div className="eyebrow">Browse by interest</div><h2>What are you looking for?</h2></div></div><div className="category-grid">{CATEGORIES.map((category) => category.query !== null
      ? <Link className="category-card" href={`/listings${category.query}`} key={category.label}><span className="category-icon" aria-hidden="true">{category.icon}</span><span>{category.label}</span></Link>
      : <div className="category-card disabled" aria-disabled="true" key={category.label}><span className="category-icon" aria-hidden="true">{category.icon}</span><span>{category.label}</span><span className="category-soon">Coming soon</span></div>)}</div></section>
    <DashboardListingSection eyebrow="Curated for you" title="Featured discovery" listings={featured} state={state} />
    <DashboardListingSection eyebrow="Explore more" title="Popular near you" listings={popular.length ? popular : featured} state={state} />
  </main>;
}

function DashboardListingSection({ eyebrow, title, listings, state }: { eyebrow: string; title: string; listings: Listing[]; state: "loading" | "ready" | "error" }) {
  return <section className="dashboard-section"><div className="section-head"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div><Link href="/listings">View all →</Link></div>{state === "loading" && <div className="panel"><p className="muted">Loading listings…</p></div>}{state === "error" && <div className="panel"><h3>Discovery is temporarily unavailable.</h3><p className="muted">Please try again in a moment.</p></div>}{state === "ready" && !listings.length && <div className="panel"><h3>New listings are arriving soon.</h3><p className="muted">Check back soon as providers publish their spaces.</p></div>}{state === "ready" && listings.length > 0 && <div className="listing-grid">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div>}</section>;
}
