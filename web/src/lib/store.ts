"use client";
// Per-browser storage for the pilot: profile, tracker, and calendar items.
// Moves to Supabase (per-account, synced across devices) once logins are on.
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { Profile } from "./types";

export type Stage = "Saved" | "Applied" | "Online assessment" | "Interviewing" | "Offer" | "Closed";
export const STAGES: Stage[] = ["Saved", "Applied", "Online assessment", "Interviewing", "Offer", "Closed"];

export interface Application {
  jobId: string;
  company: string;
  title: string;
  url: string;
  closes: string;
  stage: Stage;
  savedOn: string;
  appliedOn?: string;
  notes?: string;
  est?: import("./types").CloseEst; // our close estimate at the time you saved it
}

export interface CalItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  kind: "deadline" | "apply" | "follow-up" | "network" | "season" | "custom" | "interview";
  jobId?: string;
  start?: string; // ISO date-time, for things with a real time (interviews from calendar invites)
  end?: string;
  where?: string; // location or meeting link
  moved?: boolean; // the student changed one GradRise made (date, time or name); it keeps their version
  hidden?: boolean; // the student took it off their calendar; kept so it isn't added back
}

// One cached snapshot per key, so useSyncExternalStore gets a stable value between writes
const cache = new Map<string, { raw: string | null; val: unknown }>();
function read<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    /* storage blocked */
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.val as T;
  let val: T = fallback;
  try {
    if (raw) val = JSON.parse(raw) as T;
  } catch {
    /* bad JSON: start fresh */
  }
  cache.set(key, { raw, val });
  return val;
}
export const SYNC_KEYS = ["ce.profile", "ce.apps", "ce.cal", "ce.contacts", "ce.conn", "ce.seen", "ce.inbox", "ce.goal", "ce.searches", "ce.digest", "ce.blocks", "ce.resumetext", "ce.timing", "ce.hide", "ce.busy", "ce.timingcheck"] as const;

export function readRaw(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
// Writes coming from the cloud mark themselves so the sync layer doesn't push them straight back
export function writeFromCloud(key: string, v: unknown) {
  write(key, v, true);
}

function write(key: string, v: unknown, fromCloud = false) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    cache.set(key, { raw: JSON.stringify(v), val: v }); // private mode: keep it in memory
  }
  window.dispatchEvent(new Event(`store:${key}`));
  if (!fromCloud) window.dispatchEvent(new CustomEvent("store:changed", { detail: key }));
}

const subscribe = (key: string) => (cb: () => void) => {
  window.addEventListener(`store:${key}`, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(`store:${key}`, cb);
    window.removeEventListener("storage", cb);
  };
};
const noop = () => () => {};

function useStored<T>(key: string, fallback: T) {
  const [fb] = useState(fallback);
  const sub = useMemo(() => subscribe(key), [key]);
  const v = useSyncExternalStore(sub, () => read(key, fb), () => fb);
  const ready = useSyncExternalStore(noop, () => true, () => false);
  // Pass a function to update from the latest saved value, never a copy captured earlier in the page's life
  const set = useCallback((next: T | ((prev: T) => T)) => write(key, typeof next === "function" ? (next as (p: T) => T)(read(key, fb)) : next), [key, fb]);
  return [v, set, ready] as const;
}

// Networking: people the student is reaching out to, and their own LinkedIn connections export
export type OutStage = "To contact" | "Messaged" | "Replied" | "Call set" | "Referred";
export const OUT_STAGES: OutStage[] = ["To contact", "Messaged", "Replied", "Call set", "Referred"];
export interface Contact {
  id: string;
  name: string;
  company: string;
  role: string;
  how: string; // alum, recruiter, team member...
  stage: OutStage;
  lastTouch: string;
  link?: string;
  jobId?: string;
  notes?: string;
}
export interface Connection {
  name: string;
  company: string;
  position: string;
  url: string;
}

