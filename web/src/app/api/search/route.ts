import { NextResponse } from "next/server";
import { cityList, companies, jobs, paths } from "@/lib/data";
import { ENG_ONLY, INDUSTRY_PATHS, makeCtx, parseQuery, passes, score } from "@/lib/score";
import { EMPTY_FILTERS, type Filters, type Profile, type Scored } from "@/lib/types";

// POST { profile, q, filters, sort, page, mode }
//   mode "feed": ranked roles grouped by fit to the profile
//   mode "search": free text + filters, ranked by fit (or newest / closing soonest)
export async function POST(req: Request) {
  const body = (await req.json()) as {
    profile?: Profile | null;
    q?: string;
    filters?: Partial<Filters>;
    sort?: "fit" | "newest" | "closing";
    page?: number;
    mode?: "feed" | "search";
    company?: string;
    path?: string;
  };
  const profile = body.profile ?? null;
  const f: Filters = { ...EMPTY_FILTERS, ...(body.filters ?? {}) };
  const allPaths = paths();
  const names = Object.values(companies()).map((c) => c.name);
  const parsed = body.q?.trim() ? parseQuery(body.q, allPaths, names, cityList()) : null;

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
    // "remote" in a search means remote roles, not "this city plus remote"
    if (parsed.workModes.length && !parsed.workModes.includes("remote")) f.includeRemote = false;
  }
  const ctx = makeCtx(profile, allPaths, parsed);
  const today = new Date();

  let rows: Scored[] = [];
  for (const j of jobs()) {
    if (body.company && j.companySlug !== body.company) continue;
    if (body.path && !j.paths.includes(body.path)) continue;
    if (!passes(j, f, ctx, today)) continue;
    if (j.paths.length && j.paths.every((p) => ENG_ONLY.has(p)) && !f.paths.some((p) => ENG_ONLY.has(p))) continue;
    if (parsed?.companies.length && !parsed.companies.includes(j.company)) continue;
    if (parsed?.industries.length && !parsed.industries.includes(j.industry)) continue;
    if (parsed?.classYear && j.classYear && j.classYear !== parsed.classYear) continue;
    const s = score(j, ctx);
    // A path typed into search wins over the profile's paths
    if (parsed?.paths.length && !j.paths.some((p) => parsed.paths.includes(p)) && !parsed.paths.some((p) => INDUSTRY_PATHS[p] === j.industry)) continue;
    if (parsed?.words.length && s.parts.search === 0 && !parsed.paths.length) continue;
    if (body.mode === "feed" && !s.group) continue;
    rows.push(s);
  }

  // One card per company + title, so the same SDR role in 12 cities shows once
  const seen = new Set<string>();
  const sort = body.sort ?? "fit";
  rows.sort((a, b) =>
    sort === "newest"
      ? (b.isNew ? b.firstSeen : "").localeCompare(a.isNew ? a.firstSeen : "") || b.fit - a.fit
      : sort === "closing"
        ? (a.closes || "9999").localeCompare(b.closes || "9999") || b.fit - a.fit
        : b.fit - a.fit || RANK[a.reach] - RANK[b.reach] || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0),
  );
  rows = rows.filter((r) => {
    const k = `${r.company}|${r.title.replace(/[\s\-–—|,(].*$/, "").toLowerCase().slice(0, 60)}|${r.level}`;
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

  return NextResponse.json({
    total: rows.length,
    rows: groups ? [] : rows.slice(page * per, page * per + per),
    groups,
    understood: parsed,
    filters: f,
  });
}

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
