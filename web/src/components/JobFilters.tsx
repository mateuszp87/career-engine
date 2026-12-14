"use client";
// The filter bar for the Jobs page: quick pills, the full panel, and the "Searching for" chips that show what a
// typed search was read as. All state lives in the page's URL; this only draws it.
import LocationPicker from "@/components/LocationPicker";
import COUNTRY_WORDS from "@/lib/countries.json";
import { CITIES, LEVEL_NAMES, type ParsedQuery } from "@/lib/score";
import { EMPTY_FILTERS, EXPERIENCE, REACH, type Filters, type Level, type Reach } from "@/lib/types";
import { useState } from "react";

export type P = { id: string; name: string; family: string };
export type Facets = Record<"reach" | "level" | "mode" | "size" | "industry" | "state" | "country" | "company" | "paths" | "exp", Record<string, number>> & { pay: number; sponsorNo: number };
const SIZES = ["Startup", "Growth", "Mid", "Large"];
export const MODES = [["remote", "Remote"], ["hybrid", "Hybrid"], ["onsite", "In office"]] as const;
const PAY = [0, 50000, 70000, 90000, 120000];
const COUNTRIES = ["United States", ...Object.keys(COUNTRY_WORDS).sort()];
const n = (x?: number) => (x ? <span className="ml-auto pl-2 text-xs tabular-nums text-faint">{x.toLocaleString()}</span> : null);

// Only what differs from the defaults goes in the link
export function packFilters(f: Filters, skip: (keyof Filters)[] = []) {
  const d: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) if (!skip.includes(k as keyof Filters) && JSON.stringify(v) !== JSON.stringify(EMPTY_FILTERS[k as keyof Filters])) d[k] = v;
  return Object.keys(d).length ? JSON.stringify(d) : "";
}
export function unpackFilters(s: string | null): Partial<Filters> {
  try { return s ? JSON.parse(s) : {}; } catch { return {}; }
}
export const activeCount = (f: Filters) => f.levels.length + f.paths.length + f.cities.length + f.industries.length + f.sizes.length + (f.postedWithin ? 1 : 0) + (f.closingSoon ? 1 : 0) + (f.hideNoSponsor ? 1 : 0)
  + (f.near ? 1 : 0) + f.states.length + f.countries.length + f.workModes.length + (f.minPay ? 1 : 0) + f.exclude.length + f.companies.length + f.excludeCompanies.length + (f.maxYears != null ? 1 : 0);

