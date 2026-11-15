"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { noteApply } from "@/components/ApplyPrompt";
import Logo from "@/components/Logo";
import ExperienceMatch from "@/components/ExperienceMatch";
import { CloseChip, FitRing, ReachBadge, payOf } from "@/components/JobCard";
import { connectionsAt, whoToContact } from "@/lib/network";
import { LEVEL_NAMES, levelOf, makeCtx, score } from "@/lib/score";
import { calForApplied, calForSaved, isApplyReminder, today, useApps, useCal, useConnections, useContacts, useProfile, type Application } from "@/lib/store";
import { windows } from "@/lib/timing";
import { REACH, type Company, type Job, type Path, type Season } from "@/lib/types";

const FACT_ROWS: [string, string, (v: string) => string][] = [
  ["sponsorship", "Visa sponsorship", (v) => (v === "yes" ? "Yes" : "No")],
  ["deadline", "Apply by", (v) => v],
  ["class_year", "Graduating class", (v) => v],
  ["gpa_min", "Minimum GPA", (v) => v],
  ["work_mode", "Where you work", (v) => v[0].toUpperCase() + v.slice(1)],
  ["office_days", "Days in office", (v) => `${v} a week`],
  ["start_date", "Start date", (v) => v],
  ["converts_full_time", "Can convert to full-time", (v) => (v === "yes" ? "Yes" : "No")],
];

function Fact({ label, value, quote }: { label: string; value: string; quote?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line py-2 last:border-0">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted">{label}</span>
        {quote ? (
          <button onClick={() => setOpen(!open)} className="text-right font-medium underline decoration-dotted underline-offset-4" title="Show where the posting says this">{value}</button>
        ) : (
          <span className="text-right text-muted">{value}</span>
        )}
      </div>
      {open && quote && <p className="mt-1 rounded-lg bg-accent-soft p-2 text-xs">From the posting: &ldquo;{quote}&rdquo;</p>}
    </div>
  );
}

