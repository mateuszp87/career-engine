// Recruiting playbooks: for each field (and firm group inside it) the usual prep, network, apply, interview and
// second-chance windows, turned into real dates for one student from their class year, paths, the firms they're
// aiming for, and the companies they follow. The data is hand-written in data/playbooks.json from public
// career-center and recruiting-guide sources; every date is an estimate from recent cycles.
import type { CalItem } from "./store";
import type { Profile } from "./types";

export type Step = "prep" | "network" | "apply" | "interview" | "late";
type When = [number, number] | [number, number, number];
export interface Phase { step: Step; from: When; to?: When; title: string; tip: string }
export interface Group { id: string; name: string; default?: boolean; firms: string[]; phases: Phase[]; notes?: Record<string, string>; paths?: string[] }
export interface Playbook { id: string; name: string; level: "intern" | "new_grad"; paths: string[]; summary: string; groups: Group[]; sources: string[] }
export interface PlaybookFile { checked: string; playbooks: Playbook[] }

/** What the student chose: which firm groups per playbook, playbooks turned off, and ones added outside their paths. */
export type ItemKind = "ready" | "open" | "closing" | "late";
export interface TimingPrefs {
  groups?: Record<string, string[]>; off?: string[]; extra?: string[]; remind?: string[];
  // How the calendar behaves, all the student's call
  perWeek?: number;            // most timing items in one week (1 to 3)
  lead?: number;               // days of warning before applications open (0 = no get-ready item)
  skip?: ItemKind[];           // kinds of items they don't want
  quiet?: number[];            // weekdays (0 = Sunday) nothing should land on; items move to the next open day
  alert?: "none" | "morning" | "daybefore"; // phone alert on their own calendar app, from the live feed
}

