"use client";
import Link from "next/link";
import { useState } from "react";
import { InboxScan } from "@/components/GooglePanel";
import { daysLeft } from "@/components/JobCard";
import { STAGES, calForApplied, today, useApps, useCal, type Application, type Stage } from "@/lib/store";

export default function Tracker() {
  const [apps, setApps, ready] = useApps();
  const [cal, setCal] = useCal();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ company: "", title: "", url: "", closes: "" });

  const move = (a: Application, stage: Stage) => {
    const next = { ...a, stage, appliedOn: stage === "Applied" && !a.appliedOn ? today() : a.appliedOn };
    setApps(apps.map((x) => (x.jobId === a.jobId ? next : x)));
    if (stage === "Applied") setCal([...cal, ...calForApplied(next).filter((i) => !cal.some((c) => c.id === i.id))]);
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
      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-6">
        {STAGES.map((st) => {
          const list = apps.filter((a) => a.stage === st);
          return (
            <div key={st} className="min-w-[220px] space-y-2">
              <div className="label">{st} ({list.length})</div>
              {list.map((a) => {
                const left = daysLeft(a.closes);
                return (
                  <div key={a.jobId} className="card space-y-2 p-3 text-sm">
                    <div>
                      {a.jobId.startsWith("manual-") ? <div className="font-medium">{a.title}</div> : <Link href={`/jobs/${a.jobId}`} className="font-medium hover:text-accent">{a.title}</Link>}
                      <div className="text-muted">{a.company}</div>
                    </div>
                    {left !== null && st === "Saved" && <div className={`text-xs ${left <= 7 ? "text-rose-600" : "text-muted"}`}>{left < 0 ? "Deadline passed" : `Closes in ${left} days`}</div>}
                    {a.appliedOn && <div className="text-xs text-muted">Applied {a.appliedOn}</div>}
                    <select className="input !py-1 !text-xs" value={a.stage} onChange={(e) => move(a, e.target.value as Stage)}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                    <textarea className="input !text-xs" rows={2} placeholder="Notes: referral from…, OA due…" value={a.notes ?? ""} onChange={(e) => note(a, e.target.value)} />
                    <div className="flex justify-between text-xs">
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
