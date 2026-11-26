// Everything that belongs on a student's calendar, built the same way for the page and the live feed.
import { LEVEL_NAMES } from "./score";
import type { CalItem, Contact } from "./store";
import { windows } from "./timing";
import type { Profile, Season } from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => iso(new Date(new Date(d).getTime() + n * 86400000));

// The feed runs on a server in UTC; "today" for a student is their local day (US time, the latest common zone)
const localToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

export function calendarItems(cal: CalItem[], profile: Profile | null, contacts: Contact[], seasons: Season[], pathNames: Record<string, string>, today = localToday(), withHidden = false): CalItem[] {
  const made: CalItem[] = [];
  if (profile) {
    for (const w of windows(seasons, profile.paths, profile.levels, profile.classYear)) {
      if (w.status === "passed") continue;
      const nm = `${pathNames[w.path] ?? w.path} ${LEVEL_NAMES[w.level].toLowerCase()}`;
      made.push({ id: `net:${w.path}:${w.level}`, date: w.networkFrom < today ? today : w.networkFrom, title: `Start networking: ${nm}`, kind: "network" });
      made.push({ id: `open:${w.path}:${w.level}`, date: w.opens, title: `${nm} applications usually open`, kind: "season" });
    }
  }
  for (const c of contacts) {
    if (c.stage === "Messaged" && addDays(c.lastTouch, 7) >= addDays(today, -30))
      made.push({ id: `fu:${c.id}`, date: addDays(c.lastTouch, 7), title: `Follow up with ${c.name} (${c.company})`, kind: "follow-up" });
  }
  // The student's own copy of an item always wins, so one they moved, renamed or hid stays that way
  const mine = new Set(cal.map((c) => c.id));
  return [...cal, ...made.filter((i) => !mine.has(i.id))]
    .filter((i) => withHidden || !i.hidden)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? "").localeCompare(b.start ?? ""));
}

export function toICS(items: CalItem[], name = "GradRise") {
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GradRise//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, "X-PUBLISHED-TTL:PT6H", "REFRESH-INTERVAL;VALUE=DURATION:PT6H"];
  const utc = (t: string) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  for (const i of items) {
    const d = i.date.replace(/-/g, "");
    const next = addDays(i.date, 1).replace(/-/g, "");
    // Interviews carry a real time; everything else is an all-day marker that doesn't block your day
    const when = i.start
      ? [`DTSTART:${utc(i.start)}`, `DTEND:${utc(i.end ?? new Date(new Date(i.start).getTime() + 3600000).toISOString())}`, "TRANSP:OPAQUE"]
      : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, "TRANSP:TRANSPARENT"];
    lines.push("BEGIN:VEVENT", `UID:${i.id.replace(/[^\w:.-]/g, "_")}@gradrise.app`, `DTSTAMP:${stamp}`, ...when,
      `SUMMARY:${esc(i.title)}`, ...(i.where ? [`LOCATION:${esc(i.where)}`] : []), `CATEGORIES:${i.kind}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
