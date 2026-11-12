// Fit score and search, matching match.py and the website spec. Fixed rules, no AI:
// the same job, profile, and search always produce the same score and reasons.
import type { Filters, FitParts, Job, Level, Path, Profile, Scored } from "./types";

export const CITIES: Record<string, RegExp> = {
  "SF Bay Area": /san francisco|\bsf\b|bay area|palo alto|menlo park|mountain view|san jose|sunnyvale|redwood city|san mateo|oakland|berkeley|santa clara|cupertino|foster city|san bruno|burlingame|fremont|milpitas|los gatos|san carlos|emeryville|pleasanton/i,
  "New York": /new york|\bnyc\b|manhattan|brooklyn|jersey city|hoboken/i,
  Seattle: /seattle|bellevue|redmond|kirkland/i,
  "Los Angeles": /los angeles|santa monica|culver city|irvine|el segundo|hawthorne|long beach|pasadena|burbank/i,
  Chicago: /chicago/i,
  Boston: /boston|cambridge, ma/i,
  Austin: /austin/i,
  "Washington DC": /washington,? d\.?c|district of columbia|arlington|mclean|reston|bethesda|tysons|alexandria/i,
  Denver: /denver|boulder/i,
  Miami: /miami/i,
  Dallas: /dallas|plano|irving|fort worth/i,
  Atlanta: /atlanta/i,
  Portland: /portland/i,
};

export const LEVEL_NAMES: Record<Level, string> = { intern: "Internship", new_grad: "New grad", entry: "Entry level" };

const US = new Set(["US", "US + Non-US", "Remote"]);

function inCity(job: Job, cities: string[]) {
  const hay = `${job.location} ${job.url.replace(/-/g, " ")}`;
  return cities.some((c) => CITIES[c]?.test(hay));
}

// ---------- search query parsing ----------
export interface ParsedQuery {
  paths: string[];
  cities: string[];
  levels: Level[];
  industries: string[];
  companies: string[];
  words: string[];
}

const LEVEL_WORDS: [RegExp, Level][] = [
  [/\b(intern|internship|internships|summer)\b/i, "intern"],
  [/\b(new ?grad|full[- ]?time|graduate|grad program)\b/i, "new_grad"],
  [/\b(entry[- ]level|junior|sdr|bdr)\b/i, "entry"],
];
const INDUSTRY_WORDS: [RegExp, string][] = [
  [/\bfintech|payments\b/i, "Fintech & Payments"],
  [/\bcrypto|web3|blockchain\b/i, "Crypto & Web3"],
  [/\b(ai|artificial intelligence)\b/i, "AI"],
  [/\bbig tech\b/i, "Big Tech"],
  [/\bstartups?\b/i, "Startups & Venture-Backed Tech"],
  [/\bbanks?|banking\b/i, "Investment Banking & Capital Markets"],
  [/\bconsulting firms?\b/i, "Management Consulting"],
  [/\bgovernment|federal\b/i, "Federal Government"],
  [/\bsports\b/i, "Sports"],
  [/\bmedia|entertainment\b/i, "Media & Entertainment"],
  [/\bhealth ?care\b/i, "Healthcare & Life Sciences"],
];
const CITY_WORDS: [RegExp, string][] = [
  [/\b(sf|san francisco|bay area|silicon valley)\b/i, "SF Bay Area"],
  [/\b(nyc|new york)\b/i, "New York"],
  [/\bseattle\b/i, "Seattle"],
  [/\b(la|los angeles)\b/i, "Los Angeles"],
  [/\bchicago\b/i, "Chicago"],
  [/\bboston\b/i, "Boston"],
  [/\baustin\b/i, "Austin"],
  [/\b(dc|washington dc|d\.c\.)\b/i, "Washington DC"],
  [/\bdenver\b/i, "Denver"],
  [/\bmiami\b/i, "Miami"],
  [/\bdallas\b/i, "Dallas"],
  [/\batlanta\b/i, "Atlanta"],
];
const STOP = new Set(["at", "in", "for", "and", "or", "the", "a", "an", "roles", "role", "jobs", "job", "with", "of", "near"]);

// Paths that are really an industry: searching them also matches any role at a company in that industry
export const INDUSTRY_PATHS: Record<string, string> = { crypto: "Crypto & Web3" };

