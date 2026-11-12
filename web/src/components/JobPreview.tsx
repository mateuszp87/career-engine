"use client";
// The side panel next to the list on wide screens: the role at a glance, why it fits, who to talk to.
import Link from "next/link";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import ExperienceMatch from "@/components/ExperienceMatch";
import { BookmarkIcon, CloseChip, FitRing, ReachBadge, ago, daysLeft, fitLabel, payOf, useSave } from "@/components/JobCard";
import { whoToContact } from "@/lib/network";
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

export default function JobPreview({ job, pathName, pathTerm }: { job: Scored; pathName: string; pathTerm: string }) {
  const [profile] = useProfile();
  const { saved, save } = useSave(job);
  const [extra, setExtra] = useState<{ id: string; company: Company | null; description: string } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/jobs/${job.id}`).then((r) => r.json()).then((d) => live && setExtra({ id: job.id, company: d.company ?? null, description: d.description ?? "" })).catch(() => {});
    return () => { live = false; };
  }, [job.id]);
  const loaded = extra?.id === job.id ? extra : null;
  const left = daysLeft(job.closes || job.facts?.deadline?.[0] || "");
  const pay = payOf(job.facts);
  const parts: [string, number, number][] = [
    ["Career path", job.parts.path, 35], ["Experience", job.parts.experience, 15], ["Your search", job.parts.search, 10], ["Location", job.parts.location, 15],
    ["Level and class", job.parts.level, 15], ["Eligibility", job.parts.eligibility, 10],
  ];
  const who = whoToContact(job.company, pathName, pathTerm, profile?.school ?? "", profile?.resume?.employers ?? []).slice(0, 4);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="h-16 bg-[linear-gradient(120deg,var(--accent-soft),color-mix(in_srgb,var(--accent)_22%,var(--card)))]" />
      <div className="-mt-8 px-5 pb-5">
        <div className="flex items-end justify-between">
          <div className="rounded-2xl bg-card p-1"><Logo name={job.company} domain={job.domain} size={60} /></div>
          <span className="text-xs text-faint">{ago(job.firstPosted || job.firstSeen)}</span>
        </div>
        <div className="mt-2 text-sm font-semibold text-muted"><Link href={`/companies/${job.companySlug}`} className="hover:text-accent">{job.company}</Link></div>
        <h2 className="display !text-[21px] !leading-tight">{job.title}</h2>
        <p className="mt-1 text-sm text-muted">{job.location || "Location not listed"}{job.level && `, ${LEVEL_NAMES[job.level]}`}{pay && `, ${pay}`}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <ReachBadge reach={job.reach} years={job.years} />
          <CloseChip deadline={job.closes || job.facts?.deadline?.[0] || ""} est={job.closeEst} />
        </div>
        <div className="mt-4 flex gap-2">
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary flex-1">Apply on company site</a>
          <button onClick={save} className={`btn ${saved ? "chip-on" : ""}`} aria-label="Save to tracker"><BookmarkIcon on={!!saved} />{saved ? "Saved" : "Save"}</button>
        </div>

        <div className="mt-5 flex items-center gap-4 rounded-xl bg-sunk p-4">
          <FitRing fit={job.fit} size={64} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-sm font-bold">{fitLabel(job.fit)}</div>
            {parts.map(([l, v, m]) => (
              <div key={l} className="grid grid-cols-[96px_1fr_34px] items-center gap-2 text-[11.5px]">
                <span className="text-muted">{l}</span>
                <span className="h-1.5 rounded-full bg-line"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${(v / m) * 100}%` }} /></span>
                <span className="tabular text-right text-muted">{Math.round(v)}/{m}</span>
              </div>
            ))}
          </div>
        </div>
        {job.reasons.length > 0 && <p className="mt-2 text-[13px] text-muted">{job.reasons.slice(0, 3).join(", ")}.</p>}

        <h3 className="mt-5 text-[15px]">Your experience vs this role</h3>
        <div className="mt-1.5"><ExperienceMatch job={job} profile={profile} description={loaded?.description ?? ""} /></div>

        <h3 className="mt-5 text-[15px]">At a glance</h3>
        <dl className="mt-1 divide-y divide-line text-sm">
          <div className="flex justify-between gap-3 py-1.5"><dt className="text-muted">Experience asked for</dt><dd title={job.yearsQuote}>{job.years === "" ? "Not stated" : job.years === "0" ? "None" : `${job.years}+ years`}</dd></div>
          {FACTS.filter(([k]) => job.facts?.[k]).map(([k, l, f]) => (
            <div key={k} className="flex justify-between gap-3 py-1.5"><dt className="text-muted">{l}</dt><dd className="underline decoration-dotted underline-offset-4" title={`From the posting: "${job.facts[k][1]}"`}>{f(job.facts[k][0])}</dd></div>
          ))}
        </dl>

        <h3 className="mt-5 text-[15px]">Who to reach out to</h3>
        <ul className="mt-1 space-y-1.5 text-sm">
          {who.map((w) => <li key={w.who}><a href={w.url} target="_blank" rel="noopener noreferrer" className="link">{w.who} ↗</a></li>)}
        </ul>

        <h3 className="mt-5 text-[15px]">About the role</h3>
        {!loaded ? <div className="mt-2 h-24 animate-pulse rounded-lg bg-sunk" /> : loaded.description ? (
          <p className="mt-1 line-clamp-[10] whitespace-pre-line text-[13.5px] leading-relaxed text-muted">{loaded.description}</p>
        ) : <p className="mt-1 text-sm text-muted">Full text is on the company&apos;s site.</p>}
        <Link href={`/jobs/${job.id}`} className="btn mt-4 w-full">Open full page</Link>
      </div>
    </div>
  );
}
