"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import type { PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { connectionsAt } from "@/lib/network";
import { calForSaved, today, useApps, useCal, useConnections, type Application } from "@/lib/store";
import { REACH, type Job, type Scored } from "@/lib/types";

export const REACH_COLOR: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export function ReachBadge({ reach, years }: { reach: Scored["reach"]; years?: string }) {
  const r = REACH[reach] ?? REACH.student;
  return (
    <span className="chip" title={r.help} style={{ color: REACH_COLOR[reach], background: "color-mix(in srgb, currentColor 9%, var(--card))" }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
      {r.label}
      {years !== undefined && years !== "" && <span className="opacity-80">({years === "0" ? "no experience" : `${years}+ yrs`})</span>}
    </span>
  );
}

export const fitLabel = (fit: number) => (fit >= 80 ? "Strong fit" : fit >= 65 ? "Good fit" : fit >= 50 ? "Fair fit" : "Long shot");
export const fitColor = (fit: number) => (fit >= 80 ? "var(--good)" : fit >= 65 ? "var(--accent)" : fit >= 50 ? "var(--warn)" : "var(--muted)");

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

const TINT = (c: string) => ({ color: c, background: `color-mix(in srgb, ${c} 9%, var(--card))` });
const shortDate = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Closing date, honest about how sure we are: stated dates are plain, estimates say "likely" and why
export function CloseChip({ deadline, est }: { deadline: string; est?: import("@/lib/types").CloseEst }) {
  const left = daysLeft(deadline);
  if (left !== null) {
    if (left < 0) return null;
    return <span className="chip" title="Closing date stated in the posting" style={left <= 7 ? TINT("var(--bad)") : undefined}>{left === 0 ? "Closes today" : `Closes in ${left}d`}</span>;
  }
  if (est?.rolling) return <span className="chip" title={est.why} style={TINT("var(--warn)")}>Rolling, apply early</span>;
  if (est?.d && est.c === "medium") return <span className="chip" title={est.why}>Likely closes ~{shortDate(est.d)}</span>;
  if (est?.d && est.c === "low" && (daysLeft(est.d) ?? 99) <= 10) return <span className="chip" title={est.why} style={TINT("var(--warn)")}>Could close soon</span>;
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

export default function JobCard({ job, selected, onSelect }: { job: Scored; info?: PathInfo; selected?: boolean; onSelect?: (j: Scored) => void }) {
  const { saved, save } = useSave(job);
  const [conns] = useConnections();
  const known = conns.length ? connectionsAt(job.company, conns).length : 0;
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const sponsor = job.facts?.sponsorship?.[0];
  const pay = payOf(job.facts);
  const where = job.location ? (job.location.length > 40 ? job.location.slice(0, 40) + "…" : job.location) : "";
  const posted = ago(job.firstPosted || (job.posted && job.posted < job.firstSeen ? job.posted : job.firstSeen));

  const open = (e: React.MouseEvent) => {
    if (!onSelect || e.metaKey || e.ctrlKey || window.matchMedia("(max-width: 1279px)").matches) return;
    e.preventDefault();
    onSelect(job);
  };

  // One row in a list. Click anywhere: preview beside the list on wide screens, the full page elsewhere.
  return (
    <article className={`group relative flex gap-3 px-4 py-3.5 transition-colors ${selected ? "hover:bg-sunk xl:bg-accent-soft xl:shadow-[inset_3px_0_0_var(--accent)] xl:hover:bg-accent-soft" : "hover:bg-sunk"}`}>
      <Link href={`/jobs/${job.id}`} onClick={open} aria-label={`${job.title} at ${job.company}`} className="absolute inset-0" />
      <Logo name={job.company} domain={job.domain} size={44} />
      <div className="min-w-0 flex-1">
        <Link href={`/jobs/${job.id}`} onClick={open} className="relative z-[1] block text-[15.5px] font-semibold leading-snug text-ink group-hover:underline group-hover:underline-offset-2">{job.title}</Link>
        <div className="mt-0.5 text-[14px]">
          <Link href={`/companies/${job.companySlug}`} className="relative z-[1] hover:underline">{job.company}</Link>
        </div>
        <div className="flex flex-wrap gap-x-3 text-[13.5px] text-muted">
          {where && <span>{where}</span>}
          {job.level && <span>{LEVEL_NAMES[job.level]}{job.term ? `, ${job.term}` : ""}</span>}
          {pay && <span className="font-medium text-ink" title={job.facts.pay_min?.[1]}>{pay}</span>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Freshness job={job} />
          <ReachBadge reach={job.reach} years={job.years} />
          <CloseChip deadline={deadline} est={job.closeEst} />
          {known > 0 && <span className="chip chip-on" title="From your LinkedIn connections">You know {known} here</span>}
          {job.classYear && <span className="chip">Class of {job.classYear}</span>}
          {sponsor === "no" && <span className="chip" title={job.facts.sponsorship[1]}>No visa sponsorship</span>}
          {sponsor === "yes" && <span className="chip" title={job.facts.sponsorship[1]}>Sponsors visas</span>}
          {job.freshness !== "old" && <span className="text-[12.5px] text-faint">{posted}</span>}
        </div>
      </div>
      <div className="relative z-[1] flex shrink-0 flex-col items-end justify-between">
        <div className="rounded-lg px-2 py-1 text-center leading-tight" title={`${job.fit}% fit to your setup`} style={{ color: fitColor(job.fit), background: `color-mix(in srgb, ${fitColor(job.fit)} 10%, var(--card))` }}>
          <div className="tabular text-[15px] font-bold">{job.fit}%</div>
          <div className="text-[10.5px] font-semibold">{fitLabel(job.fit).toLowerCase()}</div>
        </div>
        <button onClick={save} aria-label={saved ? "Saved to tracker" : "Save to tracker"} title={saved ? "Saved" : "Save to tracker"}
          className={`-mb-1 -mr-1.5 grid h-8 w-8 place-items-center rounded-full ${saved ? "text-accent" : "text-faint hover:bg-line hover:text-ink"}`}>
          <BookmarkIcon on={!!saved} />
        </button>
      </div>
    </article>
  );
}

// Brand new vs reposted vs an old posting we just found, so students know who's actually early
export function Freshness({ job, long = false }: { job: Job; long?: boolean }) {
  const when = job.firstPosted ? new Date(job.firstPosted + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  if (job.freshness === "new")
    return <span className="chip font-semibold" style={TINT("var(--good)")} title="First time this role has been posted. Apply early.">New</span>;
  if (job.freshness === "repost")
    return <span className="chip" style={TINT("var(--warn)")} title={`This role was up before${when ? ` (first seen ${when})` : ""} and was taken down and posted again.`}>Reposted{job.reposts > 1 ? ` ${job.reposts}×` : ""}{long && when ? `, first up ${when}` : ""}</span>;
  if (job.freshness === "old" && when)
    return <span className="chip" title="The company lists this as posted weeks before we found it. It may already have lots of applicants.">Posted {when}</span>;
  return null;
}
