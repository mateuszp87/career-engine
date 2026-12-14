"use client";
import PageHeader, { Icon } from "@/components/PageHeader";
import Logo from "@/components/Logo";
import { CloseChip, daysLeft } from "@/components/JobCard";
import { noteApply, useMarkApplied } from "@/components/ApplyPrompt";
import { useDomains } from "@/lib/useDomains";
import EmailUpdates from "@/components/EmailUpdates";
import FinishSetup from "@/components/FinishSetup";
import Link from "next/link";
import { useEffect, useState } from "react";
import SplitList from "@/components/SplitList";
import { useSearch } from "@/components/useSearch";
import type { PathInfo } from "@/lib/lines";
import { today, useApps, usePrevSeen, useProfile, useSeen, useUnsave, type Application } from "@/lib/store";
import { REACH, type Reach } from "@/lib/types";
import PushOptIn from "@/components/PushOptIn";

const GROUP_HELP: Record<string, string> = {
  "Strong match": "Your paths, in your cities.",
  "Your paths, other cities": "The right kind of role, somewhere you didn't pick.",
  "Worth a look": "Paths right next to yours. People move between these all the time.",
  "Your companies": "Companies you follow, outside your paths.",
};
type View = "rec" | "big" | "saved" | "applied";
const REACH_COLOR: Record<Reach, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };

