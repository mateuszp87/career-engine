"use client";
// Per-browser storage for the pilot: profile, tracker, and calendar items.
// Moves to Supabase (per-account, synced across devices) once logins are on.
import { useCallback, useEffect, useState } from "react";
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
  kind: "deadline" | "apply" | "follow-up" | "network" | "season" | "custom";
  jobId?: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    window.dispatchEvent(new Event(`store:${key}`));
  } catch {
    /* private mode: keep going in memory */
  }
}

function useStored<T>(key: string, fallback: T) {
  const [v, setV] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setV(read(key, fallback));
    setReady(true);
    const on = () => setV(read(key, fallback));
    window.addEventListener(`store:${key}`, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(`store:${key}`, on);
      window.removeEventListener("storage", on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((next: T) => {
    setV(next);
    write(key, next);
  }, [key]);
  return [v, set, ready] as const;
}

export const useProfile = () => useStored<Profile | null>("ce.profile", null);
export const useApps = () => useStored<Application[]>("ce.apps", []);
export const useCal = () => useStored<CalItem[]>("ce.cal", []);

export const today = () => new Date().toISOString().slice(0, 10);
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

export function toICS(items: CalItem[]) {
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Career Engine//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Career"];
  for (const i of items) {
    const d = i.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${i.id}@career-engine`, `DTSTAMP:${d}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${esc(i.title)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
