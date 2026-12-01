"use client";
// How the calendar behaves, set by the student: how much goes on it, how early, which kinds, which days stay free,
// and whether their own calendar app pings them. A live preview shows exactly what that adds over the next 8 weeks,
// so nothing lands on their calendar they didn't see coming.
import { useMemo } from "react";
import { playbookItems, type ItemKind, type Playbook } from "@/lib/playbooks";
import { addDays, today, useProfile, useTiming } from "@/lib/store";

const KINDS: [ItemKind, string, string][] = [
  ["ready", "Get ready", "A heads-up before applications open"],
  ["open", "Applications open", "The day they usually open"],
  ["closing", "Closing soon", "A week before they usually close"],
  ["late", "Second chance", "Only if you missed the main window"],
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LEADS: [number, string][] = [[0, "None"], [7, "1 week"], [14, "2 weeks"], [21, "3 weeks"], [28, "4 weeks"]];
const ALERTS: ["none" | "morning" | "daybefore", string][] = [["none", "No alert"], ["morning", "9am that day"], ["daybefore", "9am the day before"]];
const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div>
      <div className="text-[14px] font-semibold">{label}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => <button key={String(v)} role="radio" aria-checked={value === v} className={`chip !px-3 !py-1 !text-[13.5px] ${value === v ? "chip-on" : ""}`} onClick={() => onPick(v)}>{l}</button>)}
      </div>
    </div>
  );
}

export default function CalendarControls({ books }: { books: Playbook[] }) {
  const [profile] = useProfile();
  const [prefs, setPrefs] = useTiming();
  const t = today();
  const preview = useMemo(() => playbookItems(profile, prefs, books, t).filter((i) => i.date <= addDays(t, 56)), [profile, prefs, books, t]);
  if (!profile) return null;
  const skip = new Set(prefs.skip ?? []);
  const quiet = new Set(prefs.quiet ?? []);
  const flipKind = (k: ItemKind) => { const n = new Set(skip); if (n.has(k)) n.delete(k); else n.add(k); if (n.size < KINDS.length) setPrefs({ ...prefs, skip: [...n] }); };
  const flipDay = (d: number) => { const n = new Set(quiet); if (n.has(d)) n.delete(d); else n.add(d); if (n.size < 7) setPrefs({ ...prefs, quiet: [...n].sort() }); };
  const changed = prefs.perWeek || prefs.lead !== undefined || prefs.skip?.length || prefs.quiet?.length || (prefs.alert && prefs.alert !== "none");

  return (
    <section className="panel scroll-mt-20 p-4 sm:p-5" id="controls">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="!text-[19px]">How your calendar works</h2>
        {changed ? <button className="text-[13px] text-muted underline hover:text-ink" onClick={() => setPrefs({ ...prefs, perWeek: undefined, lead: undefined, skip: undefined, quiet: undefined, alert: undefined })}>Back to defaults</button> : null}
      </div>
      <p className="mt-1 text-[15px] text-muted">You decide what GradRise puts on your calendar. Changes show up here, on your phone&apos;s calendar and in your email.</p>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[1fr_minmax(260px,340px)]">
        <div className="space-y-4">
          <Choice label="Most items in one week" options={[[1, "1"], [2, "2"], [3, "3"]]} value={prefs.perWeek ?? 2} onPick={(v) => setPrefs({ ...prefs, perWeek: v })} />
          <Choice label="Heads-up before applications open" options={LEADS} value={prefs.lead ?? 21} onPick={(v) => setPrefs({ ...prefs, lead: v })} />
          <div>
            <div className="text-[14px] font-semibold">What goes on it</div>
            <ul className="mt-1 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              {KINDS.map(([k, l, sub]) => (
                <li key={k}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1.5 hover:bg-sunk">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={!skip.has(k)} disabled={k === "ready" && (prefs.lead ?? 21) === 0} onChange={() => flipKind(k)} />
                    <span><span className="block text-[14.5px]">{l}</span><span className="block text-[12.5px] text-muted">{sub}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-[14px] font-semibold">Keep these days free</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DAYS.map((d, n) => <button key={d} aria-pressed={quiet.has(n)} className={`chip !px-3 !py-1 !text-[13.5px] ${quiet.has(n) ? "chip-on" : ""}`} onClick={() => flipDay(n)}>{d}</button>)}
            </div>
            <p className="mt-1 text-[12.5px] text-muted">Anything that would land on these days moves to the next open day.</p>
          </div>
          <Choice label="Alert from your phone's calendar" options={ALERTS} value={prefs.alert ?? "none"} onPick={(v) => setPrefs({ ...prefs, alert: v })} />
          <p className="-mt-2 text-[12.5px] text-muted">Works once you subscribe your calendar app to GradRise (the calendar link on this page). Only for dates GradRise adds.</p>
        </div>

        <div className="rounded-xl border border-line bg-sunk/50 p-3.5">
          <div className="text-[14px] font-semibold">What this adds in the next 8 weeks</div>
          {preview.length ? (
            <ul className="mt-2 space-y-2">
              {preview.slice(0, 6).map((i) => (
                <li key={i.id} className="text-[13.5px]"><span className="block text-[12.5px] font-semibold text-muted">{nice(i.date)}</span>{i.title}</li>
              ))}
              {preview.length > 6 && <li className="text-[12.5px] text-muted">and {preview.length - 6} more</li>}
            </ul>
          ) : <p className="mt-2 text-[13.5px] text-muted">Nothing in the next 8 weeks. Quiet stretch, or try turning a field on above.</p>}
        </div>
      </div>
    </section>
  );
}
