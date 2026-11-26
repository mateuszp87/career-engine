"use client";
import Link from "next/link";
import GetStarted from "@/components/GetStarted";
import JobCard from "@/components/JobCard";
import { useSearch } from "@/components/useSearch";
import type { PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, today, useApps, useCal, useContacts, useProfile } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Job, Season } from "@/lib/types";
import Logo from "@/components/Logo";
import PageHeader, { CardTitle, Stat, type IconName } from "@/components/PageHeader";
import { BookmarkIcon, ReachBadge, ago, useSave } from "@/components/JobCard";

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };
const mon = (d: string) => new Date(`${d.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long" });
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

type Field = { name: string; q: string; icon: string; open: number };
type Hiring = { slug: string; name: string; domain: string; industry: string; fresh: number; open: number };
const FIELD_ICON: Record<string, string> = {
  chart: "M4 17l5-5 4 4 7-8M15 8h5v5", code: "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14", megaphone: "M4 10v4l3 1v4h3v-3l8 3V5L4 10z",
  chat: "M4 5h16v11H9l-5 4z", bolt: "M13 3 5 13.5h6L10 21l8.5-11H12z", send: "M4 12l16-8-6 16-2.5-6.5z", bars: "M5 20V10M12 20V4M19 20v-7",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8", pen: "M4 20l4-1L19 8l-3-3L5 16z", flask: "M9 3h6M10 3v6l-5 10.5h14L14 9V3",
  calc: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01", plus: "M12 5v14M5 12h14",
};
const FIELD_HUE = ["#2450e0", "#0e7490", "#be123c", "#7c3aed", "#b45309", "#14784e", "#1c69ad", "#a21caf", "#c2410c", "#0f766e", "#475569", "#b91c1c"];

// Browse by field: colored tiles with how many roles are open in each
function Fields({ fields }: { fields: Field[] }) {
  return (
    <section>
      <div className="flex items-baseline justify-between"><h2 className="!text-[20px]">Browse by field</h2><Link href="/search" className="link text-sm">All roles</Link></div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {fields.map((f, i) => (
          <Link key={f.name} href={`/search?q=${encodeURIComponent(f.q)}`} className="card lift flex flex-col gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ color: FIELD_HUE[i % 12], background: `color-mix(in srgb, ${FIELD_HUE[i % 12]} 12%, var(--card))` }}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={FIELD_ICON[f.icon]} /></svg>
            </span>
            <span><span className="block font-semibold leading-snug">{f.name}</span><span className="tabular text-[14px] text-muted">{f.open.toLocaleString()} open roles</span></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Hiring this week: a row of companies you can scroll sideways
function HiringNow({ hiring }: { hiring: Hiring[] }) {
  if (!hiring.length) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between"><h2 className="!text-[20px]">Hiring this week</h2><Link href="/companies" className="link text-sm">All companies</Link></div>
      <div className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {hiring.map((h) => (
          <Link key={h.slug} href={`/companies/${h.slug}`} className="card lift flex w-[210px] shrink-0 snap-start flex-col gap-3 p-4">
            <Logo name={h.name} domain={h.domain} size={48} />
            <span className="min-w-0"><span className="block truncate font-semibold">{h.name}</span><span className="block truncate text-[14px] text-muted">{h.industry || "Hiring students"}</span></span>
            <span className="mt-auto flex items-center justify-between text-[14px]"><span className="chip font-semibold" style={{ color: "var(--good)", background: "color-mix(in srgb, var(--good) 10%, var(--card))" }}>{h.fresh} new</span><span className="tabular text-muted">{h.open} open</span></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// One role at a big name, with Save right on the card so a first visit can start a list
function BigRole({ job }: { job: Job }) {
  const { saved, save } = useSave(job);
  return (
    <li className="card lift relative flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <Logo name={job.company} domain={job.domain} size={44} />
        <button onClick={save} disabled={!!saved} aria-label={saved ? "Saved" : `Save ${job.title}`} className={`relative z-10 flex items-center gap-1 rounded-full px-2.5 py-1 text-[13.5px] font-semibold ${saved ? "text-accent" : "text-muted hover:bg-sunk hover:text-ink"}`}>
          <BookmarkIcon on={!!saved} />{saved ? "Saved" : "Save"}
        </button>
      </div>
      <Link href={`/jobs/${job.id}`} className="min-w-0 after:absolute after:inset-0">
        <span className="line-clamp-2 block font-semibold leading-snug">{job.title}</span>
        <span className="block text-[15px]">{job.company}</span>
        <span className="block truncate text-[14px] text-muted">{job.location.split(/[;]/)[0] || "Location not listed"}</span>
      </Link>
      <div className="mt-auto flex items-center gap-2"><ReachBadge reach={job.reach} /><span className="text-[13.5px] text-faint">{ago(job.posted || job.firstSeen)}</span></div>
    </li>
  );
}

function BigNames({ big }: { big: Job[] }) {
  if (big.length < 4) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between"><h2 className="!text-[20px]">Open now at big names</h2><Link href="/companies" className="link text-sm">All companies</Link></div>
      <p className="mt-1 text-[15px] text-muted">Student roles posted in the last few weeks. Save one to start your list.</p>
      <ul className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&>li]:w-[260px] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-auto">{big.map((j) => <BigRole key={j.id} job={j} />)}</ul>
    </section>
  );
}

export default function Home({ seasons, info, open, stats, logos, sample, big = [], fields, hiring }: {
  fields: Field[]; hiring: Hiring[]; big?: Job[];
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
        <section className="relative -mt-5 grid lg:-mt-8 items-center gap-10 py-10 text-brand-ink before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:bg-brand after:absolute after:bottom-0 after:left-1/2 after:-z-10 after:h-[3px] after:w-screen after:-translate-x-1/2 after:bg-pop lg:-mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:py-16">
          <div>
            <h1 className="max-w-[16ch] !text-[clamp(2.1rem,1.4rem+2.6vw,3.25rem)] !leading-[1.05] !tracking-[-0.03em]">Internships and new grad jobs, straight from the source.</h1>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed opacity-85">
              {stats.studentRoles.toLocaleString()} internships and early-career roles pulled from {stats.companies.toLocaleString()} company job boards, checked twice a day. Built for every major. See how realistic each role is for you, and keep deadlines and outreach on one calendar.
            </p>
            <form action="/search" className="mt-6 flex max-w-xl gap-2">
              <input name="q" className="input !border-transparent !py-3 !text-[16px]" aria-label="Search roles" placeholder="Try: marketing internship chicago" />
              <button className="rounded-lg bg-pop px-6 text-[16px] font-bold text-pop-ink hover:brightness-95">Search</button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Link href="/onboarding" className="font-semibold underline underline-offset-4">Create your profile for personalized matches</Link>
            </div>
            <p className="mt-6 text-[14px] opacity-70">Free to use. Every role links to the original posting. We never sell your data.</p>
          </div>
          <div className="min-w-0 text-ink">
            <div className="panel overflow-hidden shadow-xl">
              <div className="flex items-baseline justify-between border-b border-line px-4 py-2.5 text-[14px]">
                <span className="font-semibold">Open now</span>
                <span className="text-muted"><b className="tabular font-semibold text-ink">{stats.studentRoles.toLocaleString()}</b> open now</span>
              </div>
              <ul className="divide-y divide-line">
                {sample.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-sunk">
                      <Logo name={j.company} domain={j.domain} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[16px] font-semibold">{j.title}</div>
                        <div className="text-[15px]">{j.company}</div>
                        <div className="text-[14.5px] text-muted">{j.location.split(/[;]/)[0].slice(0, 34) || "Location not listed"}</div>
                        <div className="mt-1.5 flex items-center gap-2"><ReachBadge reach={j.reach} /><span className="text-[13.5px] text-faint">{ago(j.firstSeen)}</span></div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/search" className="block border-t border-line px-4 py-2.5 text-center text-sm font-semibold text-accent hover:bg-sunk">See all {stats.studentRoles.toLocaleString()} roles</Link>
            </div>
          </div>
        </section>

        <BigNames big={big} />
        <Fields fields={fields} />
        <HiringNow hiring={hiring} />

        <section aria-label="Some of the companies we track">
          <p className="text-[14px] font-semibold text-muted">Straight from the job boards of</p>
          <div className="mt-3 flex flex-wrap gap-x-7 gap-y-3">
            {logos.slice(0, 14).map((l) => (
              <span key={l.name} className="flex items-center gap-2 text-[15.5px] font-medium text-muted"><Logo name={l.name} domain={l.domain} size={24} />{l.name}</span>
            ))}
            <span className="self-center text-[15.5px] text-faint">and {(stats.companies - 14).toLocaleString()} more</span>
          </div>
        </section>

        <section className="grid gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
          {[
            ["Direct from employers", "Each role comes from the company's own careers page. When it closes there, it leaves here. Roles that keep getting taken down and reposted are marked."],
            ["Clear about the requirements", "Every role is rated for how realistic it is for a student, from built for students to a reach, with the exact line from the posting about experience."],
            ["Your recruiting season, organized", "Save a role and its deadline, apply-by day, and follow-ups land on your calendar. You also see when each field starts hiring for your class year."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="!text-[17px]">{t}</h2>
              <p className="mt-1.5 max-w-[42ch] text-[15.5px] leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand p-6 text-brand-ink sm:p-8">
          <div>
            <h2 className="!text-[22px]">Set up your profile in two minutes.</h2>
            <p className="mt-1 opacity-80">Add your school, major and class year. Your matches, timeline and calendar are built from there.</p>
          </div>
          <Link href="/onboarding" className="rounded-lg bg-pop px-6 py-2.5 text-[16px] font-bold text-pop-ink hover:brightness-95">Create my profile</Link>
        </section>
      </div>
    );

  const t = today();
  const timing = windows(seasons, profile.paths, profile.levels, profile.classYear)
    .filter((w) => w.status === "open now" || w.status === "network now" || (w.status === "upcoming" && w.networkFrom <= addDays(t, 60)));
  const upcoming = cal.filter((c) => !c.hidden && c.date >= t && c.date <= addDays(t, 14)).sort((a, b) => a.date.localeCompare(b.date));
  const followUps = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= t);
  const top = (res?.groups?.[0]?.rows ?? []).slice(0, 6);
  const counts: [string, number, string, IconName][] = [
    ["Saved", apps.filter((a) => a.stage === "Saved").length, "/tracker", "bookmark"],
    ["In progress", apps.filter((a) => !["Saved", "Closed"].includes(a.stage)).length, "/tracker", "send"],
    ["Due soon", upcoming.length, "/calendar", "clock"],
    ["Follow-ups", followUps.length, "/network", "chat"],
  ];

  return (
    <div>
      <PageHeader
        eyebrow={[profile.school, profile.classYear && `Class of ${profile.classYear}`].filter(Boolean).join(", ") || undefined}
        title={<>Welcome back{profile.name ? `, ${profile.name}` : ""}</>}
        sub="Your week at a glance: what to apply to, what is due, and who to follow up with."
        actions={<span className="text-[14.5px] text-muted">Roles updated {day(stats.asOf)}</span>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {counts.map(([l, n, h, ic]) => <Stat key={l} icon={ic} n={n} label={l} href={h} />)}
        </div>
      </PageHeader>

      <GetStarted />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="space-y-4">
          <CardTitle icon="star" right={<Link href="/feed" className="link text-sm">See all</Link>}>Top matches</CardTitle>
          {top.map((j) => <JobCard key={j.id} job={j} />)}
          {res && !top.length && <p className="p-4 text-sm text-muted">No strong matches yet. Add a city or a path in <Link href="/onboarding" className="link">your setup</Link>.</p>}
          {!res && <div className="space-y-px">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse bg-sunk" />)}</div>}
        </section>

        <aside className="space-y-5">
          <section className="panel p-4">
            <CardTitle icon="calendar" right={<Link href="/calendar" className="link text-sm">Calendar</Link>}>Next two weeks</CardTitle>
            {upcoming.length || followUps.length ? (
              <ul className="mt-2 divide-y divide-line">
                {followUps.map((c) => <li key={c.id} className="py-2 text-[15px]">Follow up with <b className="font-semibold">{c.name}</b> at {c.company}</li>)}
                {upcoming.slice(0, 8).map((c) => (
                  <li key={c.id} className="flex gap-3 py-2 text-[15px]">
                    <span className="tabular w-12 shrink-0 text-muted">{day(c.date)}</span>
                    {c.jobId ? <Link className="hover:underline" href={`/jobs/${c.jobId}`}>{c.title}</Link> : c.title}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1.5 text-sm text-muted">Nothing due yet. Save a role and its deadline and apply-by day land here.</p>}
          </section>

          <section className="panel p-4">
            <CardTitle icon="clock">Recruiting timing</CardTitle>
            {timing.length ? (
              <ul className="mt-2 divide-y divide-line">
                {timing.slice(0, 5).map((w) => (
                  <li key={w.path + w.level} className="py-2.5 text-[15px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span><b className="font-semibold">{info[w.path]?.name ?? w.path}</b> <span className="text-muted">{LEVEL_NAMES[w.level].toLowerCase()}</span></span>
                      <span className="chip shrink-0" style={w.status === "open now" ? { color: "var(--good)", background: "color-mix(in srgb, var(--good) 9%, var(--card))" } : undefined}>{w.status === "open now" ? "Open now" : w.status === "network now" ? "Network now" : "Coming up"}</span>
                    </div>
                    <div className="mt-0.5 text-[14px] text-muted">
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
            <CardTitle icon="pin" right={<Link href="/onboarding" className="link text-sm">Edit</Link>}>Your paths</CardTitle>
            <ul className="mt-2 divide-y divide-line">
              {profile.paths.filter((id) => info[id]).slice(0, 8).map((id) => (
                <li key={id}>
                  <Link href={`/search?path=${id}`} className="flex items-baseline justify-between gap-3 py-2 text-[15px] hover:underline">
                    <span>{info[id].name}</span><span className="tabular shrink-0 text-muted">{(open[id] ?? 0).toLocaleString()} open</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
      <div className="mt-8 space-y-8"><HiringNow hiring={hiring} /><Fields fields={fields} /></div>
    </div>
  );
}
