"use client";
import Link from "next/link";
import { colorOf, type PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { calForSaved, today, useApps, useCal, type Application } from "@/lib/store";
import { REACH, type Scored } from "@/lib/types";

const REACH_COLOR: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export function ReachBadge({ reach, years }: { reach: Scored["reach"]; years?: string }) {
  const r = REACH[reach] ?? REACH.student;
  return (
    <span className="chip" title={r.help} style={{ color: REACH_COLOR[reach], borderColor: "currentColor" }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
      {r.label}
      {years !== undefined && years !== "" && <span className="opacity-80">({years === "0" ? "no experience" : `${years}+ yrs`})</span>}
    </span>
  );
}

export function FitRing({ fit, size = 48 }: { fit: number; size?: number }) {
  const c = 2 * Math.PI * 16;
  const color = fit >= 75 ? "var(--accent)" : fit >= 55 ? "var(--warn)" : "var(--faint)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={`${fit}% fit`}>
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="3.5" />
        <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="3.5" strokeDasharray={`${(fit / 100) * c} ${c}`} strokeLinecap="round" />
      </svg>
      <span className="display tabular absolute inset-0 grid place-items-center text-[13px] font-bold">{fit}</span>
    </div>
  );
}

const fmtMoney = (v: string, per: string) => {
  const n = Number(v);
  if (!n) return "";
  return per === "hour" ? `$${n}/hr` : `$${Math.round(n / 1000)}k`;
};

export function payOf(facts: Scored["facts"]) {
  const lo = facts?.pay_min?.[0], hi = facts?.pay_max?.[0], per = facts?.pay_period?.[0] ?? "year";
  if (!lo || !hi) return "";
  return lo === hi ? fmtMoney(lo, per) : `${fmtMoney(lo, per)} to ${fmtMoney(hi, per)}`;
}

export function daysLeft(closes: string) {
  if (!closes) return null;
  return Math.ceil((new Date(closes).getTime() - Date.now()) / 86400000);
}

function BookmarkIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M6 3.5h12v17l-6-4-6 4z" />
    </svg>
  );
}

export default function JobCard({ job, info }: { job: Scored; info?: PathInfo }) {
  const [apps, setApps] = useApps();
  const [cal, setCal] = useCal();
  const saved = apps.some((a) => a.jobId === job.id);
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const left = daysLeft(deadline);
  const sponsor = job.facts?.sponsorship?.[0];
  const pay = payOf(job.facts);
  const line = colorOf(info?.[job.paths[0]]?.family);
  const where = job.location ? (job.location.length > 48 ? job.location.slice(0, 48) + "…" : job.location) : "";

  const save = () => {
    if (saved) return;
    const a: Application = { jobId: job.id, company: job.company, title: job.title, url: job.url, closes: deadline, stage: "Saved", savedOn: today() };
    setApps([...apps, a]);
    setCal([...cal, ...calForSaved(a).filter((i) => !cal.some((c) => c.id === i.id))]);
  };

  return (
    <article className="card relative flex gap-4 overflow-hidden py-4 pl-5 pr-3">
      <span className="absolute inset-y-0 left-0 w-[5px]" style={{ background: line }} aria-hidden />
      <FitRing fit={job.fit} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Link href={`/jobs/${job.id}`} className="display block text-[16.5px] font-semibold leading-snug hover:text-accent">{job.title}</Link>
            <p className="mt-0.5 text-sm text-muted">
              <Link href={`/companies/${job.companySlug}`} className="font-medium text-ink hover:text-accent">{job.company}</Link>
              {where && <span>, {where}</span>}
            </p>
          </div>
          <button onClick={save} aria-label={saved ? "Saved to tracker" : "Save to tracker"} title={saved ? "Saved to tracker" : "Save to tracker"}
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${saved ? "border-accent bg-accent-soft text-accent" : "border-transparent text-muted hover:border-line hover:text-ink"}`}>
            <BookmarkIcon on={saved} />
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <ReachBadge reach={job.reach} years={job.years} />
          {job.level && <span className="chip">{LEVEL_NAMES[job.level]}{job.term ? `, ${job.term}` : ""}</span>}
          {job.classYear && <span className="chip">Class of {job.classYear}</span>}
          {left !== null && left >= 0 && <span className="chip" style={left <= 7 ? { color: "var(--bad)", borderColor: "currentColor" } : undefined}>Closes in {left} {left === 1 ? "day" : "days"}</span>}
          {pay && <span className="chip" title={job.facts.pay_min?.[1]}>{pay}</span>}
          {sponsor === "no" && <span className="chip" title={job.facts.sponsorship[1]}>No visa sponsorship</span>}
          {sponsor === "yes" && <span className="chip chip-on" title={job.facts.sponsorship[1]}>Sponsors visas</span>}
          {job.isNew && <span className="chip chip-on">New</span>}
          {job.reopened >= 2 && <span className="chip" title="Taken down and reposted more than once">Reposted {job.reopened} times</span>}
        </div>
        {(job.reasons.length > 0 || info) && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            {info && job.paths.slice(0, 2).map((p) => (
              <Link key={p} href={`/paths/${p}`} className="inline-flex items-center gap-1.5 hover:text-ink">
                <span className="h-2 w-2 rounded-full" style={{ background: colorOf(info[p]?.family) }} />{info[p]?.name ?? p}
              </Link>
            ))}
            {job.reasons.length > 0 && <span className="text-faint">{job.reasons.slice(0, 2).join(", ")}</span>}
          </p>
        )}
      </div>
    </article>
  );
}
