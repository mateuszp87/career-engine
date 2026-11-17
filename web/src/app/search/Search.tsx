"use client";
import PageHeader from "@/components/PageHeader";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import LocationPicker from "@/components/LocationPicker";
import COUNTRY_WORDS from "@/lib/countries.json";
import SplitList from "@/components/SplitList";
import { useSearch } from "@/components/useSearch";
import { CITIES, LEVEL_NAMES } from "@/lib/score";
import { today, useProfile, useSearches, type SavedSearch } from "@/lib/store";
import { track } from "@/lib/track";
import type { PathInfo } from "@/lib/lines";
import { EMPTY_FILTERS, REACH, type Filters, type Level, type Profile, type Reach } from "@/lib/types";

type P = { id: string; name: string; family: string };
const SIZES = ["Startup", "Growth", "Mid", "Large"];
const EXAMPLES = ["mechanical engineering internship", "bizops new grad sf", "nursing new grad", "ux design new grad", "software engineer in london", "finance roles in texas", "biology research assistant", "marketing internship near chicago"];
const MODES = [["remote", "Remote"], ["hybrid", "Hybrid"], ["onsite", "In office"]] as const;
const PAY = [0, 50000, 70000, 90000, 120000];
const COUNTRIES = ["United States", ...Object.keys(COUNTRY_WORDS).sort()];
type Facets = Record<"reach" | "level" | "mode" | "size" | "industry" | "state" | "country" | "company" | "paths", Record<string, number>> & { pay: number; sponsorNo: number };

// Only what differs from the defaults goes in the link
function packFilters(f: Filters) {
  const d: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) if (JSON.stringify(v) !== JSON.stringify(EMPTY_FILTERS[k as keyof Filters])) d[k] = v;
  return Object.keys(d).length ? JSON.stringify(d) : "";
}
function unpackFilters(s: string | null): Partial<Filters> {
  try { return s ? JSON.parse(s) : {}; } catch { return {}; }
}
const n = (x?: number) => (x ? <span className="ml-auto pl-2 text-xs tabular-nums text-faint">{x.toLocaleString()}</span> : null);

function SavedChip({ s, profile, onOpen, onDelete }: { s: SavedSearch; profile: Profile | null; onOpen: () => void; onDelete: () => void }) {
  const { res } = useSearch({ profile, q: s.q, filters: s.filters, sort: "fit", page: 0, mode: "search", since: s.lastOpened });
  const fresh = res?.fresh ?? 0;
  return (
    <span className="chip !gap-1.5 !py-1">
      <button onClick={onOpen} className="font-semibold">{s.name}</button>
      {fresh > 0 && <span className="rounded-full bg-accent px-1.5 text-[12px] text-white" title="New since you last opened it">{fresh} new</span>}
      <button onClick={onDelete} aria-label={`Delete saved search ${s.name}`} className="text-faint hover:text-ink">✕</button>
    </span>
  );
}

