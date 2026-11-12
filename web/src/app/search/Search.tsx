"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import SplitList from "@/components/SplitList";
import { useSearch } from "@/components/useSearch";
import { CITIES, LEVEL_NAMES } from "@/lib/score";
import { useProfile } from "@/lib/store";
import type { PathInfo } from "@/lib/lines";
import { EMPTY_FILTERS, REACH, type Filters, type Level, type Reach } from "@/lib/types";

type P = { id: string; name: string; family: string };
const SIZES = ["Startup", "Growth", "Mid", "Large"];
const EXAMPLES = ["bizops new grad sf", "corp dev", "crypto bd", "strategy and operations nyc", "fintech sales seattle", "federal policy internship"];

export default function Search({ paths, info, industries }: { paths: P[]; info: PathInfo; industries: string[] }) {
  const sp = useSearchParams();
  const [profile, , ready] = useProfile();
  const [input, setInput] = useState(sp.get("q") ?? "");
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [f, setF] = useState<Filters>({ ...EMPTY_FILTERS, paths: sp.get("path") ? [sp.get("path")!] : [] });
  const [sort, setSort] = useState<"fit" | "newest" | "closing">("fit");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [pathQ, setPathQ] = useState("");
  const { res, loading, error } = useSearch({ profile, q, filters: f, sort, page, mode: "search", company: sp.get("company") ?? undefined }, ready);
  const name = useMemo(() => Object.fromEntries(paths.map((p) => [p.id, p.name])), [paths]);

  const set = (patch: Partial<Filters>) => { setF({ ...f, ...patch }); setPage(0); };
  const flip = <K extends keyof Filters>(k: K, v: string) => {
    const a = f[k] as unknown as string[];
    set({ [k]: a.includes(v) ? a.filter((x) => x !== v) : [...a, v] } as Partial<Filters>);
  };
  const activeCount = f.levels.length + f.paths.length + f.cities.length + f.industries.length + f.sizes.length + (f.postedWithin ? 1 : 0) + (f.closingSoon ? 1 : 0) + (f.hideNoSponsor ? 1 : 0);
  const go = (text: string) => { setInput(text); setQ(text); setPage(0); };
  const u = res?.understood;
  const pathHits = pathQ.length >= 2 ? paths.filter((p) => p.name.toLowerCase().includes(pathQ.toLowerCase()) && !f.paths.includes(p.id)).slice(0, 8) : [];

  const filters = (
    <div className="space-y-5 text-sm">
      <div className="space-y-2"><div className="label">How gettable</div>
        {(Object.keys(REACH) as Reach[]).map((r) => (
          <label key={r} className="flex items-start gap-2" title={REACH[r].help}>
            <input type="checkbox" className="mt-1" checked={f.reach.includes(r)} onChange={() => flip("reach", r)} />
            <span>{REACH[r].label}<span className="block text-xs text-muted">{REACH[r].help}</span></span>
          </label>
        ))}</div>
      <div className="space-y-2"><div className="label">Level</div>
        {(Object.keys(LEVEL_NAMES) as Level[]).map((l) => <label key={l} className="flex gap-2"><input type="checkbox" checked={f.levels.includes(l)} onChange={() => flip("levels", l)} />{LEVEL_NAMES[l]}</label>)}</div>
      <div className="space-y-2"><div className="label">Paths</div>
        <div className="flex flex-wrap gap-1.5">{f.paths.map((p) => <button key={p} className="chip chip-on" onClick={() => flip("paths", p)}>{name[p]} ✕</button>)}</div>
        <input className="input" placeholder="Add a path…" value={pathQ} onChange={(e) => setPathQ(e.target.value)} />
        {pathHits.map((p) => <button key={p.id} className="block text-left text-accent" onClick={() => { flip("paths", p.id); setPathQ(""); }}>+ {p.name}</button>)}
        <label className="flex gap-2"><input type="checkbox" checked={f.includeAdjacent} onChange={(e) => set({ includeAdjacent: e.target.checked })} />Include paths next to these</label></div>
      <div className="space-y-2"><div className="label">City</div>
        <div className="flex flex-wrap gap-1.5">{Object.keys(CITIES).map((c) => <button key={c} className={`chip ${f.cities.includes(c) ? "chip-on" : ""}`} onClick={() => flip("cities", c)}>{c}</button>)}</div></div>
      <div className="space-y-2"><div className="label">Company size</div>
        <div className="flex flex-wrap gap-1.5">{SIZES.map((c) => <button key={c} className={`chip ${f.sizes.includes(c) ? "chip-on" : ""}`} onClick={() => flip("sizes", c)}>{c}</button>)}</div></div>
      <div className="space-y-2"><div className="label">Industry</div>
        <select className="input" value="" onChange={(e) => e.target.value && flip("industries", e.target.value)}>
          <option value="">Add an industry…</option>{industries.filter((i) => !f.industries.includes(i)).map((i) => <option key={i}>{i}</option>)}
        </select>
        <div className="flex flex-wrap gap-1.5">{f.industries.map((i) => <button key={i} className="chip chip-on" onClick={() => flip("industries", i)}>{i} ✕</button>)}</div></div>
      <div className="space-y-2"><div className="label">Timing</div>
        <select className="input" value={f.postedWithin} onChange={(e) => set({ postedWithin: Number(e.target.value) })}>
          <option value={0}>Any time</option><option value={1}>New today</option><option value={3}>Last 3 days</option><option value={7}>Last week</option><option value={30}>Last month</option>
        </select>
        <label className="flex gap-2"><input type="checkbox" checked={f.closingSoon} onChange={(e) => set({ closingSoon: e.target.checked })} />Closing within a week</label></div>
      <div className="space-y-2"><div className="label">Trust and eligibility</div>
        <label className="flex gap-2"><input type="checkbox" checked={f.hideGhost} onChange={(e) => set({ hideGhost: e.target.checked })} />Hide roles reposted 3+ times</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.hideNoSponsor} onChange={(e) => set({ hideNoSponsor: e.target.checked })} />Hide roles that say they don&apos;t sponsor visas</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.usOnly} onChange={(e) => set({ usOnly: e.target.checked })} />US and remote only</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.undergradOnly} onChange={(e) => set({ undergradOnly: e.target.checked })} />Hide MBA and PhD roles</label></div>
      <button className="text-accent" onClick={() => { setF(EMPTY_FILTERS); setPage(0); }}>Reset filters</button>
    </div>
  );

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); go(input); }} className="flex gap-2">
        <input className="input !py-3 !text-base" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Try: bizops new grad sf, crypto bd, corp dev nyc…" />
        <button className="btn btn-primary">Search</button>
      </form>
      {!q && <div className="flex flex-wrap gap-1.5">{EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => go(e)}>{e}</button>)}</div>}
      {u && (u.paths.length + u.cities.length + u.levels.length + u.industries.length + u.companies.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted">Searching for</span>
          {u.paths.map((p) => <span key={p} className="chip chip-on">{name[p] ?? p}</span>)}
          {u.levels.map((l) => <span key={l} className="chip chip-on">{LEVEL_NAMES[l]}</span>)}
          {u.cities.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
          {u.industries.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
          {u.companies.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
          {u.words.length > 0 && <span className="chip">&quot;{u.words.join(" ")}&quot;</span>}
        </div>
      )}
      <div>
        
        <div className="space-y-3">
          <div className="mb-1 flex flex-wrap gap-1.5">
            {(Object.keys(LEVEL_NAMES) as Level[]).map((l) => <button key={l} className={`chip !px-3 !py-1 !text-[13px] ${f.levels.includes(l) ? "chip-on" : ""}`} onClick={() => flip("levels", l)}>{LEVEL_NAMES[l]}</button>)}
            <span className="mx-1 w-px self-stretch bg-line" />
            {["SF Bay Area", "New York", "Seattle", "Remote"].filter((c) => c === "Remote" || CITIES[c]).map((c) => c === "Remote" ? null : <button key={c} className={`chip !px-3 !py-1 !text-[13px] ${f.cities.includes(c) ? "chip-on" : ""}`} onClick={() => flip("cities", c)}>{c}</button>)}
            <span className="mx-1 w-px self-stretch bg-line" />
            <button className={`chip !px-3 !py-1 !text-[13px] ${f.postedWithin === 7 ? "chip-on" : ""}`} onClick={() => set({ postedWithin: f.postedWithin === 7 ? 0 : 7 })}>Past week</button>
            <button className={`chip !px-3 !py-1 !text-[13px] ${f.hideNoSponsor ? "chip-on" : ""}`} onClick={() => set({ hideNoSponsor: !f.hideNoSponsor })}>Sponsors visas</button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">{loading ? "Searching…" : res ? `${res.total.toLocaleString()} roles` : ""}</span>
            <div className="flex gap-2">
              <button className={`btn !py-1 text-sm ${open ? "chip-on" : ""}`} onClick={() => setOpen(!open)}>All filters{activeCount > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] text-white">{activeCount}</span>}</button>
              <select className="input !w-auto !py-1" value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); setPage(0); }}>
                <option value="fit">Best fit</option><option value="newest">Newest</option><option value="closing">Closing soonest</option>
              </select>
            </div>
          </div>
          {open && <div className="panel p-5 [&>div]:grid [&>div]:gap-5 sm:[&>div]:grid-cols-2 xl:[&>div]:grid-cols-3">{filters}</div>}
          {error && <div className="card p-4 text-rose-600">{error}</div>}
          {res && res.rows.length > 0 && <SplitList key={`${q}|${page}|${sort}`} rows={res.rows} info={info} />}
          {res && res.total === 0 && <div className="card p-6 text-center text-muted">No roles match. Loosen a filter or try a broader word.</div>}
          {res && res.total > 30 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Back</button>
              <span className="text-sm text-muted">Page {page + 1} of {Math.ceil(res.total / 30)}</span>
              <button className="btn" disabled={(page + 1) * 30 >= res.total} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
