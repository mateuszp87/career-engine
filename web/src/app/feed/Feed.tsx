"use client";
import EmailUpdates from "@/components/EmailUpdates";
import Link from "next/link";
import { useEffect, useState } from "react";
import SplitList from "@/components/SplitList";
import { useSearch } from "@/components/useSearch";
import type { PathInfo } from "@/lib/lines";
import { today, usePrevSeen, useProfile, useSeen } from "@/lib/store";
import { REACH, type Reach } from "@/lib/types";

const GROUP_HELP: Record<string, string> = {
  "Strong match": "Your paths, in your cities.",
  "Your paths, other cities": "The right kind of role, somewhere you didn't pick.",
  "Worth a look": "Paths right next to yours. People move between these all the time.",
  "Your companies": "Companies you follow, outside your paths.",
};
const REACH_COLOR: Record<Reach, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export default function Feed({ info, asOf }: { info: PathInfo; asOf: string }) {
  const [profile, , ready] = useProfile();
  const [seen, setSeen] = useSeen();
  const [since, setSince] = usePrevSeen();
  const [reach, setReach] = useState<Reach[]>(["student", "open", "stretch"]);
  const [tab, setTab] = useState(0);
  const { res, loading, error } = useSearch(
    { profile, mode: "feed", filters: { levels: profile?.levels ?? [], reach, hideNoSponsor: false } },
    ready && !!profile,
  );
  // First visit of the day: remember the last day they looked, so "new since" holds all day
  useEffect(() => {
    const t = today();
    if (ready && seen !== t) {
      setSince(seen);
      setSeen(t);
    }
  }, [ready, seen, setSeen, setSince]);

  if (ready && !profile)
    return (
      <div className="panel mx-auto mt-6 max-w-lg p-8 text-center">
        <h1 className="!text-2xl">Set up your search first</h1>
        <p className="mt-2 text-muted">Pick your career paths, class year, and cities. It takes two minutes.</p>
        <Link href="/onboarding" className="btn btn-primary mt-5">Set up my search</Link>
      </div>
    );

  const groups = res?.groups?.filter((g) => g.rows.length) ?? [];
  const g = groups[Math.min(tab, Math.max(groups.length - 1, 0))];
  const fresh = since ? (res?.groups ?? []).flatMap((x) => x.rows).filter((j) => j.firstSeen > since).length : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>{profile?.name ? `${profile.name}'s feed` : "Your feed"}</h1>
          <p className="mt-1 text-muted">
            Ranked by fit to your paths, cities, and class. Updated {asOf}.
            {fresh > 0 && <span className="ml-1 font-semibold text-accent">{fresh} new since you last looked.</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="How gettable">
          {(Object.keys(REACH) as Reach[]).map((r) => {
            const on = reach.includes(r);
            return (
              <button key={r} title={REACH[r].help} aria-pressed={on} onClick={() => setReach(on ? reach.filter((x) => x !== r) : [...reach, r])}
                className="chip !px-3 !py-1 !text-[13px]" style={on ? { color: REACH_COLOR[r], borderColor: "currentColor", background: "var(--card)" } : { opacity: 0.6 }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: REACH_COLOR[r] }} />{REACH[r].label}
              </button>
            );
          })}
        </div>
      </header>

      <EmailUpdates compact />
      {error && <div className="card p-4 text-bad">{error}</div>}
      {loading && !res && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-28 animate-pulse" />)}</div>}

      {groups.length > 0 && (
        <>
          <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Feed groups">
            {groups.map((x, i) => (
              <button key={x.name} onClick={() => setTab(i)}
                className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-[14.5px] font-semibold ${g?.name === x.name ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                {x.name} <span className="tabular font-normal text-faint">{x.count}</span>
              </button>
            ))}
          </nav>
          {g && (
            <section className="space-y-3">
              <p className="text-sm text-muted">{GROUP_HELP[g.name]}{g.count > g.rows.length && <> Showing the top {g.rows.length}. <Link href="/search" className="link">Search all {g.count}</Link></>}</p>
              <SplitList key={g.name} rows={g.rows} info={info} />
            </section>
          )}
        </>
      )}
      {res && !groups.length && (
        <div className="panel p-8 text-center text-muted">Nothing matches yet. Add a path or a city in <Link className="link" href="/onboarding">your setup</Link>, or turn on Stretch above.</div>
      )}
    </div>
  );
}
