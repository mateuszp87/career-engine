// When a student is busy, read from any calendar's private link (Google, Outlook, Apple iCloud all give one).
// We keep start and end times only. Titles, places and notes are thrown away the moment the file is read.
// Server only: the API route and the work-blocks job use it.
import ical, { type VEvent } from "node-ical";

export type Span = [number, number];

// Calendar links only, so this can't be pointed at anything else
const HOSTS = [/^calendar\.google\.com$/, /^outlook\.(office365|office|live)\.com$/, /^([a-z0-9-]+\.)?icloud\.com$/, /^calendar\.yahoo\.com$/, /^export\.calendar\.yandex\.com$/, /^[a-z0-9-]+\.fastmail\.com$/];

export function busyLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim().replace(/^webcals?:\/\//i, "https://"));
    if (u.protocol !== "https:" || !HOSTS.some((h) => h.test(u.hostname))) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function busySpans(ics: string, from: number, to: number): Span[] {
  const data = ical.sync.parseICS(ics);
  const out: Span[] = [];
  for (const e of Object.values(data)) {
    if (!e || e.type !== "VEVENT") continue;
    const ev = e as VEvent;
    // Our own work-block invites, free time, cancelled events and all-day markers don't count
    if (String(ev.uid ?? "").endsWith("@gradrise.app")) continue;
    if (ev.transparency === "TRANSPARENT" || ev.status === "CANCELLED") continue;
    if ((ev.start as { dateOnly?: boolean })?.dateOnly || ev.datetype === "date") continue;
    const s0 = ev.start?.getTime(), e0 = (ev.end ?? ev.start)?.getTime();
    if (!s0 || !e0) continue;
    const len = Math.max(e0 - s0, 15 * 60000);
    if (!ev.rrule) {
      if (s0 < to && s0 + len > from) out.push([s0, s0 + len]);
      continue;
    }
    // Repeating events (classes, practice, shifts): every time it happens in the window, minus skipped or moved ones
    const skipped = new Set(Object.values(ev.exdate ?? {}).map((d) => (d as Date).getTime()));
    const moved = ev.recurrences ?? {};
    for (const d of ev.rrule.between(new Date(from - len), new Date(to), true)) {
      const t = d.getTime();
      if (skipped.has(t)) continue;
      const key = d.toISOString().slice(0, 10);
      const m = moved[key] as VEvent | undefined;
      if (m) {
        if (m.status === "CANCELLED" || !m.start) continue;
        const ms = m.start.getTime(), me = (m.end ?? m.start).getTime();
        if (ms < to && me > from) out.push([ms, Math.max(me, ms + 15 * 60000)]);
      } else if (t < to && t + len > from) out.push([t, t + len]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export async function fetchBusy(link: string, from: number, to: number): Promise<Span[]> {
  const url = busyLink(link);
  if (!url) throw new Error("That isn't a calendar link we can read. Use the private iCal or ICS link from Google, Outlook or iCloud.");
  const r = await fetch(url, { headers: { "User-Agent": "GradRise calendar check (+https://gradrise.app)" }, redirect: "follow", signal: AbortSignal.timeout(12000), cache: "no-store" });
  if (!r.ok) throw new Error(r.status === 404 || r.status === 403 ? "That calendar link stopped working. It may have been reset. Copy a fresh one." : `Your calendar didn't answer (${r.status}). Try again in a bit.`);
  const text = await r.text();
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link didn't give back a calendar. Make sure it's the iCal or ICS link, not the web page link.");
  if (text.length > 15_000_000) throw new Error("That calendar is too big to read.");
  return busySpans(text, from, to);
}

export const overlaps = (busy: Span[], s: number, e: number, padMin = 10) => busy.some(([bs, be]) => bs < e + padMin * 60000 && be > s - padMin * 60000);
