"use client";
import Link from "next/link";
import JobCard from "@/components/JobCard";
import { useSearch } from "@/components/useSearch";
import type { PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, today, useApps, useCal, useContacts, useProfile } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Job, Season } from "@/lib/types";
import Logo from "@/components/Logo";
import { ReachBadge, ago } from "@/components/JobCard";

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };
const mon = (d: string) => new Date(`${d.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long" });
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function Home({ seasons, info, open, stats, logos, sample }: {
  seasons: Season[]; info: PathInfo; adjacent?: Record<string, string[]>; open: Record<string, number>; stats: Stats;
  logos: { name: string; domain: string }[]; sample: Job[];
}) {
  const [profile, , ready] = useProfile();
  const [apps] = useApps();
  const [cal] = useCal();
  const [contacts] = useContacts();
  const { res } = useSearch({ profile, mode: "feed", filters: { levels: profile?.levels ?? [] } }, ready && !!profile);
  if (!ready) return null;
  if (!profile)
    return (
      <div className="space-y-14 pb-6">
        <section className="relative -mt-5 grid items-center gap-10 py-10 text-brand-ink before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:bg-brand after:absolute after:bottom-0 after:left-1/2 after:-z-10 after:h-1.5 after:w-screen after:-translate-x-1/2 after:bg-pop lg:-mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:py-16">
          <div>
            <h1 className="max-w-[16ch] !text-[clamp(2.1rem,1.4rem+2.6vw,3.25rem)] !leading-[1.05] !tracking-[-0.03em]">Internships and new grad jobs, straight from the source.</h1>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed opacity-85">
              {stats.studentRoles.toLocaleString()} internships and early-career roles pulled from {stats.companies.toLocaleString()} company job boards, checked three times a day. For every major. See how gettable each one is, and get your deadlines and networking planned for you.
            </p>
            <form action="/search" className="mt-6 flex max-w-xl gap-2">
              <input name="q" className="input !border-transparent !py-3 !text-[15px]" aria-label="Search roles" placeholder="Try: marketing internship chicago" />
              <button className="rounded-lg bg-pop px-6 text-[15px] font-bold text-pop-ink hover:brightness-95">Search</button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Link href="/onboarding" className="font-semibold underline underline-offset-4">Or set up your matches in two minutes</Link>
            </div>
            <p className="mt-6 text-[13px] opacity-70">Free. Every role links to the real posting. We don&apos;t write resumes with AI or sell your data.</p>
          </div>
          <div className="min-w-0 text-ink">
            <div className="panel overflow-hidden shadow-xl">
              <div className="flex items-baseline justify-between border-b border-line px-4 py-2.5 text-[13px]">
                <span className="font-semibold">Posted this week</span>
                <span className="text-muted"><b className="tabular font-semibold text-ink">{stats.studentRoles.toLocaleString()}</b> open now</span>
              </div>
              <ul className="divide-y divide-line">
                {sample.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-sunk">
                      <Logo name={j.company} domain={j.domain} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{j.title}</div>
                        <div className="text-[14px]">{j.company}</div>
                        <div className="text-[13.5px] text-muted">{j.location.split(/[;]/)[0].slice(0, 34) || "Location not listed"}</div>
                        <div className="mt-1.5 flex items-center gap-2"><ReachBadge reach={j.reach} /><span className="text-[12.5px] text-faint">{ago(j.firstSeen)}</span></div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/search" className="block border-t border-line px-4 py-2.5 text-center text-sm font-semibold text-accent hover:bg-sunk">See all {stats.studentRoles.toLocaleString()} roles</Link>
            </div>
          </div>
        </section>

        <section aria-label="Some of the companies we track">
          <p className="text-[13px] font-semibold text-muted">Straight from the job boards of</p>
          <div className="mt-3 flex flex-wrap gap-x-7 gap-y-3">
            {logos.slice(0, 14).map((l) => (
              <span key={l.name} className="flex items-center gap-2 text-[14.5px] font-medium text-muted"><Logo name={l.name} domain={l.domain} size={24} />{l.name}</span>
            ))}
            <span className="self-center text-[14.5px] text-faint">and {(stats.companies - 14).toLocaleString()} more</span>
          </div>
        </section>

        <section className="grid gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
          {[
            ["From the source, not a repost", "Each role comes from the company's own careers page. When it closes there, it leaves here. Roles that keep getting taken down and reposted are marked."],
            ["Honest about the bar", "Every role says how gettable it is, from built for students to a real reach, and shows the exact line from the posting about experience."],
            ["Your season, planned", "Save a role and its deadline, apply-by day, and follow-ups land on your calendar. You also see when each field starts hiring for your class year."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="!text-[17px]">{t}</h2>
              <p className="mt-1.5 max-w-[42ch] text-[14.5px] leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand p-6 text-brand-ink sm:p-8">
          <div>
            <h2 className="!text-[22px]">Tell us your school, major and class year once.</h2>
            <p className="mt-1 opacity-80">Your feed, timing, and calendar build themselves. GradRise even switches to your school&apos;s colors.</p>
          </div>
          <Link href="/onboarding" className="rounded-lg bg-pop px-6 py-2.5 text-[15px] font-bold text-pop-ink hover:brightness-95">Set up my search</Link>
        </section>
      </div>
    );

  const t = today();
  const timing = windows(seasons, profile.paths, profile.levels, profile.classYear)
    .filter((w) => w.status === "open now" || w.status === "network now" || (w.status === "upcoming" && w.networkFrom <= addDays(t, 60)));
  const upcoming = cal.filter((c) => c.date >= t && c.date <= addDays(t, 14)).sort((a, b) => a.date.localeCompare(b.date));
  const followUps = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= t);
  const top = (res?.groups?.[0]?.rows ?? []).slice(0, 6);
  const counts: [string, number, string][] = [
    ["Saved", apps.filter((a) => a.stage === "Saved").length, "/tracker"],
    ["In progress", apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length, "/tracker"],
    ["Due in two weeks", upcoming.length, "/calendar"],
    ["Follow-ups due", followUps.length, "/network"],
  ];

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl bg-brand text-brand-ink">
        <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-5 sm:px-6">
          <div>
            {(profile.school || profile.classYear) && <p className="text-[13px] font-semibold opacity-80">{[profile.school, profile.classYear && `Class of ${profile.classYear}`].filter(Boolean).join(", ")}</p>}
            <h1 className="mt-0.5">Hey {profile.name || "there"}, here&apos;s your week</h1>
          </div>
          <p className="text-[13px] opacity-75">Roles updated {day(stats.asOf)}</p>
        </div>
        <div className="mt-4 grid grid-cols-2 border-t border-current/15 sm:grid-cols-4">
          {counts.map(([l, n, h], i) => (
            <Link key={l} href={h} className={`border-current/15 px-5 py-3.5 hover:bg-current/10 sm:px-6 ${i % 2 ? "" : "border-r"} ${i < 2 ? "max-sm:border-b" : ""} sm:border-r sm:last:border-r-0`}>
              <div className="tabular text-[26px] font-semibold leading-none tracking-tight">{n}</div>
              <div className="mt-1.5 text-[13.5px] opacity-80">{l}</div>
            </Link>
          ))}
        </div>
        <div className="h-1.5 bg-pop" />
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-line px-4 py-3"><h2>Top matches</h2><Link href="/feed" className="link text-sm">See all</Link></div>
          <div className="divide-y divide-line">{top.map((j) => <JobCard key={j.id} job={j} />)}</div>
          {res && !top.length && <p className="p-4 text-sm text-muted">No strong matches yet. Add a city or a path in <Link href="/onboarding" className="link">your setup</Link>.</p>}
          {!res && <div className="space-y-px">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse bg-sunk" />)}</div>}
        </section>

        <aside className="space-y-5">
          <section className="panel p-4">
            <div className="flex items-baseline justify-between"><h2>Next two weeks</h2><Link href="/calendar" className="link text-sm">Calendar</Link></div>
            {upcoming.length || followUps.length ? (
              <ul className="mt-2 divide-y divide-line">
                {followUps.map((c) => <li key={c.id} className="py-2 text-[14px]">Follow up with <b className="font-semibold">{c.name}</b> at {c.company}</li>)}
                {upcoming.slice(0, 8).map((c) => (
                  <li key={c.id} className="flex gap-3 py-2 text-[14px]">
                    <span className="tabular w-12 shrink-0 text-muted">{day(c.date)}</span>
                    {c.jobId ? <Link className="hover:underline" href={`/jobs/${c.jobId}`}>{c.title}</Link> : c.title}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1.5 text-sm text-muted">Nothing due yet. Save a role and its deadline and apply-by day land here.</p>}
          </section>

          <section className="panel p-4">
            <h2>Recruiting timing</h2>
            {timing.length ? (
              <ul className="mt-2 divide-y divide-line">
                {timing.slice(0, 5).map((w) => (
                  <li key={w.path + w.level} className="py-2.5 text-[14px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span><b className="font-semibold">{info[w.path]?.name ?? w.path}</b> <span className="text-muted">{LEVEL_NAMES[w.level].toLowerCase()}</span></span>
                      <span className="chip shrink-0" style={w.status === "open now" ? { color: "var(--good)", background: "color-mix(in srgb, var(--good) 9%, var(--card))" } : undefined}>{w.status === "open now" ? "Open now" : w.status === "network now" ? "Network now" : "Coming up"}</span>
                    </div>
                    <div className="mt-0.5 text-[13px] text-muted">
                      {w.status === "open now" ? `Usually runs through ${mon(w.closes)}. Apply early, many roll.` :
                        w.status === "network now" ? `Usually opens in ${mon(w.opens)}. Reach out to people now.` :
                          `Start networking ${day(w.networkFrom)}. Usually opens in ${mon(w.opens)}.`}
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1.5 text-sm text-muted">Your paths hire year-round, or their season has passed for your class. Keep an eye on the feed.</p>}
          </section>

          <section className="panel p-4">
            <div className="flex items-baseline justify-between"><h2>Your paths</h2><Link href="/onboarding" className="link text-sm">Edit</Link></div>
            <ul className="mt-2 divide-y divide-line">
              {profile.paths.filter((id) => info[id]).slice(0, 8).map((id) => (
                <li key={id}>
                  <Link href={`/search?path=${id}`} className="flex items-baseline justify-between gap-3 py-2 text-[14px] hover:underline">
                    <span>{info[id].name}</span><span className="tabular shrink-0 text-muted">{(open[id] ?? 0).toLocaleString()} open</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
