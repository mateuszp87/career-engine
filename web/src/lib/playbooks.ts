// Recruiting playbooks: for each field (and firm group inside it) the usual prep, network, apply, interview and
// second-chance windows, turned into real dates for one student from their class year, paths, the firms they're
// aiming for, and the companies they follow. The data is hand-written in data/playbooks.json from public
// career-center and recruiting-guide sources; every date is an estimate from recent cycles.
import type { CalItem } from "./store";
import type { Profile } from "./types";

export type Step = "prep" | "network" | "apply" | "interview" | "late";
type When = [number, number] | [number, number, number];
export interface Phase { step: Step; from: When; to?: When; title: string; tip: string }
export interface Group { id: string; name: string; default?: boolean; firms: string[]; phases: Phase[]; notes?: Record<string, string> }
export interface Playbook { id: string; name: string; level: "intern" | "new_grad"; paths: string[]; summary: string; groups: Group[]; sources: string[] }
export interface PlaybookFile { checked: string; playbooks: Playbook[] }

/** What the student chose: which firm groups per playbook, playbooks turned off, and ones added outside their paths. */
export interface TimingPrefs { groups?: Record<string, string[]>; off?: string[]; extra?: string[] }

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
      : [...pb.groups.filter((g) => g.default), ...followed.filter((g) => !g.default)];
    if (!groups.length) groups = pb.groups.slice(0, 1);
    // If the main window has already passed this cycle, the next real chance takes over (unless they picked groups)
    const stillOpen = (g: Group) => g.phases.some((ph) => (ph.step === "apply" || ph.step === "late") && at(ph.to ?? ph.from, year, true) >= today);
    if (!chosen?.length && why !== "follows" && !groups.some(stillOpen)) groups = [...groups, ...pb.groups.filter((g) => !groups.includes(g) && stillOpen(g))];
    out.push({ pb, groups, year, why });
  }
  return out;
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

const SHORT: Record<string, string> = { mbb: "MBB", tier2: "strategy firms", big4: "Big 4", bulge: "big banks", elite: "elite boutiques", middle: "middle-market banks", early: "", later: "later programs", cpg: "big brands", rest: "other firms", general: "other companies" };
const label = (m: Mine, g: Group, follow: string[] = []) => {
  if (m.why === "follows") {
    const firms = g.firms.filter((f) => followsFirm(follow, f));
    const uniq = [...new Set(firms.map((f) => f.replace(/^J\.P\. Morgan$/, "JPMorgan")))].slice(0, 2);
    if (uniq.length) return `${uniq.join(" and ")} (${m.pb.name.replace(/ internships$/i, "").replace(/, full-time.*$/i, " full-time").toLowerCase()})`;
  }
  const base = m.pb.name.replace(/ internships$| interns$/i, "").replace(/, full-time.*$/i, " full-time");
  return m.pb.groups.length > 1 && SHORT[g.id] ? `${base} (${SHORT[g.id]})` : base;
};

/** Calendar items: one at the start of each upcoming phase; an open window shows up today; notes for firms you follow. */
export function playbookItems(profile: Profile | null, prefs: TimingPrefs, all: Playbook[], today: string): CalItem[] {
  const follow = profile?.companies ?? [];
  const out: CalItem[] = [];
  for (const m of myPlaybooks(profile, prefs, all, today)) {
    for (const s of timeline(m, today)) {
      if (s.status === "done") continue;
      const kind: CalItem["kind"] = s.phase.step === "prep" || s.phase.step === "network" ? "network" : "season";
      const by = s.phase.to ? ` (usually through ${new Date(`${s.end}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })})` : "";
      out.push({ id: s.id, date: s.status === "now" ? today : s.start, title: `${label(m, s.group, follow)}: ${s.phase.title}${s.status === "now" ? " now" : ""}${by}`, kind });
      // A firm you follow with something specific to know, shown when its group's applications open
      if (s.phase.step === "apply" && s.group.notes) {
        for (const [firm, note] of Object.entries(s.group.notes)) {
          if (followsFirm(follow, firm)) out.push({ id: `${s.id}:${norm(firm)}`, date: s.status === "now" ? today : s.start, title: `${firm}: ${note}`, kind: "season" });
        }
      }
    }
  }
  return out;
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