export default function Feed({ asOf }: { info?: PathInfo; asOf: string }) {
  const [profile, , ready] = useProfile();
  const [seen, setSeen] = useSeen();
  const [since, setSince] = usePrevSeen();
  const [reach, setReach] = useState<Reach[]>(["student", "open", "stretch"]);
  const [tab, setTab] = useState(0);
  const [view, setView] = useState<View>("rec");
  const [apps] = useApps();
  const domains = useDomains();
  const markApplied = useMarkApplied();
  // Remove a saved or applied role, with Undo for a few seconds
  const { remove, undo } = useUnsave();
  const [removed, setRemoved] = useState<{ title: string; g: ReturnType<typeof remove> } | null>(null);
  useEffect(() => { if (!removed) return; const t = setTimeout(() => setRemoved(null), 7000); return () => clearTimeout(t); }, [removed]);
  const drop = (a: Application) => setRemoved({ title: `${a.title} at ${a.company}`, g: remove(a.jobId) });
  const { res, loading, error } = useSearch(
    { profile, mode: "feed", filters: { levels: profile?.levels ?? [], reach, hideNoSponsor: false } },
    ready && !!profile,
  );
  const big = useSearch(
    { profile, mode: "search", bigFirms: true, days: 7, filters: { levels: profile?.levels ?? [], reach: ["student", "open", "stretch"], hideNoSponsor: !!profile?.needsSponsorship, usOnly: profile?.usOnly ?? true } },
    ready && !!profile,
  );
  // Links from notifications and emails open a tab directly: /feed?tab=big
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL once, after mount
    if (t === "big" || t === "saved" || t === "applied") setView(t);
  }, []);
  // First visit of the day: remember the last day they looked, so "new since" holds all day
  useEffect(() => {
    const t = today();
    if (ready && seen !== t) {
      setSince(seen);
      setSeen(t);
    }
  }, [ready, seen, setSeen, setSince]);

  if (ready && !profile)
    return (
      <div className="panel mx-auto mt-6 max-w-lg p-8 text-center">
        <h1 className="!text-2xl">Set up your search first</h1>
        <p className="mt-2 text-muted">Pick your career paths, class year, and cities. It takes two minutes.</p>
        <Link href="/onboarding" className="btn btn-primary mt-5">Set up my search</Link>
      </div>
    );

  const groups = res?.groups?.filter((g) => g.rows.length) ?? [];
  const g = groups[Math.min(tab, Math.max(groups.length - 1, 0))];
  const all = (res?.groups ?? []).flatMap((x) => x.rows);
  const fresh = since ? all.filter((j) => j.firstSeen > since).length : 0;
  const total = (res?.groups ?? []).reduce((n, x) => n + x.count, 0);
  const saved = apps.filter((a) => a.stage === "Saved").sort((a, b) => (a.closes || "9").localeCompare(b.closes || "9") || b.savedOn.localeCompare(a.savedOn));
  const applied = apps.filter((a) => a.stage !== "Saved").sort((a, b) => (b.appliedOn || b.savedOn).localeCompare(a.appliedOn || a.savedOn));
  const soon = saved.filter((a) => a.closes && a.closes >= today()).slice(0, 4);
  const TABS: [View, string, number, "star" | "bookmark" | "send" | "building"][] = [["rec", "Recommended", total, "star"], ["big", "Big firms", big.res?.total ?? 0, "building"], ["saved", "Saved", saved.length, "bookmark"], ["applied", "Applied", applied.length, "send"]];

  return (
    <div>
      <PageHeader title="Jobs"
        sub={<>Ranked by fit to your paths, cities, and class. Updated {/^\d{4}-/.test(asOf) ? new Date(`${asOf.slice(0, 10)}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : asOf}.{fresh > 0 && <b className="ml-1 font-semibold text-ink">{fresh} new since you last looked.</b>}</>} />

      <FinishSetup />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="tabbar max-w-full overflow-x-auto" role="tablist" aria-label="Jobs">
          {TABS.map(([v, label, n, icon]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>
              <Icon name={icon} className="hidden h-[18px] w-[18px] sm:block" />{label}{n > 0 && <span className="tabular text-[13.5px] font-semibold opacity-70">{n.toLocaleString()}</span>}
            </button>
          ))}
        </div>
        {view === "rec" && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Experience level">
            {(Object.keys(REACH) as Reach[]).map((r) => {
              const on = reach.includes(r);
              return (
                <button key={r} title={REACH[r].help} aria-pressed={on} onClick={() => setReach(on ? reach.filter((x) => x !== r) : [...reach, r])}
                  className={`chip !text-[14px] ${on ? "!border-ink/25 !text-ink" : "opacity-60"}`}>
                  <span className="h-2 w-2 rounded-full" style={{ background: REACH_COLOR[r] }} />{REACH[r].label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {view === "rec" && (
            <>
              {error && <div className="card p-4 text-bad">{error}</div>}
              {loading && !res && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
              {groups.length > 0 && (
                <>
                  <nav className="flex gap-2 overflow-x-auto" aria-label="Match groups">
                    {groups.map((x, i) => (
                      <button key={x.name} onClick={() => setTab(i)} aria-pressed={g?.name === x.name} className={`chip shrink-0 !px-3.5 !py-1.5 !text-[14.5px] !font-semibold ${g?.name === x.name ? "chip-on" : ""}`}>
                        {x.name} <span className="tabular font-normal opacity-70">{x.count.toLocaleString()}</span>
                      </button>
                    ))}
                  </nav>
                  {g && (
                    <>
                      <p className="text-[15px] text-muted">{g.name === "Strong match" && !profile?.cities?.length ? "Your paths, anywhere in the US. Add cities to narrow it." : GROUP_HELP[g.name]}{g.count > g.rows.length && <> Showing the top {g.rows.length}. <Link href="/search" className="link">Search all {g.count.toLocaleString()}</Link></>}</p>
                      <SplitList key={g.name} rows={g.rows} />
                    </>
                  )}
                </>
              )}
              {res && !groups.length && (
                <div className="panel p-8 text-center text-muted">Nothing matches yet. Add a path or a city in <Link className="link" href="/onboarding">your preferences</Link>, or turn on Stretch above.</div>
              )}
            </>
          )}

          {view === "big" && (
            <>
              <p className="text-[15px] text-muted">Student roles posted in the last week at well-known firms and the companies you follow, in your paths, newest first.</p>
              <PushOptIn />
              {big.res?.heads && big.res.heads.length > 0 && (
                <section className="panel p-5">
                  <h3>Opening soon</h3>
                  <ul className="mt-2 space-y-2 text-[15px]">
                    {big.res.heads.map((h, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="tabular w-14 shrink-0 font-semibold text-muted">{new Date(`${h.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                        <span>{h.slug ? <Link href={`/companies/${h.slug}`} className="hover:text-accent">{h.text}</Link> : h.text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {big.error && <div className="card p-4 text-bad">{big.error}</div>}
              {big.loading && !big.res && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
              {big.res && (big.res.rows.length
                ? <SplitList key="big" rows={big.res.rows} />
                : <div className="panel p-8 text-center text-muted">No new student roles at big firms this week that fit your levels. Follow more companies in <Link className="link" href="/onboarding">your preferences</Link>.</div>)}
              {big.res && big.res.total > big.res.rows.length && <p className="text-[15px] text-muted">Showing the newest {big.res.rows.length} of {big.res.total}. <Link href="/search?sort=newest" className="link">See all in search</Link></p>}
            </>
          )}

          {removed && (view === "saved" || view === "applied") && (
            <div role="status" className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-[14.5px] text-white">
              <span className="min-w-0 flex-1 truncate">Removed {removed.title}, and its reminders.</span>
              <button className="font-semibold underline" onClick={() => { undo(removed.g); setRemoved(null); }}>Undo</button>
            </div>
          )}
          {view === "saved" && (saved.length ? saved.map((a) => <AppCard key={a.jobId} a={a} domain={domains[a.company.toLowerCase()]} onApplied={() => markApplied(a.jobId)} onRemove={() => drop(a)} />) : (
            <Empty icon="bookmark" title="Nothing saved yet" text="Save a role and it lands here with its deadline on your calendar. Opening a posting to apply saves it too." action={<button className="btn btn-primary" onClick={() => setView("rec")}>See recommended roles</button>} />
          ))}

          {view === "applied" && (applied.length ? applied.map((a) => <AppCard key={a.jobId} a={a} domain={domains[a.company.toLowerCase()]} onRemove={() => drop(a)} />) : (
            <Empty icon="send" title="No applications yet" text="When you come back from a company's site, we ask if you applied. Say yes and the role moves here." action={<button className="btn btn-primary" onClick={() => setView(saved.length ? "saved" : "rec")}>{saved.length ? "Go to saved roles" : "See recommended roles"}</button>} />
          ))}
        </div>

        <aside className="hidden space-y-5 xl:block">
          <section className="panel p-5">
            <h3 className="flex items-center gap-2.5"><span className="icon-chip h-9 w-9"><Icon name="clock" className="h-[18px] w-[18px]" /></span>Closing soon</h3>
            {soon.length ? (
              <ul className="mt-3 space-y-3">
                {soon.map((a) => (
                  <li key={a.jobId} className="flex items-center gap-3">
                    <Logo name={a.company} domain={domains[a.company.toLowerCase()]} size={40} />
                    <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-semibold">{a.title}</div><div className="truncate text-[14px] text-muted">{a.company}</div></div>
                    <span className="tabular shrink-0 text-[14px] font-bold text-bad">{Math.max(0, daysLeft(a.closes) ?? 0)}d</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[15px] text-muted">Saved roles with a deadline show up here, soonest first.</p>}
            {saved.length > 0 && <button className="link mt-3 text-[15px]" onClick={() => setView("saved")}>All {saved.length} saved</button>}
          </section>
          <EmailUpdates compact />
          <section className="panel p-5">
            <h3 className="flex items-center gap-2.5"><span className="icon-chip h-9 w-9"><Icon name="calendar" className="h-[18px] w-[18px]" /></span>Work blocks</h3>
            <p className="mt-2 text-[15px] text-muted">Get calendar invites for a few short sessions a week to apply and follow up.</p>
            <Link href="/calendar?tab=settings#work-blocks" className="btn mt-3 w-full">Set up work blocks</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: "bookmark" | "send"; title: string; text: string; action: React.ReactNode }) {
  return (
    <div className="panel grid place-items-center gap-3 px-6 py-14 text-center">
      <span className="icon-chip h-14 w-14 !rounded-2xl"><Icon name={icon} className="h-7 w-7" /></span>
      <h2>{title}</h2>
      <p className="max-w-md text-muted">{text}</p>
      {action}
    </div>
  );
}

const STAGE_COLOR: Record<string, string> = { Saved: "var(--muted)", Applied: "var(--accent)", "Online assessment": "var(--sky)", Interviewing: "var(--warn)", Offer: "var(--good)", Closed: "var(--faint)" };
const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// A saved or applied role. We only kept the basics when it was saved, so this card is lighter than a recommended one.
function AppCard({ a, domain, onApplied, onRemove }: { a: Application; domain?: string; onApplied?: () => void; onRemove: () => void }) {
  const ours = !a.jobId.startsWith("ext-") && !a.jobId.startsWith("mail-");
  const title = <span className="display text-[20px] font-extrabold leading-tight tracking-tight">{a.title}</span>;
  return (
    <article className="card lift flex flex-wrap items-center gap-x-4 gap-y-3 !rounded-[18px] p-5">
      <Logo name={a.company} domain={domain} size={56} />
      <div className="min-w-0 flex-1 basis-60">
        {ours ? <Link href={`/jobs/${a.jobId}`} className="hover:text-accent">{title}</Link> : title}
        <div className="mt-0.5 text-[16px] font-semibold">{a.company}</div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="chip font-semibold" style={{ color: STAGE_COLOR[a.stage], background: `color-mix(in srgb, ${STAGE_COLOR[a.stage]} 10%, var(--card))` }}>{a.stage}</span>
          <span className="text-[14px] text-muted">{a.appliedOn ? `Applied ${short(a.appliedOn)}` : `Saved ${short(a.savedOn)}`}</span>
          {a.stage === "Saved" && <CloseChip deadline={a.closes} est={a.est} />}
        </div>
      </div>
      <div className="flex gap-2">
        {a.stage === "Saved" ? (
          <>
            <button className="btn" onClick={onApplied}><Icon name="check" className="h-4 w-4" />I applied</button>
            {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply({ id: a.jobId, company: a.company, title: a.title, url: a.url, closes: a.closes, domain })} className="btn btn-primary !px-5">Apply<Icon name="out" className="h-4 w-4" /></a>}
          </>
        ) : <Link href="/tracker" className="btn">Update in tracker</Link>}
        <button className="btn !px-3" onClick={onRemove} aria-label={`Remove ${a.title} at ${a.company}`} title={a.stage === "Saved" ? "Remove from saved" : "Remove from your applications"}><Icon name="x" className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Remove</span></button>
      </div>
    </article>
  );
}
