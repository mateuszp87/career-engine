"use client";
import Link from "next/link";
import JobCard from "@/components/JobCard";
import RouteMap, { type Route } from "@/components/RouteMap";
import { useSearch } from "@/components/useSearch";
import { colorOf, type PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, today, useApps, useCal, useContacts, useProfile } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Season } from "@/lib/types";

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };
const mon = (d: string) => new Date(`${d.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long" });
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const SAMPLE = ["bizops", "corp_dev", "mgmt_consulting", "sales_dev", "ib"];

export default function Home({ seasons, info, adjacent, open, stats }: {
  seasons: Season[]; info: PathInfo; adjacent: Record<string, string[]>; open: Record<string, number>; stats: Stats;
}) {
  const [profile, , ready] = useProfile();
  const [apps] = useApps();
  const [cal] = useCal();
  const [contacts] = useContacts();
  const { res } = useSearch({ profile, mode: "feed", filters: { levels: profile?.levels ?? [] } }, ready && !!profile);
  const routes = (ids: string[]): Route[] =>
    ids.filter((id) => info[id]).map((id) => ({ id, open: open[id] ?? 0, transfers: (adjacent[id] ?? []).filter((a) => info[a]) }));

  if (!ready) return null;
  if (!profile)
    return (
      <div className="space-y-14 pb-6 pt-4 sm:pt-10">
        <section className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
          <div className="space-y-5">
            <h1 className="max-w-xl text-[clamp(2.1rem,1.4rem+2.6vw,3.3rem)] font-bold leading-[1.05]">Pick your lines. We&apos;ll tell you every stop.</h1>
            <p className="max-w-lg text-[17px] leading-relaxed text-muted">
              Internships, new grad, and early-career roles for the career paths you actually want, pulled straight from {stats.companies.toLocaleString()} companies&apos; job boards three times a day, with deadlines and networking windows on your calendar.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/onboarding" className="btn btn-primary !px-6 !py-3 !text-[15px]">Set up in two minutes</Link>
              <Link href="/search" className="btn !px-5 !py-3 !text-[15px]">Browse roles first</Link>
            </div>
            <p className="text-sm text-faint">Free. No AI-written resumes. Your data stays yours.</p>
          </div>
          <div className="panel p-5 sm:p-7">
            <RouteMap routes={routes(SAMPLE)} info={info} />
            <p className="mt-3 text-[13px] text-muted">Each line is a career path. The stops are paths right next to it, where people move all the time.</p>
          </div>
        </section>

        <section className="grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
          {[
            ["Straight from the source", "Every role links to the company's own posting, checked three times a day. Closed roles disappear. Roles that keep getting reposted are flagged."],
            ["Honest about the bar", "Each role says how gettable it really is, from built for students to a reach, with the exact sentence on experience from the posting."],
            ["A calendar that plans ahead", "Deadlines, apply-by days, follow-ups, and when to start networking for each path, timed to your graduating class."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="text-[17px]">{t}</h2>
              <p className="mt-1.5 text-[14.5px] text-muted">{d}</p>
            </div>
          ))}
        </section>

        <p className="text-sm text-muted">
          <span className="display tabular text-2xl font-bold text-ink">{stats.studentRoles.toLocaleString()}</span> student and early-career roles open right now, out of {stats.openRoles.toLocaleString()} we track. Updated {stats.asOf}.
        </p>
      </div>
    );

  const t = today();
  const timing = windows(seasons, profile.paths, profile.levels, profile.classYear)
    .filter((w) => w.status === "open now" || w.status === "network now" || (w.status === "upcoming" && w.networkFrom <= addDays(t, 60)));
  const upcoming = cal.filter((c) => c.date >= t && c.date <= addDays(t, 14)).sort((a, b) => a.date.localeCompare(b.date));
  const followUps = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= t);
  const top = (res?.groups?.[0]?.rows ?? []).slice(0, 4);
  const counts: [string, number, string][] = [
    ["Saved", apps.filter((a) => a.stage === "Saved").length, "/tracker"],
    ["In progress", apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length, "/tracker"],
    ["Due in two weeks", upcoming.length, "/calendar"],
    ["Follow-ups due", followUps.length, "/network"],
  ];

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <h1>Hey {profile.name || "there"}, here&apos;s your week</h1>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line">
            {counts.map(([l, n, h]) => (
              <Link key={l} href={h} className="bg-card p-4 hover:bg-sunk">
                <div className="display tabular text-[28px] font-bold leading-none">{n}</div>
                <div className="mt-1 text-sm text-muted">{l}</div>
              </Link>
            ))}
          </div>
          <p className="text-[13px] text-faint">Roles updated {stats.asOf}.</p>
        </div>
        <div className="panel p-5">
          <div className="mb-2 flex items-baseline justify-between"><h2>Your lines</h2><Link href="/onboarding" className="link text-sm">Change paths</Link></div>
          <RouteMap routes={routes(profile.paths)} info={info} compact />
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <h2>Recruiting timing</h2>
          {timing.length ? (
            <ul className="mt-3 space-y-3.5">
              {timing.slice(0, 6).map((w) => (
                <li key={w.path + w.level} className="flex gap-3">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(info[w.path]?.family) }} />
                  <div className="text-[14.5px]">
                    <b className="font-semibold">{info[w.path]?.name ?? w.path}</b>, {LEVEL_NAMES[w.level].toLowerCase()}
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${w.status === "open now" ? "bg-accent-soft text-accent" : "bg-sunk text-muted"}`}>{w.status === "open now" ? "Open now" : w.status === "network now" ? "Network now" : "Coming up"}</span>
                    <div className="text-muted">
                      {w.status === "open now" ? `Usually runs through ${mon(w.closes)}. Apply early, many roll.` :
                        w.status === "network now" ? `Usually opens in ${mon(w.opens)}. Reach out to people now.` :
                          `Start networking ${day(w.networkFrom)}. Usually opens in ${mon(w.opens)}.`}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Your paths hire year-round, or their season has passed for your class. Keep an eye on the feed.</p>}
        </div>

        <div className="panel p-5">
          <h2>Next two weeks</h2>
          {upcoming.length || followUps.length ? (
            <ul className="mt-3 divide-y divide-line">
              {followUps.map((c) => <li key={c.id} className="py-2 text-[14.5px]">Follow up with <b>{c.name}</b> at {c.company}</li>)}
              {upcoming.slice(0, 8).map((c) => (
                <li key={c.id} className="flex gap-4 py-2 text-[14.5px]">
                  <span className="tabular w-14 shrink-0 text-muted">{day(c.date)}</span>
                  {c.jobId ? <Link className="hover:text-accent" href={`/jobs/${c.jobId}`}>{c.title}</Link> : c.title}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Nothing due yet. Save a role and its deadline and apply-by day land here.</p>}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between"><h2 className="!text-xl">Top matches</h2><Link href="/feed" className="link text-sm">Open your feed</Link></div>
        <div className="grid gap-3 lg:grid-cols-2">{top.map((j) => <JobCard key={j.id} job={j} info={info} />)}</div>
        {res && !top.length && <p className="text-sm text-muted">No strong matches yet. Add a city or a path in <Link href="/onboarding" className="link">your setup</Link>.</p>}
      </section>
    </div>
  );
}
