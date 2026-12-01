"use client";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PlanBlocks } from "@/components/GooglePanel";
import WorkBlocks from "@/components/WorkBlocks";
import BusyCheck, { type Span } from "@/components/BusyCheck";
import TimingCheck from "@/components/TimingCheck";
import CalendarControls from "@/components/CalendarControls";
import RecruitingTimeline from "@/components/RecruitingTimeline";
import type { Playbook } from "@/lib/playbooks";
import ItemEditor, { isMade } from "./ItemEditor";
import { calendarItems, toICS, sureOf, SURE, type FirmTiming } from "@/lib/calitems";
import { useUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { addDays, today, useApps, useCal, useContacts, useProfile, useTiming, type CalItem } from "@/lib/store";
import type { Season } from "@/lib/types";

const KIND: Record<CalItem["kind"], { color: string; label: string }> = {
  deadline: { color: "var(--bad)", label: "Deadline" },
  apply: { color: "var(--accent)", label: "Apply" },
  "follow-up": { color: "var(--warn)", label: "Follow up" },
  network: { color: "var(--sky)", label: "Network" },
  season: { color: "#7b4fd6", label: "Season opens" },
  custom: { color: "var(--faint)", label: "Yours" },
  interview: { color: "#0e9f6e", label: "Interview" },
};
const compact = (d: string) => d.replace(/-/g, "");
const utc = (t: string) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const endOf = (i: CalItem) => i.end ?? new Date(new Date(i.start!).getTime() + 3600000).toISOString();
// Timed items (interviews) open with their real time; the rest as all-day reminders
const gcal = (i: CalItem) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(i.title)}&dates=${i.start ? `${utc(i.start)}/${utc(endOf(i))}` : `${compact(i.date)}/${compact(addDays(i.date, 1))}`}${i.where ? `&location=${encodeURIComponent(i.where)}` : ""}`;
const outlook = (i: CalItem) => `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(i.title)}${i.start ? `&startdt=${i.start}&enddt=${endOf(i)}` : `&startdt=${i.date}&enddt=${addDays(i.date, 1)}&allday=true`}${i.where ? `&location=${encodeURIComponent(i.where)}` : ""}`;
const timeOf = (i: CalItem) => (i.start ? new Date(i.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00`).toLocaleDateString("en-US", o);
// Moving a timed item keeps its time of day
const shiftTime = (i: CalItem, date: string) => {
  const s = new Date(i.start!), e = new Date(i.end ?? s.getTime() + 3600000);
  const ns = new Date(`${date}T${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`);
  return { start: ns.toISOString(), end: new Date(ns.getTime() + (e.getTime() - s.getTime())).toISOString() };
};
const nextWeekday = (from: string, wd: number) => { const d = new Date(`${from}T12:00`); d.setDate(d.getDate() + ((wd - d.getDay() + 7) % 7)); return d.toISOString().slice(0, 10); };

