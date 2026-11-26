"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useUser } from "@/lib/auth";
import { addDays, today, useApps, useGoal, useProfile } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Home", icon: "M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" },
  { href: "/feed", label: "Jobs", icon: "M4 8.5h16v11H4zM9 8.5V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5M4 13.5h16" },
  { href: "/search", label: "Search", icon: "M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2" },
  { href: "/companies", label: "Companies", icon: "M4 20.5V6l6-2.5v17M10 20.5V9l10 3.5v8M7 9v.01M7 12.5v.01M7 16v.01M14 14v.01M17 15v.01M2.5 20.5h19" },
  { href: "/tracker", label: "Tracker", icon: "M4.5 4.5h4v15h-4zM10 4.5h4v10h-4zM15.5 4.5h4v6h-4z" },
  { href: "/resume", label: "Resume", icon: "M6.5 3.5h8l4 4v13h-12zM14.5 3.5v4h4M9.5 12h6M9.5 15.5h6" },
  { href: "/network", label: "Network", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6" },
  { href: "/calendar", label: "Calendar", icon: "M4 5.5h16v14.5H4zM4 10h16M8.5 3v4M15.5 3v4" },
];
const SLIDERS = "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5";
const CHAT = "M4 5h16v11H8l-4 4z";
const DOWNLOAD = "M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14";
const USER = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0";
// Phone tab bar: the five things you do daily. Companies and Network sit in the top bar.
const TABS = ["/", "/feed", "/search", "/tracker", "/calendar"];

// The mark: sharp steps going up, and the spark at the top
export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--pop)" />
      <path d="M0 8a8 8 0 0 1 8-8h14L0 15z" fill="#fff" fillOpacity=".18" />
      <path d="M5 24.6H12V18.2H18.4V11.8H22.6" stroke="var(--pop-ink)" strokeWidth="4.2" fill="none" />
      <path d="M25.2 2.4l1.15 3.45 3.45 1.15-3.45 1.15-1.15 3.45-1.15-3.45-3.45-1.15 3.45-1.15z" fill="var(--pop-ink)" />
    </svg>
  );
}

