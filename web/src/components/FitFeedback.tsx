"use client";
// "Is this right for you?" in one tap, and why not. It tunes nothing silently: it goes to the stats page so we
// can see which roles we're placing wrong (too senior, wrong field) and fix the rules for everyone.
import { useState } from "react";
import { track } from "@/lib/track";
import type { Job } from "@/lib/types";

export const WHY = [["senior", "Too senior"], ["field", "Wrong field"], ["place", "Wrong place"], ["company", "Not this company"], ["off", "Something's off"]] as const;
export type Why = (typeof WHY)[number][0];
const about = (j: Job) => ({ title: j.title.slice(0, 120), company: j.company.slice(0, 60), reach: j.reach, years: j.years, path: j.paths[0] ?? "" });

/** Reasons after a "Not for me". onWhy lets the card act on one (hide the whole company). */
export function WhyNot({ job, onWhy }: { job: Job; onWhy?: (w: Why) => void }) {
  const [picked, setPicked] = useState<Why | null>(null);
  if (picked) return <span className="text-[14px] text-good">Thanks. That helps us fix how roles get matched.</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="text-[14px]">Why?</span>
      {WHY.map(([k, label]) => (
        <button key={k} className="chip !py-0.5 !text-[13.5px] hover:!border-accent" onClick={() => { setPicked(k); track("fit_feedback", job.id, { vote: "no", why: k, ...about(job) }); onWhy?.(k); }}>{label}</button>
      ))}
    </span>
  );
}

/** For a role's own page: a yes or a no with a reason. */
export default function FitFeedback({ job }: { job: Job }) {
  const [vote, setVote] = useState<"yes" | "no" | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14.5px]">
      {vote === "yes" ? <span className="text-good">Thanks. We&apos;ll show you more like this.</span>
        : vote === "no" ? <WhyNot job={job} />
        : (
          <>
            <span className="text-muted">Is this a good match for you?</span>
            <button className="chip !py-0.5" onClick={() => { setVote("yes"); track("fit_feedback", job.id, { vote: "yes", ...about(job) }); }}>Yes</button>
            <button className="chip !py-0.5" onClick={() => setVote("no")}>Not really</button>
          </>
        )}
    </div>
  );
}