export default function Search({ paths, info, industries, companyNames }: { paths: P[]; info: PathInfo; industries: string[]; companyNames: string[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [saved, setSaved] = useSearches();
  const name = useMemo(() => Object.fromEntries(paths.map((p) => [p.id, p.name])), [paths]);
  const [profile, , ready] = useProfile();
  const [input, setInput] = useState(sp.get("q") ?? "");
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [f, setF] = useState<Filters>({ ...EMPTY_FILTERS, ...unpackFilters(sp.get("f")), ...(sp.get("path") ? { paths: [sp.get("path")!] } : {}) });
  const [sort, setSort] = useState<"fit" | "newest" | "closing">((sp.get("sort") as "fit") ?? "fit");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [pathQ, setPathQ] = useState("");
  const [coQ, setCoQ] = useState("");
  const [word, setWord] = useState("");
  const { res, loading, error } = useSearch({ profile, q, filters: f, sort, page, mode: "search", company: sp.get("company") ?? undefined, facets: true }, ready);
  const fc = res?.facets as Facets | null | undefined;

  // Keep the address bar in step, so any search can be bookmarked or sent to a friend
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const packed = packFilters(f);
    if (packed) p.set("f", packed);
    if (sort !== "fit") p.set("sort", sort);
    if (sp.get("company")) p.set("company", sp.get("company")!);
    const next = p.toString();
    if (next !== sp.toString()) router.replace(next ? `/search?${next}` : "/search", { scroll: false });
  }, [q, f, sort, router, sp]);

  const saveSearch = () => {
    const label = q.trim() || [f.near?.label, ...f.states, ...f.paths.map((x) => name[x])].filter(Boolean).slice(0, 2).join(", ") || "My search";
    setSaved([{ id: crypto.randomUUID(), name: label.slice(0, 40), q, filters: f, sort, lastOpened: today() }, ...saved].slice(0, 12));
  };
  const openSaved = (s: SavedSearch) => {
    setInput(s.q); setQ(s.q); setF({ ...EMPTY_FILTERS, ...s.filters }); setSort(s.sort as "fit"); setPage(0);
    setSaved(saved.map((x) => (x.id === s.id ? { ...x, lastOpened: today() } : x)));
  };
  const isSaved = saved.some((s) => s.q === q && JSON.stringify(s.filters) === JSON.stringify(f));

  const set = (patch: Partial<Filters>) => { setF({ ...f, ...patch }); setPage(0); };
  const flip = <K extends keyof Filters>(k: K, v: string) => {
    const a = f[k] as unknown as string[];
    set({ [k]: a.includes(v) ? a.filter((x) => x !== v) : [...a, v] } as Partial<Filters>);
  };
  const activeCount = f.levels.length + f.paths.length + f.cities.length + f.industries.length + f.sizes.length + (f.postedWithin ? 1 : 0) + (f.closingSoon ? 1 : 0) + (f.hideNoSponsor ? 1 : 0)
    + (f.near ? 1 : 0) + f.states.length + f.countries.length + f.workModes.length + (f.minPay ? 1 : 0) + f.exclude.length + f.companies.length + f.excludeCompanies.length;
  const go = (text: string) => { setInput(text); setQ(text); setPage(0); if (text.trim()) track("search", undefined, { q: text.trim().slice(0, 80) }); };
  const u = res?.understood;
  const coHits = coQ.length >= 2 ? companyNames.filter((c) => c.toLowerCase().includes(coQ.toLowerCase()) && !f.companies.includes(c) && !f.excludeCompanies.includes(c)).slice(0, 6) : [];
  const pathHits = pathQ.length >= 2 ? paths.filter((p) => p.name.toLowerCase().includes(pathQ.toLowerCase()) && !f.paths.includes(p.id)).slice(0, 8) : [];

  const filters = (
    <div className="space-y-5 text-sm">
      <div className="space-y-2"><div className="label">Experience level</div>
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
      <button className="text-accent" onClick={() => { setF(EMPTY_FILTERS); setPage(0); }}>Reset filters</button>
    </div>
  );

  const pill = (onState: boolean) => `chip shrink-0 !px-3 !py-1 !text-[14px] ${onState ? "chip-on" : ""}`;
  const facetRows = fc && res && res.total > 8 ? (
    <div className="space-y-2 border-b border-line pb-4 text-sm">
      <div className="label">Common in these results</div>
      {([["company", "Companies", "companies"], ["state", "States", "states"], ["country", "Countries", "countries"], ["industry", "Industries", "industries"]] as const).map(([k, label, fk]) => {
        const list = Object.entries(fc[k]).filter(([v]) => !(f[fk] as string[]).includes(v)).slice(0, 8);
        if (list.length < 2) return null;
        return (
          <div key={k} className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5">
            <span className="w-20 shrink-0 text-xs text-muted">{label}</span>
            {list.map(([v, c]) => <button key={v} className="chip !py-0.5 !text-[13.5px]" onClick={() => flip(fk, v)}>{v} <span className="text-faint">{c}</span></button>)}
          </div>
        );
      })}
    </div>
  ) : null;

  return (
    <div className="space-y-3">
      <div><PageHeader title="Search" sub="Every internship, new grad and early-career role we track. Search by title, company, or location.">
        <form onSubmit={(e) => { e.preventDefault(); go(input); }} className="flex max-w-3xl gap-2 text-ink">
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2" /></svg>
            <input className="input !py-3 !pl-11 !text-[16px]" aria-label="Search roles" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Job title, company, city, or just describe it" />
          </div>
          <button className="btn btn-primary !px-7 !text-[16px]">Search</button>
        </form>
      </PageHeader></div>
      <div className="panel p-3 sm:p-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button className={`${pill(open)} font-semibold`} onClick={() => setOpen(!open)} aria-expanded={open}>All filters{activeCount > 0 && <span className="tabular rounded-full bg-accent px-1.5 text-[12px] text-white">{activeCount}</span>}</button>
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          {(Object.keys(LEVEL_NAMES) as Level[]).map((l) => <button key={l} className={pill(f.levels.includes(l))} onClick={() => flip("levels", l)}>{LEVEL_NAMES[l]}</button>)}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          {["SF Bay Area", "New York", "Seattle"].filter((c) => CITIES[c]).map((c) => <button key={c} className={pill(f.cities.includes(c))} onClick={() => flip("cities", c)}>{c}</button>)}
          <button className={pill(f.workModes.includes("remote"))} onClick={() => flip("workModes", "remote")}>Remote</button>
          <button className={pill(!!f.near || f.states.length > 0)} onClick={() => setOpen(true)}>{f.near ? f.near.label : f.states.length ? f.states.join(", ") : "Other city"}</button>
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          <button className={pill(f.postedWithin === 7)} onClick={() => set({ postedWithin: f.postedWithin === 7 ? 0 : 7 })}>Past week</button>
          <button className={pill(f.hideNoSponsor)} onClick={() => set({ hideNoSponsor: !f.hideNoSponsor })}>Sponsors visas</button>
        </div>
        {open && <div className="mt-4 space-y-4 border-t border-line pt-4">{facetRows}<div className="[&>div]:grid [&>div]:gap-x-8 [&>div]:gap-y-5 sm:[&>div]:grid-cols-2 xl:[&>div]:grid-cols-3">{filters}</div></div>}
      </div>
      {!q && (
        <p className="text-[14px] text-muted">Try{" "}
          {EXAMPLES.slice(0, 5).map((e, i) => <span key={e}>{i > 0 && ", "}<button className="text-accent hover:underline" onClick={() => go(e)}>{e}</button></span>)}.
          {" "}Quotes match a phrase, <code>title:analyst</code> matches titles only, <code>-sdr</code> leaves a word out.
        </p>
      )}
      {saved.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted">Saved</span>
          {saved.map((s) => <SavedChip key={s.id} s={s} profile={profile} onOpen={() => openSaved(s)} onDelete={() => setSaved(saved.filter((x) => x.id !== s.id))} />)}
        </div>
      )}
      {u && (u.paths.length + u.cities.length + u.levels.length + u.industries.length + u.companies.length + u.states.length + u.countries.length + u.workModes.length + u.exclude.length + (u.near ? 1 : 0) + (u.minPay ? 1 : 0) + (u.sponsorship ? 1 : 0) + (u.classYear ? 1 : 0) > 0) && (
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
      )}
      <div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">{loading ? "Searching…" : res ? <><b className="tabular font-semibold text-ink">{res.total.toLocaleString()}</b> roles</> : ""}</span>
            <div className="flex items-center gap-2">
              <button className="btn !py-1 text-sm" onClick={saveSearch} disabled={isSaved}>{isSaved ? "Search saved" : "Save this search"}</button>
              <label className="flex items-center gap-1.5 text-sm text-muted">Sort
                <select className="input !w-auto !py-1" value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); setPage(0); }}>
                  <option value="fit">Best fit</option><option value="newest">Newest</option><option value="closing">Closing soonest</option>
                </select>
              </label>
            </div>
          </div>
          {error && <div className="card p-4 text-bad">{error}</div>}
          {res && res.rows.length > 0 && <SplitList key={`${q}|${page}|${sort}`} rows={res.rows} info={info} />}
          {res && res.total === 0 && <div className="card p-6 text-center text-muted">No roles match.{(f.minPay > 0 || u?.minPay) ? " Pay filters only keep roles that post pay, so try without it." : f.near ? " Try a bigger radius." : " Loosen a filter or try a broader word."}</div>}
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
