"use client";
// "What just opened": companies in the student's fields whose student roles started posting this season (a fact
// from our own data), companies they follow that usually open soon, and how many new roles went up at big firms
// this week. Plus one place to choose how they hear about it (phone, email).
import Link from "next/link";
import { useSearch } from "./useSearch";
import { useProfile } from "@/lib/store";
import { useUser } from "@/lib/auth";

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function OpeningsNow() {
  const [profile] = useProfile();
  const { user } = useUser();
  const big = useSearch(
    { profile, mode: "search", bigFirms: true, days: 7, filters: { levels: profile?.levels ?? [], reach: ["student", "open", "stretch"], hideNoSponsor: !!profile?.needsSponsorship, usOnly: profile?.usOnly ?? true } },
    !!profile,
  );
  if (!profile) return null;
  const heads = (big.res?.heads ?? []).filter((h) => h.kind !== "path"); // field-wide dates already live in the recruiting year above
  const opened = heads.filter((h) => h.kind === "opened"), soon = heads.filter((h) => h.kind === "soon");
  const fresh = big.res?.total ?? 0;
  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="!text-[19px]">Just opened</h2>
        {fresh > 0 && <Link href="/jobs?tab=big" className="text-[14px] font-semibold text-accent">{fresh.toLocaleString()} new roles at big firms this week</Link>}
      </div>
      {big.loading && !big.res && <div className="mt-3 h-16 animate-pulse rounded-xl bg-sunk" />}
      {big.res && (
        opened.length || soon.length ? (
          <ul className="mt-2 divide-y divide-line">
            {[...opened.slice(0, 6), ...soon.slice(0, 3)].map((h, i) => (
              <li key={i} className="flex items-start gap-3 py-2 text-[14.5px]">
                <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${h.kind === "opened" ? "bg-good/15 text-good" : "bg-sunk text-muted"}`}>{h.kind === "opened" ? "Opened" : "Expected"}</span>
                <span className="min-w-0 flex-1">
                  {h.slug ? <Link href={`/companies/${h.slug}`} className="font-semibold hover:text-accent">{h.company}</Link> : <b>{h.company}</b>}
                  {" "}{h.level === "intern" ? "internships" : "new grad roles"}
                  <span className="text-muted"> · {h.kind === "opened" ? `started posting ${day(h.date)}` : `as early as ${day(h.date)} in past years`}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[14.5px] text-muted">No big-name firms in your fields started a new season in the last 3 weeks. Follow companies in <Link href="/onboarding" className="link">your preferences</Link> and we&apos;ll watch them for you.</p>
        )
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-sunk/60 px-3 py-2.5 text-[13.5px]">
        <span className="font-semibold">Also in your email:</span>
        <Link href={user ? "/account#email" : "/account"} className="text-accent">{user ? "Email settings" : "Sign in for the email"}</Link>
        <span className="text-muted">New roles that fit you and what opens next, once a week or daily. You pick.</span>
      </div>
    </section>
  );
}