export function parseQuery(q: string, paths: Path[], companyNames: string[]): ParsedQuery {
  let rest = ` ${q.toLowerCase()} `;
  const out: ParsedQuery = { paths: [], cities: [], levels: [], industries: [], companies: [], words: [] };
  const take = (rx: RegExp) => {
    rest = rest.replace(rx, " ");
  };
  // Path names and search terms, longest first so "strategy and operations" beats "strategy"
  const phrases: [string, string][] = [];
  for (const p of paths) {
    phrases.push([p.name.toLowerCase(), p.id]);
    for (const t of p.searchTerms) phrases.push([t.toLowerCase(), p.id]);
    phrases.push([p.id.replace(/_/g, " "), p.id]);
  }
  phrases.sort((a, b) => b[0].length - a[0].length);
  for (const [phrase, id] of phrases) {
    if (phrase.length < 2) continue;
    const rx = new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}(?=$|[^a-z0-9])`, "i");
    if (rx.test(rest)) {
      if (!out.paths.includes(id)) out.paths.push(id);
      take(rx);
    }
  }
  // "crypto bd" means BD at crypto companies: an industry-named path plus another path becomes an industry filter
  if (out.paths.length > 1) {
    for (const [pid, ind] of Object.entries(INDUSTRY_PATHS)) {
      if (out.paths.includes(pid)) {
        out.paths = out.paths.filter((x) => x !== pid);
        out.industries.push(ind);
      }
    }
  }
  for (const c of [...companyNames].sort((a, b) => b.length - a.length)) {
    if (c.length < 3) continue;
    const rx = new RegExp(`(^|\\W)${c.toLowerCase().replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}(?=$|\\W)`, "i");
    if (rx.test(rest)) {
      out.companies.push(c);
      take(rx);
    }
  }
  for (const [rx, city] of CITY_WORDS) if (rx.test(rest)) { out.cities.push(city); take(rx); }
  for (const [rx, lvl] of LEVEL_WORDS) if (rx.test(rest)) { out.levels.push(lvl); take(rx); }
  for (const [rx, ind] of INDUSTRY_WORDS) if (rx.test(rest)) { out.industries.push(ind); take(rx); }
  out.words = rest.split(/\W+/).filter((w) => w.length > 1 && !STOP.has(w));
  return out;
}

// ---------- fit score ----------
export interface Ctx {
  profile: Profile | null;
  pathMap: Map<string, Path>;
  adjacentOf: Map<string, string>; // adjacent path -> the picked path it sits next to
  query: ParsedQuery | null;
}

export function makeCtx(profile: Profile | null, paths: Path[], query: ParsedQuery | null): Ctx {
  const pathMap = new Map(paths.map((p) => [p.id, p]));
  const adjacentOf = new Map<string, string>();
  const picked = new Set([...(profile?.paths ?? []), ...(query?.paths ?? [])]);
  if (profile?.showAdjacent !== false) {
    for (const p of picked) for (const a of pathMap.get(p)?.adjacent ?? []) if (!picked.has(a) && !adjacentOf.has(a)) adjacentOf.set(a, p);
  }
  return { profile, pathMap, adjacentOf, query };
}

export function score(job: Job, ctx: Ctx): Scored {
  const { profile, pathMap, adjacentOf, query } = ctx;
  const pickedSet = new Set([...(profile?.paths ?? []), ...(query?.paths ?? [])]);
  const picked = job.paths.filter((p) => pickedSet.has(p));
  const near = job.paths.filter((p) => adjacentOf.has(p));
  const followed = !!profile?.companies.includes(job.company);
  const likedIndustry = !!job.industry && !!profile?.industries.includes(job.industry);
  const cities = [...(profile?.cities ?? []), ...(query?.cities ?? [])];
  const city = cities.length > 0 && inCity(job, cities);
  const reasons: string[] = [];
  const name = (id: string) => pathMap.get(id)?.name ?? id;

  const parts: FitParts = { path: 0, experience: 10.5, search: 10, location: 0, level: 0, eligibility: 7, company: 0 };
  if (picked.length) {
    parts.path = 35;
    reasons.push(`${name(picked[0])} is one of your paths`);
  } else if (near.length) {
    parts.path = 21;
    reasons.push(`${name(near[0])} sits next to ${name(adjacentOf.get(near[0])!)}`);
  }

  if (query && (query.words.length || query.industries.length || query.companies.length)) {
    const hay = [job.title, job.company, job.industry, job.department, ...job.paths.map((p) => `${name(p)} ${pathMap.get(p)?.searchTerms.join(" ") ?? ""}`)]
      .join(" ")
      .toLowerCase();
    const checks = [
      ...query.words.map((w) => hay.includes(w)),
      ...query.industries.map((i) => job.industry === i),
      ...query.companies.map((c) => job.company === c),
    ];
    parts.search = Math.round((10 * checks.filter(Boolean).length) / checks.length * 10) / 10;
  }

  if (city || (job.region === "Remote" && profile?.remoteOk !== false)) {
    parts.location = 15;
    if (city) reasons.push("in a city you picked");
  } else if (US.has(job.region)) parts.location = cities.length ? 6 : 15;

  const levels = profile?.levels?.length ? profile.levels : (["intern", "new_grad", "entry"] as Level[]);
  const cy = job.classYear;
  const mine = profile?.classYear ?? "";
  const lvl = levelOf(job);
  if (!levels.includes(lvl) || (cy && mine && cy !== mine)) parts.level = 0;
  else if (cy && cy === mine) {
    parts.level = 15;
    reasons.push(`hiring the class of ${cy}`);
  } else parts.level = 10.5;
  if (job.reach === "stretch") parts.level = Math.min(parts.level, 3);
  if (job.reach === "reach") parts.level = 0;
  if (job.reach === "open") reasons.push(job.years === "0" ? "asks for no prior experience" : `asks for ${job.years} year of experience`);

  // Eligibility: only what the posting actually says
  const sponsor = job.facts?.sponsorship?.[0];
  if (profile?.needsSponsorship) {
    parts.eligibility = sponsor === "yes" ? 10 : sponsor === "no" ? 0 : 7;
    if (sponsor === "yes") reasons.push("says it sponsors visas");
  } else parts.eligibility = job.degree ? 5 : 10;
  const gpaMin = Number(job.facts?.gpa_min?.[0] || 0), myGpa = Number(profile?.resume?.gpa || 0);
  if (gpaMin && myGpa && myGpa < gpaMin) {
    parts.eligibility = Math.min(parts.eligibility, 3);
    reasons.push(`asks for a ${gpaMin} GPA`);
  }

  // Your experience: only what your resume shows, matched to what this posting asks for
  const ev = experienceMatch(job, profile);
  if (ev) {
    parts.experience = ev.score;
    if (ev.titlePath) reasons.push(`you've done ${pathMap.get(ev.titlePath)?.name ?? "this"} work before`);
    else if (ev.matched.length) reasons.push(`your resume shows ${ev.matched.slice(0, 2).join(" and ").toLowerCase()}`);
  }

  if (followed) {
    parts.company = 5;
    reasons.push(`you follow ${job.company}`);
  } else if (likedIndustry) {
    parts.company = 2;
    reasons.push(`${job.industry} is an industry you picked`);
  }
  if (job.isNew) reasons.push("new this week");

  // A role that asks for years you don't have can't be a top match, however well the rest lines up
  const cap = job.reach === "stretch" ? 80 : job.reach === "reach" ? 60 : 100;
  const fit = Math.min(cap, Math.round(parts.path + parts.experience + parts.search + parts.location + parts.level + parts.eligibility + parts.company));
  let group: Scored["group"] = "";
  if (picked.length && (city || !cities.length || job.region === "Remote")) group = "Strong match";
  else if (picked.length) group = "Your paths, other cities";
  else if (near.length) group = "Worth a look";
  else if (followed) group = "Your companies";
  return { ...job, fit, parts, reasons, group };
}

