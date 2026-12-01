"use client";
// A small role card with Save right on it, for rows of roles (big names on the landing page, more like this on a job page)
import Link from "next/link";
import Logo from "./Logo";
import { BookmarkIcon, ReachBadge, ago, useSave } from "./JobCard";
import { track } from "@/lib/track";
import type { Job } from "@/lib/types";

export default function RoleTile({ job, from }: { job: Job; from?: string }) {
  const { saved, toggle, locked } = useSave(job);
  return (
    <li className="card lift relative flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <Logo name={job.company} domain={job.domain} size={44} />
        <button onClick={toggle} disabled={locked} aria-pressed={!!saved} title={saved && !locked ? "Remove from saved" : undefined} aria-label={locked ? "In your tracker" : saved ? `Saved. Tap to remove ${job.title}` : `Save ${job.title}`} className={`relative z-10 flex items-center gap-1 rounded-full px-2.5 py-1 text-[13.5px] font-semibold ${saved ? "text-accent" : "text-muted hover:bg-sunk hover:text-ink"}`}>
          <BookmarkIcon on={!!saved} />{saved ? "Saved" : "Save"}
        </button>
      </div>
      <Link href={`/jobs/${job.id}`} className="min-w-0 after:absolute after:inset-0" onClick={() => from && track("similar_open", job.id, { from })}>
        <span className="line-clamp-2 block font-semibold leading-snug">{job.title}</span>
        <span className="block text-[15px]">{job.company}</span>
        <span className="block truncate text-[14px] text-muted">{job.location.split(/[;]/)[0] || "Location not listed"}</span>
      </Link>
      <div className="mt-auto flex items-center gap-2"><ReachBadge reach={job.reach} /><span className="text-[13.5px] text-faint">{ago(job.posted || job.firstSeen)}</span></div>
    </li>
  );
}

/** A row that scrolls sideways on a phone and becomes a grid on wider screens. */
export function RoleRow({ jobs, from }: { jobs: Job[]; from?: string }) {
  return (
    <ul className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 [&>li]:w-[260px] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-auto">
      {jobs.map((j) => <RoleTile key={j.id} job={j} from={from} />)}
    </ul>
  );
}
