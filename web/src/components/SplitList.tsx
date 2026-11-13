"use client";
import { useState } from "react";
import JobCard from "@/components/JobCard";
import JobPreview from "@/components/JobPreview";
import type { PathInfo } from "@/lib/lines";
import type { Scored } from "@/lib/types";

// List on the left, the selected role beside it on wide screens. On smaller screens rows open the full page.
export default function SplitList({ rows, info, footer }: { rows: Scored[]; info: PathInfo; footer?: React.ReactNode }) {
  const [sel, setSel] = useState<string | null>(null);
  const current = rows.find((r) => r.id === sel) ?? rows[0];
  const p = current ? info[current.paths[0]] : undefined;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,470px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="panel divide-y divide-line overflow-hidden">
          {rows.map((j) => <JobCard key={j.id} job={j} selected={current?.id === j.id} onSelect={(x) => setSel(x.id)} />)}
        </div>
        {footer}
      </div>
      <div className="sticky top-[72px] hidden max-h-[calc(100vh-88px)] overflow-y-auto rounded-2xl xl:block">
        {current && <JobPreview key={current.id} job={current} pathName={p?.name ?? "the team"} pathTerm={p?.term ?? ""} />}
      </div>
    </div>
  );
}
