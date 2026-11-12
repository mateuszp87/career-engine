"use client";
import Link from "next/link";
import JobCard from "@/components/JobCard";
import { useSearch } from "@/components/useSearch";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, today, useApps, useCal, useContacts, useProfile } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Season } from "@/lib/types";

const mon = (d: string) => new Date(`${d.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

type Stats = { asOf: string; openRoles: number; studentRoles: number; companies: number };

export default function Home({ seasons, pathNames, stats }: { seasons: Season[]; pathNames: Record<string, string>; stats: Stats }) {
  const [profile, , ready] = useProfile();
  const [apps] = useApps();
  const [cal] = useCal();
  const [contacts] = useContacts();
  const { res } = useSearch({ profile, mode: "feed", filters: { levels: profile?.levels ?? [] } }, ready && !!profile);

  if (!ready) return null;
  if (!profile)
    return (
      <div className="mx-auto max-w-3xl space-y-8 py-6">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Every internship, new grad, and early-career role for the paths you actually want.</h1>
          <p className="text-lg text-muted">Pick your career paths once. We check {stats.companies.toLocaleString()} companies&apos; job boards every night, show you how gettable each role really is, and put deadlines and networking windows on your calendar.</p>
          <Link href="/onboarding" className="btn btn-primary !px-6 !py-3 !text-base">Set up in two minutes</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Straight from the source", "Every role links to the company's own posting, checked nightly. Closed roles disappear. Reposted ones get flagged."],
            ["Honest about the bar", "Each role shows how gettable it is, from built for students to reach, with the exact line on experience from the posting."],
            ["A calendar that plans for you", "Deadlines, apply-by days, follow-ups, and when to start networking for each path, based on hiring seasons."],
          ].map(([t, d]) => <div key={t} className="card p-4"><div className="font-semibold">{t}</div><p className="mt-1 text-sm text-muted">{d}</p></div>)}
        </div>
        <p className="text-sm text-muted">{stats.studentRoles.toLocaleString()} student and early-career roles open right now, out of {stats.openRoles.toLocaleString()} we track. Updated {stats.asOf}. Free, no AI-written resumes, no selling your data.</p>
      </div>
    );

  const t = today();
  const soon = addDays(t, 14);
  const timing = windows(seasons, profile.paths, profile.levels, profile.classYear).filter((w) => w.status === "open now" || w.status === "network now" || (w.status === "upcoming" && w.networkFrom <= addDays(t, 60)));
  const upcoming = cal.filter((c) => c.date >= t && c.date <= soon).sort((a, b) => a.date.localeCompare(b.date));
  const followUps = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= t);
  const top = (res?.groups?.[0]?.rows ?? []).slice(0, 4);
  const active = apps.filter((a) => a.stage !== "Saved" && a.stage !== "Closed").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Hey {profile.name || "there"}</h1>
        <p className="text-sm text-muted">Here&apos;s your week. Roles updated {stats.asOf}.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[["Saved", apps.filter((a) => a.stage === "Saved").length, "/tracker"], ["In progress", active, "/tracker"], ["Due in 2 weeks", upcoming.length, "/calendar"], ["Follow-ups due", followUps.length, "/network"]].map(([l, n, h]) => (
          <Link key={l as string} href={h as string} className="card p-4 hover:border-accent"><div className="text-2xl font-bold">{n}</div><div className="text-sm text-muted">{l}</div></Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Recruiting timing for your paths</h2>
          {timing.length ? (
            <ul className="mt-2 space-y-3 text-sm">{timing.slice(0, 6).map((w) => (
              <li key={w.path + w.level}>
                <span className={`chip mr-2 ${w.status === "open now" ? "chip-on" : ""}`}>{w.status}</span>
                <b>{pathNames[w.path] ?? w.path}</b> {LEVEL_NAMES[w.level].toLowerCase()}
                <div className="text-muted">
                  {w.status === "open now" ? `Applications usually run through ${mon(w.closes)}. Apply early, many roll.` :
                    w.status === "network now" ? `Usually opens ${mon(w.opens)}. Reach out to people now.` :
                      `Start networking ${w.networkFrom}. Usually opens ${mon(w.opens)}.`}
                </div>
              </li>))}</ul>
          ) : <p className="mt-2 text-sm text-muted">Your paths hire year-round, or their season has passed for your class year. Keep an eye on the feed.</p>}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Next two weeks</h2>
          {upcoming.length || followUps.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {followUps.map((c) => <li key={c.id}>Follow up with <b>{c.name}</b> at {c.company}</li>)}
              {upcoming.slice(0, 8).map((c) => <li key={c.id} className="flex gap-3"><span className="w-20 shrink-0 text-muted">{new Date(`${c.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>{c.jobId ? <Link className="hover:text-accent" href={`/jobs/${c.jobId}`}>{c.title}</Link> : c.title}</li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Nothing due. Save roles from your feed and their deadlines show up here.</p>}
        </section>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between"><h2 className="text-lg font-semibold">Top matches</h2><Link href="/feed" className="text-sm text-accent">Full feed</Link></div>
        <div className="grid gap-3 lg:grid-cols-2">{top.map((j) => <JobCard key={j.id} job={j} pathName={(id) => pathNames[id] ?? id} />)}</div>
        {res && !top.length && <p className="text-sm text-muted">No strong matches yet. Try adding cities or paths in <Link href="/onboarding" className="text-accent">setup</Link>.</p>}
      </section>
    </div>
  );
}
