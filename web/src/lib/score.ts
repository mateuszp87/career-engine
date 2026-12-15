// Fit score and search, matching match.py and the website spec. Fixed rules, no AI:
// the same job, profile, and search always produce the same score and reasons.
import type { Filters, FitParts, Job, Level, Path, Profile, Scored } from "./types";

export const CITIES: Record<string, RegExp> = {
  "SF Bay Area": /san francisco|\bsf\b|bay area|palo alto|menlo park|mountain view|san jose|sunnyvale|redwood city|san mateo|oakland|berkeley|santa clara|cupertino|foster city|san bruno|burlingame|fremont|milpitas|los gatos|san carlos|emeryville|pleasanton/i,
  "New York": /new york|\bnyc\b|manhattan|brooklyn(?! park| center)|jersey city|hoboken/i,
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
  const hay = `${job.location} ${(job.places ?? []).join("; ")} ${job.url.replace(/-/g, " ")}`;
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
  near: import("./types").Near | null;
  states: string[];
  workModes: ("remote" | "hybrid" | "onsite")[];
  minPay: number;
  exclude: string[];
  sponsorship: boolean;
  classYear: string;
  countries: string[];
  terms: [string, string][]; // what was typed for each path it matched: [typed phrase, path id], for title relevance
}

// Role words on their own say nothing about the field ("analyst" is in banking, data and sales titles alike),
// so they never pick a path. They still count as words, so a title with "analyst" ranks higher.
const GENERIC_ROLE = new Set(["analyst", "analysts", "associate", "associates", "specialist", "coordinator", "manager", "assistant", "representative", "generalist", "program", "programs", "rotational", "trainee", "fellow", "fellowship"]);

