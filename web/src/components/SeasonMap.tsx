"use client";
// The recruiting year at a glance: one row per field the student is going for, a bar for each step (network,
// apply, interviews, second chance) across the next 12 months, and a line for today. Open-now fields come first,
// then whatever opens next, and passed ones fold away. Tap a row for the steps, tips and which firms to aim for.
import Link from "next/link";
import { useMemo, useState } from "react";
import { myPlaybooks, reminded, suggestions, timeline, type Mine, type Playbook, type TimelineStep } from "@/lib/playbooks";
import { today, useApps, useProfile, useTiming } from "@/lib/store";

type StepKind = TimelineStep["phase"]["step"];
const STEP: Record<StepKind, { label: string; color: string; h: string }> = {
  prep: { label: "Get ready", color: "color-mix(in srgb, var(--faint) 55%, transparent)", h: "h-2" },
  network: { label: "Network", color: "var(--sky)", h: "h-2.5" },
  apply: { label: "Apply", color: "var(--accent)", h: "h-5" },
  interview: { label: "Interviews", color: "#0e9f6e", h: "h-2.5" },
  late: { label: "Second chance", color: "var(--warn)", h: "h-4" },
};
const ORDER: StepKind[] = ["prep", "network", "interview", "late", "apply"]; // apply drawn last so it sits on top
const day = (d: string, o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const weeks = (from: string, to: string) => Math.round((ms(to) - ms(from)) / (7 * 86400000));

export interface Status { tone: "open" | "soon" | "later" | "passed"; text: string; sort: number }
/** One plain line on where this field stands for the student right now. */
export function statusOf(steps: TimelineStep[], t: string): Status {
  const win = steps.filter((s) => s.phase.step === "apply" || s.phase.step === "late");
  const open = win.find((s) => s.status === "now");
  if (open) return { tone: "open", text: `${open.phase.step === "late" ? "Second chance open" : "Applications open"} now, through about ${day(open.end)}`, sort: 0 };
  const next = win.find((s) => s.start > t);
  if (next) {
    const w = weeks(t, next.start);
    return { tone: w <= 6 ? "soon" : "later", text: `${next.phase.step === "late" ? "Second chance" : "Applications"} open around ${day(next.start)}${w <= 10 ? ` (in ${w <= 1 ? "about a week" : `${w} weeks`})` : ""}`, sort: 1 + ms(next.start) / 1e13 };
  }
  const iv = steps.find((s) => s.phase.step === "interview" && s.status === "now");
  if (iv) return { tone: "later", text: `Interviews happening now, through ${day(iv.end)}`, sort: 2 };
  return { tone: "passed", text: "This year's window has passed for your class", sort: 9 };
}
const TONE: Record<Status["tone"], string> = { open: "bg-good", soon: "bg-accent", later: "bg-faint", passed: "bg-line" };

function Track({ steps, start, end, t }: { steps: TimelineStep[]; start: string; end: string; t: string }) {
  const span = ms(end) - ms(start);
  const x = (d: string) => Math.min(100, Math.max(0, ((ms(d) - ms(start)) / span) * 100));
  const shown = [...steps].filter((s) => s.end >= start && s.start <= end).sort((a, b) => ORDER.indexOf(a.phase.step) - ORDER.indexOf(b.phase.step));
  return (
    <div className="relative h-7" aria-hidden>
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
      {shown.map((s) => {
        const l = x(s.start), r = x(s.phase.to ? s.end : s.start), w = Math.max(r - l, 1.2);
        return <span key={s.id} title={`${STEP[s.phase.step].label}: ${day(s.start)}${s.start !== s.end ? ` to ${day(s.end)}` : ""}`}
          className={`absolute top-1/2 -translate-y-1/2 rounded-full ${STEP[s.phase.step].h} ${s.end < t ? "opacity-35" : ""}`}
          style={{ left: `${l}%`, width: `${w}%`, background: STEP[s.phase.step].color }} />;
      })}
      <span className="absolute inset-y-0 w-0.5 rounded bg-ink" style={{ left: `${x(t)}%` }} />
    </div>
  );
}

export default function SeasonMap({ books, checked, counts = {} }: { books: Playbook[]; checked: string; counts?: Record<string, number> }) {
  const [profile] = useProfile();
  const [prefs, setPrefs] = useTiming();
  const [apps] = useApps();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showPassed, setShowPassed] = useState(false);
  const t = today();
  const mine = useMemo(() => myPlaybooks(profile, prefs, books, t), [profile, prefs, books, t]);
  const sugg = useMemo(() => suggestions(profile, prefs, books, apps.map((a) => a.company), t), [profile, prefs, books, apps, t]);
  if (!profile) return null;

  // 12 months from the start of this month
  const start = `${t.slice(0, 7)}-01`;
  const endD = new Date(`${start}T12:00:00Z`); endD.setUTCMonth(endD.getUTCMonth() + 12);
  const end = endD.toISOString().slice(0, 10);
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(`${start}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + i); return d; });

  const onCal = new Set(reminded(mine, prefs, t).map((m) => m.pb.id));
  const toggleCal = (pb: Playbook) => { const next = new Set(onCal); if (next.has(pb.id)) next.delete(pb.id); else next.add(pb.id); setPrefs({ ...prefs, remind: [...next] }); };
  const setGroups = (pb: Playbook, ids: string[]) => setPrefs({ ...prefs, groups: { ...prefs.groups, [pb.id]: ids } });
  const turnOff = (pb: Playbook) => setPrefs({ ...prefs, off: [...new Set([...(prefs.off ?? []), pb.id])], extra: (prefs.extra ?? []).filter((x) => x !== pb.id) });
  const add = (pb: Playbook) => { setPrefs({ ...prefs, extra: [...new Set([...(prefs.extra ?? []), pb.id])], off: (prefs.off ?? []).filter((x) => x !== pb.id) }); setAdding(false); setOpen(pb.id); };
  const levels = new Set(profile.levels.map((l) => (l === "entry" ? "new_grad" : l)));
  const addable = books.filter((b) => levels.has(b.level) && !mine.some((m) => m.pb.id === b.id));

  const rows = mine.map((m) => { const steps = timeline(m, t); return { m, steps, st: statusOf(steps, t) }; }).sort((a, b) => a.st.sort - b.st.sort);
  const live = rows.filter((r) => r.st.tone !== "passed"), passed = rows.filter((r) => r.st.tone === "passed");
  const searchLink = (pb: Playbook) => `/search?sort=newest&f=${encodeURIComponent(JSON.stringify({ paths: pb.paths, includeAdjacent: false, levels: pb.level === "intern" ? ["intern"] : ["new_grad", "entry"] }))}`;

  const Row = ({ m, steps, st }: { m: Mine; steps: TimelineStep[]; st: Status }) => {
    const isOpen = open === m.pb.id;
    const chosen = new Set(m.groups.map((g) => g.id));
    const n = counts[m.pb.id] ?? 0;
    return (
      <li className="py-3">
        <div className="grid items-center gap-x-4 gap-y-1.5 md:grid-cols-[17rem_1fr]">
          <button className="min-w-0 text-left" onClick={() => setOpen(isOpen ? null : m.pb.id)} aria-expanded={isOpen}>
            <span className="flex items-center gap-2 font-semibold"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE[st.tone]}`} />{m.pb.name}<span className="text-faint" aria-hidden>{isOpen ? "−" : "+"}</span></span>
            <span className={`mt-0.5 block text-[13.5px] ${st.tone === "open" ? "font-semibold text-good" : "text-muted"}`}>{st.text}</span>
          </button>
          <Track steps={steps} start={start} end={end} t={t} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] md:pl-[18rem]">
          {n > 0 && <Link href={searchLink(m.pb)} className="font-semibold text-accent">{n.toLocaleString()} open roles now</Link>}
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
            <input type="checkbox" className="accent-[var(--accent)]" checked={onCal.has(m.pb.id)} onChange={() => toggleCal(m.pb)} />
            Remind me on my calendar
          </label>
        </div>
        {isOpen && (
          <div className="mt-3 rounded-xl bg-sunk/60 p-4 md:ml-[18rem]">
            <p className="text-[14.5px] text-muted">{m.pb.summary}</p>
            {m.pb.groups.length > 1 && (
              <div className="mt-3">
                <div className="text-[13px] font-semibold">Which firms are you aiming for? Dates change with this.</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {m.pb.groups.map((g) => {
                    const on = chosen.has(g.id);
                    return <button key={g.id} aria-pressed={on} onClick={() => { const next = on ? [...chosen].filter((x) => x !== g.id) : [...chosen, g.id]; if (next.length) setGroups(m.pb, next); }}
                      className={`rounded-full border px-3 py-1 text-[13.5px] ${on ? "border-accent bg-accent text-white" : "border-line bg-card text-muted hover:text-ink"}`}>{g.name}</button>;
                  })}
                </div>
              </div>
            )}
            <ol className="mt-3 space-y-2.5">
              {steps.filter((s) => s.status !== "done").map((s) => (
                <li key={s.id} className="flex gap-3">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STEP[s.phase.step].color }} />
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold">{s.status === "now" && <span className="mr-1.5 rounded-full bg-accent px-1.5 py-px text-[11px] font-bold text-white">NOW</span>}{s.phase.title}{m.groups.length > 1 ? <span className="font-normal text-muted"> · {s.group.name.split(",")[0]}</span> : null}</div>
                    <div className="text-[13px] text-muted">{day(s.start, { month: "short", day: "numeric", year: "numeric" })}{s.start !== s.end ? ` to ${day(s.end, { month: "short", day: "numeric", year: "numeric" })}` : ""}</div>
                    <div className="mt-0.5 text-[14px]">{s.phase.tip}</div>
                  </div>
                </li>
              ))}
              {!steps.some((s) => s.status !== "done") && <li className="text-[14px] text-muted">Every step for your class has passed. Roles still post off-cycle, so keep an eye on the open roles above.</li>}
            </ol>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
              <span>Estimates from recent cycles. Sources: {m.pb.sources.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="underline hover:text-ink">{i ? `, ${i + 1}` : "1"}</a>)}</span>
              <button className="hover:text-ink" onClick={() => turnOff(m.pb)}>Not going for this</button>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <section className="panel p-4 sm:p-5" id="seasons">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="!text-[19px]">Your recruiting year</h2>
        <span className="text-[13px] text-muted">Class of {profile.classYear || "?"} · estimates checked {day(`${checked}`, { month: "short", year: "numeric" })}</span>
      </div>
      <p className="mt-1 text-[14.5px] text-muted">When each field you&apos;re going for opens, so nothing sneaks up on you. Tap a field for what to do in each step.</p>

      {sugg.map(({ pb, because }) => (
        <div key={pb.id} className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-accent-soft/40 px-3 py-2.5 text-[14.5px]">
          <span className="flex-1">{because}. Add <b>{pb.name.toLowerCase()}</b> to your year?</span>
          <button className="btn btn-primary !py-1.5 text-[14px]" onClick={() => add(pb)}>Add</button>
        </div>
      ))}

      {rows.length > 0 && (
        <>
          <div className="mt-4 hidden md:grid md:grid-cols-[17rem_1fr] md:gap-x-4">
            <span />
            <div className="relative flex text-[11.5px] font-semibold text-muted">
              {months.map((d, i) => <span key={i} className="flex-1 border-l border-line pl-1">{d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}{d.getUTCMonth() === 0 || i === 0 ? ` '${String(d.getUTCFullYear()).slice(2)}` : ""}</span>)}
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[11.5px] font-semibold text-muted md:hidden">
            <span>{months[0].toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}</span><span>{months[11].toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}</span>
          </div>
          <ul className="divide-y divide-line">{live.map((r) => <Row key={r.m.pb.id} {...r} />)}</ul>
          {!live.length && <p className="mt-3 text-[14.5px] text-muted">Every main window for your class has passed this year. Roles still post off-cycle: check the open roles below, or add another field.</p>}
          {passed.length > 0 && (
            <>
              <button className="mt-2 text-[13.5px] text-muted underline hover:text-ink" onClick={() => setShowPassed((v) => !v)}>{showPassed ? "Hide" : "Show"} {passed.length} passed for your class</button>
              {showPassed && <ul className="divide-y divide-line opacity-80">{passed.map((r) => <Row key={r.m.pb.id} {...r} />)}</ul>}
            </>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
            {(["network", "apply", "interview", "late"] as StepKind[]).map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full" style={{ background: STEP[k].color }} />{STEP[k].label}</span>)}
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-ink" />Today</span>
          </div>
        </>
      )}
      {!rows.length && <p className="mt-3 text-[15px]">Pick a field below and its dates show up here.</p>}

      <div className="mt-3">
        {adding ? (
          <div className="flex flex-wrap gap-1.5">
            {addable.map((b) => <button key={b.id} className="rounded-full border border-line px-3 py-1 text-[13.5px] hover:border-accent" onClick={() => add(b)}>{b.name}</button>)}
            <button className="px-2 text-[13.5px] text-muted" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        ) : addable.length > 0 && <button className="text-[14px] font-semibold text-accent" onClick={() => setAdding(true)}>+ Add another field</button>}
        {prefs.off?.length ? <button className="ml-4 text-[13px] text-muted underline" onClick={() => setPrefs({ ...prefs, off: [] })}>Bring back {prefs.off.length} you removed</button> : null}
      </div>
    </section>
  );
}
