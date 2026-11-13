"use client";
// Find companies, not just roles: who is hiring students right now, where, and on which paths.
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import Logo from "@/components/Logo";
import { STATE_NAMES } from "@/lib/score";
import { useProfile } from "@/lib/store";

export interface CoRow {
  slug: string; name: string; domain?: string; industry: string; size: string; paths: string[];
  open: number; intern: number; newGrad: number; entry: number; fresh: number; remote: number; newest: string;
  states: string[]; cities: string[]; titles: string; salary: number; visa: number;
}
type Sort = "open" | "fresh" | "newest" | "match" | "salary" | "visa" | "name";
const SORTS: [Sort, string][] = [["open", "Most open roles"], ["fresh", "Most new this week"], ["newest", "Newest role"], ["match", "Best match to my paths"],
  ["salary", "Highest entry salary"], ["visa", "Most visa filings"], ["name", "A to Z"]];
const SIZES = ["Startup", "Growth", "Mid", "Large"];
const HIRING = [["any", "Hiring now"], ["intern", "Has internships"], ["new_grad", "Has new grad roles"], ["all", "Include not hiring"]] as const;
const GOV = new Set(["Federal Government", "State & Local Government", "Government"]);
const STATES = Object.entries(STATE_NAMES).map(([n, c]) => [c, n.replace(/\b\w/g, (m) => m.toUpperCase())]).sort((a, b) => a[1].localeCompare(b[1]));
const PAGE = 40;