export function FilterBar({ f, set, reset, fc, paths, industries, companyNames }: {
  f: Filters; set: (patch: Partial<Filters>) => void; reset: () => void; fc?: Facets | null;
  paths: P[]; industries: string[]; companyNames: string[];
}) {
  const [open, setOpen] = useState(false);
  const [pathQ, setPathQ] = useState("");
  const [coQ, setCoQ] = useState("");
  const [word, setWord] = useState("");
  const name = Object.fromEntries(paths.map((p) => [p.id, p.name]));
  const flip = <K extends keyof Filters>(k: K, v: string) => {
    const a = f[k] as unknown as string[];
    set({ [k]: a.includes(v) ? a.filter((x) => x !== v) : [...a, v] } as Partial<Filters>);
  };
  const coHits = coQ.length >= 2 ? companyNames.filter((c) => c.toLowerCase().includes(coQ.toLowerCase()) && !f.companies.includes(c) && !f.excludeCompanies.includes(c)).slice(0, 6) : [];
  const pathHits = pathQ.length >= 2 ? paths.filter((p) => p.name.toLowerCase().includes(pathQ.toLowerCase()) && !f.paths.includes(p.id)).slice(0, 8) : [];
  const pill = (on: boolean) => `chip shrink-0 !px-3 !py-1 !text-[14px] ${on ? "chip-on" : ""}`;
  const count = activeCount(f);

  const panel = (
    <div className="grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
      <div className="space-y-2"><div className="label">Years of experience asked for</div>
        {EXPERIENCE.map(([v, label]) => (
          <label key={label} className="flex items-center gap-2"><input type="radio" name="exp" checked={(f.maxYears ?? null) === v} onChange={() => set({ maxYears: v })} />{label}{v != null && n(fc?.exp?.[String(v)])}</label>
        ))}
        <p className="text-xs text-muted">Counts what the posting asks for. Roles that don&apos;t say stay in.</p></div>
      <div className="space-y-2"><div className="label">How realistic</div>
        {(Object.keys(REACH) as Reach[]).map((r) => (
          <label key={r} className="flex items-start gap-2" title={REACH[r].help}>
            <input type="checkbox" className="mt-1" checked={f.reach.includes(r)} onChange={() => flip("reach", r)} />
            <span className="flex-1">{REACH[r].label}<span className="block text-xs text-muted">{REACH[r].help}</span></span>{n(fc?.reach[r])}
          </label>
        ))}</div>
      <div className="space-y-2"><div className="label">Level</div>
        {(Object.keys(LEVEL_NAMES) as Level[]).map((l) => <label key={l} className="flex items-center gap-2"><input type="checkbox" checked={f.levels.includes(l)} onChange={() => flip("levels", l)} />{LEVEL_NAMES[l]}{n(fc?.level[l])}</label>)}</div>
      <div className="space-y-2"><div className="label">Paths</div>
        <div className="flex flex-wrap gap-1.5">{f.paths.map((p) => <button key={p} className="chip chip-on" onClick={() => flip("paths", p)}>{name[p]} ✕</button>)}</div>
        <input className="input" placeholder="Add a path…" value={pathQ} onChange={(e) => setPathQ(e.target.value)} />
        {pathHits.map((p) => <button key={p.id} className="block text-left text-accent" onClick={() => { flip("paths", p.id); setPathQ(""); }}>+ {p.name}</button>)}
        <label className="flex gap-2"><input type="checkbox" checked={f.includeAdjacent} onChange={(e) => set({ includeAdjacent: e.target.checked })} />Include paths next to these</label></div>
      <div className="space-y-2"><div className="label">Where</div>
        <select className="input" aria-label="Country" value={f.countries.length ? "pick" : f.usOnly ? "us" : "any"}
          onChange={(e) => { const v = e.target.value; if (v === "us") set({ countries: [], usOnly: true }); else if (v === "any") set({ countries: [], usOnly: false }); else if (v !== "pick") set({ countries: [...new Set([...f.countries, v])], usOnly: false }); }}>
          <option value="us">United States and remote</option><option value="any">Anywhere in the world</option>
          {f.countries.length > 0 && <option value="pick">{f.countries.join(", ")}</option>}
          {COUNTRIES.filter((c) => !f.countries.includes(c)).map((c) => <option key={c} value={c}>{c}{fc?.country?.[c] ? ` (${fc.country[c]})` : ""}</option>)}
        </select>
        {f.countries.length > 0 && <div className="flex flex-wrap gap-1.5">{f.countries.map((c) => <button key={c} className="chip chip-on" onClick={() => set({ countries: f.countries.filter((x) => x !== c), usOnly: f.countries.length === 1 })}>{c} ✕</button>)}</div>}
        <LocationPicker f={f} set={set} />
        <div className="flex flex-wrap gap-1.5">{Object.keys(CITIES).map((c) => <button key={c} className={`chip ${f.cities.includes(c) ? "chip-on" : ""}`} onClick={() => flip("cities", c)}>{c}</button>)}</div></div>
      <div className="space-y-2"><div className="label">Work setup and pay</div>
        <div className="flex flex-wrap gap-1.5">{MODES.map(([m, l]) => <button key={m} className={`chip ${f.workModes.includes(m) ? "chip-on" : ""}`} onClick={() => flip("workModes", m)}>{l}{fc?.mode[m] ? <span className="ml-1 text-faint">{fc.mode[m]}</span> : null}</button>)}</div>
        <select className="input" value={f.minPay} onChange={(e) => set({ minPay: Number(e.target.value) })}>
          {PAY.map((p) => <option key={p} value={p}>{p ? `Pays at least $${p / 1000}k a year` : "Any pay"}</option>)}
        </select>
        {f.minPay > 0 ? <p className="text-xs text-muted">Only roles that post pay. Many don&apos;t, so this cuts a lot.</p> : fc ? <p className="text-xs text-muted">{fc.pay.toLocaleString()} of these post pay.</p> : null}</div>
      <div className="space-y-2"><div className="label">Companies</div>
        <input className="input" placeholder="Find a company…" value={coQ} onChange={(e) => setCoQ(e.target.value)} />
        {coHits.map((c) => (
          <div key={c} className="flex items-center justify-between gap-2"><span>{c}</span>
            <span className="flex gap-2"><button className="text-accent" onClick={() => { flip("companies", c); setCoQ(""); }}>Only</button><button className="text-muted" onClick={() => { flip("excludeCompanies", c); setCoQ(""); }}>Hide</button></span></div>
        ))}
        <div className="flex flex-wrap gap-1.5">
          {f.companies.map((c) => <button key={c} className="chip chip-on" onClick={() => flip("companies", c)}>{c} ✕</button>)}
          {f.excludeCompanies.map((c) => <button key={c} className="chip line-through" onClick={() => flip("excludeCompanies", c)}>{c} ✕</button>)}
        </div></div>
      <div className="space-y-2"><div className="label">Leave out words</div>
        <form onSubmit={(e) => { e.preventDefault(); const w = word.trim().toLowerCase(); if (w && !f.exclude.includes(w)) set({ exclude: [...f.exclude, w] }); setWord(""); }}>
          <input className="input" placeholder="sdr, cold calling, commission…" value={word} onChange={(e) => setWord(e.target.value)} />
        </form>
        <div className="flex flex-wrap gap-1.5">{f.exclude.map((w) => <button key={w} className="chip line-through" onClick={() => flip("exclude", w)}>{w} ✕</button>)}</div></div>
      <div className="space-y-2"><div className="label">Company size</div>
        <div className="flex flex-wrap gap-1.5">{SIZES.map((c) => <button key={c} className={`chip ${f.sizes.includes(c) ? "chip-on" : ""}`} onClick={() => flip("sizes", c)}>{c}{fc?.size[c] ? <span className="ml-1 text-faint">{fc.size[c]}</span> : null}</button>)}</div></div>
      <div className="space-y-2"><div className="label">Industry</div>
        <select className="input" value="" onChange={(e) => e.target.value && flip("industries", e.target.value)}>
          <option value="">Add an industry…</option>{industries.filter((i) => !f.industries.includes(i)).map((i) => <option key={i}>{i}</option>)}
        </select>
        <div className="flex flex-wrap gap-1.5">{f.industries.map((i) => <button key={i} className="chip chip-on" onClick={() => flip("industries", i)}>{i} ✕</button>)}</div></div>
      <div className="space-y-2"><div className="label">Timing</div>
        <select className="input" value={f.postedWithin} onChange={(e) => set({ postedWithin: Number(e.target.value) })}>
          <option value={0}>Any time</option><option value={1}>Posted today</option><option value={3}>Last 3 days</option><option value={7}>Last week</option><option value={30}>Last month</option>
        </select>
        <label className="flex gap-2"><input type="checkbox" checked={f.closingSoon} onChange={(e) => set({ closingSoon: e.target.checked })} />Closing within a week</label></div>
      <div className="space-y-2"><div className="label">Trust and eligibility</div>
        <label className="flex gap-2"><input type="checkbox" checked={f.newOnly} onChange={(e) => set({ newOnly: e.target.checked })} />Only brand-new roles (first posted this week)</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.hideGhost} onChange={(e) => set({ hideGhost: e.target.checked })} />Hide reposted roles</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.hideNoSponsor} onChange={(e) => set({ hideNoSponsor: e.target.checked })} />Hide roles that say they don&apos;t sponsor visas{!f.hideNoSponsor && fc?.sponsorNo ? <span className="text-faint"> ({fc.sponsorNo})</span> : null}</label>
        <label className="flex gap-2"><input type="checkbox" checked={f.undergradOnly} onChange={(e) => set({ undergradOnly: e.target.checked })} />Hide MBA and PhD roles</label></div>
    </div>
  );

  return (
    <div className="panel p-3 sm:p-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button className={`${pill(open)} font-semibold`} onClick={() => setOpen(!open)} aria-expanded={open}>All filters{count > 0 && <span className="tabular rounded-full bg-accent px-1.5 text-[12px] text-white">{count}</span>}</button>
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        {(Object.keys(LEVEL_NAMES) as Level[]).map((l) => <button key={l} className={pill(f.levels.includes(l))} onClick={() => flip("levels", l)}>{LEVEL_NAMES[l]}</button>)}
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        <select aria-label="Years of experience" className={`${pill(f.maxYears != null)} cursor-pointer appearance-none !pr-3`} value={f.maxYears == null ? "" : String(f.maxYears)} onChange={(e) => set({ maxYears: e.target.value === "" ? null : Number(e.target.value) })}>
          {EXPERIENCE.map(([v, label]) => <option key={label} value={v == null ? "" : String(v)}>{v == null ? "Any experience" : label}</option>)}
        </select>
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        {["SF Bay Area", "New York", "Seattle"].filter((c) => CITIES[c]).map((c) => <button key={c} className={pill(f.cities.includes(c))} onClick={() => flip("cities", c)}>{c}</button>)}
        <button className={pill(f.workModes.includes("remote"))} onClick={() => flip("workModes", "remote")}>Remote</button>
        <button className={pill(!!f.near || f.states.length > 0)} onClick={() => setOpen(true)}>{f.near ? f.near.label : f.states.length ? f.states.join(", ") : "Other city"}</button>
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        <button className={pill(f.postedWithin === 7)} onClick={() => set({ postedWithin: f.postedWithin === 7 ? 0 : 7 })}>Past week</button>
        <button className={pill(f.hideNoSponsor)} onClick={() => set({ hideNoSponsor: !f.hideNoSponsor })}>Sponsors visas</button>
        {count > 0 && <button className="shrink-0 px-2 text-[14px] font-semibold text-accent" onClick={reset}>Clear</button>}
      </div>
      {open && <div className="mt-4 border-t border-line pt-4">{panel}</div>}
    </div>
  );
}