export default function JobView({ job, company, description, paths, seasons }: { job: Job; company: Company | null; description: string; paths: Path[]; seasons: Season[] }) {
  const [profile] = useProfile();
  const [apps, setApps] = useApps();
  const [cal, setCal] = useCal();
  const [conns] = useConnections();
  const [contacts, setContacts] = useContacts();
  const s = useMemo(() => score(job, makeCtx(profile, paths, null)), [job, profile, paths]);
  const app = apps.find((a) => a.jobId === job.id);
  const path = paths.find((p) => p.id === job.paths[0]);
  const deadline = job.closes || job.facts?.deadline?.[0] || "";
  const pay = payOf(job.facts);
  const known = connectionsAt(job.company, conns);
  const who = whoToContact(job.company, path?.name ?? "the team", path?.searchTerms[0] ?? path?.name ?? "", profile?.school ?? "", profile?.resume?.employers ?? []);
  const timing = path ? windows(seasons, [path.id], [levelOf(job)], profile?.classYear ?? "") : [];

  const base = (): Application => ({ jobId: job.id, company: job.company, title: job.title, url: job.url, closes: deadline, stage: "Saved", savedOn: today(), ...(job.closeEst ? { est: job.closeEst } : {}) });
  const addCal = (items: ReturnType<typeof calForSaved>) => setCal([...cal, ...items.filter((i) => !cal.some((c) => c.id === i.id))]);
  const save = () => { if (!app) { const a = base(); setApps([...apps, a]); addCal(calForSaved(a, job.closeEst)); } };
  const applied = () => {
    const a = { ...(app ?? base()), stage: "Applied" as const, appliedOn: today() };
    setApps([...apps.filter((x) => x.jobId !== job.id), a]);
    const kept = cal.filter((c) => !isApplyReminder(c, job.id));
    setCal([...kept, ...calForApplied(a).filter((i) => !kept.some((c) => c.id === i.id))]);
  };
  const track = (name: string, how: string, link = "") => {
    if (contacts.some((c) => c.id === `${job.id}:${name}`)) return;
    setContacts([...contacts, { id: `${job.id}:${name}`, name, company: job.company, role: "", how, stage: "To contact", lastTouch: today(), link, jobId: job.id }]);
  };

  const parts: [string, number, number][] = [
    ["Career path", s.parts.path, 35], ["Your experience", s.parts.experience, 15], ["Your search", s.parts.search, 10], ["Location", s.parts.location, 15],
    ["Level and class year", s.parts.level, 15], ["Eligibility", s.parts.eligibility, 10], ["Company you follow", s.parts.company, 5],
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <div className="panel overflow-hidden">
          <div className="h-20 bg-brand" />
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="-mt-9 w-fit rounded-2xl bg-card p-1 shadow-[var(--shadow)]"><Logo name={job.company} domain={job.domain} size={64} /></div>
          <div className="mt-3 flex gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="!text-[clamp(1.35rem,1.1rem+1vw,1.75rem)]">{job.title}</h1>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[16px] text-muted"><Link href={`/companies/${job.companySlug}`} className="font-medium text-ink hover:underline">{job.company}</Link><span>{job.location || "Location not listed"}</span></div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <ReachBadge reach={job.reach} years={job.years} />
                {job.level && <span className="chip">{LEVEL_NAMES[job.level]}{job.term ? `, ${job.term}` : ""}</span>}
                <CloseChip deadline={deadline} est={job.closeEst} />
                {pay && <span className="chip">{pay}</span>}
                {job.paths.map((p) => <Link key={p} href={`/paths/${p}`} className="chip hover:text-ink">{paths.find((x) => x.id === p)?.name ?? p}</Link>)}
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="order-last ml-auto hidden sm:block"><FitRing fit={s.fit} size={58} label /></span>
            <a href={job.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply(job)} className="btn btn-primary">Apply on {job.company}&apos;s site ↗</a>
            <button className="btn" onClick={save} disabled={!!app}>{app ? `In tracker: ${app.stage}` : "Save to tracker"}</button>
            {app?.stage !== "Applied" && <button className="btn" onClick={applied}>I applied</button>}
          </div>
          <p className="mt-3 text-xs text-muted">
            {job.freshness === "new" && <><b className="text-good">Brand new.</b> First time this role has been posted; we found it {job.firstSeen}. Early applicants get read first. </>}
            {job.freshness === "repost" && <><b className="text-warn">Reposted.</b> This role was up before (first seen {job.firstPosted}) and was taken down and posted again{job.reposts > 1 ? ` ${job.reposts} times` : ""}. It can mean they&apos;re still looking, or that it&apos;s always open. </>}
            {job.freshness === "old" && <><b>Older posting.</b> {job.company} lists it as posted {job.posted}; we found it {job.firstSeen}. It may already have a lot of applicants. </>}
            {!job.freshness && <>We saw this on {job.firstSeen}{job.posted && job.posted !== job.firstSeen ? `, and ${job.company} lists it as posted ${job.posted}` : ""}. </>}
            Checked again three times a day.
          </p>
          </div>
        </div>

        <div className="panel p-5">
          <h2>Why it&apos;s a {s.fit}% fit</h2>
          <div className="mt-3 space-y-2">
            {parts.map(([label, v, max]) => (
              <div key={label} className="grid grid-cols-[150px_1fr_48px] items-center gap-3 text-sm">
                <span className="text-muted">{label}</span>
                <div className="h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-ink" style={{ width: `${(v / max) * 100}%` }} /></div>
                <span className="text-right tabular-nums">{Math.round(v)}/{max}</span>
              </div>
            ))}
          </div>
          {s.reasons.length > 0 && <p className="mt-3 text-sm text-muted">{s.reasons.join(", ")}.</p>}
          {!profile && <p className="mt-3 text-sm text-muted"><Link href="/onboarding" className="text-accent">Set up your search</Link> to score this against your paths.</p>}
        </div>

        <div className="panel p-5">
          <h2>Your experience vs this role</h2>
          <div className="mt-3"><ExperienceMatch job={job} profile={profile} description={description} /></div>
        </div>

        <div className="panel p-5">
          <h2>The posting</h2>
          {description ? (
            <div className="mt-3 max-w-[74ch] whitespace-pre-line text-[15.5px] leading-relaxed">{description}</div>
          ) : (
            <p className="mt-2 text-sm text-muted">We don&apos;t have the full text for this one. <a className="text-accent" href={job.url} target="_blank" rel="noopener noreferrer">Read it on {job.company}&apos;s site ↗</a></p>
          )}
        </div>
      </div>

      <aside className="space-y-5">
        <div className="panel p-5">
          <h2>At a glance</h2>
          <p className="text-xs text-muted">Only what the posting says. Tap an answer to see the exact line.</p>
          <div className="mt-2">
            <Fact label="Fit for students" value={REACH[job.reach].label}
              quote={job.yearsQuote || undefined} />
            <Fact label="Experience asked for" value={job.years === "" ? "Not stated" : job.years === "0" ? "None" : `${job.years}+ years`} quote={job.yearsQuote || undefined} />
            {pay && <Fact label="Pay" value={pay} quote={job.facts?.pay_min?.[1]} />}
            {FACT_ROWS.filter(([k]) => job.facts?.[k]).map(([k, label, fmt]) => (
              <Fact key={k} label={label} value={fmt(job.facts[k][0])} quote={job.facts[k][1]} />
            ))}
            {FACT_ROWS.some(([k]) => !job.facts?.[k]) && (
              <p className="pt-2 text-xs text-faint">Not in the posting: {FACT_ROWS.filter(([k]) => !job.facts?.[k]).map(([, l]) => l.toLowerCase()).join(", ")}.</p>
            )}
          </div>
        </div>

        <div className="panel p-5">
          <h2>Who to reach out to</h2>
          {known.length > 0 ? (
            <div className="mt-2 rounded-lg bg-accent-soft p-3 text-sm">
              <b>You know {known.length} {known.length === 1 ? "person" : "people"} at {job.company}.</b>
              <ul className="mt-1 space-y-1">{known.slice(0, 5).map((k) => (
                <li key={k.url || k.name} className="flex items-center justify-between gap-2">
                  <a href={k.url} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{k.name} <span className="text-muted">{k.position}</span></a>
                  <button className="text-xs text-accent" onClick={() => track(k.name, "Connection", k.url)}>Track</button>
                </li>))}</ul>
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted"><Link href="/network" className="text-accent">Upload your LinkedIn connections</Link> to see who you already know here.</p>
          )}
          <ul className="mt-3 space-y-3">{who.map((w) => (
            <li key={w.who} className="text-sm">
              <a href={w.url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">{w.who} ↗</a>
              <div className="text-xs text-muted">{w.why}</div>
            </li>))}</ul>
          <p className="mt-3 text-xs text-muted">Opens a LinkedIn search in your own account. Message templates are on the <Link href="/network" className="text-accent">Network</Link> page.</p>
        </div>

        {job.closeEst && (
          <div className="panel p-5">
            <h2>When it closes</h2>
            <p className="mt-2 text-sm">
              {job.closeEst.c === "high" ? <>Closes <b>{new Date(`${job.closeEst.d}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric" })}</b>.</>
                : job.closeEst.c === "medium" && job.closeEst.d ? <>Likely closes around <b>{new Date(`${job.closeEst.d}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</b>.</>
                : <>No stated deadline.</>}{" "}
              <span className="text-muted">{job.closeEst.why}</span>
            </p>
            <p className="mt-1.5 text-xs text-muted">{job.closeEst.c === "high" ? "Confidence: high, it's in writing." : job.closeEst.c === "medium" ? "Confidence: medium, based on roles we've watched close." : "Confidence: low. Treat it as apply this week."} Saving it puts the apply day on your calendar.</p>
          </div>
        )}

        {timing.length > 0 && (
          <div className="panel p-5">
            <h2>Timing for {path?.name}</h2>
            {timing.map((w) => (
              <div key={w.level} className="mt-2 text-sm">
                <div><b className="capitalize">{w.status}.</b> {LEVEL_NAMES[w.level]} roles usually open around {new Date(`${w.opens.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long", year: "numeric" })} and close by {new Date(`${w.closes.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}.</div>
                <div className="text-muted">Best time to network: {w.networkFrom} to {w.networkUntil}.</div>
                {w.note && <div className="text-xs text-muted">{w.note}</div>}
              </div>
            ))}
            <p className="mt-2 text-xs text-muted">Typical timing for this path, not a promise for this company.</p>
          </div>
        )}

        {company && (
          <div className="panel p-5">
            <h2><Link href={`/companies/${company.slug}`} className="hover:text-accent">{company.name}</Link></h2>
            <div className="mt-2 text-sm">
              {company.industry && <Fact label="Industry" value={company.industry} />}
              {company.size && <Fact label="Size" value={company.size} />}
              {company.entrySalary && <Fact label="Median entry salary (US Dept. of Labor)" value={`$${Math.round(Number(company.entrySalary) / 1000)}k`} />}
              {company.visaFilings && <Fact label="Business-role visa filings (DOL)" value={company.visaFilings} />}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
