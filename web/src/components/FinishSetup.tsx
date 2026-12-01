"use client";
// For students who took the two-question start: one card that offers the rest of setup. Dismiss it and it's gone.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useProfile } from "@/lib/store";

export default function FinishSetup() {
  const [p, setP] = useProfile();
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!q.has("welcome")) return;
    q.delete("welcome");
    history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : ""));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time greeting from the setup link
    setWelcome(true);
  }, []);
  if (!p?.quick) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-accent-soft/50 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{welcome ? "Here are your jobs." : "Sharpen your matches"}</div>
        <div className="text-[14px] text-muted">Add the cities you&apos;d work in, your resume and companies you like. Takes a minute and makes fit scores much better.</div>
      </div>
      <Link href="/onboarding?step=2" className="btn btn-primary">Finish setup</Link>
      <button className="text-[14px] text-muted hover:text-ink" onClick={() => setP({ ...p, quick: undefined })}>Not now</button>
    </div>
  );
}
