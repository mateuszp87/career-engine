"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useUser } from "@/lib/auth";
import { useApps, useProfile } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Home", icon: "M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" },
  { href: "/feed", label: "For you", icon: "M12 3.5l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z" },
  { href: "/search", label: "Search", icon: "M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2" },
  { href: "/companies", label: "Companies", icon: "M4 20.5V6l6-2.5v17M10 20.5V9l10 3.5v8M7 9v.01M7 12.5v.01M7 16v.01M14 14v.01M17 15v.01M2.5 20.5h19" },
  { href: "/tracker", label: "Tracker", icon: "M4.5 4.5h4v15h-4zM10 4.5h4v10h-4zM15.5 4.5h4v6h-4z" },
  { href: "/network", label: "Network", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6" },
  { href: "/calendar", label: "Calendar", icon: "M4 5.5h16v14.5H4zM4 10h16M8.5 3v4M15.5 3v4" },
];
// Phone tab bar: the five things you do daily. Companies and Network sit in the top bar.
const TABS = ["/", "/feed", "/search", "/tracker", "/calendar"];

export function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--pop)" />
      <path d="M6 22h8l6-12h6" stroke="var(--pop-ink)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10h8" stroke="var(--pop-ink)" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" />
      <circle cx="17" cy="16" r="3.2" fill="var(--pop)" stroke="var(--pop-ink)" strokeWidth="2" />
    </svg>
  );
}

const Icon = ({ d, className = "h-5 w-5" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

function Avatar({ email }: { email: string }) {
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-pop text-[13px] font-bold text-pop-ink">{(email || "?")[0].toUpperCase()}</span>;
}

export default function Nav() {
  const p = usePathname();
  const router = useRouter();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  const { user, ready, enabled } = useUser();
  const [profile] = useProfile();
  const [apps] = useApps();
  const [q, setQ] = useState("");
  const active = apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length;
  const account = enabled && ready && (user
    ? <Link href="/account" aria-label="Your account" title={user.email ?? "Account"}><Avatar email={user.email ?? ""} /></Link>
    : <Link href="/account" className="rounded-lg border border-current/30 px-3 py-1.5 text-sm font-semibold hover:bg-white/10">Sign in</Link>);

  return (
    <>
      <header className="sticky top-0 z-30 bg-brand text-brand-ink">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="mr-3 flex items-center gap-2 text-[17px] font-bold tracking-tight"><Mark /> GradRise</Link>

          {/* Desktop: one row of plain links, the current one underlined */}
          <nav className="hidden h-full items-stretch lg:flex" aria-label="Main">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
                className={`relative flex items-center gap-1.5 px-3 text-[14px] font-medium transition-colors ${on(l.href) ? "font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-pop" : "opacity-75 hover:opacity-100"}`}>
                {l.label}
                {l.href === "/tracker" && active > 0 && <span className="tabular rounded-full bg-pop px-1.5 text-[11px] font-bold text-pop-ink">{active}</span>}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {!p.startsWith("/search") && (
              <form className="relative hidden md:block" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }}>
                <Icon d={LINKS[2].icon} className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" />
                <input className="w-56 rounded-lg border border-current/20 bg-current/10 py-1.5 pl-8 pr-3 text-sm text-inherit placeholder:text-current placeholder:opacity-60 focus:outline-2 focus:outline-pop xl:w-64" aria-label="Search roles" placeholder="Search roles" value={q} onChange={(e) => setQ(e.target.value)} />
              </form>
            )}
            {/* Phone: the two links that aren't in the tab bar */}
            <Link href="/companies" aria-label="Companies" className={`grid h-9 w-9 place-items-center rounded-lg lg:hidden ${on("/companies") ? "" : "opacity-70"}`}><Icon d={LINKS[3].icon} /></Link>
            <Link href="/network" aria-label="Network" className={`grid h-9 w-9 place-items-center rounded-lg lg:hidden ${on("/network") ? "" : "opacity-70"}`}><Icon d={LINKS[5].icon} /></Link>
            {profile
              ? <Link href="/onboarding" className="hidden text-[13.5px] font-medium opacity-75 hover:opacity-100 sm:block" title={`${profile.paths.length} paths, ${profile.cities.length || "any"} ${profile.cities.length === 1 ? "city" : "cities"}`}>Profile</Link>
              : <Link href="/onboarding" className="rounded-lg bg-pop px-3.5 py-1.5 text-sm font-bold text-pop-ink hover:brightness-95">Get started</Link>}
            {account}
          </div>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {LINKS.filter((l) => TABS.includes(l.href)).map((l) => (
          <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
            className={`relative flex min-w-0 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${on(l.href) ? "text-accent" : "text-faint"}`}>
            <Icon d={l.icon} className="h-[22px] w-[22px]" />{l.label}
            {l.href === "/tracker" && active > 0 && <span className="absolute right-[calc(50%-18px)] top-1.5 h-2 w-2 rounded-full bg-accent" />}
          </Link>
        ))}
      </nav>
    </>
  );
}
