// Everything that belongs on a student's calendar, built the same way for the page and the live feed.
import { LEVEL_NAMES } from "./score";
import type { CalItem, Contact } from "./store";
import { windows } from "./timing";
import type { Profile, Season } from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => iso(new Date(new Date(d).getTime() + n * 86400000));

export function calendarItems(cal: CalItem[], profile: Profile | null, contacts: Contact[], seasons: Season[], pathNames: Record<string, string>, today = iso(new Date())): CalItem[] {
  const out: CalItem[] = [...cal];
  if (profile) {
    for (const w of windows(seasons, profile.paths, profile.levels, profile.classYear)) {
      if (w.status === "passed") continue;
      const nm = `${pathNames[w.path] ?? w.path} ${LEVEL_NAMES[w.level].toLowerCase()}`;
      out.push({ id: `net:${w.path}:${w.level}`, date: w.networkFrom < today ? today : w.networkFrom, title: `Start networking: ${nm}`, kind: "network" });
      out.push({ id: `open:${w.path}:${w.level}`, date: w.opens, title: `${nm} applications usually open`, kind: "season" });
    }
  }
  for (const c of contacts) {
    if (c.stage === "Messaged" && addDays(c.lastTouch, 7) >= addDays(today, -30))
      out.push({ id: `fu:${c.id}`, date: addDays(c.lastTouch, 7), title: `Follow up with ${c.name} (${c.company})`, kind: "follow-up" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function toICS(items: CalItem[], name = "Career Engine") {
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Career Engine//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, "X-PUBLISHED-TTL:PT6H", "REFRESH-INTERVAL;VALUE=DURATION:PT6H"];
  for (const i of items) {
    const d = i.date.replace(/-/g, "");
    const next = addDays(i.date, 1).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${i.id.replace(/[^\w:.-]/g, "_")}@career-engine`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(i.title)}`, `CATEGORIES:${i.kind}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
