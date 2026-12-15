"use client";
// Every role you saved or applied to, in one place. A list by default (what to apply to, sorted by deadline,
// then what's in motion), or a board by stage. Saving from anywhere lands here; removing can be undone.
import Link from "next/link";
import { useEffect, useState } from "react";
import { InboxScan } from "@/components/GooglePanel";
import { noteApply, useMarkApplied } from "@/components/ApplyPrompt";
import Logo from "@/components/Logo";
import PageHeader, { Icon, Stat } from "@/components/PageHeader";
import { daysLeft } from "@/components/JobCard";
import { useDomains } from "@/lib/useDomains";
import { connectionsAt } from "@/lib/network";
import { STAGES, calForApplied, isApplyReminder, today, useApps, useCal, useConnections, useStored, useUnsave, type Application, type Stage } from "@/lib/store";

const STAGE_COLOR: Record<Stage, string> = { Saved: "var(--faint)", Applied: "var(--accent)", "Online assessment": "var(--sky)", Interviewing: "var(--warn)", Offer: "var(--good)", Closed: "var(--muted)" };
const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const byDeadline = (a: Application, b: Application) => (a.closes || "9").localeCompare(b.closes || "9") || b.savedOn.localeCompare(a.savedOn);
const byRecent = (a: Application, b: Application) => (b.appliedOn || b.savedOn).localeCompare(a.appliedOn || a.savedOn);

function Deadline({ a }: { a: Application }) {
  const left = daysLeft(a.closes);
  if (left !== null) return <span className="chip" style={left <= 7 ? { color: "var(--bad)", background: "color-mix(in srgb, var(--bad) 9%, var(--card))" } : undefined}>{left < 0 ? "Deadline passed" : left === 0 ? "Closes today" : `Closes in ${left} ${left === 1 ? "day" : "days"}`}</span>;
  if (a.est && (a.est.d || a.est.rolling)) return <span className="chip" title={a.est.why}>{a.est.rolling ? "Rolling, apply early" : a.est.c === "medium" ? `Likely closes ${short(a.est.d!)}` : "No deadline, apply this week"}</span>;
  return null;
}