/** What a typed search was read as, shown back as chips. */
export function Understood({ u, name }: { u: ParsedQuery | null | undefined; name: Record<string, string> }) {
  if (!u) return null;
  const any = u.paths.length + u.cities.length + u.levels.length + u.industries.length + u.companies.length + u.states.length + u.countries.length + u.workModes.length + u.exclude.length + (u.near ? 1 : 0) + (u.minPay ? 1 : 0) + (u.sponsorship ? 1 : 0) + (u.classYear ? 1 : 0);
  if (!any) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted">Searching for</span>
      {u.paths.slice(0, u.paths.length > 6 ? 4 : 6).map((p) => <span key={p} className="chip chip-on">{name[p] ?? p}</span>)}
      {u.paths.length > 6 && <span className="chip chip-on" title={u.paths.slice(4).map((p) => name[p] ?? p).join(", ")}>+{u.paths.length - 4} more paths</span>}
      {u.levels.map((l) => <span key={l} className="chip chip-on">{LEVEL_NAMES[l]}</span>)}
      {u.cities.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
      {u.industries.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
      {u.companies.map((c) => <span key={c} className="chip chip-on">{c}</span>)}
      {u.near && <span className="chip chip-on">within {u.near.miles} mi of {u.near.label}</span>}
      {u.states.map((s) => <span key={s} className="chip chip-on">in {s}</span>)}
      {u.countries.map((c) => <span key={c} className="chip chip-on">in {c}</span>)}
      {u.workModes.map((m) => <span key={m} className="chip chip-on">{MODES.find((x) => x[0] === m)?.[1]}</span>)}
      {u.minPay > 0 && <span className="chip chip-on">${Math.round(u.minPay / 1000)}k+</span>}
      {u.sponsorship && <span className="chip chip-on">Sponsors visas</span>}
      {u.classYear && <span className="chip chip-on">Class of {u.classYear}</span>}
      {u.exclude.map((w) => <span key={w} className="chip line-through">{w}</span>)}
      {u.words.length > 0 && <span className="chip">&quot;{u.words.join(" ")}&quot;</span>}
    </div>
  );
}

export { EMPTY_FILTERS };
