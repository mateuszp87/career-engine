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
export const SYNC_KEYS = ["ce.profile", "ce.apps", "ce.cal", "ce.contacts", "ce.conn", "ce.seen", "ce.inbox", "ce.goal", "ce.searches"] as const;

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
  const set = useCallback((next: T) => write(key, next), [key]);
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
const PROFILE_DEFAULTS: Profile = { name: "", school: "", classYear: "", levels: [], paths: [], showAdjacent: true, cities: [], remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true, majors: [] };
export const useProfile = () => {
  const [p, set, ready] = useStored<Profile | null>("ce.profile", null);
  const v = useMemo(() => (p ? { ...PROFILE_DEFAULTS, ...p } : null), [p]);
  return [v, set, ready] as const;
};
export const useApps = () => useStored<Application[]>("ce.apps", []);
export const useCal = () => useStored<CalItem[]>("ce.cal", []);
export const useContacts = () => useStored<Contact[]>("ce.contacts", []);
export const useConnections = () => useStored<Connection[]>("ce.conn", []);
export const useInbox = () => useStored<import("./inbox").InboxEvent[]>("ce.inbox", []);
export const useSeen = () => useStored<string>("ce.seen", "");
export const useGoal = () => useStored<number>("ce.goal", 5);
export const usePrevSeen = () => useStored<string>("ce.prevSeen", "");

// The student's own date, not UTC (late evening in California is already tomorrow in UTC)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const addDays = (d: string, n: number) => new Date(new Date(d).getTime() + n * 86400000).toISOString().slice(0, 10);

// Saving a job puts its deadline and an "apply by" day on the calendar
export function calForSaved(a: Application): CalItem[] {
  const items: CalItem[] = [];
  if (a.closes) {
    items.push({ id: `${a.jobId}:deadline`, date: a.closes, title: `${a.company} closes: ${a.title}`, kind: "deadline", jobId: a.jobId });
    const by = addDays(a.closes, -2);
    if (by >= today()) items.push({ id: `${a.jobId}:apply`, date: by, title: `Apply to ${a.company}: ${a.title}`, kind: "apply", jobId: a.jobId });
  } else {
    items.push({ id: `${a.jobId}:apply`, date: addDays(today(), 3), title: `Apply to ${a.company}: ${a.title}`, kind: "apply", jobId: a.jobId });
  }
  return items;
}

// Applying adds a follow-up a week later
export function calForApplied(a: Application): CalItem[] {
  return [{ id: `${a.jobId}:follow`, date: addDays(today(), 8), title: `Follow up with ${a.company}`, kind: "follow-up", jobId: a.jobId }];
}


// Saved searches: what you typed and picked, plus the day you last opened it (for "N new since")
export interface SavedSearch { id: string; name: string; q: string; filters: Partial<import("./types").Filters>; sort: string; lastOpened: string }
export const useSearches = () => useStored<SavedSearch[]>("ce.searches", []);
