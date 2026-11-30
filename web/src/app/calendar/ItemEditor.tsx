"use client";
// Change anything on the calendar: move it to another day, give it a time, rename it, or take it off.
// Items GradRise added say where they came from, and can go back to how they were.
import Link from "next/link";
import { useEffect, useState } from "react";
import type { CalItem } from "@/lib/store";
import { findSlot } from "@/lib/inbox";
import { sureOf, SURE } from "@/lib/calitems";

// Items GradRise builds fresh every time (from your paths and your Network page); a change is kept as your own copy
export const isMade = (id: string) => /^(net|open|fu|co):/.test(id);

export function sourceOf(i: CalItem) {
  if (i.id.startsWith("net:")) return "GradRise added this from your paths: about when people in this field start reaching out.";
  if (i.id.startsWith("open:")) return "GradRise added this from your paths: when these applications usually open.";
  if (i.id.startsWith("co:") && i.id.endsWith(":prep")) return "GradRise added this two weeks before this company usually opens, based on when it opened in past seasons.";
  if (i.id.startsWith("co:")) return "GradRise added this from when this company opened in past seasons. It's an estimate, so check their careers page around then.";
  if (i.id.startsWith("fu:")) return "GradRise added this from your Network page: a week after you messaged them.";
  if (i.id.startsWith("plan:")) return "From your weekly plan.";
  if (i.kind === "interview") return "From an interview invite.";
  if (i.kind === "custom") return "You added this.";
  if (i.jobId) return "GradRise added this when you saved the role.";
  return "GradRise added this.";
}

const pad = (n: number) => String(n).padStart(2, "0");
const localTime = (iso?: string) => { if (!iso) return ""; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export default function ItemEditor({ item, onClose, onSave, onHide, onReset, busy = [] }: {
  item: CalItem; onClose: () => void; onSave: (i: CalItem) => void; onHide: (i: CalItem) => void; onReset?: (i: CalItem) => void; busy?: [number, number][];
}) {
  const [date, setDate] = useState(item.date);
  const [time, setTime] = useState(localTime(item.start));
  const [title, setTitle] = useState(item.title);
  const [opened] = useState(() => Date.now());
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const save = () => {
    const next: CalItem = { ...item, date, title: title.trim() || item.title };
    if (time) {
      const start = new Date(`${date}T${time}`);
      const mins = item.start && item.end ? (new Date(item.end).getTime() - new Date(item.start).getTime()) / 60000 : 60;
      next.start = start.toISOString();
      next.end = new Date(start.getTime() + Math.max(15, mins) * 60000).toISOString();
    } else { delete next.start; delete next.end; }
    onSave(next);
  };
  const custom = item.kind === "custom";
  // Warn when the picked time lands on something already on their own calendar, and offer the next free time
  const mins = item.start && item.end ? Math.max(15, (Date.parse(item.end) - Date.parse(item.start)) / 60000) : 60;
  const s0 = time ? new Date(`${date}T${time}`).getTime() : 0;
  const self = (sp: [number, number]) => item.start && Math.abs(sp[0] - Date.parse(item.start)) < 60000;
  const others = busy.filter((sp) => !self(sp));
  const clash = s0 > 0 && others.some(([bs, be]) => bs < s0 + mins * 60000 && be > s0);
  const free = clash ? findSlot(others, mins, new Date(`${date}T23:00`).getTime() + 86400000, Math.max(opened + 1800000, new Date(`${date}T00:00`).getTime()), 0) : null;
  const useFree = () => { if (!free) return; const d = new Date(free[0]); setDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`); setTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`); };

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/35 sm:place-items-center" onClick={onClose}>
      <div role="dialog" aria-label="Edit calendar item" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-t-2xl border border-line bg-card p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-[0_24px_60px_-20px_rgba(15,26,51,.55)] sm:rounded-2xl sm:pb-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="!text-[19px]">Edit</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink">✕</button>
        </div>
        <p className="mt-1 text-[14px] text-muted">{sourceOf(item)}{item.moved ? " You've changed it." : ""}</p>
        {sureOf(item) && <p className="mt-2 rounded-lg bg-sunk px-3 py-2 text-[13.5px]"><b>{SURE[sureOf(item)!].label}.</b> <span className="text-muted">{SURE[sureOf(item)!].why}</span></p>}

        <label className="mt-4 block text-[14px] font-semibold">What
          <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-[14px] font-semibold">Day
            <input className="input mt-1" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          <label className="block text-[14px] font-semibold">Time <span className="font-normal text-muted">(optional)</span>
            <input className="input mt-1" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        {clash && (
          <div className="mt-2 rounded-lg bg-accent-soft/60 px-3 py-2 text-[13.5px]">
            You already have something on your calendar then.{" "}
            {free ? <button className="font-semibold text-accent underline" onClick={useFree}>Use {new Date(free[0]).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })} instead</button> : "No free time nearby, try another day."}
          </div>
        )}
        {time && <button className="mt-1 text-[13px] text-muted hover:text-ink" onClick={() => setTime("")}>Make it all day</button>}

        <div className="mt-5 flex gap-2">
          <button className="btn btn-primary flex-1" onClick={save}>Save</button>
          <button className="btn flex-1" onClick={() => onHide(item)}>{custom ? "Delete" : "Remove"}</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px]">
          {item.jobId && !item.jobId.startsWith("mail-") ? <Link href={`/jobs/${item.jobId}`} className="link">Open the role</Link> : <span />}
          {onReset && item.moved && <button className="text-muted hover:text-ink" onClick={() => onReset(item)}>Put it back how GradRise had it</button>}
        </div>
      </div>
    </div>
  );
}
