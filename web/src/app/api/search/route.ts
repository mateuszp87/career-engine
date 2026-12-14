import { NextResponse } from "next/server";
import { cityList, companies, jobs, paths, seasons } from "@/lib/data";
import { headsUp } from "@/lib/openings";
import { INDUSTRY_PATHS, levelOf, makeCtx, parseQuery, passes, score } from "@/lib/score";
import { EMPTY_FILTERS, type Filters, type Profile, type Scored } from "@/lib/types";

// POST { profile, q, filters, sort, page, mode }
//   mode "feed": ranked roles grouped by fit to the profile
//   mode "search": free text + filters, ranked by fit (or newest / closing soonest)
// A light per-visitor limit: every search scans every open role, so one script hammering it slows it for everyone.
// Counted per server instance, which is enough to stop a runaway loop without bothering a real student.
const hits = new Map<string, number[]>();
function limited(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  if (!ip) return false;
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 60_000) hits.delete(k);
  return recent.length > 90;
}

const STOP = new Set(["and", "the", "of", "for", "in", "to", "a", "an"]);

export async function POST(req: Request) {
  if (limited(req)) return NextResponse.json({ error: "Too many searches at once. Wait a minute and try again." }, { status: 429 });
  const body = (await req.json()) as {
    profile?: Profile | null;
    q?: string;
    filters?: Partial<Filters>;
    sort?: "fit" | "newest" | "closing";
    page?: number;
    mode?: "feed" | "search";
    company?: string;
    path?: string;
    since?: string; // count roles first seen after this date (saved searches)
    facets?: boolean;
    bigFirms?: boolean; // newest student roles at big firms and companies you follow
    days?: number;
  };
  const profile = body.profile ?? null;
  const f: Filters = { ...EMPTY_FILTERS, ...(body.filters ?? {}) };
  const allPaths = paths();
  const names = Object.values(companies()).map((c) => c.name);
  // Power syntax first: "exact phrase", title:word, -word. What's left goes to the plain-English reader.
  let q = body.q ?? "";
  const phrases: string[] = [];
  const titleWords: string[] = [];
  const minus: string[] = [];
  q = q.replace(/"([^"]{2,})"/g, (_, x: string) => { phrases.push(x.toLowerCase()); return " "; });
  q = q.replace(/\btitle:(\S+)/gi, (_, x: string) => { titleWords.push(x.toLowerCase()); return " "; });
  q = q.replace(/(^|\s)-(\w[\w-]*)/g, (_, a: string, x: string) => { minus.push(x.toLowerCase()); return a; });
  const parsed = q.trim() ? parseQuery(q, allPaths, names, cityList()) : null;
  if (minus.length) f.exclude = [...new Set([...(f.exclude ?? []), ...minus])];

  // What the search understood becomes filters, shown back to the student as removable chips
  if (parsed) {
    // For a student "new grad" and "entry level" are the same job hunt, so one includes the other
    const lv = new Set(parsed.levels);
    if (lv.has("new_grad")) lv.add("entry");
    if (lv.size && !f.levels.length) f.levels = [...lv];
    if (parsed.cities.length && !f.cities.length) f.cities = parsed.cities;
    if (parsed.near && !f.near) f.near = parsed.near;
    if (parsed.states.length && !f.states.length) f.states = parsed.states;
    if (parsed.workModes.length && !f.workModes.length) f.workModes = parsed.workModes;
    if (parsed.minPay && !f.minPay) f.minPay = parsed.minPay;
    if (parsed.exclude.length) f.exclude = [...new Set([...(f.exclude ?? []), ...parsed.exclude])];
    if (parsed.sponsorship) f.hideNoSponsor = true;
    if (parsed.countries.length && !f.countries.length) f.countries = parsed.countries;
    // "remote" in a search means remote roles, not "this city plus remote"
    if (parsed.workModes.length && !parsed.workModes.includes("remote")) f.includeRemote = false;
  }
  // Every word of a typed term at the start of a word in the title, any order
  const termWords = [...new Set((parsed?.terms ?? []).map(([t]) => t.toLowerCase()))].map((t) => t.split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !STOP.has(w))).filter((ws) => ws.length);
  const termRes = termWords.map((ws) => ws.map((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)));
  const saysIt = (title: string) => { const tl = title.toLowerCase(); return termRes.some((rs) => rs.every((r) => r.test(tl))); };
  const ctx = makeCtx(profile, allPaths, parsed);
  const today = new Date();

  let rows: Scored[] = [];
  const follow = new Set((profile?.companies ?? []).map((c) => c.toLowerCase()));
  const coMap = companies();
  const bigSince = new Date(today.getTime() - (body.days ?? 7) * 86400000).toISOString().slice(0, 10);
  for (const j of jobs()) {
    if (body.company && j.companySlug !== body.company) continue;
    if (body.bigFirms && (!j.level || j.freshness === "repost" || (j.firstPosted || j.posted || j.firstSeen) < bigSince
      || !(coMap[j.companySlug]?.known || follow.has(j.company.toLowerCase())))) continue;
    if (body.path && !j.paths.includes(body.path)) continue;
    if (!passes(j, f, ctx, today)) continue;
    if (parsed?.companies.length && !parsed.companies.includes(j.company)) continue;
    if (parsed?.industries.length && !parsed.industries.includes(j.industry)) continue;
    if (parsed?.classYear && j.classYear && j.classYear !== parsed.classYear) continue;
    if (titleWords.length && !titleWords.every((w) => j.title.toLowerCase().includes(w))) continue;
    if (phrases.length) {
      const hay = `${j.title} ${j.company} ${j.department} ${j.skills?.join(" ") ?? ""}`.toLowerCase();
      if (!phrases.every((x) => hay.includes(x))) continue;
    }
    const s = score(j, ctx);
    // A path typed into search wins over the profile's paths. A title that says what was typed counts too, even if
    // tagging put the role under another path ("Strategy & Operations Analyst" for "strategy analyst")
    if (parsed?.paths.length && !j.paths.some((p) => parsed.paths.includes(p)) && !parsed.paths.some((p) => INDUSTRY_PATHS[p] === j.industry) && !saysIt(j.title)) continue;
    if (parsed?.words.length && s.parts.search === 0 && !parsed.paths.length && !titleWords.length && !phrases.length) continue;
    if ((body.mode === "feed" || body.bigFirms) && !s.group) continue; // big firms: still only roles that fit your paths or companies
    // The feed only shows the levels and class year you picked; a search can still find anything
    if (body.mode === "feed" && profile?.levels?.length && !profile.levels.includes(levelOf(j)) && !(levelOf(j) === "entry" && profile.levels.includes("new_grad"))) continue;
    if (body.mode === "feed" && profile?.classYear && j.classYear && j.classYear !== profile.classYear) continue;
    rows.push(s);
  }

  // One card per company + title, so the same SDR role in 12 cities shows once
  const seen = new Set<string>();
  const sort = body.bigFirms ? "newest" : body.sort ?? "fit";
  // Government roles still show, but sit below equal-fit private roles unless you asked for government
  const wantsGov = [...f.paths, ...(parsed?.paths ?? [])].some((p) => GOV_FAMILIES.has(allPaths.find((x) => x.id === p)?.family ?? ""))
    || (profile?.paths ?? []).some((p) => GOV_FAMILIES.has(allPaths.find((x) => x.id === p)?.family ?? ""));
  // City, county and state agencies count as government too (NYC's job board lands under other labels)
  const isGov = (r: Scored) => r.industry === "Federal Government" || r.source === "USAJOBS" || r.source === "NYC Jobs"
    || /^(city|county|state|commonwealth|department|town|village|port authority) of\b|\b(county|municipal|public schools|school district)\b/i.test(r.company);
  const govPenalty = (r: Scored) => (!wantsGov && isGov(r) ? 8 : 0);
  rows.sort((a, b) =>
    sort === "newest"
      ? (b.freshness === "repost" ? "" : b.firstPosted || b.firstSeen).localeCompare(a.freshness === "repost" ? "" : a.firstPosted || a.firstSeen) || b.fit - a.fit
      : sort === "closing"
        ? (a.closes || "9999").localeCompare(b.closes || "9999") || b.fit - a.fit
        : b.fit - govPenalty(b) - (a.fit - govPenalty(a)) || RANK[a.reach] - RANK[b.reach] || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0)
          || (b.firstPosted || b.firstSeen).localeCompare(a.firstPosted || a.firstSeen),
  );
  rows = rows.filter((r) => {
    // Same company, same title before any location or team suffix ("SDR - Austin", "SDR (Remote)"), same level
    const k = `${r.company}|${r.title.toLowerCase().replace(/\s+[-–—|]\s+.*$|\s*[,(].*$/, "").replace(/\s+/g, " ").trim().slice(0, 80)}|${r.level}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const per = 30;
  const page = Math.max(0, body.page ?? 0);
  const groups =
    body.mode === "feed"
      ? (["Strong match", "Your paths, other cities", "Worth a look", "Your companies"] as const).map((g) => ({
          name: g,
          count: rows.filter((r) => r.group === g).length,
          rows: mixPaths(rows.filter((r) => r.group === g)).slice(0, 24),
        }))
      : null;

  // Counts for what's in these results, so every filter shows what clicking it would leave
  const facets = body.facets ? countFacets(rows) : null;
  const fresh = body.since ? rows.filter((r) => r.firstSeen > body.since!).length : undefined;

  const pathNames = new Map(allPaths.map((p) => [p.id, p.name]));
  const heads = body.bigFirms ? headsUp(profile, companies(), seasons(), (id) => pathNames.get(id) ?? id, today) : undefined;

  return NextResponse.json({
    heads,
    total: rows.length,
    facets,
    fresh,
    power: { phrases, titleWords, minus },
    rows: groups ? [] : rows.slice(page * per, page * per + per),
    groups,
    understood: parsed,
    filters: f,
  });
}

const GOV_FAMILIES = new Set(["Government", "Public Sector"]);
const RANK = { student: 0, open: 1, stretch: 2, reach: 3 } as const;

// Round-robin across first paths so one path (usually SDR) can't fill a group
function mixPaths(rows: Scored[]) {
  const buckets = new Map<string, Scored[]>();
  for (const r of rows) {
    const k = r.paths[0] ?? "?";
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(r);
  }
  const out: Scored[] = [];
  while (buckets.size) {
    for (const [k, list] of buckets) {
      out.push(list.shift()!);
      if (!list.length) buckets.delete(k);
    }
  }
  return out;
}

function countFacets(rows: Scored[]) {
  const c = (key: (r: Scored) => string | string[] | undefined, top = 0) => {
    const m: Record<string, number> = {};
    for (const r of rows) {
      const v = key(r);
      for (const x of Array.isArray(v) ? v : v ? [v] : []) m[x] = (m[x] ?? 0) + 1;
    }
    const list = Object.entries(m).sort((a, b) => b[1] - a[1]);
    return Object.fromEntries(top ? list.slice(0, top) : list);
  };
  return {
    reach: c((r) => r.reach),
    level: c((r) => r.level || undefined),
    mode: c((r) => r.facts?.work_mode?.[0] ?? (r.region === "Remote" ? "remote" : undefined)),
    size: c((r) => r.size || undefined),
    industry: c((r) => r.industry || undefined, 14),
    state: c((r) => r.states, 12),
    country: c((r) => r.countries, 20),
    company: c((r) => r.company, 12),
    paths: c((r) => r.paths, 12),
    // How many would stay at each "up to N years" choice (roles that don't say always stay)
    exp: Object.fromEntries([0, 1, 2, 3].map((n) => [String(n), rows.filter((r) => r.years === "" || Number(r.years) <= n).length])),
    pay: rows.filter((r) => r.facts?.pay_min).length,
    sponsorNo: rows.filter((r) => r.facts?.sponsorship?.[0] === "no").length,
  };
}
