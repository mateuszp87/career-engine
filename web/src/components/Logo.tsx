"use client";
import { useEffect, useRef, useState } from "react";

// Company logo from its website icon. Falls back to a lettered tile when there's no domain or no real icon.
const initials = (name: string) =>
  name.replace(/\(.*?\)/g, "").split(/[\s&.-]+/).filter((w) => w && !/^(the|of|and|inc|llc|us|u)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

// No real logo: a monogram in one of eight colors, always the same color for the same company
const HUES = ["#2450e0", "#b45309", "#14784e", "#7c3aed", "#be123c", "#0e7490", "#8a6100", "#475569"];
const hue = (name: string) => HUES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

export default function Logo({ name, domain, size = 44 }: { name: string; domain?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // An icon that failed before the page woke up never fires onError: check it once on mount
  useEffect(() => { const i = img.current; if (i && i.complete && (i.naturalWidth || 0) < 32) setFailed(true); }, []);
  const box = { width: size, height: size, borderRadius: size >= 56 ? 10 : 8 };
  if (!domain || failed)
    return (
      <span className="grid shrink-0 place-items-center font-bold" aria-hidden
        style={{ ...box, fontSize: size * 0.36, letterSpacing: "-0.02em", background: `color-mix(in srgb, ${hue(name)} 14%, var(--card))`, color: `color-mix(in srgb, ${hue(name)} 78%, var(--ink))` }}>
        {initials(name)}
      </span>
    );
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden border border-line bg-white" style={box} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
        style={{ width: size * 0.72, height: size * 0.72, objectFit: "contain" }}
        onLoad={(e) => { if ((e.currentTarget.naturalWidth || 0) < 32) setFailed(true); }} onError={() => setFailed(true)} />
    </span>
  );
}
