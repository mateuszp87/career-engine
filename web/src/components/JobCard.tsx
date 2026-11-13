"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import { colorOf, type PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { connectionsAt } from "@/lib/network";
import { calForSaved, today, useApps, useCal, useConnections, type Application } from "@/lib/store";
import { REACH, type Job, type Scored } from "@/lib/types";

export const REACH_COLOR: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export function ReachBadge({ reach, years }: { reach: Scored["reach"]; years?: string }) {
  const r = REACH[reach] ?? REACH.student;
  return (
    <span className="chip" title={r.help} style={{ color: REACH_COLOR[reach], borderColor: "color-mix(in srgb, currentColor 35%, transparent)", background: "color-mix(in srgb, currentColor 7%, var(--card))" }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
      {r.label}
      {years !== undefined && years !== "" && <span className="opacity-80">({years === "0" ? "no experience" : `${years}+ yrs`})</span>}
    </span>
  );
}

export const fitLabel = (fit: number) => (fit >= 80 ? "Strong fit" : fit >= 65 ? "Good fit" : fit >= 50 ? "Fair fit" : "Long shot");
export const fitColor = (fit: number) => (fit >= 80 ? "var(--good)" : fit >= 65 ? "var(--accent)" : fit >= 50 ? "var(--warn)" : "var(--faint)");

export function FitRing({ fit, size = 56, label = false }: { fit: number; size?: number; label?: boolean }) {
  const c = 2 * Math.PI * 16;
  const color = fitColor(fit);
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }} title={`${fit}% fit`}>
        <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
          <circle cx="20" cy="20" r="16" fill="none" stroke="var(--sunk)" strokeWidth="4" />
          <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${(fit / 100) * c} ${c}`} strokeLinecap="round" />
        </svg>
        <span className="display tabular absolute inset-0 flex items-center justify-center whitespace-nowrap font-bold" style={{ fontSize: size * 0.27 }}>{fit}<span className="ml-px opacity-70" style={{ fontSize: size * 0.16 }}>%</span></span>
      </div>
      {label && <span className="text-[10.5px] font-bold" style={{ color }}>{fitLabel(fit)}</span>}
    </div>
  );
}

const fmtMoney = (v: string, per: string) => {
  const n = Number(v);
  if (!n) return "";
  return per === "hour" ? `$${n}/hr` : `$${Math.round(n / 1000)}k`;
};
export function payOf(facts: Job["facts"]) {
  const lo = facts?.pay_min?.[0], hi = facts?.pay_max?.[0], per = facts?.pay_period?.[0] ?? "year";
  if (!lo || !hi) return "";
  return lo === hi ? fmtMoney(lo, per) : `${fmtMoney(lo, per)} to ${fmtMoney(hi, per)}`;
}
export function daysLeft(closes: string) {
  if (!closes) return null;
  return Math.ceil((new Date(closes).getTime() - Date.now()) / 86400000);
}
export function ago(d: string) {
  if (!d) return "";
  const n = Math.floor((Date.now() - new Date(`${d}T12:00`).getTime()) / 86400000);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 7 ? `${n} days ago` : n < 30 ? `${Math.floor(n / 7)} wk ago` : `${Math.floor(n / 30)} mo ago`;
}

const shortDate = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Closing date, honest about how sure we are: stated dates are plain, estimates say "likely" and why
export function CloseChip({ deadline, est }: { deadline: string; est?: import("@/lib/types").CloseEst }) {
  const left = daysLeft(deadline);
  if (left !== null) {
    if (left < 0) return null;
    return <span className="chip" title="Closing date stated in the posting" style={left <= 7 ? { color: "var(--bad)", borderColor: "currentColor" } : undefined}>{left === 0 ? "Closes today" : `Closes in ${left}d`}</span>;
  }
  if (est?.rolling) return <span className="chip" title={est.why} style={{ color: "var(--warn)", borderColor: "currentColor" }}>Rolling, apply early</span>;
  if (est?.d && est.c === "medium") return <span className="chip" title={est.why}>Likely closes ~{shortDate(est.d)}</span>;
  if (est?.d && est.c === "low" && (daysLeft(est.d) ?? 99) <= 10) return <span className="chip" title={est.why} style={{ color: "var(--warn)", borderColor: "currentColor" }}>Could close soon</span>;
  return null;
}

export function useSave(job: Job) {
  const [apps, setApps] = useApps();
  const [cal, setCal] = useCal();
  const saved = apps.find((a) => a.jobId === job.id);
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const save = () => {
    if (saved) return;
    const a: Application = { jobId: job.id, company: job.company, title: job.title, url: job.url, closes: deadline, stage: "Saved", savedOn: today(), ...(job.closeEst ? { est: job.closeEst } : {}) };
    setApps([...apps, a]);
    setCal([...cal, ...calForSaved(a, job.closeEst).filter((i) => !cal.some((c) => c.id === i.id))]);
  };
  return { saved, save };
}

export function BookmarkIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3.5h12v17l-6-4-6 4z" /></svg>
  );
}

export default function JobCard({ job, info, selected, onSelect }: { job: Scored; info?: PathInfo; selected?: boolean; onSelect?: (j: Scored) => void }) {
  const { saved, save } = useSave(job);
  const [conns] = useConnections();
  const known = conns.length ? connectionsAt(job.company, conns).length : 0;
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const sponsor = job.facts?.sponsorship?.[0];
  const pay = payOf(job.facts);
  const where = job.location ? (job.location.length > 44 ? job.location.slice(0, 44) + "…" : job.location) : "Location not listed";
  const posted = ago(job.firstPosted || (job.posted && job.posted < job.firstSeen ? job.posted : job.firstSeen));

  const open = (e: React.MouseEvent) => {
    if (!onSelect || e.metaKey || e.ctrlKey || window.matchMedia("(max-width: 1279px)").matches) return;
    e.preventDefault();
    onSelect(job);
  };

  return (
    <article className={`group relative rounded-2xl border bg-card p-4 transition-[border-color,box-shadow] sm:p-5 ${selected ? "border-accent shadow-[0_0_0_3px_var(--accent-soft)]" : "border-line hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--line))] hover:shadow-[0_6px_24px_-12px_rgba(20,33,61,.18)]"}`}>
      {/* Click anywhere on the card: preview beside the list on wide screens, full page elsewhere. The title always opens the full page. */}
      <Link href={`/jobs/${job.id}`} onClick={open} aria-label={`Preview ${job.title} at ${job.company}`} className="absolute inset-0 rounded-2xl" />
      <div className="flex gap-4">
        <Logo name={job.company} domain={job.domain} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[13px] text-muted">
            <Link href={`/companies/${job.companySlug}`} className="relative z-[1] font-semibold text-ink hover:text-accent">{job.company}</Link>
            {job.industry && <span className="hidden truncate sm:inline">{job.industry}</span>}
            <span className="ml-auto shrink-0 text-faint">{posted}</span>
          </div>
          <Link href={`/jobs/${job.id}`} className="display relative z-[1] mt-0.5 block text-[17px] font-semibold leading-snug hover:text-accent hover:underline hover:underline-offset-4">{job.title}</Link>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13.5px] text-muted">
            <span className="inline-flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>{where}</span>
            {job.level && <span>{LEVEL_NAMES[job.level]}{job.term ? `, ${job.term}` : ""}</span>}
            {pay && <span className="font-semibold text-ink" title={job.facts.pay_min?.[1]}>{pay}</span>}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <ReachBadge reach={job.reach} years={job.years} />
            {job.classYear && <span className="chip">Class of {job.classYear}</span>}
            <CloseChip deadline={deadline} est={job.closeEst} />
            {known > 0 && <span className="chip chip-on" title="From your LinkedIn connections">You know {known} here</span>}
            {sponsor === "no" && <span className="chip" title={job.facts.sponsorship[1]}>No visa sponsorship</span>}
            {sponsor === "yes" && <span className="chip chip-on" title={job.facts.sponsorship[1]}>Sponsors visas</span>}
            <Freshness job={job} />
          </div>
          {info && job.paths.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
              {job.paths.slice(0, 2).map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: colorOf(info[p]?.family) }} />{info[p]?.name ?? p}</span>
              ))}
              {job.reasons[0] && <span className="text-faint">{job.reasons[0]}</span>}
            </div>
          )}
        </div>
        <div className="relative z-[1] flex shrink-0 flex-col items-center justify-between gap-2">
          <FitRing fit={job.fit} size={54} label />
          <button onClick={save} aria-label={saved ? "Saved to tracker" : "Save to tracker"} title={saved ? "Saved" : "Save to tracker"}
            className={`grid h-9 w-9 place-items-center rounded-xl border ${saved ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent hover:text-accent"}`}>
            <BookmarkIcon on={!!saved} />
          </button>
        </div>
      </div>
    </article>
  );
}

// Brand new vs reposted vs an old posting we just found, so students know who's actually early
export function Freshness({ job, long = false }: { job: Job; long?: boolean }) {
  const when = job.firstPosted ? new Date(job.firstPosted + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  if (job.freshness === "new")
    return <span className="chip !border-transparent !bg-emerald-600 !text-white" title="First time this role has been posted. Apply early.">Brand new</span>;
  if (job.freshness === "repost")
    return <span className="chip !border-amber-500 !text-amber-700 dark:!text-amber-300" title={`This role was up before${when ? ` (first seen ${when})` : ""} and was taken down and posted again.`}>Reposted{job.reposts > 1 ? ` ${job.reposts}×` : ""}{long && when ? `, first up ${when}` : ""}</span>;
  if (job.freshness === "old" && when)
    return <span className="chip" title="The company lists this as posted weeks before we found it. It may already have lots of applicants.">Posted {when}</span>;
  return null;
}
