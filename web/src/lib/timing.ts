// Recruiting timing per path, aware of the student's class year. Mirrors planner/networking.py.
import type { Level, Season } from "./types";

const MONTH: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export interface Window {
  path: string;
  level: Level;
  opens: string;
  closes: string;
  networkFrom: string;
  networkUntil: string;
  status: "upcoming" | "network now" | "open now" | "passed";
  note: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

export function windows(seasons: Season[], paths: string[], levels: Level[], classYear: string, today = new Date()): Window[] {
  const out: Window[] = [];
  const cy = parseInt(classYear || "0", 10);
  for (const p of paths) {
    for (const lvl of levels) {
      const s = seasons.find((x) => x.path === p && (x.level === lvl || x.level === "any"));
      if (!s || s.opens_month === "year-round") continue;
      const om = MONTH[s.opens_month.slice(0, 3)];
      const cm = MONTH[s.closes_month.slice(0, 3)];
      let year: number;
      if (cy) year = lvl === "intern" ? cy - 2 : om >= 7 ? cy - 1 : cy;
      else {
        year = today.getFullYear();
        if (new Date(Date.UTC(year, om - 1, 1)) < addDays(today, -1)) year += 1;
      }
      const opens = new Date(Date.UTC(year, om - 1, 1));
      const closes = new Date(Date.UTC(year + (cm < om ? 1 : 0), cm - 1, 28));
      const nf = addDays(opens, -42);
      const status: Window["status"] =
        today > closes ? "passed" : today >= opens ? "open now" : today >= nf ? "network now" : "upcoming";
      out.push({ path: p, level: lvl, opens: iso(opens), closes: iso(closes), networkFrom: iso(nf), networkUntil: iso(addDays(opens, -14)), status, note: s.note });
    }
  }
  const order = { "open now": 0, "network now": 1, upcoming: 2, passed: 3 };
  return out.sort((a, b) => order[a.status] - order[b.status] || a.opens.localeCompare(b.opens));
}
