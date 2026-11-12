"use client";
import { useState } from "react";

// Company logo from its website icon. Falls back to a lettered tile when there's no domain or no real icon.
const TINTS = ["#2f5bea", "#0f9d8a", "#7b4fd6", "#e8762c", "#d6458b", "#2e9e5b", "#0e8fb3", "#5b5bd6", "#c2413b", "#a07a12"];
function tint(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}
const initials = (name: string) =>
  name.replace(/\(.*?\)/g, "").split(/[\s&.-]+/).filter((w) => w && !/^(the|of|and|inc|llc|us|u)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export default function Logo({ name, domain, size = 44 }: { name: string; domain?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.24) };
  if (!domain || failed)
    return (
      <span className="grid shrink-0 place-items-center font-bold text-white" style={{ ...box, background: tint(name), fontSize: size * 0.36, fontFamily: "var(--font-display)" }} aria-hidden>
        {initials(name)}
      </span>
    );
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden border border-line bg-white" style={box} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
        style={{ width: size * 0.72, height: size * 0.72, objectFit: "contain" }}
        onLoad={(e) => { if ((e.currentTarget.naturalWidth || 0) < 32) setFailed(true); }} onError={() => setFailed(true)} />
    </span>
  );
}
