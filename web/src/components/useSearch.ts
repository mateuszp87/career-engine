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

export function useSearch(body: Record<string, unknown> & { profile?: Profile | null }, ready = true) {
  const [state, setState] = useState<{ key: string; res: SearchResult | null; error: string }>({ key: "", res: null, error: "" });
  const key = JSON.stringify(body);
  useEffect(() => {
    if (!ready) return;
    const ctl = new AbortController();
    fetch("/api/search", { method: "POST", body: key, headers: { "content-type": "application/json" }, signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Search failed (${r.status})`))))
      .then((d) => setState({ key, res: d, error: "" }))
      .catch((e) => e.name !== "AbortError" && setState((s) => ({ ...s, key, error: e.message })));
    return () => ctl.abort();
  }, [key, ready]);
  return { res: state.res, loading: ready && state.key !== key, error: state.error };
}
