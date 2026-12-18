import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import { AppUserProvider } from "../components/shell/use-app-user";
import { SiteChrome } from "../components/shell/site-chrome";
import { getDictionary } from "../lib/i18n";
import { I18nProvider } from "../lib/i18n/provider";
import { getLang } from "../lib/i18n/server";
import { FavouritesProvider } from "./components/favourites/favourites-provider";
import "./globals.css";
import "./auth.css";
import "./booking.css";
import "./review.css";
import "./shell.css";
import "./theme.css";
import "./components/favourites/favourites.css";

const latin = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-latin", display: "swap" });
const bangla = Hind_Siliguri({ subsets: ["bengali", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-bn", display: "swap" });

// Runs before first paint so the page never flashes the wrong theme: cookie choice first, then the system setting.
const THEME_SCRIPT = `try{var m=document.cookie.match(/(?:^|; )rn_theme=(light|dark)/);var t=m?m[1]:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export const metadata: Metadata = { title: { default: "Rent & Nest", template: "%s" }, description: "Find a place. Live an experience." };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} className={`${latin.variable} ${bangla.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body>
        <ClerkProvider publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY}>
          <I18nProvider lang={lang} dict={getDictionary(lang)}>
            <AppUserProvider>
              <FavouritesProvider>
                <SiteChrome>{children}</SiteChrome>
              </FavouritesProvider>
            </AppUserProvider>
          </I18nProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
