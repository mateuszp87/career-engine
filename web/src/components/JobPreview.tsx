"use client";
import { expLabel, expRange, FIT_MAX } from "@/lib/types";
// The side panel next to the list on wide screens: the role at a glance, why it fits, who to talk to.
import Link from "next/link";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import ExperienceMatch from "@/components/ExperienceMatch";
import { BookmarkIcon, CloseChip, FitRing, ReachBadge, ago, fitColor, fitLabel, payOf, useSave } from "@/components/JobCard";
import { LEVEL_NAMES } from "@/lib/score";
import { useProfile } from "@/lib/store";
import type { Company, Scored } from "@/lib/types";

const FACTS: [string, string, (v: string) => string][] = [
  ["sponsorship", "Visa sponsorship", (v) => (v === "yes" ? "Yes" : "No")],
  ["deadline", "Apply by", (v) => v],
  ["class_year", "Graduating class", (v) => v],
  ["gpa_min", "Minimum GPA", (v) => v],
  ["work_mode", "Where you work", (v) => v[0].toUpperCase() + v.slice(1)],
  ["start_date", "Start date", (v) => v],
];

export default function JobPreview({ job }: { job: Scored; pathName?: string; pathTerm?: string }) {
  const [profile] = useProfile();
  const { saved, toggle, locked } = useSave(job);
  const [extra, setExtra] = useState<{ id: string; company: Company | null; description: string } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/jobs/${job.id}`).then((r) => r.json()).then((d) => live && setExtra({ id: job.id, company: d.company ?? null, description: d.description ?? "" })).catch(() => {});
    return () => { live = false; };
  }, [job.id]);
  const loaded = extra?.id === job.id ? extra : null;
  const pay = payOf(job.facts);
  const parts: [string, number, number][] = [
    ["Career path", job.parts.path, FIT_MAX.path], ["Title says it", job.parts.search, FIT_MAX.search], ["Level and class year", job.parts.level, FIT_MAX.level],
    ["Your experience", job.parts.experience, FIT_MAX.experience], ["Location", job.parts.location, FIT_MAX.location], ["Eligibility", job.parts.eligibility, FIT_MAX.eligibility],
    ["Company or industry you picked", job.parts.company, FIT_MAX.company], ["How fresh", Math.max(0, job.parts.timing ?? 0), FIT_MAX.timing],
  ];

  return (
    <div className="panel overflow-hidden">
      <div className="h-16 bg-brand" />
      <div className="border-b border-line px-6 pb-6">
        <div className="-mt-7 w-fit rounded-xl bg-card p-1 shadow-[var(--shadow)]"><Logo name={job.company} domain={job.domain} size={56} /></div>
        <div className="mt-3 flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="!text-[21px] !leading-tight">{job.title}</h2>
            <div className="mt-1 text-[16px]"><Link href={`/companies/${job.companySlug}`} className="font-medium hover:underline">{job.company}</Link></div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
              <span>{job.location || "Location not listed"}</span>
              {job.level && <span>{LEVEL_NAMES[job.level]}</span>}
              {pay && <span className="font-medium text-ink">{pay}</span>}
              <span>Posted {ago(job.firstPosted || job.firstSeen).toLowerCase()}</span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <ReachBadge reach={job.reach} /><span className="chip" title={job.yearsQuote ? `From the posting: "${job.yearsQuote.slice(0, 220)}"` : "The posting doesn't say how many years it wants."}>{expLabel(expRange(job))}</span>
          <CloseChip deadline={job.closes || job.facts?.deadline?.[0] || ""} est={job.closeEst} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary !px-5">Apply on company site
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 16 16 8M9 8h7v7" /></svg>
          </a>
          <button onClick={toggle} disabled={locked} aria-pressed={!!saved} title={saved && !locked ? "Remove from saved" : undefined} className={`btn ${saved ? "chip-on" : ""}`} aria-label={locked ? "In your tracker" : saved ? "Saved. Tap to remove" : "Save to tracker"}><BookmarkIcon on={!!saved} />{locked ? "In tracker" : saved ? "Saved" : "Save"}</button>
          <Link href={`/jobs/${job.id}`} className="btn ml-auto">Full page</Link>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-6 p-6 grid-cols-2">
        <section>
          <h3>How you fit</h3>
          <div className="mt-2 flex items-center gap-4">
            <FitRing fit={job.fit} size={60} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-sm font-semibold" style={{ color: fitColor(job.fit) }}>{fitLabel(job.fit)}</div>
              {parts.map(([l, v, m]) => (
                <div key={l} className="grid grid-cols-[100px_1fr] items-center gap-2 text-[13.5px]">
                  <span className="text-muted">{l}</span>
                  <span className="h-1 rounded-full bg-line" title={`${Math.round(v)} of ${m}`}><span className="block h-1 rounded-full bg-ink" style={{ width: `${(v / m) * 100}%` }} /></span>
                </div>
              ))}
            </div>
          </div>
          {job.reasons.length > 0 && <p className="mt-2 text-[14px] text-muted">{job.reasons.slice(0, 3).join(", ")}.</p>}
        </section>

        <section>
          <h3>At a glance</h3>
          <dl className="mt-1 divide-y divide-line text-sm">
            <div className="flex justify-between gap-3 py-1.5"><dt className="text-muted">Experience asked for</dt><dd title={job.yearsQuote}>{job.years === "" ? "Not stated" : job.years === "0" ? "None" : `${job.years}+ years`}</dd></div>
            {FACTS.filter(([k]) => job.facts?.[k]).map(([k, l, f]) => (
              <div key={k} className="flex justify-between gap-3 py-1.5"><dt className="text-muted">{l}</dt><dd className="underline decoration-dotted underline-offset-4" title={`From the posting: "${job.facts[k][1]}"`}>{f(job.facts[k][0])}</dd></div>
            ))}
          </dl>
        </section>

        <section>
          <h3>Your experience vs this role</h3>
          <div className="mt-1.5"><ExperienceMatch job={job} profile={profile} description={loaded?.description ?? ""} /></div>
        </section>

        <section>
          <h3>Who to reach out to</h3>
          <p className="mt-1.5 text-sm text-muted">Alumni, recruiters and the team at {job.company}, on LinkedIn in your own account.</p>
          <Link href={`/jobs/${job.id}#people`} className="link mt-1 inline-block text-sm">Find people at {job.company}</Link>
        </section>

        <section className="col-span-2">
          <h3>About the role</h3>
          {!loaded ? <div className="mt-2 h-24 animate-pulse rounded-lg bg-sunk" /> : loaded.description ? (
            <p className="mt-1.5 line-clamp-[14] max-w-[70ch] whitespace-pre-line text-[15px] leading-relaxed text-muted">{loaded.description}</p>
          ) : <p className="mt-1 text-sm text-muted">Full text is on the company&apos;s site.</p>}
          <Link href={`/jobs/${job.id}`} className="link mt-2 inline-block text-sm">Read the whole posting</Link>
        </section>
      </div>
    </div>
  );
}
