// When roles open: per company from past seasons (tools/openings.py), and per career path from seasons.csv.
// Used by the Big firms tab and the weekly email, so both say the same thing.
import { windows } from "./timing";
import type { Company, Level, Profile, Season } from "./types";

export interface OpeningLevel { seasons: Record<string, string>; n: number; allYear: boolean; now?: string; next?: string }
export type Openings = Partial<Record<"intern" | "new_grad", OpeningLevel>>;

export interface Heads {
  kind: "opened" | "soon" | "path";
  company?: string;        // company name (company items)
  slug?: string;
  level: Level;
  date: string;            // YYYY-MM-DD: when it opened, or when we expect it to
  text: string;            // one plain line for the student
}

const LEVEL_WORD: Record<string, string> = { intern: "internships", new_grad: "new-grad roles", entry: "entry-level roles" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10);

/** Company openings worth a heads-up for this student, plus path-wide windows that start soon. */
export function headsUp(profile: Profile | null, companies: Record<string, Company & { openings?: Openings }>, seasons: Season[],
  pathName: (id: string) => string, today = new Date(), within = 45,
  // Which companies count: ones you follow always; big names in your fields; any company in your industries
  scope: { fields?: boolean; industries?: string[] } = { fields: true }): Heads[] {
  if (!profile) return [];
  const iso = today.toISOString().slice(0, 10), until = addDays(today, within), recent = addDays(today, -21);
  const follow = new Set(profile.companies.map((c) => c.toLowerCase()));
  const levels = (profile.levels.length ? profile.levels : ["intern", "new_grad"]) as Level[];
  const out: Heads[] = [];
  for (const c of Object.values(companies)) {
    const mine = follow.has(c.name.toLowerCase());
    const onPath = !!scope.fields && !!c.known && c.paths.some((p) => profile.paths.includes(p));
    const inIndustry = !!scope.industries?.length && scope.industries.includes((c as { industry?: string }).industry ?? "");
    if (!c.openings || (!mine && !onPath && !inIndustry)) continue;
    for (const lvl of levels) {
      const o = c.openings[lvl as "intern" | "new_grad"];
      if (!o || o.allYear) continue;
      // Fact, not a guess: their student roles started showing up this season, in the last 3 weeks
      if (o.now && o.now >= recent)
        out.push({ kind: "opened", company: c.name, slug: c.slug, level: lvl, date: o.now, text: `${c.name} ${LEVEL_WORD[lvl]} for this season started showing up ${day(o.now)}.` });
      else if (o.next && o.next >= iso && o.next <= until && mine) // future dates are rough guesses, so only for companies you follow
        out.push({ kind: "soon", company: c.name, slug: c.slug, level: lvl, date: o.next,
          text: `${c.name} ${LEVEL_WORD[lvl]} have opened as early as ${day(o.next)} in past seasons. A rough guess, so check their careers page around then.` });
    }
  }
  for (const w of windows(seasons, profile.paths, levels, profile.classYear, today)) {
    if ((w.status === "upcoming" || w.status === "network now") && w.opens <= until)
      out.push({ kind: "path", level: w.level, date: w.opens, text: `${pathName(w.path)} ${LEVEL_WORD[w.level] ?? "roles"} usually open in ${new Date(`${w.opens}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}. Good time to reach out to people there.` });
  }
  const rank = { opened: 0, soon: 1, path: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.date.localeCompare(b.date)).slice(0, 12);
}
