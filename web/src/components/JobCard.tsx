"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import { noteApply } from "@/components/ApplyPrompt";
import { Icon, type IconName } from "@/components/PageHeader";
import type { PathInfo } from "@/lib/lines";
import { LEVEL_NAMES } from "@/lib/score";
import { connectionsAt } from "@/lib/network";
import { calForSaved, today, useApps, useCal, useConnections, useHidden, useUnsave, type Application, type Hidden } from "@/lib/store";
import { track } from "@/lib/track";
import { useState } from "react";
import { REACH, expLabel, expRange, type Job, type Scored } from "@/lib/types";
import { WhyNot } from "./FitFeedback";

export const REACH_COLOR: Record<string, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export function ReachBadge({ reach, years }: { reach: Scored["reach"]; years?: string }) {
  const r = REACH[reach] ?? REACH.student;
  return (
    <span className="chip" title={r.help} style={{ color: REACH_COLOR[reach], background: "color-mix(in srgb, currentColor 9%, var(--card))" }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
      {r.label}
      {years !== undefined && years !== "" ? <span className="opacity-80">({years === "0" ? "no experience" : `${years}+ yrs`})</span> : null}
    </span>
  );
}

// What the number means in words. Matches in your paths mostly land 60 to 90; 85+ is the top slice.
export const fitLabel = (fit: number) => (fit >= 85 ? "Great fit" : fit >= 70 ? "Good fit" : fit >= 55 ? "Worth a look" : "Long shot");
export const fitColor = (fit: number) => (fit >= 85 ? "var(--good)" : fit >= 70 ? "var(--accent)" : fit >= 55 ? "var(--warn)" : "var(--muted)");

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
      {label && <span className="text-[11.5px] font-bold" style={{ color }}>{fitLabel(fit)}</span>}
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
  // Tapping Saved again takes it back off, as long as it's only saved. Applied roles are managed in the tracker.
  const { remove } = useUnsave();
  const toggle = () => {
    if (!saved) return save();
    if (saved.stage !== "Saved") return;
    remove(job.id);
  };
  const locked = !!saved && saved.stage !== "Saved";
  return { saved, save, toggle, locked };
}

export function BookmarkIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3.5h12v17l-6-4-6 4z" /></svg>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const MODE: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On site", "on-site": "On site", in_person: "On site" };

function Info({ icon, children, title }: { icon: IconName; children: React.ReactNode; title?: string }) {
  return <span className="flex min-w-0 items-start gap-2.5 text-[15.5px]" title={title}><Icon name={icon} className="mt-[2px] h-[19px] w-[19px] text-faint" /><span className="min-w-0 break-words leading-snug">{children}</span></span>;
}

