"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import JobCard from "@/components/JobCard";
import { useSearch } from "@/components/useSearch";
import { usePrevSeen, useProfile, useSeen } from "@/lib/store";
import { REACH, type Reach } from "@/lib/types";

const GROUP_HELP: Record<string, string> = {
  "Strong match": "Your paths, in your cities.",
  "Your paths, other cities": "Right kind of role, somewhere you didn't pick.",
  "Worth a look": "Paths that sit next to yours. People switch between these all the time.",
  "Your companies": "Companies you follow, outside your paths.",
};

export default function Feed({ pathNames, asOf }: { pathNames: Record<string, string>; asOf: string }) {
  const [profile, , ready] = useProfile();
  const [seen, setSeen] = useSeen();
  const [since, setSince] = usePrevSeen();
  const [reach, setReach] = useState<Reach[]>(["student", "open", "stretch"]);
  const { res, loading, error } = useSearch(
    { profile, mode: "feed", filters: { levels: profile?.levels ?? [], reach, hideNoSponsor: false } },
    ready && !!profile,
  );
  // First visit of the day: remember the last day they looked, so "new since" stays put all day
  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10);
    if (ready && seen !== t) {
      setSince(seen);
      setSeen(t);
    }
  }, [ready, seen, setSeen, setSince]);

  if (ready && !profile)
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-bold">Set up your search first</h1>
        <p className="mt-2 text-muted">Pick your career paths, class year, and cities. Takes two minutes.</p>
        <Link href="/onboarding" className="btn btn-primary mt-4">Get started</Link>
      </div>
    );

  const all = res?.groups?.flatMap((g) => g.rows) ?? [];
  const fresh = since ? all.filter((j) => j.firstSeen > since).length : 0;
  const name = (id: string) => pathNames[id] ?? id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{profile?.name ? `${profile.name}'s feed` : "Your feed"}</h1>
          <p className="text-sm text-muted">Updated {asOf}. Ranked by fit to your paths, cities, and class year.{fresh > 0 && <> <b className="text-accent">{fresh} new</b> since you last looked.</>}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(REACH) as Reach[]).map((r) => (
            <button key={r} title={REACH[r].help} onClick={() => setReach(reach.includes(r) ? reach.filter((x) => x !== r) : [...reach, r])}
              className={`chip !text-xs ${reach.includes(r) ? "chip-on" : ""}`}>
              <span className={`h-2 w-2 rounded-full ${REACH[r].dot}`} />{REACH[r].label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="card p-4 text-rose-600">{error}</div>}
      {loading && !res && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>}

      {res?.groups?.map((g) => g.rows.length > 0 && (
        <section key={g.name} className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">{g.name} <span className="text-sm font-normal text-muted">({g.count})</span></h2>
            <Link href="/search" className="text-sm text-accent">See all</Link>
          </div>
          <p className="-mt-2 text-sm text-muted">{GROUP_HELP[g.name]}</p>
          <div className="grid gap-3 lg:grid-cols-2">{g.rows.map((j) => <JobCard key={j.id} job={j} pathName={name} />)}</div>
        </section>
      ))}
      {res && !res.groups?.some((g) => g.rows.length) && (
        <div className="card p-6 text-center text-muted">Nothing matches yet. Try adding a path or a city in <Link className="text-accent" href="/onboarding">your setup</Link>.</div>
      )}
    </div>
  );
}
