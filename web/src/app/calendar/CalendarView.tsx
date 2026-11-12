"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LEVEL_NAMES } from "@/lib/score";
import { addDays, toICS, today, useCal, useContacts, useProfile, type CalItem } from "@/lib/store";
import { windows } from "@/lib/timing";
import type { Season } from "@/lib/types";

const KIND: Record<CalItem["kind"], string> = {
  deadline: "bg-rose-500", apply: "bg-accent", "follow-up": "bg-amber-500", network: "bg-sky-500", season: "bg-violet-500", custom: "bg-zinc-400",
};
const compact = (d: string) => d.replace(/-/g, "");
const gcal = (i: CalItem) =>
  `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(i.title)}&dates=${compact(i.date)}/${compact(addDays(i.date, 1))}`;
const outlook = (i: CalItem) =>
  `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(i.title)}&startdt=${i.date}&enddt=${addDays(i.date, 1)}&allday=true`;

export default function CalendarView({ seasons, pathNames }: { seasons: Season[]; pathNames: Record<string, string> }) {
  const [profile] = useProfile();
  const [cal, setCal] = useCal();
  const [contacts] = useContacts();
  const [draft, setDraft] = useState({ date: today(), title: "" });
  const [showPast, setShowPast] = useState(false);

  // Recruiting windows for the student's paths become calendar items too
  const timing = useMemo(() => {
    if (!profile) return [] as CalItem[];
    const out: CalItem[] = [];
    for (const w of windows(seasons, profile.paths, profile.levels, profile.classYear)) {
      if (w.status === "passed") continue;
      const nm = `${pathNames[w.path] ?? w.path} ${LEVEL_NAMES[w.level]}`;
      out.push({ id: `net:${w.path}:${w.level}`, date: w.networkFrom < today() ? today() : w.networkFrom, title: `Start networking: ${nm}`, kind: "network" });
      out.push({ id: `open:${w.path}:${w.level}`, date: w.opens, title: `${nm} applications usually open`, kind: "season" });
    }
    return out;
  }, [profile, seasons, pathNames]);

  // Follow-ups on outreach that went quiet for a week
  const followUps: CalItem[] = contacts
    .filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) >= addDays(today(), -30))
    .map((c) => ({ id: `fu:${c.id}`, date: addDays(c.lastTouch, 7), title: `Follow up with ${c.name} (${c.company})`, kind: "follow-up" }));

  const all = [...cal, ...timing, ...followUps].sort((a, b) => a.date.localeCompare(b.date));
  const shown = showPast ? all : all.filter((i) => i.date >= today());
  const months = new Map<string, CalItem[]>();
  for (const i of shown) {
    const m = i.date.slice(0, 7);
    if (!months.has(m)) months.set(m, []);
    months.get(m)!.push(i);
  }

  const download = () => {
    const blob = new Blob([toICS(all)], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "career-calendar.ics";
    a.click();
  };
  const addCustom = () => {
    if (!draft.title) return;
    setCal([...cal, { id: `c-${Date.now()}`, date: draft.date, title: draft.title, kind: "custom" }]);
    setDraft({ date: today(), title: "" });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calendar</h1>
          <p className="text-sm text-muted">Deadlines from saved roles, apply-by days, follow-ups, and when to network for your paths.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={download}>Download all (.ics)</button>
        </div>
      </div>
      <div className="card p-4 text-sm text-muted">
        Add any item to Google or Outlook with one click below, or download the .ics file and import it once. Automatic two-way sync with Google and Outlook is coming next.
      </div>
      {!profile && <div className="card p-4 text-sm"><Link href="/onboarding" className="text-accent">Set up your paths</Link> to get networking windows on your calendar.</div>}

      <div className="card flex flex-wrap gap-2 p-4">
        <input className="input !w-auto" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        <input className="input flex-1" placeholder="Add your own: coffee chat with…, career fair, HireVue due…" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addCustom()} />
        <button className="btn btn-primary" onClick={addCustom}>Add</button>
      </div>

      {[...months.entries()].map(([m, items]) => (
        <section key={m} className="space-y-2">
          <h2 className="font-semibold">{new Date(`${m}-15`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
          <div className="card divide-y divide-line">
            {items.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${KIND[i.kind]}`} />
                <span className="w-24 tabular-nums text-muted">{new Date(`${i.date}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
                <span className="flex-1">{i.jobId ? <Link className="hover:text-accent" href={`/jobs/${i.jobId}`}>{i.title}</Link> : i.title}</span>
                <a className="text-xs text-accent" href={gcal(i)} target="_blank" rel="noopener noreferrer">+ Google</a>
                <a className="text-xs text-accent" href={outlook(i)} target="_blank" rel="noopener noreferrer">+ Outlook</a>
                {cal.some((c) => c.id === i.id) && <button className="text-xs text-muted hover:text-rose-600" onClick={() => setCal(cal.filter((c) => c.id !== i.id))}>Remove</button>}
              </div>
            ))}
          </div>
        </section>
      ))}
      {!shown.length && <div className="card p-8 text-center text-muted">Nothing coming up. Save roles from your feed and their deadlines land here.</div>}
      <button className="text-sm text-muted" onClick={() => setShowPast(!showPast)}>{showPast ? "Hide past items" : "Show past items"}</button>
    </div>
  );
}
