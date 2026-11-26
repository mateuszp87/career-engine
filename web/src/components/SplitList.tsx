"use client";
import JobCard from "@/components/JobCard";
import type { PathInfo } from "@/lib/lines";
import { useHidden } from "@/lib/store";
import type { Scored } from "@/lib/types";

// A list of role cards. Each card carries enough to decide on; the full posting is one click in.
export default function SplitList({ rows, footer }: { rows: Scored[]; info?: PathInfo; footer?: React.ReactNode }) {
  const [hidden, setHidden] = useHidden();
  const nJobs = hidden.jobs?.length ?? 0, nCos = hidden.companies?.length ?? 0;
  return (
    <div className="space-y-4">
      {rows.map((j) => <JobCard key={j.id} job={j} />)}
      {footer}
      {(nJobs > 0 || nCos > 0) && (
        <p className="px-1 text-[14px] text-muted">
          You&apos;ve hidden {[nJobs && `${nJobs} role${nJobs > 1 ? "s" : ""}`, nCos && `${nCos} compan${nCos > 1 ? "ies" : "y"}`].filter(Boolean).join(" and ")} from your feed. Only you see that.{" "}
          <button className="font-semibold text-accent hover:underline" onClick={() => setHidden({})}>Show them again</button>
        </p>
      )}
    </div>
  );
}
