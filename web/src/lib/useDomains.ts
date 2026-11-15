"use client";
import { useEffect, useState } from "react";

// Company name -> website, for logos on roles we only know by name (saved and applied lists)
let cache: Record<string, string> | null = null;
export function useDomains() {
  const [d, setD] = useState<Record<string, string>>(cache ?? {});
  useEffect(() => {
    if (cache) return;
    fetch("/api/domains").then((r) => (r.ok ? r.json() : {})).then((x) => { cache = x; setD(x); }).catch(() => {});
  }, []);
  return d;
}