export interface Mine { pb: Playbook; groups: Group[]; year: number; why: "path" | "added" | "follows" }
export interface TimelineStep { id: string; pb: Playbook; group: Group; phase: Phase; start: string; end: string; status: "done" | "now" | "next" | "later" }

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const at = (w: When, year: number, end = false) => {
  const y = year + w[0], m = w[1];
  return `${y}-${pad(m)}-${pad(w[2] ?? (end ? lastDay(y, m) : 1))}`;
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const followsFirm = (follow: string[], firm: string) => {
  const f = norm(firm);
  return follow.some((c) => { const n = norm(c); return n.length > 1 && (n === f || (f.length > 3 && (n.includes(f) || f.includes(n)))); });
};
const levelOf = (l: string) => (l === "entry" ? "new_grad" : l);

/** The internship summer (summer before senior year) or the graduation year this playbook should be dated from. */
function targetYear(pb: Playbook, classYear: string, today: string) {
  const cy = parseInt(classYear || "0", 10);
  if (cy) return pb.level === "intern" ? cy - 1 : cy;
  // No class year: the next cycle that hasn't fully passed
  const y0 = Number(today.slice(0, 4));
  for (let y = y0; y <= y0 + 3; y++) {
    const ends = pb.groups.flatMap((g) => g.phases.map((p) => at(p.to ?? p.from, y, true)));
    if (ends.some((e) => e >= today)) return y;
  }
  return y0 + 1;
}

/** The playbooks that apply to this student, with the firm groups they're aiming for. */
export function myPlaybooks(profile: Profile | null, prefs: TimingPrefs, all: Playbook[], today: string): Mine[] {
  if (!profile) return [];
  const levels = new Set(profile.levels.map(levelOf));
  const follow = profile.companies ?? [];
  const out: Mine[] = [];
  for (const pb of all) {
    if (!levels.has(pb.level) || prefs.off?.includes(pb.id)) continue;
    const onPath = pb.paths.some((p) => profile.paths.includes(p));
    const added = prefs.extra?.includes(pb.id);
    const followed = pb.groups.filter((g) => g.firms.some((f) => followsFirm(follow, f)));
    if (!onPath && !added && !followed.length) continue;
    const why: Mine["why"] = onPath ? "path" : added ? "added" : "follows";
    const year = targetYear(pb, profile.classYear, today);
    const chosen = prefs.groups?.[pb.id];
    let groups = chosen?.length ? pb.groups.filter((g) => chosen.includes(g.id))
      // Just following a firm brings in only that firm's group, not the whole field
      : why === "follows" ? followed
      // A group tied to one of their paths (sports inside media, nursing inside healthcare) beats the playbook's default
      : [...(pb.groups.some((g) => g.paths?.some((p) => profile.paths.includes(p))) ? pb.groups.filter((g) => g.paths?.some((p) => profile.paths.includes(p))) : pb.groups.filter((g) => g.default)), ...followed.filter((g) => !g.default)].filter((g, i, a) => a.indexOf(g) === i);
    if (!groups.length) groups = pb.groups.slice(0, 1);
    // If the main window has already passed this cycle, the next real chance takes over (unless they picked groups)
    const stillOpen = (g: Group) => g.phases.some((ph) => (ph.step === "apply" || ph.step === "late") && at(ph.to ?? ph.from, year, true) >= today);
    if (!chosen?.length && why !== "follows" && !groups.some(stillOpen)) groups = [...groups, ...pb.groups.filter((g) => !groups.includes(g) && stillOpen(g))];
    out.push({ pb, groups, year, why });
  }
  const rank = (m: Mine) => (m.why === "follows" ? 1000 : m.why === "added" ? 500 : Math.min(...m.pb.paths.map((p) => { const i = profile.paths.indexOf(p); return i < 0 ? 99 : i; })));
  return out.sort((a, b) => rank(a) - rank(b));
}

/** Which fields go on the calendar: the ones the student switched on, or by default their top 2 fields that still
 *  have a window ahead this cycle (a passed field on by default reminds them of nothing). */
export function reminded(mine: Mine[], prefs: TimingPrefs, today?: string) {
  if (prefs.remind) return mine.filter((m) => prefs.remind!.includes(m.pb.id));
  const own = mine.filter((m) => m.why !== "follows");
  const ahead = today ? own.filter((m) => m.groups.some((g) => g.phases.some((ph) => (ph.step === "apply" || ph.step === "late") && at(ph.to ?? ph.from, m.year, true) >= today))) : own;
  return (ahead.length ? ahead : own).slice(0, 2);
}

export function timeline(m: Mine, today: string): TimelineStep[] {
  const steps = m.groups.flatMap((g) => g.phases.map((phase, i) => {
    const start = at(phase.from, m.year), end = phase.to ? at(phase.to, m.year, true) : start;
    return { id: `pb:${m.pb.id}:${g.id}:${i}`, pb: m.pb, group: g, phase, start, end, status: "later" as TimelineStep["status"] };
  })).sort((a, b) => a.start.localeCompare(b.start));
  // For a field you only follow a firm in: just when applications open, interviews and second chances
  if (m.why === "follows") steps.splice(0, steps.length, ...steps.filter((s) => s.phase.step === "apply" || s.phase.step === "interview" || s.phase.step === "late"));
  let next = false;
  for (const s of steps) {
    s.status = s.end < today ? "done" : s.start <= today ? "now" : !next ? ((next = true), "next") : "later";
  }
  return steps;
}

const SHORT: Record<string, string> = { mbb: "MBB", tier2: "strategy firms", big4: "Big 4", bulge: "big banks", elite: "elite boutiques", middle: "middle-market banks", early: "", later: "later programs", cpg: "big brands", rest: "other firms", general: "other companies", big: "big companies", ux: "tech", arch: "studios", fashion: "fashion", studios: "studios", ads: "agencies", sports: "sports", pharma: "pharma and biotech", research: "research programs", ag: "ag and food", rn: "nurse residency", admin: "health admin", esg: "ESG", fellow: "fellowships", jobs: "jobs", repe: "REPE", brokerage: "brokerage", banks: "banks", studio: "studios" };
const label = (m: Mine, g: Group, follow: string[] = []) => {
  if (m.why === "follows") {
    const firms = g.firms.filter((f) => followsFirm(follow, f));
    const uniq = [...new Set(firms.map((f) => f.replace(/^J\.P\. Morgan$/, "JPMorgan")))].slice(0, 2);
    if (uniq.length) return `${uniq.join(" and ")} (${m.pb.name.replace(/ internships$/i, "").replace(/, full-time.*$/i, " full-time").toLowerCase()})`;
  }
  const base = m.pb.name.replace(/ internships$| interns$/i, "").replace(/, full-time.*$/i, " full-time");
  return m.pb.groups.length > 1 && SHORT[g.id] ? `${base} (${SHORT[g.id]})` : base;
};

const LEAD = 21; // a get-ready nudge three weeks before applications open
const PER_WEEK = 2; // never more than this many timing items in one week
const monthDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const nextMonday = (d: string) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + (((8 - t.getUTCDay()) % 7) || 7)); return t.toISOString().slice(0, 10); };
const isoWeek = (d: string) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };

/** Calendar items, kept to moments a student acts on: get ready 3 weeks before applications open, the day they
 *  open, and a second chance only if the main window was missed. Only the fields switched on, at most 2 a week,
 *  never stacked on today. Everything else (networking stretches, interviews) lives in the timeline, not the calendar. */
