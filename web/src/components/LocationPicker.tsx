"use client";
// Any US city or state, with a radius. City list loads the first time you focus the box.
import { useMemo, useRef, useState } from "react";
import { STATE_NAMES, type City } from "@/lib/score";
import type { Filters } from "@/lib/types";

let cache: City[] | null = null;
let loading: Promise<City[]> | null = null;
function loadCities() {
  if (cache) return Promise.resolve(cache);
  loading ??= fetch("/us-cities.json").then((r) => r.json()).then((d: City[]) => (cache = d));
  return loading;
}
const CODE_TO_NAME = Object.fromEntries(Object.entries(STATE_NAMES).map(([n, c]) => [c, n.replace(/\b\w/g, (m) => m.toUpperCase())]));
const RADII = [10, 25, 50, 100];

type Hit = { kind: "city"; c: City } | { kind: "state"; code: string; name: string };

export default function LocationPicker({ f, set }: { f: Filters; set: (p: Partial<Filters>) => void }) {
  const [text, setText] = useState("");
  const [cities, setCities] = useState<City[] | null>(cache);
  const [focus, setFocus] = useState(false);
  const [idx, setIdx] = useState(0);
  const box = useRef<HTMLInputElement>(null);

  const hits = useMemo<Hit[]>(() => {
    const t = text.trim().toLowerCase();
    if (t.length < 2) return [];
    const [cityPart, stPart] = t.split(/\s*,\s*/);
    const states: Hit[] = Object.entries(STATE_NAMES)
      .filter(([n, c]) => !stPart && (n.startsWith(t) || c.toLowerCase() === t) && !f.states.includes(c))
      .slice(0, 2).map(([n, c]) => ({ kind: "state", code: c, name: n.replace(/\b\w/g, (m) => m.toUpperCase()) }));
    const list = (cities ?? []).filter((c) => {
      const name = c[0].toLowerCase();
      if (!name.startsWith(cityPart)) return false;
      if (stPart) return c[1].toLowerCase().startsWith(stPart) || (CODE_TO_NAME[c[1]] ?? "").toLowerCase().startsWith(stPart);
      return true;
    }).slice(0, 7).map((c): Hit => ({ kind: "city", c }));
    return [...states, ...list];
  }, [text, cities, f.states]);

  const pick = (h: Hit) => {
    if (h.kind === "state") set({ states: [...f.states, h.code] });
    else set({ near: { label: `${h.c[0]}, ${h.c[1]}`, lat: h.c[2], lng: h.c[3], miles: f.near?.miles ?? 25 } });
    setText(""); setIdx(0); box.current?.blur();
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <input
          ref={box}
          className="input"
          placeholder="Any US city or state: Boise, Tulsa, Ohio…"
          value={text}
          onFocus={() => { setFocus(true); if (!cities) loadCities().then(setCities); }}
          onBlur={() => setTimeout(() => setFocus(false), 120)}
          onChange={(e) => { setText(e.target.value); setIdx(0); }}
          onKeyDown={(e) => {
            if (!hits.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setIdx((idx + 1) % hits.length); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIdx((idx - 1 + hits.length) % hits.length); }
            if (e.key === "Enter") { e.preventDefault(); pick(hits[idx]); }
          }}
          aria-label="Location"
          role="combobox"
          aria-controls="loc-list"
          aria-expanded={focus && hits.length > 0}
        />
        {focus && hits.length > 0 && (
          <ul className="panel absolute z-30 mt-1 w-full overflow-hidden p-1 text-sm shadow-lg" role="listbox" id="loc-list">
            {hits.map((h, i) => (
              <li key={h.kind === "state" ? h.code : `${h.c[0]}|${h.c[1]}`}>
                <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(h); }}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left ${i === idx ? "bg-accent-soft" : ""}`}>
                  <span>{h.kind === "state" ? <>All of <b>{h.name}</b></> : <><b>{h.c[0]}</b>, {h.c[1]}</>}</span>
                  {h.kind === "city" && h.c[4] > 0 && <span className="text-xs text-muted">{h.c[4]} open</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {focus && text.length >= 2 && !cities && <p className="mt-1 text-xs text-muted">Loading cities…</p>}
      </div>

      {f.near && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-on">{f.near.label}<button className="ml-1" aria-label={`Remove ${f.near.label}`} onClick={() => set({ near: null })}>✕</button></span>
          <span className="text-muted">within</span>
          <select className="input !w-auto !py-1" value={f.near.miles} onChange={(e) => set({ near: { ...f.near!, miles: Number(e.target.value) } })}>
            {RADII.map((r) => <option key={r} value={r}>{r} miles</option>)}
          </select>
        </div>
      )}
      {f.states.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {f.states.map((s) => <button key={s} className="chip chip-on" onClick={() => set({ states: f.states.filter((x) => x !== s) })}>{CODE_TO_NAME[s] ?? s} ✕</button>)}
        </div>
      )}
      {(f.near || f.states.length > 0) && (
        <label className="flex gap-2"><input type="checkbox" checked={f.includeRemote} onChange={(e) => set({ includeRemote: e.target.checked })} />Also show remote roles</label>
      )}
    </div>
  );
}
