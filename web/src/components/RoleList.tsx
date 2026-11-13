import Link from "next/link";
import Logo from "@/components/Logo";
import { LEVEL_NAMES } from "@/lib/score";
import { REACH, type Job } from "@/lib/types";

const TONE: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };
const when = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Server-rendered list of roles for company and path pages
export default function RoleList({ jobs, show = "company" }: { jobs: Job[]; show?: "company" | "title" }) {
  if (!jobs.length) return <p className="mt-2 text-sm text-muted">No open roles right now. We check three times a day.</p>;
  return (
    <ul className="mt-3 divide-y divide-line">
      {jobs.map((j) => (
        <li key={j.id} className="relative -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-sunk">
          {show === "title" && <Logo name={j.company} domain={j.domain} size={40} />}
          <div className="min-w-0 flex-1">
            <Link href={`/jobs/${j.id}`} className="font-semibold after:absolute after:inset-0 hover:underline">{j.title}</Link>
            <div className="flex flex-wrap gap-x-3 text-[13.5px] text-muted">
              {show === "title" && <span className="text-ink">{j.company}</span>}
              <span>{j.location || "Location not listed"}</span>
              {j.level && <span>{LEVEL_NAMES[j.level]}</span>}
            </div>
          </div>
          <span className="chip hidden sm:inline-flex" style={{ color: TONE[j.reach], background: `color-mix(in srgb, ${TONE[j.reach]} 9%, var(--card))` }}>{REACH[j.reach]?.label}</span>
          <span className="tabular w-14 shrink-0 text-right text-[12.5px] text-faint">{when(j.firstSeen)}</span>
        </li>
      ))}
    </ul>
  );
}
