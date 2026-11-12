"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Home", icon: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" },
  { href: "/feed", label: "Feed", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/search", label: "Search", icon: "M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3" },
  { href: "/tracker", label: "Tracker", icon: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" },
  { href: "/network", label: "Network", icon: "M16 11a4 4 0 10-8 0M3 21a7 7 0 0118 0M19 8a3 3 0 110 0" },
  { href: "/calendar", label: "Calendar", icon: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" },
];

export default function Nav() {
  const p = usePathname();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 15l4-4 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            Career Engine
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {LINKS.slice(1).map((l) => (
              <Link key={l.href} href={l.href} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${on(l.href) ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          <Link href="/onboarding" className="ml-auto text-sm text-muted hover:text-ink">Settings</Link>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-line bg-card sm:hidden">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${on(l.href) ? "text-accent" : "text-muted"}`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={l.icon} /></svg>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
