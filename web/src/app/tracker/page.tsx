"use client";
import Link from "next/link";
import { useState } from "react";
import { InboxScan } from "@/components/GooglePanel";
import { daysLeft } from "@/components/JobCard";
import { connectionsAt } from "@/lib/network";
import { STAGES, calForApplied, isApplyReminder, today, useApps, useCal, useConnections, type Application, type Stage } from "@/lib/store";

export default function Tracker() {
  const [apps, setApps, ready] = useApps();
  const [cal, setCal] = useCal();
  const [conns] = useConnections();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ company: "", title: "", url: "", closes: "" });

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tracker</h1>
          <p className="text-sm text-muted">{apps.length} {apps.length === 1 ? "role" : "roles"}, {apps.filter((a) => a.stage !== "Saved" && a.stage !== "Closed").length} active. Saving a role adds its deadline to your calendar.</p>
        </div>
        <button className="btn" onClick={() => setAdding(!adding)}>+ Add a role from somewhere else</button>
      </div>
      <InboxScan />
      {adding && (
        <div className="card grid gap-2 p-4 sm:grid-cols-5">
          <input className="input" placeholder="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
          <input className="input sm:col-span-2" placeholder="Role title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <input className="input" type="date" value={draft.closes} onChange={(e) => setDraft({ ...draft, closes: e.target.value })} title="Deadline (optional)" />
          <button className="btn btn-primary" onClick={add}>Add</button>
          <input className="input sm:col-span-5" placeholder="Link (optional)" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
        </div>
      )}
      {ready && !apps.length && <div className="card p-8 text-center text-muted">Nothing tracked yet. Hit Save on any role in your <Link href="/feed" className="text-accent">feed</Link>.</div>}
      {/* A board that scrolls sideways instead of squeezing six columns into one screen */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {STAGES.map((st) => {
          const list = apps.filter((a) => a.stage === st);
          return (
            <div key={st} className="w-[min(82vw,272px)] shrink-0 snap-start space-y-2 rounded-2xl bg-sunk/60 p-2">
              <div className="flex items-center justify-between px-1.5 pt-1"><span className="label">{st}</span><span className="text-xs font-semibold text-muted">{list.length}</span></div>
              {!list.length && <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-faint">Nothing here yet</div>}
              {list.map((a) => {
                const left = daysLeft(a.closes);
                return (
                  <div key={a.jobId} className="card min-w-0 space-y-2 p-3 text-sm">
                    <div className="min-w-0">
                      {a.jobId.startsWith("manual-") || a.jobId.startsWith("mail-") ? <div className="line-clamp-3 font-medium">{a.title}</div> : <Link href={`/jobs/${a.jobId}`} className="line-clamp-3 font-medium hover:text-accent">{a.title}</Link>}
                      <div className="truncate text-muted">{a.company}</div>
                    </div>
                    {(() => { const k = connectionsAt(a.company, conns); return k.length > 0 && st !== "Closed" ? <div className="text-xs font-semibold text-accent" title={k.slice(0, 5).map((x) => `${x.name}, ${x.position}`).join("\n")}>You know {k.length} {k.length === 1 ? "person" : "people"} here. Ask for a referral first.</div> : null; })()}
                    {left !== null && st === "Saved" && <div className={`text-xs ${left <= 7 ? "text-rose-600" : "text-muted"}`}>{left < 0 ? "Deadline passed" : left === 0 ? "Closes today" : `Closes in ${left} ${left === 1 ? "day" : "days"}`}</div>}
                    {left === null && st === "Saved" && a.est && (a.est.d || a.est.rolling) && <div className="text-xs text-muted" title={a.est.why}>{a.est.rolling ? "Rolling: the earlier the better" : a.est.c === "medium" ? `Likely closes around ${new Date(`${a.est.d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "No stated deadline. Apply this week."}</div>}
                    {a.appliedOn && st !== "Saved" && <div className="text-xs text-muted">Applied {a.appliedOn}</div>}
                    <select aria-label="Stage" className="input w-full !py-1 !text-xs" value={a.stage} onChange={(e) => move(a, e.target.value as Stage)}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                    <textarea aria-label="Notes" className="input w-full resize-y !text-xs" rows={2} placeholder="Notes: referral from…, OA due…" value={a.notes ?? ""} onChange={(e) => note(a, e.target.value)} />
                    <div className="flex items-center justify-between gap-2 text-xs">
                      {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-accent">Posting ↗</a> : <span />}
                      <button className="text-muted hover:text-rose-600" onClick={() => remove(a)}>Remove</button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
