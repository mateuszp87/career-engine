"use client";
import Link from "next/link";
import GetStarted from "@/components/GetStarted";
import { useSearch } from "@/components/useSearch";
import type { PathInfo } from "@/lib/lines";
import { addDays, today, useApps, useCal, useContacts, usePrevSeen, useProfile, useTiming } from "@/lib/store";
import { myPlaybooks, timeline, type Playbook } from "@/lib/playbooks";
import { statusOf } from "@/components/SeasonMap";
import OpeningsNow from "@/components/OpeningsNow";
import { noteApply, useMarkApplied } from "@/components/ApplyPrompt";
import { RoleRow } from "@/components/RoleTile";
import type { Job, Season } from "@/lib/types";
import Logo from "@/components/Logo";
import PageHeader, { CardTitle, Stat, type IconName } from "@/components/PageHeader";
import { ReachBadge, ago } from "@/components/JobCard";
import RoleTile from "@/components/RoleTile";

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };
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
      <div className="flex items-baseline justify-between"><h2 className="!text-[20px]">Browse by field</h2><Link href="/jobs" className="link text-sm">All roles</Link></div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {fields.map((f, i) => (
          <Link key={f.name} href={`/jobs?q=${encodeURIComponent(f.q)}`} className="card lift flex flex-col gap-3 p-4">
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

function BigNames({ big }: { big: Job[] }) {
  if (big.length < 4) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between"><h2 className="!text-[20px]">Open now at big names</h2><Link href="/companies" className="link text-sm">All companies</Link></div>
      <p className="mt-1 text-[15px] text-muted">Student roles posted in the last few weeks. Save one to start your list.</p>
      <ul className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&>li]:w-[260px] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-auto">{big.map((j) => <RoleTile key={j.id} job={j} />)}</ul>
    </section>
  );
}

export default function Home({ info, open, stats, logos, sample, big = [], fields, hiring, books = [], checked = "" }: {
  fields: Field[]; hiring: Hiring[]; big?: Job[];
  seasons?: Season[]; info: PathInfo; adjacent?: Record<string, string[]>; open: Record<string, number>; stats: Stats;
  logos: { name: string; domain: string }[]; sample: Job[]; books?: Playbook[]; checked?: string;
}) {
  const [profile, , ready] = useProfile();
  if (!ready) return null;
  if (!profile)
    return (
      <div className="space-y-14 pb-6">
        <section className="relative -mt-5 grid grid-cols-1 lg:-mt-8 items-center gap-10 py-10 text-brand-ink before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:bg-brand after:absolute after:bottom-0 after:left-1/2 after:-z-10 after:h-[3px] after:w-screen after:-translate-x-1/2 after:bg-pop lg:-mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:py-16">
          <div>
            <h1 className="max-w-[16ch] !text-[clamp(2.1rem,1.4rem+2.6vw,3.25rem)] !leading-[1.05] !tracking-[-0.03em]">Internships and new grad jobs, straight from the source.</h1>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed opacity-85">
              {stats.studentRoles.toLocaleString()} internships and early-career roles pulled from {stats.companies.toLocaleString()} company job boards, checked twice a day. Built for every major. See how realistic each role is for you, and keep deadlines and outreach on one calendar.
            </p>
            <form action="/jobs" className="mt-6 flex max-w-xl gap-2">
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
              <Link href="/jobs" className="block border-t border-line px-4 py-2.5 text-center text-sm font-semibold text-accent hover:bg-sunk">See all {stats.studentRoles.toLocaleString()} roles</Link>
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

        <section className="grid grid-cols-1 gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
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

  return <Today profile={profile} info={info} open={open} stats={stats} hiring={hiring} fields={fields} books={books} checked={checked} />;
}

const KIND_COLOR: Record<string, string> = { deadline: "var(--bad)", apply: "var(--accent)", "follow-up": "var(--warn)", network: "var(--sky)", season: "#7b4fd6", custom: "var(--faint)", interview: "#0e9f6e" };
const when = (d: string, t: string) => (d < t ? "Overdue" : d === t ? "Today" : d === addDays(t, 1) ? "Tomorrow" : new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }));