export default function Tracker() {
  const [apps, setApps, ready] = useApps();
  const [cal, setCal] = useCal();
  const [conns] = useConnections();
  const [view, setView] = useStored<"list" | "board">("ce.trackerView", "list");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ company: "", title: "", url: "", closes: "" });
  const [openNote, setOpenNote] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const domains = useDomains();
  const markApplied = useMarkApplied();
  const { remove, undo } = useUnsave();
  const [removed, setRemoved] = useState<{ title: string; g: ReturnType<typeof remove> } | null>(null);
  useEffect(() => { if (!removed) return; const t = setTimeout(() => setRemoved(null), 7000); return () => clearTimeout(t); }, [removed]);

  const move = (a: Application, stage: Stage) => {
    const next = { ...a, stage, appliedOn: stage === "Applied" && !a.appliedOn ? today() : a.appliedOn };
    setApps(apps.map((x) => (x.jobId === a.jobId ? next : x)));
    if (stage !== "Saved") {
      const kept = cal.filter((c) => !isApplyReminder(c, a.jobId));
      setCal(stage === "Applied" ? [...kept, ...calForApplied(next).filter((i) => !kept.some((c) => c.id === i.id))] : kept);
    }
  };
  const drop = (a: Application) => setRemoved({ title: `${a.title} at ${a.company}`, g: remove(a.jobId) });
  const note = (a: Application, notes: string) => setApps(apps.map((x) => (x.jobId === a.jobId ? { ...x, notes } : x)));
  const add = () => {
    if (!draft.company || !draft.title) return;
    setApps([...apps, { jobId: `manual-${Date.now()}`, ...draft, stage: "Saved", savedOn: today() }]);
    setDraft({ company: "", title: "", url: "", closes: "" });
    setAdding(false);
  };

  const count = (st: Stage) => apps.filter((a) => a.stage === st).length;
  const toApply = apps.filter((a) => a.stage === "Saved").sort(byDeadline);
  const moving = apps.filter((a) => ["Applied", "Online assessment", "Interviewing"].includes(a.stage)).sort(byRecent);
  const offers = apps.filter((a) => a.stage === "Offer").sort(byRecent);
  const closed = apps.filter((a) => a.stage === "Closed").sort(byRecent);

  // One role, the same everywhere: in the list it lies flat, on the board it stacks
  const card = (a: Application, flat = false) => {
    const known = connectionsAt(a.company, conns);
    const noting = openNote === a.jobId || !!a.notes;
    const ours = !/^(manual|mail|ext)-/.test(a.jobId);
    const title = <span className="display line-clamp-2 text-[16.5px] font-bold leading-snug">{a.title}</span>;
    return (
      <div key={a.jobId} className={`card min-w-0 p-4 text-[15px] ${flat ? "flex flex-wrap items-center gap-x-4 gap-y-3" : "lift space-y-3"}`} style={flat ? undefined : { borderTop: `3px solid ${STAGE_COLOR[a.stage]}` }}>
        <div className={`flex min-w-0 gap-3 ${flat ? "flex-1 basis-64" : ""}`}>
          <Logo name={a.company} domain={domains[a.company.toLowerCase()]} size={flat ? 48 : 44} />
          <div className="min-w-0">
            {ours ? <Link href={`/jobs/${a.jobId}`} className="hover:text-accent">{title}</Link> : title}
            <div className="truncate text-[15px] text-muted">{a.company}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
              {a.stage === "Saved" && <Deadline a={a} />}
              {a.appliedOn && a.stage !== "Saved" && <span className="chip">Applied {short(a.appliedOn)}</span>}
              {known.length > 0 && a.stage !== "Closed" && <span className="chip chip-on" title={known.slice(0, 5).map((x) => `${x.name}, ${x.position}`).join("\n")}>You know {known.length} here</span>}
            </div>
          </div>
        </div>
        <div className={`flex flex-wrap items-center gap-2 ${flat ? "" : "w-full"}`}>
          <select aria-label={`Stage for ${a.title}`} className={`input !py-1.5 sm:!text-[14px] font-medium ${flat ? "!w-auto" : "w-full"}`} value={a.stage} onChange={(e) => move(a, e.target.value as Stage)}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
          {a.stage === "Saved" && (
            <>
              <button className="btn !py-1.5" onClick={() => markApplied(a.jobId)}><Icon name="check" className="h-4 w-4" />I applied</button>
              {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply({ id: a.jobId, company: a.company, title: a.title, url: a.url, closes: a.closes, domain: domains[a.company.toLowerCase()] })} className="btn btn-primary !py-1.5">Apply<Icon name="out" className="h-4 w-4" /></a>}
            </>
          )}
        </div>
        {noting && <textarea aria-label="Notes" className="input w-full resize-y sm:!text-[14px]" rows={2} placeholder="Referral from…, OA due…" value={a.notes ?? ""} onChange={(e) => note(a, e.target.value)} />}
        <div className={`flex items-center gap-3.5 text-[14px] ${flat ? "w-full" : ""}`}>
          {a.url && a.stage !== "Saved" && <a href={a.url} target="_blank" rel="noopener noreferrer" className="link">Posting</a>}
          {!noting && <button className="font-medium text-muted hover:text-ink" onClick={() => setOpenNote(a.jobId)}>Add note</button>}
          <button className="ml-auto text-faint hover:text-bad" onClick={() => drop(a)} aria-label={`Remove ${a.title} at ${a.company}`}>Remove</button>
        </div>
      </div>
    );
  };
  const section = (title: string, help: string, list: Application[], empty?: React.ReactNode) => (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3"><h2 className="!text-[19px]">{title}</h2><span className="tabular text-[14px] text-muted">{list.length}</span><span className="text-[14px] text-muted">{help}</span></div>
      {list.length ? list.map((a) => card(a, true)) : empty}
    </section>
  );

  return (
    <div className="space-y-5">
      <div><PageHeader title="Tracker" sub="Every role you saved or applied to, in one place. Saving a role puts its deadline on your calendar."
        actions={<div className="flex items-center gap-2">
          <div className="tabbar !p-1" role="tablist" aria-label="View">
            {(["list", "board"] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>{v === "list" ? "List" : "Board"}</button>)}
          </div>
          <button className="btn" onClick={() => setAdding(!adding)}>+ Add a role</button>
        </div>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon="bookmark" n={count("Saved")} label="To apply to" />
          <Stat icon="send" n={moving.length} label="In progress" />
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
      {removed && (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-[14.5px] text-white">
          <span className="min-w-0 flex-1 truncate">Removed {removed.title}, and its reminders.</span>
          <button className="font-semibold underline" onClick={() => { undo(removed.g); setRemoved(null); }}>Undo</button>
        </div>
      )}
      {ready && !apps.length && (
        <div className="panel grid place-items-center gap-3 p-10 text-center">
          <span className="icon-chip h-14 w-14 !rounded-2xl"><Icon name="bookmark" className="h-7 w-7" /></span>
          <div><h2 className="!text-lg">Nothing tracked yet</h2><p className="mt-1 text-muted">Save any role and it lands here with its deadline. Applied somewhere else? Add it with the button above.</p></div>
          <Link href="/jobs" className="btn btn-primary">Find roles</Link>
        </div>
      )}

      {ready && apps.length > 0 && view === "list" && (
        <div className="space-y-8">
          {section("To apply to", "Soonest deadline first.", toApply, <p className="text-[15px] text-muted">Nothing waiting. <Link href="/jobs" className="link">Find roles to save</Link>.</p>)}
          {section("In progress", "Applied, assessments and interviews.", moving, <p className="text-[15px] text-muted">When you apply, tap &ldquo;I applied&rdquo; and the role moves here with follow-up reminders.</p>)}
          {offers.length > 0 && section("Offers", "Congrats.", offers)}
          {closed.length > 0 && (
            <div>
              <button className="text-[14.5px] text-muted underline hover:text-ink" onClick={() => setShowClosed((v) => !v)}>{showClosed ? "Hide" : "Show"} {closed.length} closed</button>
              {showClosed && <div className="mt-3">{section("Closed", "Rejected, withdrawn or filled.", closed)}</div>}
            </div>
          )}
        </div>
      )}

      {ready && apps.length > 0 && view === "board" && (
        // A board that scrolls sideways instead of squeezing six columns into one screen
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
          {STAGES.map((st) => {
            const list = apps.filter((a) => a.stage === st).sort(st === "Saved" ? byDeadline : byRecent);
            return (
              <div key={st} className="w-[min(86vw,330px)] shrink-0 snap-start space-y-3 rounded-[18px] border border-line bg-sunk/70 p-3">
                <div className="flex items-center gap-2 px-1 pt-0.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_COLOR[st] }} />
                  <span className="display text-[17px] font-bold">{st}</span>
                  <span className="tabular ml-auto rounded-full bg-card px-2 text-xs font-semibold text-muted ring-1 ring-line">{list.length}</span>
                </div>
                {!list.length && <div className="rounded-xl border border-dashed border-line px-3 py-7 text-center text-[14px] text-faint">Nothing here yet</div>}
                {list.map((a) => card(a))}
              </div>
            );
          })}
        </div>
      )}
      <InboxScan />
    </div>
  );
}
