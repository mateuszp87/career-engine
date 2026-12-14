"use client";
import { useEffect, useState } from "react";
import type { Filters, Profile, Scored } from "@/lib/types";
import type { ParsedQuery } from "@/lib/score";

export interface SearchResult {
  total: number;
  rows: Scored[];
  groups: { name: string; count: number; rows: Scored[] }[] | null;
  understood: ParsedQuery | null;
  filters: Filters;
  fresh?: number;
  facets?: unknown;
  heads?: import("@/lib/openings").Heads[];
}

// Answers kept for this visit (10 minutes), so going back to a list shows it right away, at the same length,
// and the page can scroll to where you were. Lives in memory only: a fresh page load starts clean.
const CACHE = new Map<string, { at: number; res: SearchResult }>();
const FRESH_MS = 10 * 60 * 1000;
const cached = (key: string) => { const c = CACHE.get(key); return c && Date.now() - c.at < FRESH_MS ? c.res : null; };

export function useSearch(body: Record<string, unknown> & { profile?: Profile | null }, ready = true) {
  const key = JSON.stringify(body);
  const [state, setState] = useState<{ key: string; res: SearchResult | null; error: string }>(() => {
    const hit = typeof window !== "undefined" ? cached(key) : null;
    return { key: hit ? key : "", res: hit, error: "" };
  });
  useEffect(() => {
    if (!ready) return;
    const hit = cached(key);
    if (hit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- answer from this visit's cache, no request
      setState({ key, res: hit, error: "" });
      return;
    }
    const ctl = new AbortController();
    fetch("/api/search", { method: "POST", body: key, headers: { "content-type": "application/json" }, signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 429 ? "Too many searches at once. Wait a minute and try again." : `Search failed (${r.status})`))))
      .then((d: SearchResult) => {
        CACHE.set(key, { at: Date.now(), res: d });
        if (CACHE.size > 40) CACHE.delete(CACHE.keys().next().value!);
        setState({ key, res: d, error: "" });
      })
      .catch((e) => e.name !== "AbortError" && setState((s) => ({ ...s, key, error: e.message })));
    return () => ctl.abort();
  }, [key, ready]);
  return { res: state.res, loading: ready && state.key !== key, error: state.error };
}

// ---------- coming back to a list ----------
// Opening a role from a list remembers the list's address and scroll spot. Coming back to that same address
// (the back button, or "Back to results" on the role page) scrolls there once the list has drawn.
const RETURN = "ce.return";
export interface ReturnSpot { url: string; y: number; at: number; label?: string }
export const here = () => location.pathname + location.search;
export function rememberSpot(label?: string) {
  try { sessionStorage.setItem(RETURN, JSON.stringify({ url: here(), y: window.scrollY, at: Date.now(), label } satisfies ReturnSpot)); } catch { /* private mode */ }
}
export function readSpot(): ReturnSpot | null {
  try { const r = JSON.parse(sessionStorage.getItem(RETURN) ?? "null") as ReturnSpot | null; return r && Date.now() - r.at < 2 * 3600 * 1000 ? r : null; } catch { return null; }
}
/** Call once the list is on screen: if we left from this exact address, go back to the same spot. */
export function useRestoreSpot(drawn: boolean) {
  useEffect(() => {
    if (!drawn) return;
    const r = readSpot();
    if (!r || r.url !== here()) return;
    // two frames: let the cards lay out first
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: r.y, behavior: "instant" as ScrollBehavior })));
    try { sessionStorage.removeItem(RETURN); } catch { /* private mode */ }
  }, [drawn]);
}