// Profiles saved by older versions can miss newer fields; fill them so no page trips over a missing list
export const PROFILE_DEFAULTS: Profile = { name: "", school: "", classYear: "", levels: [], paths: [], showAdjacent: true, cities: [], remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true, majors: [] };
export const useProfile = () => {
  const [p, set, ready] = useStored<Profile | null>("ce.profile", null);
  const v = useMemo(() => (p ? { ...PROFILE_DEFAULTS, ...p } : null), [p]);
  return [v, set, ready] as const;
};
// Roles saved by older versions of the app, the inbox, or the extension can be missing fields.
// Fill them in here so no page has to guard against a half-empty role.
const cleanApp = (a: Application): Application => ({
  ...a, jobId: String(a.jobId), company: a.company || "Unknown company", title: a.title || "Role", url: a.url || "", closes: a.closes || "",
  stage: STAGES.includes(a.stage) ? a.stage : "Saved", savedOn: a.savedOn || a.appliedOn || today(),
});
export function useApps() {
  const [raw, set, ready] = useStored<Application[]>("ce.apps", []);
  const apps = useMemo(() => (Array.isArray(raw) ? raw.filter((a) => a && a.jobId).map(cleanApp) : []), [raw]);
  return [apps, set, ready] as const;
}
export const useCal = () => useStored<CalItem[]>("ce.cal", []);
export const useContacts = () => useStored<Contact[]>("ce.contacts", []);
export const useConnections = () => useStored<Connection[]>("ce.conn", []);
export const useInbox = () => useStored<import("./inbox").InboxEvent[]>("ce.inbox", []);
export const useSeen = () => useStored<string>("ce.seen", "");
// The resume text syncs to the student's account when signed in (only they can read it), so it's on every device.
// Removing it removes the account copy too.
export interface ResumeText { text: string; pages: number; name: string; on: string }
export const useResumeText = () => useStored<ResumeText | null>("ce.resumetext", null);
export const useGuide = () => useStored<{ hide?: boolean; app?: boolean }>("ce.guide", {});
export const useGoal = () => useStored<number>("ce.goal", 5);
export type DigestFreq = "daily" | "weekly" | "off";
export type DigestSection = "new" | "closing" | "today" | "timeline" | "big" | "soon";
export const useDigest = () => useStored<{ freq?: DigestFreq; asked?: boolean; skip?: DigestSection[]; max?: number; soonFrom?: "follow" | "fields" | "industries" }>("ce.digest", {});
// Private link to the student's own calendar, read for busy times only (synced so work blocks can avoid them)
export const useBusyLink = () => useStored<{ link?: string; added?: string }>("ce.busy", {});
export const useTimingChecks = () => useStored<Record<string, string>>("ce.timingcheck", {});
export const useBlockSettings = () => useStored<import("./blocks").BlockSettings>("ce.blocks", {});
export const usePrevSeen = () => useStored<string>("ce.prevSeen", "");

// The student's own date, not UTC (late evening in California is already tomorrow in UTC)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const addDays = (d: string, n: number) => new Date(new Date(d).getTime() + n * 86400000).toISOString().slice(0, 10);

