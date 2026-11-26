"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { InboxScan } from "@/components/GooglePanel";
import { noteApply } from "@/components/ApplyPrompt";
import Logo from "@/components/Logo";
import PageHeader, { Icon, Stat } from "@/components/PageHeader";
import { daysLeft } from "@/components/JobCard";
import { connectionsAt } from "@/lib/network";
import { STAGES, calForApplied, isApplyReminder, today, useApps, useCal, useConnections, type Application, type Stage } from "@/lib/store";

const STAGE_COLOR: Record<Stage, string> = { Saved: "var(--faint)", Applied: "var(--accent)", "Online assessment": "var(--sky)", Interviewing: "var(--warn)", Offer: "var(--good)", Closed: "var(--muted)" };

// Company name -> website, so tracked roles show their logo
function useDomains() {
  const [d, setD] = useState<Record<string, string>>({});
  useEffect(() => { fetch("/api/domains").then((r) => (r.ok ? r.json() : {})).then(setD).catch(() => {}); }, []);
  return d;
}

export default function Tracker() {
  const [apps, setApps, ready] = useApps();
  const [cal, setCal] = useCal();
  const [conns] = useConnections();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ company: "", title: "", url: "", closes: "" });
  const [openNote, setOpenNote] = useState("");
  const domains = useDomains();

  const move = (a: Application, stage: Stage) => {
    const next = { ...a, stage, appliedOn: stage === "Applied" && !a.appliedOn ? today() : a.appliedOn };
    setApps(apps.map((x) => (x.jobId === a.jobId ? next : x)));
    if (stage !== "Saved") {
      const kept = cal.filter((c) => !isApplyReminder(c, a.jobId));
      setCal(stage === "Applied" ? [...kept, ...calForApplied(next).filter((i) => !kept.some((c) => c.id === i.id))] : kept);
    }
  };
  const remove = (a: Application) => {
    setApps(apps.filter((x) => x.jobId !== a.jobId));
    setCal(cal.filter((c) => c.jobId !== a.jobId));
  };
  const note = (a: Application, notes: string) => setApps(apps.map((x) => (x.jobId === a.jobId ? { ...x, notes } : x)));
  const add = () => {
    if (!draft.company || !draft.title) return;
    setApps([...apps, { jobId: `manual-${Date.now()}`, ...draft, stage: "Saved", savedOn: today() }]);
    setDraft({ company: "", title: "", url: "", closes: "" });
    setAdding(false);
  };

  const count = (st: Stage) => apps.filter((a) => a.stage === st).length;
  const active = apps.filter((a) => a.stage !== "Saved" && a.stage !== "Closed").length;

  return (
    <div className="space-y-4">
      <div><PageHeader title="Tracker" sub="Every role you saved or applied to, in one board. Saving a role puts its deadline on your calendar."
        actions={<button className="btn" onClick={() => setAdding(!adding)}>+ Add a role from somewhere else</button>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon="bookmark" n={count("Saved")} label="Saved, not applied yet" />
          <Stat icon="send" n={active} label="In progress" />
          <Stat icon="chat" n={count("Interviewing")} label="Interviewing" />
          <Stat icon="trophy" n={count("Offer")} label={count("Offer") === 1 ? "Offer" : "Offers"} />
        </div>
      </PageHeader></div>
      {adding && (
        <div className="panel grid grid-cols-1 gap-2 p-4 sm:grid-cols-5">
          <input className="input" placeholder="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
          <input className="input sm:col-span-2" placeholder="Role title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <input className="input" type="date" value={draft.closes} onChange={(e) => setDraft({ ...draft, closes: e.target.value })} title="Deadline (optional)" />
          <button className="btn btn-primary" onClick={add}>Add</button>
          <input className="input sm:col-span-5" placeholder="Link (optional)" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
        </div>
      )}
      {ready && !apps.length && (
        <div className="panel grid place-items-center gap-3 p-10 text-center">
          <span className="icon-chip h-14 w-14 !rounded-2xl"><Icon name="bookmark" className="h-7 w-7" /></span>
          <div><h2 className="!text-lg">Nothing tracked yet</h2><p className="mt-1 text-muted">Hit the bookmark on any role and it lands here with its deadline.</p></div>
          <Link href="/feed" className="btn btn-primary">Open your feed</Link>
        </div>
      )}
      {/* A board that scrolls sideways instead of squeezing six columns into one screen */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {STAGES.map((st) => {
          const list = apps.filter((a) => a.stage === st);
          return (
            <div key={st} className="w-[min(86vw,330px)] shrink-0 snap-start space-y-3 rounded-[18px] border border-line bg-sunk/70 p-3">
              <div className="flex items-center gap-2 px-1 pt-0.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_COLOR[st] }} />
                <span className="display text-[17px] font-bold">{st}</span>
                <span className="tabular ml-auto rounded-full bg-card px-2 text-xs font-semibold text-muted ring-1 ring-line">{list.length}</span>
              </div>
              {!list.length && <div className="rounded-xl border border-dashed border-line px-3 py-7 text-center text-[14px] text-faint">Nothing here yet</div>}
              {list.map((a) => {
                const left = daysLeft(a.closes);
                const known = connectionsAt(a.company, conns);
                const noting = openNote === a.jobId || !!a.notes;
                return (
                  <div key={a.jobId} className="card lift min-w-0 space-y-3 p-4 text-[15px]" style={{ borderTop: `3px solid ${STAGE_COLOR[st]}` }}>
                    <div className="flex min-w-0 gap-3">
                      <Logo name={a.company} domain={domains[a.company.toLowerCase()]} size={46} />
                      <div className="min-w-0">
                        {/^(manual|mail|ext)-/.test(a.jobId) ? <div className="display line-clamp-2 text-[16.5px] font-bold leading-snug">{a.title}</div> : <Link href={`/jobs/${a.jobId}`} className="display line-clamp-2 text-[16.5px] font-bold leading-snug hover:text-accent">{a.title}</Link>}
                        <div className="truncate text-[15px] text-muted">{a.company}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 empty:hidden">
                      {left !== null && st === "Saved" && <span className="chip" style={left <= 7 ? { color: "var(--bad)", background: "color-mix(in srgb, var(--bad) 9%, var(--card))" } : undefined}>{left < 0 ? "Deadline passed" : left === 0 ? "Closes today" : `Closes in ${left} ${left === 1 ? "day" : "days"}`}</span>}
                      {left === null && st === "Saved" && a.est && (a.est.d || a.est.rolling) && <span className="chip" title={a.est.why}>{a.est.rolling ? "Rolling, apply early" : a.est.c === "medium" ? `Likely closes ${new Date(`${a.est.d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "No deadline, apply this week"}</span>}
                      {a.appliedOn && st !== "Saved" && <span className="chip">Applied {new Date(`${a.appliedOn}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
                      {known.length > 0 && st !== "Closed" && <span className="chip chip-on" title={known.slice(0, 5).map((x) => `${x.name}, ${x.position}`).join("\n")}>You know {known.length} here</span>}
                    </div>
                    <select aria-label="Stage" className="input w-full !py-1.5 sm:!text-[14px] font-medium" value={a.stage} onChange={(e) => move(a, e.target.value as Stage)}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                    {noting && <textarea aria-label="Notes" className="input w-full resize-y sm:!text-[14px]" rows={2} placeholder="Referral from…, OA due…" value={a.notes ?? ""} onChange={(e) => note(a, e.target.value)} />}
                    {st === "Saved" && a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply({ id: a.jobId, company: a.company, title: a.title, url: a.url, closes: a.closes, domain: domains[a.company.toLowerCase()] })} className="btn btn-primary w-full">Apply<Icon name="out" className="h-4 w-4" /></a>}
                    <div className="flex items-center gap-3.5 text-[14px]">
                      {a.url && st !== "Saved" && <a href={a.url} target="_blank" rel="noopener noreferrer" className="link">Posting</a>}
                      {!noting && <button className="font-medium text-muted hover:text-ink" onClick={() => setOpenNote(a.jobId)}>Add note</button>}
                      <button className="ml-auto text-faint hover:text-bad" onClick={() => remove(a)}>Remove</button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <InboxScan />
    </div>
  );
}
