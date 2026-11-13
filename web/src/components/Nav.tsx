"use client";
import InstallApp from "./InstallApp";
import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M6 22h8l6-12h6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10h8" stroke="#ffffff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
      <circle cx="17" cy="16" r="3.2" fill="var(--accent)" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

export default function Nav() {
  const p = usePathname();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  const { user, ready, enabled } = useUser();
  const [profile] = useProfile();
  const [apps] = useApps();
  const active = apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length;

  return (
    <>
      {/* Desktop: Jobright / LinkedIn style left rail */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-card px-3 py-4 lg:flex">
        <Link href="/" className="display mb-6 flex items-center gap-2.5 px-2 text-[18px] font-bold tracking-tight"><Mark /> GradRise</Link>
        <nav className="space-y-0.5" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-semibold transition-colors ${on(l.href) ? "bg-accent-soft text-accent" : "text-muted hover:bg-sunk hover:text-ink"}`}>
              <Icon d={l.icon} />{l.label}
              {l.href === "/tracker" && active > 0 && <span className="ml-auto rounded-full bg-accent px-2 text-[11px] text-white">{active}</span>}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {profile && (
            <Link href="/onboarding" className="block rounded-xl border border-line p-3 hover:border-accent">
              <div className="text-[13.5px] font-semibold">{profile.name || "Your setup"}{profile.classYear && <span className="font-normal text-muted">, class of {profile.classYear}</span>}</div>
              <div className="mt-0.5 text-xs text-muted">{profile.paths.length} paths, {profile.cities.length || "any"} {profile.cities.length === 1 ? "city" : "cities"}. Edit setup</div>
            </Link>
          )}
          {!profile && <Link href="/onboarding" className="btn btn-primary w-full">Set up your search</Link>}
          <InstallApp />
          {enabled && ready && (user
            ? <Link href="/account" className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm text-muted hover:text-ink"><span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft font-bold text-accent">{(user.email ?? "?")[0].toUpperCase()}</span><span className="truncate">{user.email}</span></Link>
            : <Link href="/account" className="btn w-full">Sign in to sync</Link>)}
        </div>
      </aside>

      {/* Mobile: top bar + bottom tabs */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-card/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <Link href="/" className="display flex items-center gap-2 text-[17px] font-bold"><Mark className="h-7 w-7" /> GradRise</Link>
        <div className="ml-auto flex items-center gap-3 text-sm font-semibold">
          <Link href="/onboarding" className="text-muted">Setup</Link>
          {enabled && ready && (user
            ? <Link href="/account" className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft font-bold text-accent">{(user.email ?? "?")[0].toUpperCase()}</Link>
            : <Link href="/account" className="btn !py-1.5">Sign in</Link>)}
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-7 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined}
            className={`flex min-w-0 flex-col items-center gap-0.5 truncate py-2 text-[10px] font-semibold ${on(l.href) ? "text-accent" : "text-muted"}`}>
            <Icon d={l.icon} />{l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
