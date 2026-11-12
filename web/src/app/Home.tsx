"use client";
import Link from "next/link";
import JobCard from "@/components/JobCard";
import RouteMap, { type Route } from "@/components/RouteMap";
import { useSearch } from "@/components/useSearch";
import { colorOf, type PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, today, useApps, useCal, useContacts, useProfile } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Job, Season } from "@/lib/types";
import Logo from "@/components/Logo";
import { ReachBadge, ago } from "@/components/JobCard";

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };
const mon = (d: string) => new Date(`${d.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long" });
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function Home({ seasons, info, adjacent, open, stats, logos, sample }: {
  seasons: Season[]; info: PathInfo; adjacent: Record<string, string[]>; open: Record<string, number>; stats: Stats;
  logos: { name: string; domain: string }[]; sample: Job[];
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
      <div className="-mx-4 -mt-5 space-y-16 pb-8 sm:-mx-6 lg:-mx-8 lg:-mt-7">
        <section className="relative overflow-hidden px-4 pb-14 pt-12 sm:px-8 lg:pt-16">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_85%_10%,color-mix(in_srgb,var(--accent)_22%,transparent),transparent_70%),radial-gradient(45%_60%_at_5%_90%,color-mix(in_srgb,#0f9d8a_16%,transparent),transparent_70%)]" />
          <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[13px] font-semibold text-muted">
                <span className="h-2 w-2 animate-pulse rounded-full bg-good" />{stats.studentRoles.toLocaleString()} student roles open today
              </span>
              <h1 className="max-w-xl text-[clamp(2.3rem,1.5rem+3vw,3.8rem)] font-bold leading-[1.02] tracking-[-0.025em]">Land the internship or new grad role you actually want.</h1>
              <p className="max-w-lg text-[17.5px] leading-relaxed text-muted">
                Any major, any field: engineering, business, nursing, design, research and more. Pick your major and paths once. We pull every internship, new grad, and early-career role from {stats.companies.toLocaleString()} company job boards three times a day, show you how gettable each one really is, and plan your deadlines and networking for you.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/onboarding" className="btn btn-primary !rounded-xl !px-7 !py-3.5 !text-[15.5px] shadow-[0_10px_30px_-12px_var(--accent)]">Get my matches, free</Link>
                <Link href="/search" className="btn !rounded-xl !px-6 !py-3.5 !text-[15.5px]">Browse roles</Link>
              </div>
              <p className="text-sm text-faint">No AI-written resumes. No selling your data. Every role links to the real posting.</p>
            </div>
            <div className="relative min-w-0">
              <div className="space-y-3">
                {sample.map((j, i) => (
                  <Link key={j.id} href={`/jobs/${j.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-[0_18px_40px_-24px_rgba(20,33,61,.35)] transition-transform hover:-translate-y-0.5"
                    style={{ marginLeft: `${[0, 24, 10][i] ?? 0}px`, marginRight: `${[24, 0, 14][i] ?? 0}px` }}>
                    <Logo name={j.company} domain={j.domain} size={46} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-muted">{j.company}</div>
                      <div className="display truncate text-[15.5px] font-semibold">{j.title}</div>
                      <div className="mt-1.5"><ReachBadge reach={j.reach} /></div>
                    </div>
                    <span className="shrink-0 text-right text-[12px] text-muted">{j.location.split(/[;,]/)[0].slice(0, 22)}<br /><span className="text-faint">{ago(j.firstSeen)}</span></span>
                  </Link>
                ))}
              </div>
              <p className="mt-4 text-center text-[13px] text-faint">Real roles, open right now. Click one.</p>
            </div>
          </div>
        </section>

        <section className="overflow-hidden border-y border-line bg-card py-6" aria-label="Some of the companies we track">
          <p className="mb-4 text-center text-[13px] font-semibold text-muted">Roles straight from the job boards of companies like</p>
          <div className="flex w-max animate-[marquee_45s_linear_infinite] gap-10 motion-reduce:animate-none">
            {[...logos, ...logos].map((l, i) => (
              <span key={i} className="flex items-center gap-2.5 text-[15px] font-semibold text-muted"><Logo name={l.name} domain={l.domain} size={30} />{l.name}</span>
            ))}
          </div>
        </section>

        <section className="mx-auto grid max-w-[1180px] gap-6 px-4 sm:grid-cols-3 sm:px-8">
          {[
            ["Straight from the source", "Every role links to the company's own posting, checked three times a day. Closed roles disappear. Roles that keep getting reposted get flagged.", "M4 12l5 5L20 6"],
            ["Honest about the bar", "Each role says how gettable it is, from built for students to a reach, with the exact line on experience from the posting. No guessing.", "M12 3v18M3 12h18"],
            ["Plans ahead for you", "Deadlines, apply-by days, follow-ups, and when to start networking for each path, timed to your graduating class.", "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4"],
          ].map(([t, d, icon]) => (
            <div key={t} className="rounded-2xl border border-line bg-card p-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg></span>
              <h2 className="mt-4 text-[18px]">{t}</h2>
              <p className="mt-1.5 text-[14.5px] text-muted">{d}</p>
            </div>
          ))}
        </section>

        <section className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-accent px-8 py-10 text-white sm:px-12">
            <div aria-hidden className="absolute -right-10 -top-16 h-64 w-64 rounded-full bg-white/10" />
            <div aria-hidden className="absolute -bottom-20 right-32 h-48 w-48 rounded-full bg-white/10" />
            <h2 className="relative max-w-lg !text-[28px] font-bold">Two minutes of setup. A whole recruiting season, planned.</h2>
            <p className="relative mt-2 max-w-lg text-white/85">Pick your paths, cities, and class year. Your feed, timing, and calendar build themselves.</p>
            <Link href="/onboarding" className="relative mt-5 inline-flex rounded-xl bg-white px-6 py-3 font-semibold text-[#2f5bea]">Set up my search</Link>
          </div>
        </section>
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
