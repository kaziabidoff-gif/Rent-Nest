import { ConfirmProvider } from "@/shared/ui/confirm/confirm-box";
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import { AppUserProvider } from "../features/shell/use-app-user";
import { MotionObserver } from "../shared/ui/motion/motion-observer";
import { BrandLoader } from "../shared/ui/brand/brand-loader";
import { PageLoader } from "../shared/ui/brand/page-loader";
import { AmbientBackground } from "../shared/ui/ambient-background";
import { SiteChrome } from "../features/shell/site-chrome";
import { getDictionary } from "../shared/i18n";
import { I18nProvider } from "../shared/i18n/provider";
import { getLang } from "../shared/i18n/server";
import { FavouritesProvider } from "../features/favourites/components/favourites-provider";
import { AiChatbotWidget } from "../features/chatbot/chatbot-widget";
import "./globals.css";
import "../features/auth/auth.css";
import "../features/bookings/bookings.css";
import "../features/availability/availability.css";
import "../features/reviews/reviews.css";
import "../features/agreements/agreements.css";
import "../features/shell/shell.css";
import "./theme.css";
import "./styles/index.css";
import "../features/favourites/components/favourites.css";

const latin = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});
const bangla = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bn",
  display: "swap",
});

// Runs before first paint so the page never flashes the wrong theme: cookie choice first, then the system setting.
const THEME_SCRIPT = `try{var m=document.cookie.match(/(?:^|; )rn_theme=(light|dark)/);var t=m?m[1]:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}try{document.documentElement.classList.add("js-motion","is-loading")}catch(e){}try{var c=navigator.hardwareConcurrency||8,m=navigator.deviceMemory||8;if(c<=4||m<=4)document.documentElement.classList.add("perf-lite")}catch(e){}`;

export const metadata: Metadata = {
  title: { default: "Rent & Nest", template: "%s" },
  description: "Find a place. Live an experience.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} className={`${latin.variable} ${bangla.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <BrandLoader />
        <PageLoader />
        <AmbientBackground />
        <MotionObserver />
        <ClerkProvider
          publishableKey={
            process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY
          }
        >
          <I18nProvider lang={lang} dict={getDictionary(lang)}>
            <AppUserProvider>
              <FavouritesProvider>
                <ConfirmProvider>
                  <SiteChrome>{children}</SiteChrome>
                </ConfirmProvider>
              </FavouritesProvider>
            </AppUserProvider>
            <AiChatbotWidget />
          </I18nProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