// ---------- places ----------
import COUNTRY_WORDS_RAW from "./countries.json";
const COUNTRY_WORDS = COUNTRY_WORDS_RAW as Record<string, string>;
export type City = [string, string, number, number, number]; // name, state, lat, lng, open roles
export const STATE_NAMES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY",
  louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO",
  montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", "west virginia": "WV",
  wisconsin: "WI", wyoming: "WY", "district of columbia": "DC",
};
export function miles(a: [number, number], b: [number, number]) {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
// Words that are also city names, only treated as places after "in" / "near"
const PLACE_STOP = new Set(["sales", "commerce", "industry", "mobile", "energy", "union", "liberty", "progress", "opportunity", "media", "security", "marketing", "finance", "venture", "strategy", "success", "trading", "intern", "remote", "hybrid", "data", "ops", "growth", "product", "people", "legal", "health", "capital", "gold", "silver", "lead", "bank", "university", "college", "pride", "victory", "ai", "la", "sf"]);

const LEVEL_WORDS: [RegExp, Level][] = [
  [/\b(intern|internship|internships|summer|co-?ops?|werkstudent|working student|placement)\b/i, "intern"],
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
const STOP = new Set(["at", "in", "for", "and", "or", "the", "a", "an", "roles", "role", "jobs", "job", "with", "of", "near", "positions", "position", "openings", "opportunities", "looking", "find", "me", "show", "any", "all", "some", "pays", "paying", "pay", "salary", "miles", "within", "around", "company", "companies"]);

// Paths that are really an industry: searching them also matches any role at a company in that industry
export const INDUSTRY_PATHS: Record<string, string> = { crypto: "Crypto & Web3" };

export function parseQuery(q: string, paths: Path[], companyNames: string[], cityList: City[] = []): ParsedQuery {
  let rest = ` ${q.toLowerCase()} `;
  const out: ParsedQuery = { paths: [], cities: [], levels: [], industries: [], companies: [], words: [], near: null, states: [], workModes: [], minPay: 0, exclude: [], sponsorship: false, classYear: "", countries: [], terms: [] };
  const take = (rx: RegExp) => {
    rest = rest.replace(rx, " ");
  };
  // Exclusions first: "not sales", "no sdr", "-retail", "without travel", "except banking"
  rest = rest.replace(/(?:^|\s)(?:not|no|without|except|excluding|-)\s*([a-z][a-z&+.-]{1,30})/g, (_m, w) => { out.exclude.push(w); return " "; });
  // Pay: "over 80k", "$90k+", "100k plus", "at least 70,000"
  rest = rest.replace(/(?:over|above|at least|min(?:imum)?|>|\$)\s*\$?(\d{2,3})(?:,?000|k)\+?|\$?(\d{2,3})k\s*(?:\+|plus|or more)/g, (_m, a, b) => { out.minPay = Number(a || b) * 1000; return " "; });
  // Countries: "in london", "uk", "germany", "singapore"
  for (const [country, words] of Object.entries(COUNTRY_WORDS)) {
    const rx = new RegExp(`(?<![a-z])(?:in |near )?(?:${words})(?![a-z])`, "i");
    if (rx.test(rest)) { out.countries.push(country); take(new RegExp(rx.source, "gi")); }
  }
  // Work mode, sponsorship, class year
  if (/\bfully remote\b|\bremote\b|\bwfh\b|work from home/.test(rest)) { out.workModes.push("remote"); take(/\bfully remote\b|\bremote\b|\bwfh\b|work from home/g); }
  if (/\bhybrid\b/.test(rest)) { out.workModes.push("hybrid"); take(/\bhybrid\b/g); }
  if (/\b(on-?site|in[- ]office|in person)\b/.test(rest)) { out.workModes.push("onsite"); take(/\b(on-?site|in[- ]office|in person)\b/g); }
  if (/\b(visas?|sponsor(s|ship|ing)?|h-?1b|opt|cpt|international students?)\b/.test(rest)) { out.sponsorship = true; take(/\b(visas?|sponsor(s|ship|ing)?|h-?1b|opt|cpt|international students?|that|who|which|will|can|offers?)\b/g); }
  const cy = rest.match(/\b(?:class of\s*)?(202[6-9])\b/);
  if (cy) {
    // "class of 2027" is a graduating class. A year next to "summer" or "intern" is the summer the internship
    // runs, which is for the class a year later: "summer analyst 2027" = class of 2028.
    const summer = !/class of/.test(cy[0]) && /\b(summer|intern(ship)?s?|co-?op)\b/.test(q.toLowerCase());
    out.classYear = summer ? String(Number(cy[1]) + 1) : cy[1];
    take(/\b(?:class of\s*)?202[6-9]\b/);
  }
  // Places: "in denver", "near austin", "texas", "in tx", or a job city on its own ("seattle")
  const st = Object.entries(STATE_NAMES).sort((a, b) => b[0].length - a[0].length);
  if (cityList.length) {
    const m = rest.match(/\b(?:in|near|around|close to|within \d+ miles of)\s+([a-z .'-]{3,40}?)(?=\s+(?:\d|for|and|with|or|at|as|that|$)|\s*$|,)/);
    const named = (name: string) => {
      const n = name.trim().replace(/\.$/, "");
      const [c, s2] = n.split(/,\s*/);
      return cityList.find((x) => x[0].toLowerCase() === c && (!s2 || x[1].toLowerCase() === s2 || STATE_NAMES[s2] === x[1]));
    };
    const radius = Number(rest.match(/within (\d+) miles/)?.[1] ?? 25);
    if (m) {
      const hit = named(m[1]) ?? named(m[1].split(" ").slice(0, 2).join(" ")) ?? named(m[1].split(" ")[0]);
      const state = STATE_NAMES[m[1].trim()] ?? (m[1].trim().length === 2 && Object.values(STATE_NAMES).includes(m[1].trim().toUpperCase()) ? m[1].trim().toUpperCase() : "");
      if (state && !/,/.test(m[1])) { out.states.push(state); take(new RegExp(`\\b(in|near|around)\\s+${m[1].trim()}\\b`)); }
      else if (hit) { out.near = { label: `${hit[0]}, ${hit[1]}`, lat: hit[2], lng: hit[3], miles: radius }; take(new RegExp(`\\b(in|near|around|close to|within \\d+ miles of)\\s+${hit[0].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,\\s*[a-z ]+)?`)); take(/within \d+ miles( of)?/); }
    }
    if (!out.near && !out.states.length) {
      for (const [name, code] of st) {
        const rx = new RegExp(`(^|\\s)${name}(?=\\s|$)`);
        if (rx.test(rest) && !(name === "washington" && /washington\s+d\.?c/.test(rest))) { out.states.push(code); take(rx); break; }
      }
    }
    if (!out.near && !out.states.length) {
      // Bare city names: only real job cities (with open roles), not common words, longest first
      const cands = cityList.filter((c) => c[4] >= 3 && c[0].length >= 4 && !PLACE_STOP.has(c[0].toLowerCase())).slice(0, 400).sort((a, b) => b[0].length - a[0].length);
      for (const c of cands) {
        const rx = new RegExp(`(^|\\s)${c[0].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$|,)`);
        if (rx.test(rest)) { out.near = { label: `${c[0]}, ${c[1]}`, lat: c[2], lng: c[3], miles: radius }; take(rx); break; }
      }
    }
  }
  // Broad words cover a whole family of paths ("marketing" = every marketing path), unless a more specific
  // path phrase containing that word is in the search ("strategic finance" stays Strategic Finance)
  const FAMILY_WORDS: [RegExp, string[]][] = [
    [/\bfinance\b/, ["Finance"]], [/\bconsulting\b/, ["Consulting"]], [/\bstrategy\b/, ["Strategy & Ops"]],
    [/\boperations\b|\bops\b/, ["Operations", "Strategy & Ops"]], [/\bsales\b/, ["Sales & BD"]], [/\bmarketing\b/, ["Marketing"]],
    [/\bproduct\b/, ["Product"]], [/\bdata\b|\banalytics\b/, ["Data"]], [/\baccounting\b/, ["Accounting & Tax"]],
    [/\bgovernment\b|\bfederal\b|\bpublic sector\b/, ["Government", "Public Sector"]], [/\blegal\b|\blaw\b/, ["Legal"]],
    [/\bhr\b|\bpeople\b|\bhuman resources\b/, ["People"]], [/\breal estate\b/, ["Real Estate"]], [/\bhealthcare\b|\bhealth care\b/, ["Healthcare"]],
    [/\bmedia\b|\bentertainment\b|\bsports\b/, ["Media"]], [/\bretail\b|\bconsumer\b/, ["Retail & Consumer"]],
    [/\bengineering\b/, ["Engineering"]], [/\bscience\b|\bresearch\b|\bstem\b/, ["Science & Research"]], [/\bdesign\b|\bcreative\b|\bart\b/, ["Design & Creative"]],
    [/\beducation\b|\bteaching\b/, ["Education"]], [/\bhospitality\b|\btravel\b/, ["Hospitality & Travel"]], [/\bsocial impact\b/, ["Social Impact"]],
    [/\btech\b|\bsoftware\b/, ["Engineering & Tech"]],
  ];
  const longer = paths.flatMap((p) => [p.name, ...p.searchTerms]).map((t) => t.toLowerCase()).filter((t) => t.includes(" "));
  const fromFamily = new Set<string>();
  for (const [rx, fams] of FAMILY_WORDS) {
    const m = rest.match(rx);
    if (!m) continue;
    const word = m[0];
    const stem = word.replace(/(ing|s)$/, "");
    if (longer.some((t) => t.includes(stem) && new RegExp(`(^|[^a-z])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(rest))) continue;
    for (const p of paths) if (fams.includes(p.family) && !out.paths.includes(p.id)) { out.paths.push(p.id); fromFamily.add(p.id); out.terms.push([word, p.id]); }
    take(rx);
  }
  // Path names and search terms, longest first so "strategy and operations" beats "strategy"
  const phrases: [string, string][] = [];
  for (const p of paths) {
    phrases.push([p.name.toLowerCase(), p.id]);
    for (const t of p.searchTerms) phrases.push([t.toLowerCase(), p.id]);
    phrases.push([p.id.replace(/_/g, " "), p.id]);
  }
  phrases.sort((a, b) => b[0].length - a[0].length);
  for (const [phrase, id] of phrases) {
    if (phrase.length < 2 || GENERIC_ROLE.has(phrase)) continue;
    const rx = new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}(?:s|es|ing|ers?)?(?=$|[^a-z0-9])`, "i");
    if (rx.test(rest)) {
      if (!out.paths.includes(id)) out.paths.push(id);
      out.terms.push([phrase, id]);
      take(rx);
    }
  }
  // A specific field beats the broad word: "civil engineering" means civil, not every engineering path
  if (out.paths.some((p) => !fromFamily.has(p))) {
    out.paths = out.paths.filter((p) => !fromFamily.has(p));
    out.terms = out.terms.filter(([, id]) => out.paths.includes(id));
  }
  // "crypto bd" means BD at crypto companies: an industry-named path plus another path becomes an industry filter
  if (out.paths.length > 1) {
    for (const [pid, ind] of Object.entries(INDUSTRY_PATHS)) {
      if (out.paths.includes(pid) && !fromFamily.has(pid)) {
        out.paths = out.paths.filter((x) => x !== pid);
        out.terms = out.terms.filter(([, id]) => id !== pid);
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
  if (!out.near) for (const [rx, city] of CITY_WORDS) if (rx.test(rest)) { out.cities.push(city); take(rx); }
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
  const qNear = query?.near ?? null;
  const nearHit = !!qNear && (job.geo ?? []).some((g) => miles([qNear.lat, qNear.lng], g) <= qNear.miles);
  const stateHit = !!query?.states.length && (job.states ?? []).some((s) => query.states.includes(s));
  const city = (cities.length > 0 && inCity(job, cities)) || nearHit || stateHit;
  const reasons: string[] = [];
  const name = (id: string) => pathMap.get(id)?.name ?? id;

  // How the 100 points split (FIT_MAX below). Built so roles that all match your path still spread out on what
  // actually differs between them: does the title say it, is it for your class, what experience does it ask,
  // does your resume show it, and is it fresh. Before, nearly every match scored 93 to 98.
  const parts: FitParts = { path: 0, experience: 0, search: 0, location: 0, level: 0, eligibility: 8, company: 0, timing: 0 };
  if (picked.length) {
    parts.path = 30;
    reasons.push(`${name(picked[0])} is one of your paths`);
  } else if (near.length) {
    parts.path = 16;
    reasons.push(`${name(near[0])} sits next to ${name(adjacentOf.get(near[0])!)}`);
  }

  const rel = relevance(job, ctx);
  if (rel !== null) parts.search = Math.round(14 * rel * 10) / 10;
  else if (picked.length || near.length) {
    // No search typed: a title that names your kind of work beats one we only filed under it
    const title = ` ${job.title.toLowerCase().replace(/[^a-z0-9&+]+/g, " ")} `;
    const named = [...picked, ...near].some((id) => [pathMap.get(id)?.name ?? "", ...(pathMap.get(id)?.searchTerms ?? [])]
      .some((t) => t.length >= 3 && title.includes(` ${t.toLowerCase().replace(/[^a-z0-9&+]+/g, " ").trim()}`)));
    parts.search = named ? 14 : 5;
    if (named && picked.length) reasons.push("the title says it outright");
  }

  if (city || (job.region === "Remote" && profile?.remoteOk !== false)) {
    parts.location = 12;
    if (nearHit) reasons.push(`near ${qNear!.label}`);
    else if (city) reasons.push("in a city you picked");
  } else if (query?.countries.length && (job.countries ?? []).some((c) => query.countries.includes(c))) {
    parts.location = 12;
    reasons.push(`in ${query.countries.join(" or ")}`);
  } else if (US.has(job.region)) parts.location = cities.length ? 4 : 10;

  const levels = profile?.levels?.length ? profile.levels : (["intern", "new_grad", "entry"] as Level[]);
  const cy = job.classYear;
  const mine = profile?.classYear ?? "";
  const lvl = levelOf(job);
  const yrs = job.years === "" ? null : Number(job.years);
  // For a student, "new grad" and "entry level" are the same job hunt
  if (!(levels.includes(lvl) || (lvl === "entry" && levels.includes("new_grad"))) || (cy && mine && cy !== mine)) parts.level = 0;
  else if (cy && cy === mine) {
    parts.level = 16;
    reasons.push(`hiring the class of ${cy}`);
  } else if (job.level === "intern" || job.level === "new_grad") parts.level = 12; // says it's for students
  else if (yrs === 0) parts.level = 11;
  else if (job.level) parts.level = 9; // "entry level" in the title
  else parts.level = yrs === 1 ? 7 : 5; // no student label: open to new grads, by what it asks
  if (job.reach === "stretch") parts.level = Math.min(parts.level, 2);
  if (job.reach === "reach") parts.level = 0;
  if (yrs === 0) reasons.push("asks for no prior experience");
  else if (yrs === 1 && job.reach !== "stretch") reasons.push("asks for about a year of experience");

  // Eligibility: only what the posting actually says
  const sponsor = job.facts?.sponsorship?.[0];
  if (profile?.needsSponsorship) {
    parts.eligibility = sponsor === "yes" ? 8 : sponsor === "no" ? 0 : 5;
    if (sponsor === "yes") reasons.push("says it sponsors visas");
  } else parts.eligibility = job.degree ? 4 : 8;
  const gpaMin = Number(job.facts?.gpa_min?.[0] || 0), myGpa = Number(profile?.resume?.gpa || 0);
  if (gpaMin && myGpa && myGpa < gpaMin) {
    parts.eligibility = Math.min(parts.eligibility, 2);
    reasons.push(`asks for a ${gpaMin} GPA`);
  }

  // Your experience: only what your resume shows, matched to what this posting asks for. Without a resume the
  // score is out of the other 85 points, so it neither helps nor hurts.
  const ev = experienceMatch(job, profile);
  if (ev) {
    parts.experience = ev.score;
    if (ev.titlePath) reasons.push(`you've done ${pathMap.get(ev.titlePath)?.name ?? "this"} work before`);
    else if (ev.matched.length) reasons.push(`your resume shows ${ev.matched.slice(0, 2).join(" and ").toLowerCase()}`);
  }

  if (followed) {
    parts.company = 6;
    reasons.push(`you follow ${job.company}`);
  } else if (likedIndustry) {
    parts.company = 3;
    reasons.push(`${job.industry} is an industry you picked`);
  }

  // Timing: new roles are worth your time first; roles up for months are often filled or standing ads
  const age = ageDays(job);
  parts.timing = job.isNew ? 5 : age <= 14 ? 3 : age <= 45 ? 0 : age <= 90 ? -4 : age <= 180 ? -8 : -14;
  if (job.freshness === "repost") parts.timing -= 3;
  if (job.isNew) reasons.push("brand new this week");
  if (age > 180) reasons.push(`posted over ${Math.floor(age / 30)} months ago`);

  // A role that asks for years you don't have can't be a top match, however well the rest lines up
  const cap = job.reach === "stretch" ? 75 : job.reach === "reach" ? 55 : 100;
  const sum = parts.path + parts.experience + parts.search + parts.location + parts.level + parts.eligibility + parts.company + parts.timing;
  const fit = Math.max(0, Math.min(cap, Math.round(ev ? sum : (sum * 100) / 85)));
  let group: Scored["group"] = "";
  if (picked.length && (city || !cities.length || job.region === "Remote")) group = "Strong match";
  else if (picked.length) group = "Your paths, other cities";
  else if (near.length) group = "Worth a look";
  else if (followed) group = "Your companies";
  return { ...job, fit, parts, reasons, group };
}

// Days since the role first went up (the company's posted date or our first sighting, whichever is earlier)
export function ageDays(job: Job, today = Date.now()) {
  const d = job.firstPosted || job.posted || job.firstSeen;
  const t = d ? Date.parse(d.slice(0, 10)) : NaN;
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((today - t) / 86400000));
}

// How well a role's own words match what was searched, 0 to 1. The title counts most, then the department,
// then only being tagged with the path. null = nothing typed that the text could match.
export function relevance(job: Job, ctx: Ctx): number | null {
  const q = ctx.query;
  if (!q || !(q.terms.length || q.words.length || q.industries.length || q.companies.length)) return null;
  const norm = (x: string) => ` ${x.toLowerCase().replace(/[^a-z0-9&+]+/g, " ").trim()} `;
  const title = norm(job.title), dept = norm(job.department || ""), co = norm(job.company);
  const has = (hay: string, t: string) => {
    const w = norm(t).trim();
    if (!w) return false;
    if (hay.includes(` ${w} `) || hay.includes(` ${w}s `)) return true;
    return w.length >= 5 && hay.includes(` ${w.replace(/(ing|s|er)$/, "")}`);
  };
  const scores: number[] = [];
  // Several paths from one search are alternatives ("finance" = every finance path): the best one counts
  const byPath = new Map<string, string[]>();
  for (const [t, id] of q.terms) byPath.set(id, [...(byPath.get(id) ?? []), t]);
  const pathScores: number[] = [];
  for (const [id, typed] of byPath) {
    const terms = [...typed, ...(ctx.pathMap.get(id)?.searchTerms ?? []).filter((t) => t.length >= 4)];
    pathScores.push(typed.some((t) => has(title, t)) ? 1 : terms.some((t) => has(title, t)) ? 0.85 : terms.some((t) => has(dept, t)) ? 0.6 : job.paths.includes(id) ? 0.35 : 0);
  }
  if (pathScores.length) scores.push(Math.max(...pathScores));
  for (const w of q.words) scores.push(has(title, w) ? 1 : has(dept, w) || has(co, w) ? 0.6 : 0);
  for (const i of q.industries) scores.push(job.industry === i ? 1 : 0);
  for (const c of q.companies) scores.push(job.company === c ? 1 : 0);
  return scores.reduce((a, b) => a + b, 0) / scores.length;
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
  if (f.countries?.length) {
    if (!(job.countries ?? []).some((c) => f.countries.includes(c)) && !(f.includeRemote && job.region === "Remote" && f.countries.includes("United States"))) return false;
  } else if (f.usOnly && !US.has(job.region) && job.region !== "") return false;
  if (f.undergradOnly && job.degree) return false;
  if (f.levels.length && !f.levels.includes(levelOf(job)) && !(levelOf(job) === "entry" && f.levels.includes("new_grad"))) return false;
  if (f.reach?.length && !f.reach.includes(job.reach)) return false;
  if (f.maxYears != null && job.years !== "" && Number(job.years) > f.maxYears) return false;
  if (f.hideNoSponsor && job.facts?.sponsorship?.[0] === "no") return false;
  if (f.paths.length) {
    const ok = job.paths.some((p) => f.paths.includes(p) || (f.includeAdjacent && f.paths.some((fp) => ctx.pathMap.get(fp)?.adjacent.includes(p))));
    if (!ok) return false;
  }
  if (f.cities.length && !inCity(job, f.cities) && !(f.includeRemote && job.region === "Remote")) return false;
  if (f.near) {
    const close = (job.geo ?? []).some((g) => miles([f.near!.lat, f.near!.lng], g) <= f.near!.miles);
    if (!close && !(f.includeRemote && job.region === "Remote")) return false;
  }
  if (f.states?.length && !(job.states ?? []).some((s) => f.states.includes(s)) && !(f.includeRemote && job.region === "Remote")) return false;
  if (f.workModes?.length) {
    const mode = job.facts?.work_mode?.[0] ?? (job.region === "Remote" ? "remote" : "");
    if (!f.workModes.includes(mode as never)) return false;
  }
  if (f.minPay) {
    const hi = Number(job.facts?.pay_max?.[0] || 0), per = job.facts?.pay_period?.[0];
    const yearly = per === "hour" ? hi * 2080 : per === "month" ? hi * 12 : hi;
    if (!yearly || yearly < f.minPay) return false;
  }
  if (f.exclude?.length) {
    const hay = `${job.title} ${job.paths.map((p) => ctx.pathMap.get(p)?.name ?? p).join(" ")}`.toLowerCase();
    if (f.exclude.some((w) => hay.includes(w.toLowerCase()))) return false;
  }
  if (f.excludeCompanies?.length && f.excludeCompanies.includes(job.company)) return false;
  if (f.companies?.length && !f.companies.includes(job.company)) return false;
  if (f.industries.length && !f.industries.includes(job.industry)) return false;
  if (f.sizes.length && !f.sizes.includes(job.size)) return false;
  if (f.newOnly && !job.isNew) return false;
  if (f.hideGhost && job.freshness === "repost") return false;
  if (f.postedWithin) {
    const since = new Date(today.getTime() - f.postedWithin * 86400000).toISOString().slice(0, 10);
    if ((job.firstPosted || job.firstSeen) < since || job.freshness === "repost") return false;
  }
  if (f.closingSoon) {
    if (!job.closes) return false;
    const days = (new Date(job.closes).getTime() - today.getTime()) / 86400000;
    if (days < 0 || days > 7) return false;
  }
  return true;
}

export const ENG_ONLY = new Set(["eng_other", "software_eng"]);
