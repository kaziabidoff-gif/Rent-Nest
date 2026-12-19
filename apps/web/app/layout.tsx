import { ClerkProvider } from "@clerk/nextjs";
import Link from "next/link";
import { AuthStatus } from "./components/auth-status";
import "./globals.css";
import "./auth.css";
import "./booking.css";
import "./review.css";
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body><ClerkProvider><header className="site-header"><Link className="brand" href="/">rent<span>&</span>nest</Link><nav><Link href="/listings">Explore homes</Link><Link href="/matching">Commute match</Link><AuthStatus /></nav></header>{children}<footer><span>© 2026 Rent & Nest</span><span>Find a place that feels like home.</span></footer></ClerkProvider></body></html>; }
