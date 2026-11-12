"use client";
import Link from "next/link";
import { LEVEL_NAMES } from "@/lib/score";
import { REACH, type Scored } from "@/lib/types";
import { useApps, calForSaved, useCal, today, type Application } from "@/lib/store";

export function ReachBadge({ reach, years }: { reach: Scored["reach"]; years?: string }) {
  const r = REACH[reach] ?? REACH.student;
  return (
    <span className="chip" title={r.help}>
      <span className={`h-2 w-2 rounded-full ${r.dot}`} />
      {r.short}
      {years !== undefined && years !== "" && <span>· {years === "0" ? "no exp" : `${years}+ yrs`}</span>}
    </span>
  );
}

export function FitRing({ fit }: { fit: number }) {
  const c = 2 * Math.PI * 16;
  const color = fit >= 75 ? "var(--accent)" : fit >= 55 ? "#d97706" : "var(--muted)";
  return (
    <div className="relative h-12 w-12 shrink-0" title={`${fit}% fit`}>
      <svg viewBox="0 0 40 40" className="h-12 w-12 -rotate-90">
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${(fit / 100) * c} ${c}`} strokeLinecap="round" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-bold">{fit}</span>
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
  return lo === hi ? fmtMoney(lo, per) : `${fmtMoney(lo, per)}–${fmtMoney(hi, per)}`;
}

export function daysLeft(closes: string) {
  if (!closes) return null;
  return Math.ceil((new Date(closes).getTime() - Date.now()) / 86400000);
}

export default function JobCard({ job, pathName }: { job: Scored; pathName?: (id: string) => string }) {
  const [apps, setApps] = useApps();
  const [cal, setCal] = useCal();
  const saved = apps.some((a) => a.jobId === job.id);
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const left = daysLeft(deadline);
  const sponsor = job.facts?.sponsorship?.[0];
  const pay = payOf(job.facts);

  const save = () => {
    if (saved) return;
    const a: Application = { jobId: job.id, company: job.company, title: job.title, url: job.url, closes: deadline, stage: "Saved", savedOn: today() };
    setApps([...apps, a]);
    const add = calForSaved(a).filter((i) => !cal.some((c) => c.id === i.id));
    setCal([...cal, ...add]);
  };

  return (
    <div className="card flex gap-3 p-4">
      <FitRing fit={job.fit} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Link href={`/jobs/${job.id}`} className="block font-semibold leading-snug hover:text-accent">{job.title}</Link>
            <div className="text-sm text-muted">
              <Link href={`/companies/${job.companySlug}`} className="hover:text-ink">{job.company}</Link>
              {job.location && <> · {job.location.length > 60 ? job.location.slice(0, 60) + "…" : job.location}</>}
            </div>
          </div>
          <button onClick={save} className={`btn shrink-0 !px-3 !py-1 text-xs ${saved ? "chip-on" : ""}`}>{saved ? "Saved" : "Save"}</button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <ReachBadge reach={job.reach} years={job.years} />
          {job.level && <span className="chip">{LEVEL_NAMES[job.level]}{job.term ? ` · ${job.term}` : ""}</span>}
          {job.classYear && <span className="chip">Class of {job.classYear}</span>}
          {left !== null && left >= 0 && <span className={`chip ${left <= 7 ? "!border-rose-400 !text-rose-600" : ""}`}>Closes in {left}d</span>}
          {sponsor === "no" && <span className="chip" title={job.facts.sponsorship[1]}>No visa sponsorship</span>}
          {sponsor === "yes" && <span className="chip chip-on" title={job.facts.sponsorship[1]}>Sponsors visas</span>}
          {pay && <span className="chip" title={job.facts.pay_min?.[1]}>{pay}</span>}
          {job.isNew && <span className="chip chip-on">New</span>}
          {job.reopened >= 2 && <span className="chip" title="Taken down and reposted more than once">Reposted {job.reopened}×</span>}
          {pathName && job.paths.slice(0, 2).map((p) => <span key={p} className="chip">{pathName(p)}</span>)}
        </div>
        {job.reasons.length > 0 && <p className="mt-2 text-xs text-muted">{job.reasons.slice(0, 3).join(" · ")}</p>}
      </div>
    </div>
  );
}
