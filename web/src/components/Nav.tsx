"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@/lib/auth";

const LINKS = [
  { href: "/", label: "Home", icon: "M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" },
  { href: "/feed", label: "Feed", icon: "M4 6.5h16M4 12h16M4 17.5h10" },
  { href: "/search", label: "Search", icon: "M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2" },
  { href: "/tracker", label: "Tracker", icon: "M4.5 4.5h4v15h-4zM10 4.5h4v10h-4zM15.5 4.5h4v6h-4z" },
  { href: "/network", label: "Network", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6" },
  { href: "/calendar", label: "Calendar", icon: "M4 5.5h16v14.5H4zM4 10h16M8.5 3v4M15.5 3v4" },
];

// The mark: three path lines meeting at a transfer stop
export function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M6 22h8l6-12h6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10h8" stroke="#ffffff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
      <circle cx="17" cy="16" r="3.2" fill="var(--accent)" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export default function Nav() {
  const p = usePathname();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  const { user, ready, enabled } = useUser();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-2.5">
          <Link href="/" className="display flex items-center gap-2.5 text-[17px] font-bold tracking-tight">
            <Mark />
            Career Engine
          </Link>
          <nav className="hidden gap-0.5 sm:flex" aria-label="Main">
            {LINKS.slice(1).map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-[14.5px] font-semibold ${on(l.href) ? "bg-card text-ink shadow-[0_0_0_1px_var(--line)]" : "text-muted hover:text-ink"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm font-semibold">
            <Link href="/onboarding" className="text-muted hover:text-ink">Your setup</Link>
            {enabled && ready && (user
              ? <Link href="/account" className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-accent" title={user.email ?? "Account"}>{(user.email ?? "?")[0].toUpperCase()}</Link>
              : <Link href="/account" className="btn !py-1.5">Sign in</Link>)}
          </div>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-semibold ${on(l.href) ? "text-accent" : "text-muted"}`}>
            <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={l.icon} /></svg>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
