"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { readSpot, type ReturnSpot } from "@/components/useSearch";
import { noteApply } from "@/components/ApplyPrompt";
import Logo from "@/components/Logo";
import JobDetails from "@/components/JobDetails";
import ReportRole from "@/components/ReportRole";
import FitFeedback from "@/components/FitFeedback";
import ShareRole from "@/components/ShareRole";
import PeopleFinder from "@/components/PeopleFinder";
import { RoleRow } from "@/components/RoleTile";
import ExperienceMatch from "@/components/ExperienceMatch";
import { BookmarkIcon, CloseChip, ReachBadge, fitLabel, payOf } from "@/components/JobCard";
import { Icon, type IconName } from "@/components/PageHeader";
import { connectionsAt } from "@/lib/network";
import { LEVEL_NAMES, levelOf, makeCtx, score } from "@/lib/score";
import { calForApplied, calForSaved, isApplyReminder, today, useApps, useCal, useConnections, useContacts, useProfile, useUnsave, type Application } from "@/lib/store";
import { windows } from "@/lib/timing";
import { REACH, type Company, type Job, type Path, type Season, expLabel, expRange, FIT_MAX } from "@/lib/types";

// "New York New York United States" -> "New York, New York, United States" when a board drops the commas
function placeText(loc: string) {
  if (!loc || /[,;|]/.test(loc)) return loc;
  return loc.replace(/\s+(United States|USA|US)$/i, ", $1").replace(/^(New York|San Francisco|Los Angeles|Chicago|Seattle|Boston|Austin|Houston|Dallas|Denver|Atlanta|Miami|Charlotte|Washington)\s+(?=[A-Z])/, "$1, ");
}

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
          <button onClick={() => setOpen(!open)} className="tap justify-end text-right font-medium underline decoration-dotted underline-offset-4" title="Show where the posting says this">{value}</button>
        ) : (
          <span className="text-right text-muted">{value}</span>
        )}
      </div>
      {open && quote && <p className="mt-1 rounded-lg bg-accent-soft p-2 text-xs">From the posting: &ldquo;{quote}&rdquo;</p>}
    </div>
  );
}