// The signed-in home: what to do today, what's new for you, and where your recruiting year stands. Jobs, the
// Tracker and the Calendar each own their full view; this page only says what needs you now.
function Today({ profile, info, open, stats, hiring, fields, books, checked }: {
  profile: NonNullable<ReturnType<typeof useProfile>[0]>; info: PathInfo; open: Record<string, number>; stats: Stats;
  hiring: Hiring[]; fields: Field[]; books: Playbook[]; checked: string;
}) {
  const [apps] = useApps();
  const [cal, setCal] = useCal();
  const [contacts] = useContacts();
  const [prefs] = useTiming();
  const [since] = usePrevSeen();
  const markApplied = useMarkApplied();
  const { res } = useSearch({ profile, mode: "feed", filters: { levels: profile.levels } }, true);
  const t = today();

  // ---- what needs you: anything overdue and the coming week, plus follow-ups ----
  const appBy = new Map(apps.map((a) => [a.jobId, a]));
  const due = cal.filter((c) => !c.hidden && c.date <= addDays(t, 6) && c.date >= addDays(t, -14) && c.kind !== "season")
    .filter((c) => !(c.kind === "apply" && c.jobId && appBy.get(c.jobId)?.stage !== "Saved"))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "deadline" ? -1 : 1));
  const followUps = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= t);
  const saved = apps.filter((a) => a.stage === "Saved");
  const moving = apps.filter((a) => ["Applied", "Online assessment", "Interviewing"].includes(a.stage));
  const weekDue = due.filter((c) => c.date >= t).length;
  const done = (id: string) => setCal(cal.map((c) => (c.id === id ? { ...c, hidden: true } : c)));

  // ---- new for you: roles in your groups first seen since your last visit (or the last 3 days) ----
  const cut = since && since < t ? since : addDays(t, -3);
  const pool = (res?.groups ?? []).flatMap((g) => g.rows);
  // Your own paths first; roles from neighboring paths only when there's little else
  const allNew = pool.filter((j) => j.firstSeen > cut).sort((a, b) => b.fit - a.fit);
  const ownNew = allNew.filter((j) => j.group !== "Worth a look");
  const fresh = ownNew.length >= 3 ? ownNew : allNew;
  const newLink = `/jobs?sort=newest&f=${encodeURIComponent(JSON.stringify({ postedWithin: since && since < t ? Math.max(1, Math.round((Date.parse(t) - Date.parse(cut)) / 86400000)) : 3 }))}`;

  // ---- recruiting year, in one line per field ----
  const mine = myPlaybooks(profile, prefs, books, t);
  const rows = mine.map((m) => ({ m, st: statusOf(timeline(m, t), t) })).sort((a, b) => a.st.sort - b.st.sort).slice(0, 5);
  const TONE: Record<string, string> = { open: "var(--good)", soon: "var(--accent)", later: "var(--faint)", passed: "var(--line)" };

  const todo = due.length + followUps.length;
  const dateLine = new Date(`${t}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const counts: [string, number, string, IconName][] = [
    ["To apply to", saved.length, "/tracker", "bookmark"],
    ["In progress", moving.length, "/tracker", "send"],
    ["Due this week", weekDue, "/calendar", "clock"],
    ["Follow-ups", followUps.length, "/network", "chat"],
  ];

  return (
    <div>
      <PageHeader
        eyebrow={dateLine}
        title={<>{profile.name ? `Hi ${profile.name.split(" ")[0]}` : "Today"}</>}
        sub={[todo ? `${todo} thing${todo === 1 ? "" : "s"} to do` : "Nothing due right now", fresh.length ? `${fresh.length} new role${fresh.length === 1 ? "" : "s"} for you` : "", rows[0]?.st.tone === "open" ? `${rows[0].m.pb.name} is open` : ""].filter(Boolean).join(". ") + "."}
        actions={<span className="text-[14.5px] text-muted">Roles updated {day(stats.asOf)}</span>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {counts.map(([l, n, h, ic]) => <Stat key={l} icon={ic} n={n} label={l} href={h} />)}
        </div>
      </PageHeader>

      <GetStarted />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <section className="panel p-4 sm:p-5">
            <CardTitle icon="check" right={<Link href="/calendar" className="link text-sm">Calendar</Link>}>Do next</CardTitle>
            {todo ? (
              <ul className="mt-2 divide-y divide-line">
                {followUps.slice(0, 3).map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[15px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND_COLOR["follow-up"] }} />
                    <span className="min-w-0 flex-1">Follow up with <b className="font-semibold">{c.name}</b> at {c.company}<span className="text-muted"> · messaged {when(c.lastTouch, t).toLowerCase()}</span></span>
                    <Link href="/network" className="btn !py-1 text-sm">Open</Link>
                  </li>
                ))}
                {due.slice(0, 7).map((c) => {
                  const a = c.jobId ? appBy.get(c.jobId) : undefined;
                  const w = when(c.date, t);
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[15px]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[c.kind] }} />
                      <span className="min-w-0 flex-1">{c.jobId && !c.jobId.startsWith("mail-") ? <Link href={`/jobs/${c.jobId}`} className="hover:text-accent">{c.title}</Link> : c.title}
                        <span className={`ml-2 text-[13.5px] font-semibold ${w === "Overdue" ? "text-bad" : w === "Today" ? "text-accent" : "text-muted"}`}>{w}</span></span>
                      {a?.stage === "Saved" && (c.kind === "apply" || c.kind === "deadline") ? (
                        <span className="flex gap-2">
                          {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply({ id: a.jobId, company: a.company, title: a.title, url: a.url, closes: a.closes })} className="btn btn-primary !py-1 text-sm">Apply</a>}
                          <button className="btn !py-1 text-sm" onClick={() => markApplied(a.jobId)}>I applied</button>
                        </span>
                      ) : <button className="btn !py-1 text-sm" onClick={() => done(c.id)}>Done</button>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-[15px] text-muted">Nothing due this week. {saved.length ? <>You have {saved.length} saved role{saved.length === 1 ? "" : "s"} waiting in <Link href="/tracker" className="link">your tracker</Link>.</> : <>Save a role and its apply day and deadline show up here.</>}</p>}
          </section>

          <section>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="!text-[20px]">New for you</h2>
              <Link href={newLink} className="link text-sm">{fresh.length > 6 ? `All ${fresh.length} new` : "Newest roles"}</Link>
            </div>
            <p className="mt-1 text-[15px] text-muted">{since && since < t ? `Posted since you last looked (${day(cut)}), best fit first.` : "Posted in the last few days, best fit first."}</p>
            {!res && <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="card h-40 animate-pulse" />)}</div>}
            {res && (fresh.length ? <RoleRow jobs={fresh.slice(0, 6)} from="today" /> : <p className="mt-3 text-[15px] text-muted">Nothing new in your paths since then. <Link href="/jobs" className="link">See all your matches</Link>.</p>)}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="panel p-4">
            <CardTitle icon="calendar" right={<Link href="/calendar" className="link text-sm">See the year</Link>}>Your recruiting year</CardTitle>
            {rows.length ? (
              <ul className="mt-2 divide-y divide-line">
                {rows.map(({ m, st }) => (
                  <li key={m.pb.id} className="py-2.5 text-[15px]">
                    <div className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONE[st.tone] }} />{m.pb.name}</div>
                    <div className={`mt-0.5 text-[14px] ${st.tone === "open" ? "font-semibold text-good" : "text-muted"}`}>{st.text}</div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1.5 text-sm text-muted">Pick your paths and class year in <Link href="/onboarding" className="link">your preferences</Link> to see when each field hires.</p>}
            <p className="mt-2 text-[12.5px] text-muted">Estimates from recent cycles, checked {checked ? new Date(`${checked}T12:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "recently"}.</p>
          </section>
          <OpeningsNow />
          <section className="panel p-4">
            <CardTitle icon="pin" right={<Link href="/onboarding" className="link text-sm">Edit</Link>}>Your paths</CardTitle>
            <ul className="mt-2 divide-y divide-line">
              {profile.paths.filter((id) => info[id]).slice(0, 8).map((id) => (
                <li key={id}>
                  <Link href={`/jobs?path=${id}`} className="flex items-baseline justify-between gap-3 py-2 text-[15px] hover:underline">
                    <span>{info[id].name}</span><span className="tabular shrink-0 text-muted">{(open[id] ?? 0).toLocaleString()} open</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
      <div className="mt-10 space-y-8"><HiringNow hiring={hiring} /><Fields fields={fields} /></div>
    </div>
  );
}
