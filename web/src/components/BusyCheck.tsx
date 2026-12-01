"use client";
// Checks GradRise's timed items against the student's own calendar, whichever one they use. Google and Outlook
// can connect directly; any calendar (Apple, school, Yahoo) works through its private calendar link. We only
// read when they're busy, never what the event is. A clash gets a suggested new time they can take in one tap.
import { useCallback, useEffect, useState } from "react";
import { P, useConnections } from "@/components/GooglePanel";
import { findSlot } from "@/lib/inbox";
import { useBusyLink, type CalItem } from "@/lib/store";

export type Span = [number, number];
type Fix = { item: CalItem; start: number; end: number } | { item: CalItem; start: 0; end: 0 };

const HOW: [string, string][] = [
  ["Google Calendar", "On a computer: Settings, click your calendar on the left, scroll to Integrate calendar, copy the Secret address in iCal format."],
  ["Outlook", "Settings, Calendar, Shared calendars, Publish a calendar. Pick your calendar and Can view when I'm busy, then Publish and copy the ICS link. Busy-only means we never get event names."],
  ["Apple Calendar", "On iCloud.com or a Mac: share the calendar, turn on Public Calendar, copy the link (it starts with webcal://)."],
];

const overlap = (busy: Span[], s: number, e: number) => busy.some(([bs, be]) => bs < e + 600000 && be > s - 600000);
const fmt = (ms: number) => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function BusyCheck({ items, onMove, onBusy }: { items: CalItem[]; onMove: (i: CalItem, start: number, end: number) => void; onBusy: (b: Span[]) => void }) {
  const [saved, setSaved] = useBusyLink();
  const { tokens, connected, checked } = useConnections();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [note, setNote] = useState("");
  const [fixes, setFixes] = useState<Fix[]>([]);
  const [count, setCount] = useState(0);
  const source = saved.link ? "your calendar link" : connected[0] ? P[connected[0]].calName : "";

  const check = useCallback(async (link = saved.link) => {
    if (!link && !connected.length) return;
    setState("checking"); setNote("");
    try {
      const now = Date.now(), to = now + 21 * 86400000;
      let busy: Span[] = [];
      if (link) {
        const r = await fetch("/api/busy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link, days: 21 }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Couldn't read that calendar.");
        busy = j.busy;
      }
      for (const k of connected) busy = busy.concat(await P[k].busy(tokens[k]!, now, to));
      // Timed items only (all-day reminders never block your day). Real interviews are left alone.
      const timed = items.filter((i) => i.start && i.end && i.kind !== "interview" && Date.parse(i.start) > now && Date.parse(i.start) < to);
      const ownSelf = (i: CalItem) => (sp: Span) => Math.abs(sp[0] - Date.parse(i.start!)) < 60000 && Math.abs(sp[1] - Date.parse(i.end!)) < 60000;
      const taken: Span[] = timed.map((i) => [Date.parse(i.start!), Date.parse(i.end!)]);
      const out: Fix[] = [];
      for (const i of timed) {
        const s = Date.parse(i.start!), e = Date.parse(i.end!);
        const others = busy.filter((sp) => !ownSelf(i)(sp));
        if (!overlap(others, s, e)) continue;
        // Same day if there's room, otherwise within the next 2 days
        const slot = findSlot(others, Math.round((e - s) / 60000), new Date(s).setHours(23, 0, 0, 0) + 2 * 86400000, Math.max(now + 3600000, new Date(s).setHours(0, 0, 0, 0)), 0, taken.filter(([a]) => a !== s));
        out.push(slot ? { item: i, start: slot[0], end: slot[1] } : { item: i, start: 0, end: 0 });
        if (slot) taken.push(slot);
      }
      onBusy(busy);
      setFixes(out); setCount(timed.length); setState("done");
    } catch (e) {
      setNote((e as Error).message); setState("error");
    }
  }, [saved.link, connected, tokens, items, onBusy]);

  // Check by itself once per visit when a calendar is hooked up
  const ready = checked && (!!saved.link || connected.length > 0);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one check when the page opens
  useEffect(() => { if (ready && state === "idle") check(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const link = async () => {
    const l = draft.trim();
    if (!l) return;
    setSaved({ link: l, added: new Date().toISOString().slice(0, 10) });
    setDraft(""); setOpen(false);
    await check(l);
  };
  const take = (f: Fix) => { if (f.start) { onMove(f.item, f.start, f.end); setFixes((xs) => xs.filter((x) => x !== f)); } };
  const movable = fixes.filter((f) => f.start);

  return (
    <section className="panel space-y-3 p-5" id="busy">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Check against my calendar</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">GradRise looks at when you&apos;re busy (never what the event is) and moves its blocks off anything you already have: class, work, practice. Works with Google, Outlook, Apple or any calendar with a private link. Work blocks check it too, every few hours.</p>
        </div>
        {ready && <button className="btn" disabled={state === "checking"} onClick={() => check()}>{state === "checking" ? "Checking…" : "Check again"}</button>}
      </div>

      {state === "done" && (fixes.length ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-semibold">{fixes.length} {fixes.length === 1 ? "item clashes" : "items clash"} with {source}</p>
            {movable.length > 1 && <button className="btn btn-primary" onClick={() => movable.forEach(take)}>Move all {movable.length}</button>}
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {fixes.map((f) => (
              <li key={f.item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><span className="block font-medium">{f.item.title}</span>
                  <span className="block text-muted"><s>{fmt(Date.parse(f.item.start!))}</s>{f.start ? <> to <b className="text-ink">{fmt(f.start)}</b></> : " · no free time nearby, pick one yourself"}</span></span>
                {f.start ? <button className="btn btn-primary !py-1.5 text-[14px]" onClick={() => take(f)}>Move it</button> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="text-sm text-muted">{count ? `All ${count} timed ${count === 1 ? "item fits" : "items fit"} around ${source}.` : `Connected to ${source}. Nothing timed in the next 3 weeks to check yet.`} Times you pick yourself get checked as you set them.</p>)}
      {note && <p className="text-sm text-bad">{note}</p>}

      {saved.link ? (
        <p className="text-[13px] text-muted">Reading busy times from your calendar link{saved.added ? `, added ${saved.added}` : ""}. <button className="underline hover:text-ink" onClick={() => { setSaved({}); setFixes([]); setState("idle"); }}>Unlink</button></p>
      ) : (
        <div className="space-y-2">
          {!open ? (
            <div className="flex flex-wrap items-center gap-2">
              {checked && (["google", "microsoft"] as const).filter((k) => !tokens[k]).map((k) => <button key={k} className="btn" onClick={() => P[k].connect("/calendar?tab=settings")}>Connect {P[k].calName}</button>)}
              <button className="btn" onClick={() => setOpen(true)}>Use a calendar link (Apple, school, any)</button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <ul className="space-y-1.5 text-[13.5px]">{HOW.map(([n, h]) => <li key={n}><b>{n}:</b> <span className="text-muted">{h}</span></li>)}</ul>
              <div className="flex flex-wrap gap-2">
                <input className="input min-w-[220px] flex-1" placeholder="Paste the private calendar link" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && link()} />
                <button className="btn btn-primary" onClick={link}>Link it</button>
                <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
              </div>
              <p className="text-xs text-muted">Treat this link like a password. It&apos;s saved to your account only, so work blocks can avoid your busy times, and you can unlink it any time.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