const Icon = ({ d, className = "h-[21px] w-[21px]" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

// Calendar days in the student's own time zone, not UTC
const daysAgo = (n: number) => addDays(today(), -n);

export default function Nav() {
  const p = usePathname();
  const router = useRouter();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h) || (h === "/feed" && p.startsWith("/jobs")));
  const { user, ready, enabled } = useUser();
  const [profile] = useProfile();
  const [apps] = useApps();
  const [goal] = useGoal();
  const [q, setQ] = useState("");
  const active = apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length;
  const saved = apps.filter((a) => a.stage === "Saved").length;
  // Signed-out front page keeps a simple top bar. Everything else gets the side menu.
  const landing = p === "/" && !profile;
  const weekAgo = daysAgo(7);
  const sent = apps.filter((a) => a.appliedOn && a.appliedOn >= weekAgo).length;
  const badge = (href: string) => (href === "/tracker" ? active : href === "/feed" ? saved : 0);
  const initial = (user?.email || profile?.school || "G")[0].toUpperCase();

  return (
    <>
      {/* Top bar: phones always, desktop only on the signed-out front page */}
      <header className={`sticky top-0 z-30 bg-brand text-brand-ink ${landing ? "" : "lg:hidden"}`}>
        <div className="mx-auto flex h-[60px] max-w-[1240px] items-center gap-2 px-4 sm:px-6">
          <Link href="/" aria-label="GradRise home" className="display mr-1 flex shrink-0 items-center gap-2 text-[19px] font-extrabold tracking-tight max-[380px]:text-[17px]"><Mark /> <span className="max-[350px]:hidden">GradRise</span></Link>
          <div className="ml-auto flex items-center gap-1.5 max-[380px]:gap-0.5 sm:gap-3">
            {landing ? (
              <>
                <Link href="/search" className="hidden px-2 text-[15.5px] font-semibold opacity-80 hover:opacity-100 sm:block">Browse roles</Link>
                <Link href="/companies" className="hidden px-2 text-[15.5px] font-semibold opacity-80 hover:opacity-100 sm:block">Companies</Link>
                <Link href="/app" className="hidden px-2 text-[15.5px] font-semibold opacity-80 hover:opacity-100 md:block">Get the app</Link>
                {enabled && ready && !user && <Link href="/account" className="rounded-xl border border-current/30 px-3.5 py-2 text-[15px] font-semibold hover:bg-white/10">Sign in</Link>}
                <Link href="/onboarding" className="rounded-xl bg-pop px-4 py-2 text-[15px] font-bold text-pop-ink hover:brightness-95">Get started</Link>
              </>
            ) : (
              <>
                <Link href="/companies" aria-label="Companies" className={`grid h-10 w-10 place-items-center rounded-xl max-[380px]:w-9 ${on("/companies") ? "bg-white/15" : "opacity-75"}`}><Icon d={LINKS[3].icon} /></Link>
                <Link href="/resume" aria-label="Resume grader" className={`grid h-10 w-10 place-items-center rounded-xl max-[380px]:w-9 ${on("/resume") ? "bg-white/15" : "opacity-75"}`}><Icon d={LINKS[5].icon} /></Link>
                <Link href="/network" aria-label="Network" className={`grid h-10 w-10 place-items-center rounded-xl max-[380px]:w-9 ${on("/network") ? "bg-white/15" : "opacity-75"}`}><Icon d={LINKS[6].icon} /></Link>
                <Link href="/onboarding" aria-label="Preferences" className={`grid h-10 w-10 place-items-center rounded-xl max-[380px]:w-9 ${on("/onboarding") ? "bg-white/15" : "opacity-75"}`}><Icon d={SLIDERS} /></Link>
                <Link href="/account" aria-label="Account" className="ml-1 grid h-9 w-9 place-items-center rounded-full bg-pop text-[15px] font-bold text-pop-ink">{initial}</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Desktop: the side menu */}
      {!landing && (
        <aside data-side className="peer fixed inset-y-0 left-0 z-30 hidden w-[256px] flex-col border-r border-current/10 bg-brand px-4 pb-4 pt-5 text-brand-ink lg:flex">
          <Link href="/" className="display flex items-center gap-3 px-2 text-[22px] font-extrabold tracking-tight"><Mark className="h-9 w-9" /> GradRise</Link>

          <form className="relative mt-6" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }}>
            <Icon d={LINKS[2].icon} className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 opacity-60" />
            <input className="w-full rounded-xl border border-current/15 bg-current/10 py-2.5 pl-10 pr-3 text-[15px] text-inherit placeholder:text-current placeholder:opacity-55 focus:outline-2 focus:outline-pop" aria-label="Search roles" placeholder="Search roles" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>

          <nav className="mt-5 flex flex-col gap-1" aria-label="Main">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className="navitem">
                <Icon d={l.icon} />
                <span className="flex-1">{l.label}</span>
                {badge(l.href) > 0 && <span className="tabular rounded-full bg-current/15 px-2 py-px text-[12.5px] font-bold">{badge(l.href)}</span>}
              </Link>
            ))}
          </nav>

          <div className="mt-auto space-y-3">
            {/* This week's applications against the goal the student set */}
            <Link href="/tracker" className="block rounded-2xl border border-current/12 bg-current/[.07] p-3.5 hover:bg-current/10">
              <div className="flex items-baseline justify-between text-[13.5px] font-semibold"><span className="opacity-75">This week</span><span className="tabular"><b className="text-[17px]">{sent}</b> of {goal} applied</span></div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-current/15"><div className="h-full rounded-full bg-pop" style={{ width: `${Math.min(100, Math.round((sent / Math.max(goal, 1)) * 100))}%` }} /></div>
            </Link>
            <div className="flex flex-col gap-1 border-t border-current/12 pt-3">
              <Link href="/feedback" aria-current={on("/feedback") ? "page" : undefined} className="navitem"><Icon d={CHAT} /><span>Send feedback</span></Link>
              <Link href="/app" aria-current={on("/app") ? "page" : undefined} className="navitem"><Icon d={DOWNLOAD} /><span>Get the app</span></Link>
              <Link href="/onboarding" aria-current={on("/onboarding") ? "page" : undefined} className="navitem"><Icon d={SLIDERS} /><span>Preferences</span></Link>
              <Link href="/account" aria-current={on("/account") ? "page" : undefined} className="navitem">
                {user ? <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-pop text-[13px] font-bold text-pop-ink">{initial}</span> : <Icon d={USER} />}
                <span className="min-w-0 truncate">{enabled && ready && user ? user.email : "Sign in"}</span>
              </Link>
            </div>
          </div>
        </aside>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {LINKS.filter((l) => TABS.includes(l.href)).map((l) => (
          <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
            className={`relative flex min-w-0 flex-col items-center gap-0.5 py-2.5 text-[12px] font-semibold ${on(l.href) ? "text-accent" : "text-faint"}`}>
            <Icon d={l.icon} className="h-6 w-6" />{l.label}
            {l.href === "/tracker" && active > 0 && <span className="absolute right-[calc(50%-18px)] top-2 h-2 w-2 rounded-full bg-accent" />}
          </Link>
        ))}
      </nav>
    </>
  );
}