// Skills too vague to tell roles apart: shown, never scored
export const VAGUE_SKILLS = new Set(["Operations", "Strategy", "Leadership", "Stakeholder management", "Marketing", "Sales"]);

// Resume vs posting. Title evidence (a role you held on a path this job is on) counts most;
// then the share of the posting's specific skills your resume shows. No resume = neutral 10.5 of 15.
export function experienceMatch(job: Job, profile: Profile | null) {
  const r = profile?.resume;
  if (!r) return null;
  const mine = new Set(r.skills.map((x) => x.name));
  const asked = (job.skills ?? []).filter((x) => !VAGUE_SKILLS.has(x));
  const matched = asked.filter((x) => mine.has(x));
  const missing = asked.filter((x) => !mine.has(x));
  const titlePath = r.paths.find((p) => p.sure && job.paths.includes(p.id))?.id ?? "";
  const maybePath = !titlePath && r.paths.some((p) => job.paths.includes(p.id));
  const skillShare = asked.length ? matched.length / Math.min(asked.length, 6) : 0.6;
  const score = Math.round(Math.min(15, 15 * (0.55 * Math.min(1, skillShare) + (titlePath ? 0.45 : maybePath ? 0.2 : 0))) * 10) / 10;
  return { score, matched, missing, titlePath };
}

// Roles without a student label are scored and filtered like entry-level ones
export const levelOf = (job: Job): Level => (job.level || "entry") as Level;

// ---------- filters ----------
export function passes(job: Job, f: Filters, ctx: Ctx, today = new Date()): boolean {
  if (f.usOnly && !US.has(job.region) && job.region !== "") return false;
  if (f.undergradOnly && job.degree) return false;
  if (f.levels.length && !f.levels.includes(levelOf(job))) return false;
  if (f.reach?.length && !f.reach.includes(job.reach)) return false;
  if (f.hideNoSponsor && job.facts?.sponsorship?.[0] === "no") return false;
  if (f.paths.length) {
    const ok = job.paths.some((p) => f.paths.includes(p) || (f.includeAdjacent && f.paths.some((fp) => ctx.pathMap.get(fp)?.adjacent.includes(p))));
    if (!ok) return false;
  }
  if (f.cities.length && !inCity(job, f.cities)) return false;
  if (f.industries.length && !f.industries.includes(job.industry)) return false;
  if (f.sizes.length && !f.sizes.includes(job.size)) return false;
  if (f.newOnly && !job.isNew) return false;
  if (f.hideGhost && job.reopened >= 3) return false;
  if (f.postedWithin) {
    const since = new Date(today.getTime() - f.postedWithin * 86400000).toISOString().slice(0, 10);
    if (!job.isNew || job.firstSeen < since) return false;
  }
  if (f.closingSoon) {
    if (!job.closes) return false;
    const days = (new Date(job.closes).getTime() - today.getTime()) / 86400000;
    if (days < 0 || days > 7) return false;
  }
  return true;
}

export const ENG_ONLY = new Set(["eng_other", "software_eng"]);