// The dark panel: the fit score as a ring, a plain label, and the top reasons
function Match({ fit, reasons }: { fit: number; reasons: string[] }) {
  const c = 2 * Math.PI * 16;
  return (
    <div className="match flex items-center gap-4 px-5 py-3.5 @2xl:w-[216px] @2xl:shrink-0 @2xl:flex-col @2xl:justify-center @2xl:gap-2.5 @2xl:px-4 @2xl:py-5 @2xl:text-center">
      <div className="relative h-[60px] w-[60px] shrink-0 @2xl:h-[92px] @2xl:w-[92px]" title={`${fit}% fit to your setup`}>
        <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="3.6" />
          <circle cx="20" cy="20" r="16" fill="none" stroke="var(--pop)" strokeWidth="3.6" strokeDasharray={`${(fit / 100) * c} ${c}`} strokeLinecap="round" />
        </svg>
        <span className="display tabular absolute inset-0 grid place-items-center text-[19px] font-extrabold @2xl:text-[28px]">{fit}<span className="sr-only">% fit</span></span>
      </div>
      <div className="min-w-0">
        <div className="display text-[16.5px] font-extrabold tracking-tight @2xl:text-[18px]">{fitLabel(fit)}</div>
        <ul className="mt-1 space-y-1 text-[13.5px] opacity-85 @2xl:mt-2.5 @2xl:text-left">
          {reasons.slice(0, 3).map((r, i) => (
            <li key={r} className={`items-start gap-1.5 ${i ? "hidden @2xl:flex" : "flex"}`}><Icon name="check" className="mt-[3px] h-3.5 w-3.5 text-pop" /><span>{cap(r)}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// One role, with everything a student decides on: what, where, pay, timing, and how well it fits
// What a hidden card shrinks to, so it can be undone right there
function HiddenBar({ job, hidden, setHidden, onUndo }: { job: Scored; hidden: Hidden; setHidden: (h: Hidden) => void; onUndo: () => void }) {
  const allCo = (hidden.companies ?? []).includes(job.companySlug);
  const hideCo = () => { setHidden({ ...hidden, companies: [...new Set([...(hidden.companies ?? []), job.companySlug])] }); track("hide", job.id, { what: "company" }); };
  return (
    <div className="card space-y-2 !rounded-[18px] px-5 py-3 text-[14.5px] text-muted">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="basis-full sm:basis-auto sm:flex-1">{allCo ? `Hidden every role at ${job.company}.` : `Hidden: ${job.title}.`} Only you see this.</span>
        {!allCo && <button className="font-semibold text-ink hover:underline" onClick={hideCo}>Hide all from {job.company}</button>}
        <button className="font-semibold text-accent hover:underline" onClick={onUndo}>Undo</button>
      </div>
      <WhyNot job={job} onWhy={(w) => { if (w === "company" && !allCo) hideCo(); }} />
    </div>
  );
}

export default function JobCard({ job }: { job: Scored; info?: PathInfo; selected?: boolean; onSelect?: (j: Scored) => void }) {
  const { saved, toggle, locked } = useSave(job);
  const [hidden, setHidden] = useHidden();
  const [justHid, setJustHid] = useState(false);
  const isHidden = (hidden.jobs ?? []).includes(job.id) || (hidden.companies ?? []).includes(job.companySlug);
  const [conns] = useConnections();
  const known = conns.length ? connectionsAt(job.company, conns).length : 0;
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const sponsor = job.facts?.sponsorship?.[0];
  const pay = payOf(job.facts);
  const mode = MODE[(job.facts?.work_mode?.[0] ?? "").toLowerCase()];
  const loc = (job.location || "").replace(/,?\s*(United States( of America)?|USA|US)$/i, "").replace(/^(US|USA),\s*/i, "").trim();
  const where = loc.length > 48 ? loc.slice(0, 48) + "…" : loc;
  const posted = ago(job.firstPosted || (job.posted && job.posted < job.firstSeen ? job.posted : job.firstSeen));
  const applied = saved && saved.stage !== "Saved";
  const about = [job.industry, job.size && !/unknown/i.test(job.size) ? job.size : ""].filter(Boolean).join(" · ");
  const hide = () => { setHidden({ ...hidden, jobs: [...new Set([...(hidden.jobs ?? []), job.id])] }); setJustHid(true); track("hide", job.id, { what: "role" }); };
  const undo = () => setHidden({ jobs: (hidden.jobs ?? []).filter((x) => x !== job.id), companies: (hidden.companies ?? []).filter((x) => x !== job.companySlug) });
  // Hidden before this visit: gone. Hidden just now: a bar with Undo, until they leave the page
  if (isHidden) return justHid ? <HiddenBar job={job} hidden={hidden} setHidden={setHidden} onUndo={undo} /> : null;

  return (
    <article className="card lift @container overflow-hidden !rounded-[18px]">
      <div className="flex flex-col @2xl:flex-row">
        <div className="min-w-0 flex-1 p-5">
          <div className="flex flex-wrap items-center gap-2">
            {job.freshness !== "old" && <span className="text-[14px] font-medium text-muted">{posted}</span>}
            <Freshness job={job} />
            <ReachBadge reach={job.reach} />
            <CloseChip deadline={deadline} est={job.closeEst} />
            {applied && <span className="chip chip-on font-semibold">{saved.stage}</span>}
          </div>

          <div className="mt-3.5 flex items-start gap-4">
            <Logo name={job.company} domain={job.domain} size={60} />
            <div className="min-w-0 flex-1">
              <Link href={`/jobs/${job.id}`} className="display block text-[21px] font-extrabold leading-tight tracking-tight text-ink hover:text-accent @2xl:text-[23px]">{job.title}</Link>
              <div className="mt-1 text-[16px]">
                <Link href={`/companies/${job.companySlug}`} className="font-semibold hover:underline">{job.company}</Link>
                {about && <span className="text-muted"> · {about}</span>}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 @md:grid-cols-2 @4xl:grid-cols-3">
            {where && <Info icon="pin" title={job.location}>{where}</Info>}
            {mode && <Info icon="laptop">{mode}</Info>}
            {job.level && <Info icon="briefcase">{LEVEL_NAMES[job.level]}{job.term ? `, ${job.term}` : ""}</Info>}
            {(() => { const r = expRange(job); return <Info icon="clock" title={job.yearsQuote ? `From the posting: "${job.yearsQuote.slice(0, 220)}"` : "The posting doesn't say how many years it wants."}>
              <span className={r && r.min >= 2 ? "font-semibold text-warn" : r ? "font-semibold" : "text-muted"}>{expLabel(r)}</span></Info>; })()}
            {pay && <Info icon="cash" title={job.facts.pay_min?.[1]}><b className="font-semibold">{pay}</b></Info>}
            {job.classYear && <Info icon="cap">Class of {job.classYear}</Info>}
            {sponsor === "yes" && <Info icon="globe" title={job.facts.sponsorship[1]}>Sponsors visas</Info>}
            {sponsor === "no" && <Info icon="globe" title={job.facts.sponsorship[1]}>No visa sponsorship</Info>}
            {known > 0 && <Info icon="people" title="From your LinkedIn connections"><b className="font-semibold text-accent">You know {known} here</b></Info>}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button onClick={toggle} disabled={locked} aria-pressed={!!saved} aria-label={locked ? "In your tracker" : saved ? "Saved. Tap to remove" : "Save this role"} title={saved && !locked ? "Remove from saved" : undefined} className={`btn !px-3.5 ${saved ? "!border-transparent !bg-accent-soft !text-accent !opacity-100" : ""}`}>
              <BookmarkIcon on={!!saved} />{saved ? "Saved" : "Save"}
            </button>
            <Link href={`/jobs/${job.id}`} className="btn">Details</Link>
            {!saved && <button onClick={hide} className="btn !border-transparent !bg-transparent !px-2.5 text-muted hover:!text-ink" title="Hide this role from your feed. Only you see this change.">Not for me</button>}
            {applied
              ? <Link href="/tracker" className="btn ml-auto">Open in tracker</Link>
              : <a href={job.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply(job)} className="btn btn-primary ml-auto !px-5">Apply<Icon name="out" className="h-4 w-4" /></a>}
          </div>
        </div>
        <Match fit={job.fit} reasons={job.reasons ?? []} />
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
