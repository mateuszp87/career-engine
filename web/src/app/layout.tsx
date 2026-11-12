import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Sync from "@/components/Sync";

export const metadata: Metadata = {
  metadataBase: new URL("https://gradrise.app"),
  title: { default: "GradRise: internships and new grad jobs for every major", template: "%s" },
  description: "Every internship, new grad, and entry-level role from 800+ company job boards, updated three times a day, for every major. See how gettable each role is and plan your deadlines.",
  openGraph: { siteName: "GradRise", type: "website", url: "https://gradrise.app" },
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#2f5bea", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <Sync />
        <div className="lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
          <Nav />
          <main className="mx-auto w-full min-w-0 max-w-[1240px] px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">{children}</main>
        </div>
      </body>
    </html>
  );
}