export default function JobView({ job, company, description, paths, seasons, similar = [] }: { job: Job; company: Company | null; description: string; paths: Path[]; seasons: Season[]; similar?: Job[] }) {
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
  // Timing for this role's own cycle: a summer 2027 internship is for the class of 2028, whatever year you are
  const timing = path ? windows(seasons, [path.id], [levelOf(job)], job.classYear || profile?.classYear || "") : [];

  const base = (): Application => ({ jobId: job.id, company: job.company, title: job.title, url: job.url, closes: deadline, stage: "Saved", savedOn: today(), ...(job.closeEst ? { est: job.closeEst } : {}) });
  const addCal = (items: ReturnType<typeof calForSaved>) => setCal([...cal, ...items.filter((i) => !cal.some((c) => c.id === i.id))]);
  const { remove: unsave } = useUnsave();
  // Tap Save again to take it back off (only while it's just saved; applied roles live in the tracker)
  const save = () => { if (!app) { const a = base(); setApps([...apps, a]); addCal(calForSaved(a, job.closeEst)); } else if (app.stage === "Saved") unsave(job.id); };
  const locked = !!app && app.stage !== "Saved";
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
    ["Career path", s.parts.path, FIT_MAX.path], ["Title says it", s.parts.search, FIT_MAX.search], ["Level and class year", s.parts.level, FIT_MAX.level],
    ["Your experience", s.parts.experience, FIT_MAX.experience], ["Location", s.parts.location, FIT_MAX.location], ["Eligibility", s.parts.eligibility, FIT_MAX.eligibility],
    ["Company or industry you picked", s.parts.company, FIT_MAX.company], ["How fresh", Math.max(0, s.parts.timing ?? 0), FIT_MAX.timing],
  ];

  const day = (d?: string) => (d && /^\d{4}-\d\d-\d\d/.test(d) ? new Date(`${d.slice(0, 10)}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : d || "");
  const mode = job.facts?.work_mode?.[0];
  const sponsor = job.facts?.sponsorship?.[0];
  const info: [IconName, React.ReactNode][] = [
    ["pin", placeText(job.location) || "Location not listed"],
    ...(mode ? [["laptop", mode[0].toUpperCase() + mode.slice(1)] as [IconName, React.ReactNode]] : []),
    ...(job.level ? [["briefcase", `${LEVEL_NAMES[job.level]}${job.term ? `, ${job.term}` : ""}`] as [IconName, React.ReactNode]] : []),
    ...(pay ? [["cash", <b key="p" className="font-semibold">{pay}</b>] as [IconName, React.ReactNode]] : []),
    ...(job.classYear ? [["cap", `Class of ${job.classYear}`] as [IconName, React.ReactNode]] : []),
    ...(sponsor ? [["globe", sponsor === "yes" ? "Sponsors visas" : "No visa sponsorship"] as [IconName, React.ReactNode]] : []),
    ...(known.length ? [["people", <b key="k" className="font-semibold text-accent">You know {known.length} here</b>] as [IconName, React.ReactNode]] : []),
  ];
  const isApplied = !!app && app.stage !== "Saved";
  const c = 2 * Math.PI * 16;

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <BackLink />

        <div className="card @container overflow-hidden !rounded-[20px]">
          <div className="flex flex-col @2xl:flex-row">
            <div className="min-w-0 flex-1 p-6 sm:p-7">
              <div className="flex flex-wrap items-center gap-2">
                <ReachBadge reach={job.reach} /><span className="chip" title={job.yearsQuote ? `From the posting: "${job.yearsQuote.slice(0, 220)}"` : "The posting doesn't say how many years it wants."}>{expLabel(expRange(job))}</span>
                <CloseChip deadline={deadline} est={job.closeEst} />
                {job.freshness === "new" && <span className="chip font-semibold" style={{ color: "var(--good)" }}>New this week</span>}
                {job.freshness === "repost" && <span className="chip" style={{ color: "var(--warn)" }}>Reposted</span>}
                {app && <span className="chip chip-on font-semibold">{app.stage}</span>}
              </div>
              <div className="mt-4 flex items-start gap-4">
                <Logo name={job.company} domain={job.domain} size={68} />
                <div className="min-w-0 flex-1">
                  <h1 className="!text-[clamp(1.6rem,1.2rem+1.4vw,2.1rem)]">{job.title}</h1>
                  <div className="mt-1.5 text-[17px]">
                    <Link href={`/companies/${job.companySlug}`} className="font-semibold hover:underline">{job.company}</Link>
                    {(job.industry || company?.industry) && <span className="text-muted"> · {job.industry || company?.industry}</span>}
                    {company?.size && !/unknown/i.test(company.size) && <span className="text-muted"> · {company.size}</span>}
                  </div>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 @md:grid-cols-2">
                {info.map(([icon, text], i) => <span key={i} className="flex min-w-0 items-center gap-2.5 text-[16px]"><Icon name={icon} className="h-5 w-5 text-faint" /><span>{text}</span></span>)}
              </div>
              {job.paths.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">{job.paths.map((p) => <Link key={p} href={`/paths/${p}`} className="chip hover:text-ink">{paths.find((x) => x.id === p)?.name ?? p}</Link>)}</div>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-line pt-5">
                {isApplied
                  ? <Link href="/tracker" className="btn btn-primary !px-6 !py-3 !text-[16.5px]">Open in tracker</Link>
                  : <a href={job.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply(job)} className="btn btn-primary hidden !px-6 !py-3 !text-[16.5px] sm:inline-flex">Apply on {job.company}&apos;s site<Icon name="out" className="h-[18px] w-[18px]" /></a>}
                <button className={`btn hidden !py-3 sm:inline-flex ${app ? "!border-transparent !bg-accent-soft !text-accent !opacity-100" : ""}`} onClick={save} disabled={locked} aria-pressed={!!app} title={app && !locked ? "Remove from saved" : undefined}><BookmarkIcon on={!!app} />{locked ? "In tracker" : app ? "Saved" : "Save"}</button>
                {!isApplied && <button className="btn !py-3" onClick={applied}><Icon name="check" className="h-[18px] w-[18px]" />I applied</button>}
                <ShareRole id={job.id} title={job.title} company={job.company} />
              </div>
              <p className="mt-3.5 text-[14.5px] text-muted">
                {job.freshness === "new" && <>First time this role has been posted. We found it {day(job.firstSeen)}, and early applicants get read first. </>}
                {job.freshness === "repost" && <>This role was up before (first seen {day(job.firstPosted)}), taken down, and posted again{job.reposts > 1 ? ` ${job.reposts} times` : ""}. They may still be looking, or it may always be open. </>}
                {job.freshness === "old" && <>{job.company} lists this as posted {day(job.posted)}; we found it {day(job.firstSeen)}. It may already have a lot of applicants. </>}
                {!job.freshness && <>We found this on {day(job.firstSeen)}{job.posted && job.posted !== job.firstSeen ? `, and ${job.company} lists it as posted ${day(job.posted)}` : ""}. </>}
                Checked twice a day.
              </p>
            </div>

            <div className="match flex flex-col justify-center gap-5 p-6 @2xl:w-[272px] @2xl:shrink-0">
              <div className="flex items-center gap-4">
                <div className="relative h-[96px] w-[96px] shrink-0">
                  <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
                    <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="3.6" />
                    <circle cx="20" cy="20" r="16" fill="none" stroke="var(--pop)" strokeWidth="3.6" strokeDasharray={`${(s.fit / 100) * c} ${c}`} strokeLinecap="round" />
                  </svg>
                  <span className="display tabular absolute inset-0 grid place-items-center text-[30px] font-extrabold">{s.fit}</span>
                </div>
                <div><div className="display text-[22px] font-extrabold leading-tight tracking-tight">{fitLabel(s.fit)}</div><div className="mt-0.5 text-[14.5px] opacity-75">{profile ? "for you" : "before your setup"}</div></div>
              </div>
              <ul className="space-y-2.5">
                {parts.map(([label, v, max]) => (
                  <li key={label} className="text-[14px]">
                    <div className="flex justify-between gap-2"><span className="opacity-85">{label}</span><span className="tabular opacity-70">{Math.round(v)}/{max}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-current/15"><div className="h-full rounded-full bg-pop" style={{ width: `${(v / max) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
              {!profile && <Link href="/onboarding" className="rounded-xl bg-pop px-4 py-2.5 text-center text-[15px] font-bold text-pop-ink">Set up your search</Link>}
            </div>
          </div>
        </div>

        <JobDetails job={job} company={company} description={description} profile={profile}
          fit={<ExperienceMatch job={job} profile={profile} description={description} />} />
        <div className="space-y-2 px-1"><FitFeedback job={job} /><ReportRole jobId={job.id} /></div>
        {similar.length >= 2 && (
          <section className="pt-2">
            <h2 className="!text-[20px]">More roles like this</h2>
            <p className="mt-1 text-[15px] text-muted">Same kind of role at other companies, posted in the last two months. Save the ones you&apos;d apply to.</p>
            <RoleRow jobs={similar} from={job.id} />
          </section>
        )}
      </div>

      <aside className="space-y-5 [&_.text-xs]:text-[14px] [&_.text-sm]:text-[15.5px]">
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

        <div id="people" className="panel scroll-mt-24 p-5">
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
          <PeopleFinder key={`${profile?.school ?? ""}|${path?.id ?? ""}`} company={job.company} li={company?.li} pathName={path?.name ?? ""} school={profile?.school ?? ""} employers={profile?.resume?.employers ?? []} />
          <p className="mt-2 text-xs text-muted">Message templates are on the <Link href="/network" className="text-accent">Network</Link> page.</p>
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
                <div className="text-muted">Best time to network: {new Date(`${w.networkFrom}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} to {new Date(`${w.networkUntil}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.</div>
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

      {!isApplied && (
        <div className="fixed inset-x-0 bottom-[62px] z-20 flex gap-2 border-t border-line bg-card/95 px-4 py-2.5 backdrop-blur sm:hidden">
          <button className="btn !px-3.5" onClick={save} disabled={locked} aria-pressed={!!app} aria-label={locked ? "In your tracker" : app ? "Saved. Tap to remove" : "Save"}><BookmarkIcon on={!!app} /></button>
          <ShareRole id={job.id} title={job.title} company={job.company} icon />
          <a href={job.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply(job)} className="btn btn-primary flex-1">Apply<Icon name="out" className="h-4 w-4" /></a>
        </div>
      )}
    </div>
  );
}

// Back to exactly where the role was opened from: the same search, filters, page and scroll spot. Falls back to
// the Jobs page for a role opened straight from a link or a search engine.
function BackLink() {
  const router = useRouter();
  const [spot, setSpot] = useState<ReturnSpot | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable after mount
  useEffect(() => setSpot(readSpot()), []);
  const u = spot ? new URL(spot.url, "https://x") : null;
  const label = !u ? "Jobs" : u.pathname === "/jobs" ? (u.searchParams.get("q") || u.searchParams.get("f") ? "Back to results" : "Back to jobs")
    : u.pathname === "/" ? "Back home" : u.pathname.startsWith("/companies/") ? "Back to the company" : u.pathname.startsWith("/calendar") ? "Back to calendar"
    : u.pathname.startsWith("/tracker") ? "Back to tracker" : "Back";
  return (
    <a href={spot?.url ?? "/jobs"} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-muted hover:text-ink"
      onClick={(e) => { if (!spot) return; e.preventDefault(); router.push(spot.url, { scroll: false }); }}>
      <Icon name="chevron" className="h-4 w-4 rotate-180" />{label}
    </a>
  );
}
