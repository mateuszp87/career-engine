import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Sync from "@/components/Sync";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import ErrorReporter from "@/components/ErrorReporter";
import UsageTracker from "@/components/UsageTracker";
import ReturnTracker from "@/components/ReturnTracker";
import SchoolTheme from "@/components/SchoolTheme";
import ApplyPrompt from "@/components/ApplyPrompt";
import ConnectionCheck from "@/components/ConnectionCheck";
import SavePrompt from "@/components/SavePrompt";
import HideFromLink from "@/components/HideFromLink";
import InstallNudge from "@/components/InstallNudge";

// Applies saved school colors before the page paints, so there is no flash of the default colors
const THEME_BOOT = `try{var c=localStorage.getItem("ce.themecss");if(c){var s=document.createElement("style");s.id="school-theme";s.textContent=c;document.head.appendChild(s)}}catch(e){}`;

export const metadata: Metadata = {
  metadataBase: new URL("https://gradrise.app"),
  title: { default: "GradRise: internships and new grad jobs for every major", template: "%s" },
  description: "Every internship, new grad, and entry-level role from 5,000+ company career sites, updated twice a day, for every major. See how realistic each role is and plan your deadlines.",
  openGraph: { siteName: "GradRise", type: "website", url: "https://gradrise.app" },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "GradRise", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#101d4d", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body className="min-h-full">
        <Sync />
        <SchoolTheme />
        <ErrorReporter />
        <UsageTracker />
        <ReturnTracker />
        <Analytics />
        <Nav />
        <ConnectionCheck />
        <ApplyPrompt />
        <SavePrompt />
        <HideFromLink />
        <InstallNudge />
        <main className="min-w-0 lg:peer-data-[side]:pl-[256px]"><div className="mx-auto w-full min-w-0 max-w-[1240px] px-4 pb-24 pt-5 sm:px-6 lg:px-9 lg:pb-12 lg:pt-8">
          {children}
          <footer className="mt-16 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-5 text-[14px] text-muted">
            <span>GradRise</span>
            <Link href="/feedback" className="font-semibold text-ink hover:underline">Send feedback</Link>
            <Link href="/app" className="hover:text-ink">Get the app</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <a href="mailto:hello@gradrise.app" className="hover:text-ink">hello@gradrise.app</a>
          </footer>
        </div></main>
      </body>
    </html>
  );
}
