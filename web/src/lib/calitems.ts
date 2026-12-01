// Everything that belongs on a student's calendar, built the same way for the page and the live feed.
import { LEVEL_NAMES } from "./score";
import type { CalItem, Contact } from "./store";
import { windows } from "./timing";
import type { Company, Profile, Season } from "./types";
import type { Openings } from "./openings";
import { covered, playbookItems, type Playbook, type TimingPrefs } from "./playbooks";

// Companies with a past-season opening date we can plan around (from tools/openings.py), kept small for the browser
export interface FirmTiming { name: string; slug: string; known?: boolean; paths: string[]; openings: Openings }
export function firmTimings(companies: Record<string, Company & { openings?: Openings }>): FirmTiming[] {
  return Object.values(companies)
    .filter((c) => c.openings && Object.values(c.openings).some((o) => o && !o.allYear && o.next))
    .map((c) => ({ name: c.name, slug: c.slug, known: !!c.known, paths: c.paths ?? [], openings: c.openings! }));
}
const WORD: Record<string, string> = { intern: "internships", new_grad: "new grad roles" };
const LEAD = 14; // get-ready nudge two weeks before a company usually opens

// Does a company's next opening fit this student's class year? Internships opening in the fall are for the next
// summer, and the internship that counts is the summer before senior year; new grad roles start the year you graduate.
function fitsClass(level: string, opens: string, classYear: string) {
  const cy = parseInt(classYear || "0", 10);
  if (!cy) return true;
  const y = Number(opens.slice(0, 4)), m = Number(opens.slice(5, 7));
  const forYear = m >= 7 ? y + 1 : y;
  return level === "intern" ? forYear <= cy - 1 && forYear >= cy - 3 : forYear === cy;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => iso(new Date(new Date(d).getTime() + n * 86400000));

// The feed runs on a server in UTC; "today" for a student is their local day (US time, the latest common zone)
const localToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

export function calendarItems(cal: CalItem[], profile: Profile | null, contacts: Contact[], seasons: Season[], pathNames: Record<string, string>, today = localToday(), withHidden = false, firms: FirmTiming[] = [], books: Playbook[] = [], prefs: TimingPrefs = {}): CalItem[] {
  const made: CalItem[] = [...playbookItems(profile, prefs, books, today)];
  const done = covered(profile, prefs, books, today);
  // Companies you follow, and well-known firms on your paths, that opened around the same time in past seasons
  if (profile) {
    const follow = new Set(profile.companies.map((c) => c.toLowerCase()));
    const until = addDays(today, 400); // a full season ahead: the openings that matter are often next fall
    const picks: { f: FirmTiming; lvl: string; next: string; n: number }[] = [];
    for (const f of firms) {
      const mine = follow.has(f.name.toLowerCase());
      if (!mine) continue; // only companies they follow, so the calendar stays theirs
      for (const lvl of profile.levels) {
        const o = f.openings[lvl as "intern" | "new_grad"];
        if (!o?.next || o.allYear || o.next < today || o.next > until || o.n < (mine ? 1 : 2) || !fitsClass(lvl, o.next, profile.classYear)) continue;
        picks.push({ f, lvl, next: o.next, n: o.n });
      }
    }
    for (const { f, lvl, next, n } of picks.sort((a, b) => a.next.localeCompare(b.next)).slice(0, 3)) {
      const prep = addDays(next, -LEAD);
      made.push({ id: `co:${f.slug}:${lvl}:prep`, date: prep < today ? today : prep, title: `Get ready for ${f.name} ${WORD[lvl]}: resume set, 2 people to message`, kind: "network" });
      made.push({ id: `co:${f.slug}:${lvl}:open`, date: next, title: `${f.name} ${WORD[lvl]} usually open around now (${n} past season${n > 1 ? "s" : ""})`, kind: "season" });
    }
  }
  if (profile) {
    // The older one-month season dates: only when no timeline covers the student's paths, and for one field at most
    const legacy = books.length && done.size ? [] : windows(seasons, profile.paths, profile.levels, profile.classYear)
      .filter((w) => w.status !== "passed" && !done.has(`${w.path}:${w.level === "entry" ? "new_grad" : w.level}`)).slice(0, 1);
    for (const w of legacy) {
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

export function toICS(items: CalItem[], name = "GradRise", alert: "none" | "morning" | "daybefore" = "none") {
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
      `SUMMARY:${esc(i.title)}`, ...(i.where ? [`LOCATION:${esc(i.where)}`] : []), `CATEGORIES:${i.kind}`,
      // A phone alert from their own calendar app, if they asked for one: 9am that day, or 9am the day before
      ...(alert !== "none" && !i.start && sureOf(i) ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(i.title)}`, `TRIGGER:${alert === "morning" ? "PT9H" : "-PT15H"}`, "END:VALARM"] : []),
      "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// How sure GradRise is about a date, shown on every item it adds, so students always know what they're trusting
export type Sure = "seen" | "researched" | "guess";
export const SURE: Record<Sure, { label: string; why: string }> = {
  seen: { label: "Seen it happen", why: "This date comes straight from the posting or from roles we saw go up." },
  researched: { label: "Researched estimate", why: "When this field usually recruits, from recent cycles and recruiting sources. Usually right within a few weeks." },
  guess: { label: "Rough guess", why: "From when this company opened in past seasons. Company dates move a lot, so check their careers page around then." },
};
export function sureOf(i: Pick<CalItem, "id" | "title">): Sure | null {
  if (/^(pb|open|net):/.test(i.id)) return "researched";
  if (i.id.startsWith("co:")) return "guess";
  if (i.id.endsWith(":deadline")) return /estimate/i.test(i.title) ? "guess" : "seen";
  if (i.id.endsWith(":lastcall")) return "seen";
  return null;
}