function ago(d: string, today: string) {
  if (!d) return "";
  const n = Math.round((Date.parse(today) - Date.parse(d)) / 864e5);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n}d ago`;
}

export default function CompanySearch({ rows, paths, today }: { rows: CoRow[]; paths: { id: string; name: string }[]; today: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [profile] = useProfile();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [inds, setInds] = useState<string[]>(sp.get("industry")?.split(",").filter(Boolean) ?? []);
  const [sizes, setSizes] = useState<string[]>(sp.get("size")?.split(",").filter(Boolean) ?? []);
  const [path, setPath] = useState(sp.get("path") ?? "");
  const [state, setState] = useState(sp.get("state") ?? "");
  const [hiring, setHiring] = useState<(typeof HIRING)[number][0]>((sp.get("hiring") as "any") ?? "any");
  const [freshOnly, setFreshOnly] = useState(sp.get("fresh") === "1");
  const [remote, setRemote] = useState(sp.get("remote") === "1");
  const [visa, setVisa] = useState(sp.get("visa") === "1");
  const [sort, setSort] = useState<Sort>((sp.get("sort") as Sort) ?? "open");
  const [showFilters, setShowFilters] = useState(false);
  const activeCount = inds.length + sizes.length + (path ? 1 : 0) + (state ? 1 : 0) + (hiring !== "any" ? 1 : 0) + (freshOnly ? 1 : 0) + (remote ? 1 : 0) + (visa ? 1 : 0);
  const [shown, setShown] = useState(PAGE);
  const pathName = useMemo(() => new Map(paths.map((p) => [p.id, p.name])), [paths]);
  const mine = useMemo(() => new Set(profile?.paths ?? []), [profile]);

  // Words match the name, industry, paths, and the titles of roles they have open ("who hires strategy analysts")
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matchText = (r: CoRow) => words.every((w) => `${r.name} ${r.industry} ${r.paths.map((p) => pathName.get(p) ?? "").join(" ")} ${r.titles}`.toLowerCase().includes(w));

  // Every filter except the one being counted, so counts show what you'd get by clicking
  const pass = (r: CoRow, skip?: "industry" | "size") =>
    (hiring === "all" || (hiring === "any" ? r.open > 0 : hiring === "intern" ? r.intern > 0 : r.newGrad > 0)) &&
    (skip === "industry" || !inds.length || inds.includes(r.industry)) &&
    (skip === "size" || !sizes.length || sizes.includes(r.size)) &&
    (!path || r.paths.includes(path)) && (!state || r.states.includes(state)) &&
    (!freshOnly || r.fresh > 0) && (!remote || r.remote > 0) && (!visa || r.visa > 0) && (!words.length || matchText(r));

  const out = useMemo(() => {
    const score = (r: CoRow) => r.paths.filter((p) => mine.has(p)).length;
    const list = rows.filter((r) => pass(r));
    const by: Record<Sort, (a: CoRow, b: CoRow) => number> = {
      open: (a, b) => b.open - a.open, fresh: (a, b) => b.fresh - a.fresh || b.open - a.open, newest: (a, b) => b.newest.localeCompare(a.newest),
      match: (a, b) => score(b) - score(a) || b.open - a.open, salary: (a, b) => b.salary - a.salary, visa: (a, b) => b.visa - a.visa,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    // Government agencies sit below companies unless you filtered for government
    const wantGov = inds.some((i) => GOV.has(i));
    const govLast = (r: CoRow) => (!wantGov && GOV.has(r.industry) ? 1 : 0);
    return list.sort((a, b) => govLast(a) - govLast(b) || by[sort](a, b) || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, inds, sizes, path, state, hiring, freshOnly, remote, visa, sort, mine]);

  const facet = (key: "industry" | "size") => {
    const m = new Map<string, number>();
    for (const r of rows) if (pass(r, key)) m.set(r[key], (m.get(r[key]) ?? 0) + 1);
    return m;
  };
  const indCounts = facet("industry");
  const sizeCounts = facet("size");
  const allInds = [...new Set(rows.map((r) => r.industry))].sort((a, b) => (indCounts.get(b) ?? 0) - (indCounts.get(a) ?? 0) || a.localeCompare(b));
  const roles = out.reduce((n, r) => n + r.open, 0);

  const share = () => {
    const p = new URLSearchParams();
    if (q) p.set("q", q); if (inds.length) p.set("industry", inds.join(",")); if (sizes.length) p.set("size", sizes.join(","));
    if (path) p.set("path", path); if (state) p.set("state", state); if (hiring !== "any") p.set("hiring", hiring);
    if (freshOnly) p.set("fresh", "1"); if (remote) p.set("remote", "1"); if (visa) p.set("visa", "1"); if (sort !== "open") p.set("sort", sort);
    router.replace(`/companies?${p}`, { scroll: false });
  };
  const flip = (a: string[], set: (x: string[]) => void, v: string) => { set(a.includes(v) ? a.filter((x) => x !== v) : [...a, v]); setShown(PAGE); };
  const reset = () => { setQ(""); setInds([]); setSizes([]); setPath(""); setState(""); setHiring("any"); setFreshOnly(false); setRemote(false); setVisa(false); setShown(PAGE); };

  return (
    <div className="space-y-4">
      <div className="-mb-2"><PageHeader title="Companies" sub="Who is hiring students right now, where, and for what.">
        <div className="relative max-w-3xl text-ink">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2" /></svg>
          <input className="input !border-transparent !py-3 !pl-11 !text-[15px]" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder="A name, an industry, or a kind of role: Ramp, fintech, rotational program…" aria-label="Search companies" />
        </div>
      </PageHeader></div>

      <button className="btn w-full lg:hidden" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
        {showFilters ? "Hide filters" : `Filters${activeCount ? ` (${activeCount} on)` : ""}`}
      </button>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className={`panel h-fit space-y-5 p-4 text-sm lg:sticky lg:top-[72px] ${showFilters ? "" : "hidden"} lg:block`}>
          <div className="space-y-1.5"><div className="label">Hiring</div>
            {HIRING.map(([v, l]) => <label key={v} className="flex gap-2"><input type="radio" name="hiring" checked={hiring === v} onChange={() => { setHiring(v); setShown(PAGE); }} />{l}</label>)}
            <label className="flex gap-2"><input type="checkbox" checked={freshOnly} onChange={(e) => setFreshOnly(e.target.checked)} />Posted a role this week</label>
            <label className="flex gap-2"><input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />Has remote roles</label>
            <label className="flex gap-2"><input type="checkbox" checked={visa} onChange={(e) => setVisa(e.target.checked)} />Has sponsored visas before</label>
          </div>
          <div className="space-y-1.5"><div className="label">Where they hire</div>
            <select className="input" value={state} onChange={(e) => { setState(e.target.value); setShown(PAGE); }}>
              <option value="">Anywhere in the US</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select></div>
          <div className="space-y-1.5"><div className="label">Path</div>
            <select className="input" value={path} onChange={(e) => { setPath(e.target.value); setShown(PAGE); }}>
              <option value="">Any path</option>{[...paths].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <div className="space-y-1.5"><div className="label">Size</div>
            {SIZES.map((s) => <label key={s} className="flex items-center gap-2"><input type="checkbox" checked={sizes.includes(s)} onChange={() => flip(sizes, setSizes, s)} />{s}<span className="ml-auto text-xs text-faint">{sizeCounts.get(s) ?? 0}</span></label>)}</div>
          <div className="space-y-1.5"><div className="label">Industry</div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {allInds.map((i) => {
                const n = indCounts.get(i) ?? 0;
                return <label key={i} className={`flex items-center gap-2 ${!n && !inds.includes(i) ? "opacity-40" : ""}`}><input type="checkbox" checked={inds.includes(i)} onChange={() => flip(inds, setInds, i)} /><span className="truncate">{i}</span><span className="ml-auto text-xs text-faint">{n}</span></label>;
              })}
            </div></div>
          <div className="flex gap-3"><button className="text-accent" onClick={reset}>Reset</button><button className="text-accent" onClick={share}>Save to link</button></div>
        </aside>

        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted"><b className="text-ink">{out.length.toLocaleString()}</b> companies, {roles.toLocaleString()} open roles</span>
            <select className="input !w-auto !py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort companies">
              {SORTS.filter(([s]) => s !== "match" || mine.size).map(([s, l]) => <option key={s} value={s}>{l}</option>)}
            </select>
          </div>
          {out.length === 0 && <div className="card p-6 text-center text-muted">No companies match. Try &ldquo;Include not hiring&rdquo; or fewer filters.</div>}
          <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {out.slice(0, shown).map((r) => {
              const overlap = r.paths.filter((p) => mine.has(p));
              return (
                <li key={r.slug} className="card lift relative flex min-w-0 gap-3.5 p-4">
                  <Logo name={r.name} domain={r.domain} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                      <Link href={`/companies/${r.slug}`} className="truncate font-semibold after:absolute after:inset-0">{r.name}</Link>
                      {r.fresh > 0 && <span className="shrink-0 chip font-semibold !text-good">{r.fresh} new this week</span>}
                    </div>
                    <p className="truncate text-xs text-muted">{[r.industry, r.size].filter(Boolean).join(", ")}</p>
                    <p className="mt-1.5 text-sm">
                      {r.open ? <><b className="tabular font-bold">{r.open}</b> open{r.intern > 0 && <>, {r.intern} intern</>}{r.newGrad > 0 && <>, {r.newGrad} new grad</>}{r.newest && <span className="text-muted">, latest {ago(r.newest, today)}</span>}</> : <span className="text-muted">No open student roles right now</span>}
                    </p>
                    {r.cities.length > 0 && <p className="truncate text-xs text-muted">{r.cities.join(", ")}{r.states.length > 3 ? ` and ${r.states.length} states` : ""}</p>}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {(overlap.length ? overlap : r.paths).slice(0, 3).map((p) => <span key={p} className={`chip !px-2 !py-0 !text-[11.5px] ${overlap.includes(p) ? "chip-on" : ""}`}>{pathName.get(p) ?? p}</span>)}
                      {r.salary > 0 && <span className="chip !px-2 !py-0 !text-[11.5px]">entry ~${Math.round(r.salary / 1000)}k</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {shown < out.length && <div className="text-center"><button className="btn" onClick={() => setShown(shown + PAGE)}>Show more ({out.length - shown} left)</button></div>}
        </section>
      </div>
    </div>
  );
}
