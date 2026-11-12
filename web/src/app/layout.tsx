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
      <body className="min-h-full flex flex-col">
        <Nav />
        <Sync />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-4 sm:pb-10">{children}</main>
      </body>
    </html>
  );
}