export function playbookItems(profile: Profile | null, prefs: TimingPrefs, all: Playbook[], today: string): CalItem[] {
  const follow = profile?.companies ?? [];
  const lead = prefs.lead ?? LEAD, skip = new Set(prefs.skip ?? []), cap = Math.min(3, Math.max(1, prefs.perWeek ?? PER_WEEK));
  const quiet = new Set((prefs.quiet ?? []).filter((d) => d >= 0 && d <= 6));
  const picks: (CalItem & { rank: number })[] = [];
  for (const m of reminded(myPlaybooks(profile, prefs, all, today), prefs, today)) {
    const steps = timeline(m, today);
    for (const g of m.groups.slice(0, 2)) {
      const mineG = steps.filter((s) => s.group.id === g.id);
      const applies = mineG.filter((s) => s.phase.step === "apply");
      const name = label(m, g, follow);
      for (const s of applies) {
        // Open right now and closing within 3 weeks: one heads-up a week before it usually closes
        if (s.start <= today && s.end >= today && s.end <= plus(today, 21)) {
          if (skip.has("closing") || s.end <= plus(today, 1)) continue; // too late for a heads-up to help
          const when = plus(s.end, -7) > today ? plus(s.end, -7) : plus(today, 1);
          picks.push({ id: `${s.id}:closing`, date: when, title: `${name}: applications usually close around ${monthDay(s.end)}`, kind: "deadline", rank: 0 });
          continue;
        }
        if (s.start <= today) continue;
        const prep = plus(s.start, -lead);
        if (lead > 0 && !skip.has("ready") && prep > today) picks.push({ id: `${s.id}:ready`, date: prep, title: `Get ready: ${name} applications open around ${monthDay(s.start)}`, kind: "network", rank: 1 });
        if (!skip.has("open")) picks.push({ id: s.id, date: s.start, title: `${name}: applications usually open${s.phase.to ? `, through about ${monthDay(s.end)}` : ""}`, kind: "season", rank: 0 });
        for (const [firm, note] of Object.entries(g.notes ?? {})) {
          if (followsFirm(follow, firm)) picks.push({ id: `${s.id}:${norm(firm)}`, date: s.start, title: `${firm}: ${note}`, kind: "season", rank: 2 });
        }
      }
      // Main window under way or passed? Point to the second chance, once: on the day it starts, or next Monday if it's already open
      const late = mineG.find((s) => s.phase.step === "late" && s.end >= today);
      if (!skip.has("late") && late && applies.length && applies.every((s) => s.start <= today)) {
        const on = late.start > today ? late.start : nextMonday(today);
        picks.push({ id: late.id, date: on, title: `${name}: ${late.phase.title.toLowerCase()}${late.start <= today ? " (open now)" : ""}, through about ${monthDay(late.end)}`, kind: "season", rank: 1 });
      }
    }
  }
  // Nothing on days they keep free: slide to the next open day
  if (quiet.size && quiet.size < 7) for (const i of picks) { let n = 0; while (quiet.has(new Date(`${i.date}T12:00:00Z`).getUTCDay()) && n++ < 7) i.date = plus(i.date, 1); }
  // At most their weekly number, keeping opens over get-ready over notes
  const perWeek = new Map<string, number>();
  return picks.sort((a, b) => a.date.localeCompare(b.date) || a.rank - b.rank).filter((i) => {
    const w = isoWeek(i.date), n = perWeek.get(w) ?? 0;
    if (n >= cap) return false;
    perWeek.set(w, n + 1);
    return true;
  }).map(({ rank: _r, ...i }) => { void _r; return i; });
}

/** Paths and levels a playbook already covers for this student, so the older one-month season windows step aside. */
export function covered(profile: Profile | null, prefs: TimingPrefs, all: Playbook[], today: string) {
  const s = new Set<string>();
  for (const m of myPlaybooks(profile, prefs, all, today)) for (const p of m.pb.paths) s.add(`${p}:${m.pb.level}`);
  return s;
}

/** Playbooks worth suggesting: the student follows a firm in them, or saved roles there, but hasn't added the field. */
export function suggestions(profile: Profile | null, prefs: TimingPrefs, all: Playbook[], savedCompanies: string[], today: string): { pb: Playbook; because: string }[] {
  if (!profile) return [];
  const have = new Set(myPlaybooks(profile, { ...prefs, off: [] }, all, today).filter((m) => m.why !== "follows").map((m) => m.pb.id));
  const levels = new Set(profile.levels.map(levelOf));
  const out: { pb: Playbook; because: string }[] = [];
  for (const pb of all) {
    if (have.has(pb.id) || !levels.has(pb.level) || prefs.off?.includes(pb.id)) continue;
    const firm = pb.groups.flatMap((g) => g.firms).find((f) => followsFirm(savedCompanies, f));
    if (firm) out.push({ pb, because: `You saved a role at ${firm}` });
  }
  return out.slice(0, 3);
}
