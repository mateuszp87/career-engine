"use client";
// If the browser can't reach GradRise, it falls back to a saved copy of the page, which looks like a broken old site.
// Say so plainly instead of leaving the student guessing.
import { useEffect, useState } from "react";

export default function ConnectionCheck() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () => fetch(`/manifest.webmanifest?t=${Date.now()}`, { cache: "no-store" }).then((r) => live && setDown(!r.ok)).catch(() => live && setDown(true));
    const t = setTimeout(check, 1500);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => { live = false; clearTimeout(t); window.removeEventListener("online", check); window.removeEventListener("offline", check); };
  }, []);
  if (!down) return null;
  return (
    <div role="alert" className="fixed inset-x-0 top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warn px-4 py-2.5 text-center text-[15px] font-semibold text-white">
      Can&apos;t reach GradRise right now. You&apos;re seeing a saved copy, so roles and buttons may not work.
      <button className="rounded-lg bg-white/20 px-3 py-1 hover:bg-white/30" onClick={() => location.reload()}>Try again</button>
    </div>
  );
}