// ---------- live calendar link ----------
function Subscribe() {
  const { user, enabled, ready } = useUser();
  const [token, setToken] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const sb = supabase();
    if (!sb || !user) return;
    (async () => {
      const { data } = await sb.from("cal_tokens").select("token").eq("user_id", user.id).maybeSingle();
      if (data?.token) return setToken(data.token);
      const ins = await sb.from("cal_tokens").insert({ user_id: user.id }).select("token").single();
      if (ins.data?.token) setToken(ins.data.token);
    })();
  }, [user]);
  if (!ready || !enabled) return null;
  if (!user) return (
    <section className="panel flex flex-wrap items-center justify-between gap-3 p-5" id="subscribe">
      <div><h2>Put this on your real calendar</h2><p className="text-sm text-muted">Sign in to get a private calendar link for Google, Apple, or Outlook that updates on its own.</p></div>
      <Link href="/account" className="btn btn-primary">Sign in</Link>
    </section>
  );
  const https = token ? `${location.origin}/api/cal/${token}.ics` : "";
  const webcal = https.replace(/^https?:/, "webcal:");
  return (
    <section className="panel space-y-3 p-5" id="subscribe">
      <div><h2>Put this on your real calendar</h2>
        <p className="text-sm text-muted">Subscribe once. Deadlines, interviews, apply days, follow-ups, and networking windows show up in your calendar app and keep updating. Works with Google, Apple, Outlook, and any app that takes a calendar link. Google refreshes subscribed calendars every several hours.</p></div>
      {token ? (
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-primary" href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
          <a className="btn" href={webcal}>Add to Apple Calendar</a>
          <a className="btn" href={`https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=GradRise`} target="_blank" rel="noopener noreferrer">Add to Outlook.com</a>
          <a className="btn" href={`https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=GradRise`} target="_blank" rel="noopener noreferrer">Add to school or work Outlook</a>
          <button className="btn" onClick={async () => { await navigator.clipboard.writeText(https); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy link"}</button>
        </div>
      ) : <div className="h-10 w-72 animate-pulse rounded-lg bg-sunk" />}
      <p className="text-xs text-faint">The link is private to you. Anyone with it can see your calendar items, so don&apos;t post it.</p>
    </section>
  );
}

// How sure we are about a date: solid for things we saw, lighter for estimates, dashed for guesses
export function SureTag({ s }: { s: import("@/lib/calitems").Sure }) {
  const cls = s === "seen" ? "border-transparent bg-accent-soft text-accent" : s === "researched" ? "border-line text-muted" : "border-dashed border-faint text-faint";
  return <span title={SURE[s].why} className={`ml-2 inline-block whitespace-nowrap rounded-full border px-2 py-px align-middle text-[11.5px] font-semibold ${cls}`}>{SURE[s].label}</span>;
}

// ---------- this week's plan: at most 5 things ----------
function WeeklyPlan({ items }: { items: CalItem[] }) {
  const [apps] = useApps();
  const [contacts] = useContacts();
  const [cal, setCal] = useCal();
  const t = today();
  const plan: CalItem[] = [];
  const saved = apps.filter((a) => a.stage === "Saved").sort((a, b) => (a.closes || "9999").localeCompare(b.closes || "9999"));
  [2, 4].forEach((wd, i) => {
    const a = saved[i];
    if (a) plan.push({ id: `plan:apply:${a.jobId}`, date: nextWeekday(t, wd), title: `Apply to ${a.company}: ${a.title}`, kind: "apply", jobId: a.jobId.startsWith("manual") || a.jobId.startsWith("mail") ? undefined : a.jobId });
  });
  contacts.filter((c) => c.stage === "To contact").slice(0, 2).forEach((c) => plan.push({ id: `plan:msg:${c.id}`, date: nextWeekday(t, 3), title: `Message ${c.name} (${c.company})`, kind: "network" }));
  const netNow = items.find((i) => i.kind === "network" && i.date <= addDays(t, 7));
  if (plan.filter((p) => p.kind === "network").length < 2 && netNow) plan.push({ id: `plan:find:${netNow.id}`, date: nextWeekday(t, 3), title: `${netNow.title.replace("Start networking: ", "Find 2 people for ")}`, kind: "network" });
  items.filter((i) => i.kind === "follow-up" && i.date <= addDays(t, 7)).slice(0, 1).forEach((i) => plan.push(i));
  const week = plan.slice(0, 5);
  const added = week.length > 0 && week.every((p) => cal.some((c) => c.id === p.id) || p.kind === "follow-up");

  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2>This week</h2><p className="text-sm text-muted">Up to five things, so the week stays doable.</p></div>
        {week.length > 0 && <button className="btn btn-primary" disabled={added} onClick={() => setCal([...cal, ...week.filter((p) => p.kind !== "follow-up" && !cal.some((c) => c.id === p.id))])}>{added ? "On your calendar" : "Add this week to my calendar"}</button>}
      </div>
      {week.length ? (
        <ul className="mt-3 divide-y divide-line">
          {week.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND[p.kind].color }} />
              <span className="tabular w-16 shrink-0 text-muted">{fmt(p.date, { weekday: "short" })}</span>
              <span className="flex-1">{p.jobId ? <Link href={`/jobs/${p.jobId}`} className="hover:text-accent">{p.title}</Link> : p.title}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-muted">Save a couple of roles from <Link href="/feed" className="link">your feed</Link> and add people on the <Link href="/network" className="link">Network</Link> page. Your week builds itself from those.</p>}
    </section>
  );
}

// ---------- month grid ----------
function Month({ items, month, setMonth, onOpen, onMove }: { items: CalItem[]; month: string; setMonth: (m: string) => void; onOpen: (i: CalItem) => void; onMove: (id: string, date: string) => void }) {
  const [over, setOver] = useState("");
  const first = new Date(`${month}-01T12:00`);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d.toISOString().slice(0, 10); });
  const by = new Map<string, CalItem[]>();
  for (const i of items) { if (!by.has(i.date)) by.set(i.date, []); by.get(i.date)!.push(i); }
  const shift = (n: number) => { const d = new Date(first); d.setMonth(d.getMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const t = today();
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2>{first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
        <div className="flex gap-1"><button className="btn !px-3 !py-1" onClick={() => shift(-1)} aria-label="Previous month">‹</button><button className="btn !py-1" onClick={() => setMonth(t.slice(0, 7))}>Today</button><button className="btn !px-3 !py-1" onClick={() => shift(1)} aria-label="Next month">›</button></div>
      </div>
      <div className="grid grid-cols-7 border-b border-line bg-sunk text-center text-xs font-semibold text-muted">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1.5">{d}</div>)}</div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = by.get(d) ?? [];
          const other = d.slice(0, 7) !== month;
          return (
            <div key={d} className={`min-h-[92px] border-b border-r border-line p-1.5 ${other ? "bg-sunk/50 text-faint" : ""} ${over === d ? "!bg-accent-soft" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setOver(d); }} onDragLeave={() => setOver((o) => (o === d ? "" : o))}
              onDrop={(e) => { e.preventDefault(); setOver(""); const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, d); }}>
              <div className={`mb-1 inline-grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${d === t ? "bg-accent text-white" : ""}`}>{Number(d.slice(8))}</div>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((i) => (
                  <button key={i.id} title={`${i.title}.${sureOf(i) ? ` ${SURE[sureOf(i)!].label}.` : ""} Tap to change, or drag to another day.`} draggable
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", i.id); e.dataTransfer.effectAllowed = "move"; }}
                    onClick={() => onOpen(i)}
                    className="block w-full cursor-grab truncate rounded px-1.5 py-0.5 text-left text-[12px] font-medium hover:ring-1 hover:ring-current active:cursor-grabbing" style={{ background: `color-mix(in srgb, ${KIND[i.kind].color} 14%, var(--card))`, color: KIND[i.kind].color }}>
                    {i.start && <span className="tabular">{timeOf(i).replace(":00", "").replace(" ", "").toLowerCase()} </span>}{i.title}
                  </button>
                ))}
                {list.length > 3 && <button className="px-1 text-[12px] text-muted hover:text-ink" onClick={() => onOpen(list[3])}>+{list.length - 3} more</button>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type Tab = "calendar" | "timeline" | "settings";

export default function CalendarView({ seasons, pathNames, firms = [], books = [], checked = "" }: { seasons: Season[]; pathNames: Record<string, string>; firms?: FirmTiming[]; books?: Playbook[]; checked?: string }) {
  const [timing] = useTiming();
  const [profile] = useProfile();
  const [cal, setCal] = useCal();
  const [contacts] = useContacts();
  const [draft, setDraft] = useState({ date: today(), title: "" });
  const [view, setView] = useState<"month" | "list">("month");
  const [month, setMonth] = useState(today().slice(0, 7));
  const everything = useMemo(() => calendarItems(cal, profile, contacts, seasons, pathNames, today(), true, firms, books, timing), [cal, profile, contacts, seasons, pathNames, firms, books, timing]);
  const all = useMemo(() => everything.filter((i) => !i.hidden), [everything]);
  const hidden = everything.filter((i) => i.hidden);
  // Three tabs, each doing one job. The tab lives in the URL so links (email, work-block invites) land on the right one.
  const [tab, setTabState] = useState<Tab>("calendar");
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("tab"), h = location.hash.slice(1);
    const t: Tab | null = q === "timeline" || q === "settings" || q === "calendar" ? q : ["work-blocks", "controls", "busy", "subscribe"].includes(h) ? "settings" : h === "timeline" ? "timeline" : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the tab from the link once
    if (t) setTabState(t);
    if (h) setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: "start" }), 60);
  }, []);
  const setTab = (t: Tab) => { setTabState(t); const u = new URL(location.href); if (t === "calendar") u.searchParams.delete("tab"); else u.searchParams.set("tab", t); u.hash = ""; history.replaceState(null, "", u); window.scrollTo({ top: 0 }); };
  const [editing, setEditing] = useState<CalItem | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  // From an email's "Move or remove" link: open that item right away
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("edit");
    if (!id || !everything.length) return; // wait until the calendar has loaded
    const i = everything.find((x) => x.id === id);
    history.replaceState(null, "", location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time open from a link
    if (i && !i.hidden) setEditing(i); else setGone(true);
  }, [everything]);
  // Keep the student's version of an item: replace it if it's stored, add a copy if GradRise made it
  const put = (i: CalItem) => setCal((cur) => cur.some((c) => c.id === i.id) ? cur.map((c) => (c.id === i.id ? i : c)) : [...cur, i]);
  const change = (i: CalItem) => { put({ ...i, moved: i.kind !== "custom" ? true : undefined }); setEditing(null); };
  const hide = (i: CalItem) => { if (i.kind === "custom") setCal((cur) => cur.filter((c) => c.id !== i.id)); else put({ ...i, hidden: true }); setEditing(null); };
  const [busy, setBusy] = useState<Span[]>([]);
  const onBusy = useCallback((b: Span[]) => setBusy(b), []);
  const moveTo = (i: CalItem, s: number, e: number) => {
    const d = new Date(s), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    put({ ...i, date: day, start: new Date(s).toISOString(), end: new Date(e).toISOString(), moved: i.kind !== "custom" ? true : undefined });
  };
  const reset = (i: CalItem) => { setCal((cur) => cur.filter((c) => c.id !== i.id)); setEditing(null); };
  const restore = (i: CalItem) => (isMade(i.id) && !i.moved ? reset(i) : put({ ...i, hidden: undefined }));
  const move = (id: string, date: string) => { const i = all.find((x) => x.id === id); if (i && i.date !== date) put({ ...i, date, moved: i.kind !== "custom" ? true : undefined, ...(i.start ? shiftTime(i, date) : {}) }); };
  const upcoming = all.filter((i) => i.date >= today());
  const months = new Map<string, CalItem[]>();
  for (const i of upcoming) { const m = i.date.slice(0, 7); if (!months.has(m)) months.set(m, []); months.get(m)!.push(i); }

  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toICS(all)], { type: "text/calendar" }));
    a.download = "career-calendar.ics";
    a.click();
  };
  const addCustom = () => {
    if (!draft.title) return;
    setCal([...cal, { id: `c-${draft.date}-${draft.title.slice(0, 20)}`, date: draft.date, title: draft.title, kind: "custom" }]);
    setDraft({ date: today(), title: "" });
  };

  const TABS: [Tab, string][] = [["calendar", "My calendar"], ["timeline", "My timeline"], ["settings", "Settings"]];
  return (
    <div className="space-y-5">
      <div><PageHeader title="Calendar" sub="Your deadlines, follow-ups and recruiting dates, timed to your class. You decide what goes on it."
        actions={tab === "calendar" ? <div className="flex rounded-xl border border-line bg-card p-0.5">{(["month", "list"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ${view === v ? "bg-accent-soft text-accent" : "text-muted"}`}>{v}</button>)}</div> : undefined} /></div>
      <div role="tablist" aria-label="Calendar sections" className="flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[15px] font-semibold ${tab === t ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</button>)}
      </div>
      {gone && <div className="panel flex items-center justify-between gap-3 p-4 text-sm"><span>That one is already off your calendar, so it won&apos;t show up in your email again.</span><button className="text-muted hover:text-ink" onClick={() => setGone(false)}>OK</button></div>}
      {!profile && <div className="panel p-4 text-sm"><Link href="/onboarding" className="link">Set up your paths</Link> to get recruiting dates on your calendar.</div>}

      {tab === "calendar" && <>
      <TimingCheck items={all} />
      <WeeklyPlan items={all} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {Object.entries(KIND).map(([k, v]) => <span key={k} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: v.color }} />{v.label}</span>)}
        <span className="basis-full text-[13px] text-muted sm:basis-auto sm:ml-auto">Tap anything to move, rename or remove it.<span className="hidden lg:inline"> Or drag it to another day.</span></span>
        {hidden.length > 0 && <button className="text-[13px] text-muted underline hover:text-ink" onClick={() => setShowHidden((v) => !v)}>{showHidden ? "Hide" : "Show"} {hidden.length} taken off</button>}
      </div>
      {showHidden && hidden.length > 0 && (
        <div className="panel divide-y divide-line">
          {hidden.map((i) => (
            <div key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm text-muted">
              <span className="tabular w-24">{fmt(i.date, { weekday: "short", month: "short", day: "numeric" })}</span>
              <span className="flex-1 line-through">{i.title}</span>
              <button className="text-accent" onClick={() => restore(i)}>Put back</button>
            </div>
          ))}
        </div>
      )}

      {view === "month" ? <Month items={all} month={month} setMonth={setMonth} onOpen={setEditing} onMove={move} /> : (
        <div className="space-y-4">
          {[...months.entries()].map(([m, items]) => (
            <section key={m} className="space-y-2">
              <h2>{fmt(`${m}-15`, { month: "long", year: "numeric" })}</h2>
              <div className="panel divide-y divide-line">
                {items.map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND[i.kind].color }} />
                    <span className="tabular w-24 text-muted">{fmt(i.date, { weekday: "short", month: "short", day: "numeric" })}</span>
                    <span className="flex-1">{i.jobId && !i.jobId.startsWith("mail-") ? <Link className="hover:text-accent" href={`/jobs/${i.jobId}`}>{i.title}</Link> : i.title}{i.start && <span className="text-muted"> at {timeOf(i)}</span>}{sureOf(i) && <SureTag s={sureOf(i)!} />}{i.where && <span className="text-muted">, {/^https?:/.test(i.where) ? <a className="link" href={i.where} target="_blank" rel="noopener noreferrer">join link</a> : i.where}</span>}</span>
                    <a className="text-xs text-accent" href={gcal(i)} target="_blank" rel="noopener noreferrer">+ Google</a>
                    <a className="text-xs text-accent" href={outlook(i)} target="_blank" rel="noopener noreferrer">+ Outlook</a>
                    <button className="tap px-2 text-xs font-semibold text-ink hover:text-accent" onClick={() => setEditing(i)}>Edit</button>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {!upcoming.length && <div className="panel p-8 text-center text-muted">Nothing coming up. Save roles from your feed and their deadlines land here.</div>}
        </div>
      )}

      <div className="panel flex flex-wrap gap-2 p-4">
        <input className="input !w-auto" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        <input className="input min-w-[200px] flex-1" placeholder="Add your own: coffee chat, career fair, HireVue due…" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addCustom()} />
        <button className="btn btn-primary" onClick={addCustom}>Add</button>
      </div>
      </>}

      {tab === "timeline" && (books.length > 0 ? <RecruitingTimeline books={books} checked={checked} onSettings={() => setTab("settings")} /> : <div className="panel p-6 text-muted">No recruiting timelines loaded.</div>)}

      {tab === "settings" && <>
        {books.length > 0 && <CalendarControls books={books} />}
        <Subscribe />
        <WorkBlocks />
        <PlanBlocks />
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span className="text-muted">Want a one-time copy instead of the live link?</span><button className="btn" onClick={download}>Download .ics</button></div>
      </>}
      {/* Always mounted so the editor can warn about clashes on any tab */}
      <div className={tab === "settings" ? "" : "hidden"}><BusyCheck items={all} onMove={moveTo} onBusy={onBusy} /></div>
      {editing && <ItemEditor key={editing.id} item={editing} busy={busy} onClose={() => setEditing(null)} onSave={change} onHide={hide} onReset={isMade(editing.id) ? reset : undefined} />}
    </div>
  );
}
