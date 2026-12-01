"use client";
// "When things happen" for each field the student is going for: the steps from prep to second chances, dated
// for their class year, with what to do in each. They pick which firms they're aiming for, add or turn off
// fields, and everything here also lands on the calendar, the live calendar feed and the morning email.
import { useMemo, useState } from "react";
import { myPlaybooks, reminded, suggestions, timeline, type Playbook, type TimelineStep } from "@/lib/playbooks";
import { today, useApps, useProfile, useTiming } from "@/lib/store";

const STEP: Record<TimelineStep["phase"]["step"], string> = { prep: "Get ready", network: "Network", apply: "Apply", interview: "Interviews", late: "Second chance" };
const STATUS: Record<TimelineStep["status"], { label: string; cls: string }> = {
  done: { label: "Passed", cls: "bg-sunk text-faint" },
  now: { label: "Now", cls: "bg-accent text-white" },
  next: { label: "Next", cls: "bg-accent-soft text-accent" },
  later: { label: "Later", cls: "bg-sunk text-muted" },
};
const range = (s: TimelineStep) => {
  const f = (d: string, y = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  return s.start === s.end ? f(s.start, true) : `${f(s.start)} to ${f(s.end, true)}`;
};

export default function RecruitingTimeline({ books, checked, onSettings }: { books: Playbook[]; checked: string; onSettings?: () => void }) {
  const [profile] = useProfile();
  const [prefs, setPrefs] = useTiming();
  const [apps] = useApps();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [past, setPast] = useState<string[]>([]);
  const t = today();
  const mine = useMemo(() => myPlaybooks(profile, prefs, books, t), [profile, prefs, books, t]);
  const sugg = useMemo(() => suggestions(profile, prefs, books, apps.map((a) => a.company), t), [profile, prefs, books, apps, t]);
  if (!profile) return null;
  const onCal = new Set(reminded(mine, prefs).map((m) => m.pb.id));
  const toggleCal = (pb: Playbook) => { const next = new Set(onCal); if (next.has(pb.id)) next.delete(pb.id); else next.add(pb.id); setPrefs({ ...prefs, remind: [...next] }); };
  const levels = new Set(profile.levels.map((l) => (l === "entry" ? "new_grad" : l)));
  const addable = books.filter((b) => levels.has(b.level) && !mine.some((m) => m.pb.id === b.id));

  const setGroups = (pb: Playbook, ids: string[]) => setPrefs({ ...prefs, groups: { ...prefs.groups, [pb.id]: ids } });
  const turnOff = (pb: Playbook) => setPrefs({ ...prefs, off: [...new Set([...(prefs.off ?? []), pb.id])], extra: (prefs.extra ?? []).filter((x) => x !== pb.id) });
  const add = (pb: Playbook) => { setPrefs({ ...prefs, extra: [...new Set([...(prefs.extra ?? []), pb.id])], off: (prefs.off ?? []).filter((x) => x !== pb.id) }); setAdding(false); setOpen(pb.id); };
  const cy = profile.classYear;

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="!text-[19px]">When things happen for you</h2>
        <span className="text-[13px] text-muted">Estimates from recent cycles, checked {new Date(`${checked}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}</span>
      </div>
      <p className="mt-1 text-[15px] text-muted">
        {cy ? `Dated for the class of ${cy}.` : "Add your class year in setup to date these for you."} Only the fields switched on go on your calendar. {onSettings ? <button className="link" onClick={onSettings}>Choose how much and when</button> : <a href="/calendar?tab=settings#controls" className="link">Choose how much and when</a>}.
      </p>

      {sugg.map(({ pb, because }) => (
        <div key={pb.id} className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-accent-soft/40 px-3 py-2.5 text-[14.5px]">
          <span className="flex-1">{because}. Add timing for <b>{pb.name.toLowerCase()}</b>?</span>
          <button className="btn btn-primary !py-1.5 text-[14px]" onClick={() => add(pb)}>Add</button>
        </div>
      ))}

      {!mine.length && <p className="mt-3 text-[15px]">Pick a field below, or follow a company in setup, and its timing shows up here.</p>}

      <div className="mt-3 divide-y divide-line">
        {mine.map((m) => {
          const steps = timeline(m, t);
          const now = steps.find((s) => s.status === "now") ?? steps.find((s) => s.status === "next");
          const isOpen = open === m.pb.id || (open === null && m === mine[0]);
          const chosen = new Set(m.groups.map((g) => g.id));
          return (
            <div key={m.pb.id} className="py-3">
              <div className="flex items-start gap-3">
              <button className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left" onClick={() => setOpen(isOpen ? "" : m.pb.id)} aria-expanded={isOpen}>
                <span className="min-w-0">
                  <span className="block font-semibold">{m.pb.name}</span>
                  {now && <span className="block text-[14px] text-muted">{now.status === "now" ? "Now" : "Next"}: {STEP[now.phase.step].toLowerCase()}, {range(now)}</span>}
                  {!now && <span className="block text-[14px] text-muted">This cycle has passed for your class year.</span>}
                </span>
                <span className="mt-1 text-faint" aria-hidden>{isOpen ? "−" : "+"}</span>
              </button>
              <button onClick={() => toggleCal(m.pb)} aria-pressed={onCal.has(m.pb.id)} title={onCal.has(m.pb.id) ? "On your calendar. Tap to take it off." : "Not on your calendar. Tap to add it."}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[12.5px] font-semibold ${onCal.has(m.pb.id) ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink"}`}>
                {onCal.has(m.pb.id) ? "On calendar" : "Add to calendar"}
              </button>
              </div>
              {isOpen && (
                <div className="mt-3">
                  <p className="text-[14.5px] text-muted">{m.pb.summary}</p>
                  {m.pb.groups.length > 1 && (
                    <div className="mt-3">
                      <div className="text-[13px] font-semibold">Which firms are you aiming for?</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {m.pb.groups.map((g) => {
                          const on = chosen.has(g.id);
                          return (
                            <button key={g.id} aria-pressed={on} onClick={() => { const next = on ? [...chosen].filter((x) => x !== g.id) : [...chosen, g.id]; if (next.length) setGroups(m.pb, next); }}
                              className={`rounded-full border px-3 py-1 text-[13.5px] ${on ? "border-accent bg-accent text-white" : "border-line text-muted hover:text-ink"}`}>{g.name}</button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {steps.some((s) => s.status === "done") && (
                    <button className="mt-3 text-[13px] text-muted underline hover:text-ink" onClick={() => setPast(past.includes(m.pb.id) ? past.filter((x) => x !== m.pb.id) : [...past, m.pb.id])}>
                      {past.includes(m.pb.id) ? "Hide passed steps" : `Show ${steps.filter((s) => s.status === "done").length} passed steps`}
                    </button>
                  )}
                  <ol className="mt-3 space-y-3">
                    {steps.filter((s) => s.status !== "done" || past.includes(m.pb.id)).map((s) => (
                      <li key={s.id} className={`flex gap-3 ${s.status === "done" ? "opacity-55" : ""}`}>
                        <span className={`mt-0.5 h-fit shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold">{s.phase.title}{m.groups.length > 1 ? <span className="font-normal text-muted"> · {s.group.name.split(",")[0]}</span> : null}</div>
                          <div className="text-[13.5px] text-muted">{range(s)}</div>
                          {s.status !== "done" && <div className="mt-0.5 text-[14px]">{s.phase.tip}</div>}
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
                    <span>Sources: {m.pb.sources.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="underline hover:text-ink">{i ? `, ${i + 1}` : "1"}</a>)}</span>
                    <button className="hover:text-ink" onClick={() => turnOff(m.pb)}>Stop showing this</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2">
        {adding ? (
          <div className="flex flex-wrap gap-1.5">
            {addable.map((b) => <button key={b.id} className="rounded-full border border-line px-3 py-1 text-[13.5px] hover:border-accent" onClick={() => add(b)}>{b.name}</button>)}
            <button className="px-2 text-[13.5px] text-muted" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        ) : addable.length > 0 && <button className="text-[14px] font-semibold text-accent" onClick={() => setAdding(true)}>+ Add another field&apos;s timing</button>}
      </div>
      {prefs.off?.length ? <button className="mt-1 block text-[13px] text-muted underline" onClick={() => setPrefs({ ...prefs, off: [] })}>Show {prefs.off.length} turned off</button> : null}
    </section>
  );
}
