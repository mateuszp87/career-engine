import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Sync from "@/components/Sync";

export const metadata: Metadata = {
  title: "Career Engine",
  description: "Internships, new grad, and entry-level roles matched to the career paths you care about, with a calendar that tells you when to apply and network.",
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
