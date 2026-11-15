"use client";
import JobCard from "@/components/JobCard";
import type { PathInfo } from "@/lib/lines";
import type { Scored } from "@/lib/types";

// A list of role cards. Each card carries enough to decide on; the full posting is one click in.
export default function SplitList({ rows, footer }: { rows: Scored[]; info?: PathInfo; footer?: React.ReactNode }) {
  return (
    <div className="space-y-4">
      {rows.map((j) => <JobCard key={j.id} job={j} />)}
      {footer}
    </div>
  );
}