// Saving a role plans the work around how sure we are about its close date. One "apply" day per role, set
// early on purpose: a reminder a week before a guessed date is often a reminder after the role is gone.
//   stated date:   apply 5 days before it (room for a referral or an assessment), plus a last call the day before
//   likely date:   apply 10 days before it, never later than 4 days from now
//   no real date:  apply within 3 days of saving; rolling and long-open roles fill without warning
// Plus a nudge to find someone at the company the next day, and a check-in if it's still sitting in Saved.
export function calForSaved(a: Application, est?: import("./types").CloseEst): CalItem[] {
  const t = today(), items: CalItem[] = [];
  const at = (d: string) => (d < t ? t : d);
  const role = `${a.company}: ${a.title}`;
  const stated = a.closes || (est?.c === "high" ? est.d : "");
  let applyBy: string;
  if (stated) {
    items.push({ id: `${a.jobId}:deadline`, date: stated, title: `${a.company} closes: ${a.title}`, kind: "deadline", jobId: a.jobId });
    applyBy = at(addDays(stated, -5));
    const last = addDays(stated, -1);
    if (last > applyBy) items.push({ id: `${a.jobId}:lastcall`, date: last, title: `Last call, closes tomorrow: ${role}`, kind: "deadline", jobId: a.jobId });
  } else if (est?.d && est.c === "medium") {
    items.push({ id: `${a.jobId}:deadline`, date: est.d, title: `Likely closes (estimate): ${role}`, kind: "deadline", jobId: a.jobId });
    applyBy = at(addDays(est.d, -10) < addDays(t, 4) ? addDays(est.d, -10) : addDays(t, 4));
  } else {
    applyBy = addDays(t, 3);
  }
  items.push({ id: `${a.jobId}:apply`, date: applyBy, title: `Apply: ${role}`, kind: "apply", jobId: a.jobId });
  items.push({ id: `${a.jobId}:net`, date: addDays(t, 1), title: `Find one person at ${a.company} to ask about this role`, kind: "network", jobId: a.jobId });
  items.push({ id: `${a.jobId}:nudge`, date: addDays(applyBy, 4), title: `Still saved, not applied: ${role}`, kind: "follow-up", jobId: a.jobId });
  return items;
}

// Once you apply, the apply-side reminders go away (the deadline stays as a record)
export const isApplyReminder = (c: CalItem, jobId: string) => c.jobId === jobId && /:(apply|net|nudge|lastcall)$/.test(c.id);

// Applying adds a follow-up a week later
export function calForApplied(a: Application): CalItem[] {
  return [{ id: `${a.jobId}:follow`, date: addDays(today(), 8), title: `Follow up with ${a.company}`, kind: "follow-up", jobId: a.jobId }];
}


// Take a role off your saved list (or out of the tracker): the role, plus the reminders GradRise added for it.
// Real interviews and anything you added yourself stay. Returns what was removed so the page can offer Undo.
export function useUnsave() {
  const [, setApps] = useApps();
  const [, setCal] = useCal();
  const remove = useCallback((jobId: string) => {
    let gone: { app?: Application; cal: CalItem[] } = { cal: [] };
    setApps((cur) => { gone = { ...gone, app: cur.find((a) => a.jobId === jobId) }; return cur.filter((a) => a.jobId !== jobId); });
    setCal((cur) => { const made = (i: CalItem) => i.jobId === jobId && i.kind !== "interview" && i.kind !== "custom"; gone = { ...gone, cal: cur.filter(made) }; return cur.filter((i) => !made(i)); });
    return gone;
  }, [setApps, setCal]);
  const undo = useCallback((g: { app?: Application; cal: CalItem[] }) => {
    if (g.app) setApps((cur) => (cur.some((a) => a.jobId === g.app!.jobId) ? cur : [...cur, g.app!]));
    if (g.cal.length) setCal((cur) => [...cur, ...g.cal.filter((i) => !cur.some((c) => c.id === i.id))]);
  }, [setApps, setCal]);
  return { remove, undo };
}

// Saved searches: what you typed and picked, plus the day you last opened it (for "N new since")
export interface SavedSearch { id: string; name: string; q: string; filters: Partial<import("./types").Filters>; sort: string; lastOpened: string }
export const useSearches = () => useStored<SavedSearch[]>("ce.searches", []);
// Roles and companies a student doesn't want in their own feed. Only theirs: nothing changes for anyone else.
export interface Hidden { jobs?: string[]; companies?: string[] }
export const useHidden = () => useStored<Hidden>("ce.hide", {});
export const useTiming = () => useStored<import("./playbooks").TimingPrefs>("ce.timing", {});
