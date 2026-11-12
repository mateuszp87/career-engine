import Link from "next/link";
import { LEVEL_NAMES } from "@/lib/score";
import { REACH, type Job } from "@/lib/types";

const DOT: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

// Plain server-rendered list for company and path pages
export default function RoleList({ jobs, show = "company" }: { jobs: Job[]; show?: "company" | "title" }) {
  if (!jobs.length) return <p className="text-sm text-muted">No open roles right now. We check every night.</p>;
  return (
    <ul className="mt-2 divide-y divide-line">
      {jobs.map((j) => (
        <li key={j.id} className="flex items-start gap-3 py-3">
          <span className="mt-2 h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[j.reach] }} title={REACH[j.reach]?.label} />
          <div className="min-w-0 flex-1">
            <Link href={`/jobs/${j.id}`} className="font-medium hover:text-accent">{j.title}</Link>
            <div className="text-sm text-muted">
              {show === "title" ? <span className="font-medium text-ink">{j.company}</span> : null}
              {show === "title" ? ", " : ""}{j.location || "Location not listed"}
              <span className="ml-2 text-faint">{j.level ? LEVEL_NAMES[j.level] : REACH[j.reach]?.label}, first seen {j.firstSeen}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
