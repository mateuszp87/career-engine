"use client";
// List on the left, the selected role on the right (wide screens). Narrow screens just get the list.
import { useState } from "react";
import JobCard from "@/components/JobCard";
import JobPreview from "@/components/JobPreview";
import type { PathInfo } from "@/lib/lines";
import type { Scored } from "@/lib/types";

export default function SplitList({ rows, info, footer }: { rows: Scored[]; info: PathInfo; footer?: React.ReactNode }) {
  const [sel, setSel] = useState<string | null>(null);
  const current = rows.find((r) => r.id === sel) ?? rows[0];
  const p = current ? info[current.paths[0]] : undefined;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_430px]">
      <div className="space-y-3">
        {rows.map((j) => <JobCard key={j.id} job={j} info={info} selected={current?.id === j.id} onSelect={(x) => setSel(x.id)} />)}
        {footer}
      </div>
      <div className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto rounded-2xl xl:block">
        {current && <JobPreview job={current} pathName={p?.name ?? "the team"} pathTerm={p?.term ?? ""} />}
      </div>
    </div>
  );
}
