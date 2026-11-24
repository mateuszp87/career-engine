"use client";
// Applying happens on the company's site, so we can't see it finish. Opening a posting doesn't save anything:
// when the student comes back we ask once. Applied adds it to Applied, Save for later adds it to Saved, Not now does nothing.
import { useCallback, useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { calForApplied, calForSaved, isApplyReminder, today, useApps, useCal, type Application } from "@/lib/store";
import type { CloseEst } from "@/lib/types";

const KEY = "ce.pending";
interface Pending { jobId: string; company: string; title: string; url: string; closes: string; domain?: string; est?: CloseEst; at: number }

export function noteApply(job: { id: string; company: string; title: string; url: string; closes?: string; domain?: string; closeEst?: CloseEst; facts?: Record<string, [string, string]> }) {
  try {
    const p: Pending = { jobId: job.id, company: job.company, title: job.title, url: job.url, closes: job.closes || job.facts?.deadline?.[0] || "", domain: job.domain, est: job.closeEst, at: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(p));
    window.dispatchEvent(new Event("ce:apply"));
  } catch { /* private window: the link still opens */ }
}
const pending = (): Pending | null => {
  try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; }
};

// Move a role to Applied, and swap its apply reminders for a follow-up
export function useMarkApplied() {
  const [, setApps] = useApps();
  const [, setCal] = useCal();
  return useCallback((jobId: string, fresh?: Application) => {
    const box: { a?: Application } = {};
    setApps((apps) => {
      if (!apps.some((a) => a.jobId === jobId) && fresh) return [...apps, (box.a = { ...fresh, stage: "Applied" as const, appliedOn: today() })];
      return apps.map((a) => (a.jobId === jobId ? (box.a = { ...a, stage: "Applied" as const, appliedOn: a.appliedOn || today() }) : a));
    });
    if (box.a) {
      const done = box.a;
      setCal((cal) => { const kept = cal.filter((c) => !isApplyReminder(c, jobId)); return [...kept, ...calForApplied(done).filter((i) => !kept.some((c) => c.id === i.id))]; });
    }
  }, [setApps, setCal]);
}

export default function ApplyPrompt() {
  const [apps, setApps] = useApps();
  const [, setCal] = useCal();
  const markApplied = useMarkApplied();
  const [ask, setAsk] = useState<Pending | null>(null);

  useEffect(() => {
    const onApply = () => { /* only remember it; nothing is saved until they answer */ };
    // Back on GradRise: ask, unless it was days ago or they only glanced for a couple of seconds
    const onBack = () => {
      if (document.visibilityState !== "visible") return;
      const p = pending();
      if (!p) return;
      const age = Date.now() - p.at;
      if (age > 3 * 86400000) { localStorage.removeItem(KEY); return; }
      if (age > 4000) setAsk(p);
    };
    window.addEventListener("ce:apply", onApply);
    window.addEventListener("focus", onBack);
    document.addEventListener("visibilitychange", onBack);
    const t = setTimeout(onBack, 800);
    return () => { window.removeEventListener("ce:apply", onApply); window.removeEventListener("focus", onBack); document.removeEventListener("visibilitychange", onBack); clearTimeout(t); };
  }, [setApps, setCal]);

  const close = () => { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } setAsk(null); };
  const asApp = (p: Pending): Application => ({ jobId: p.jobId, company: p.company, title: p.title, url: p.url, closes: p.closes, stage: "Saved", savedOn: today(), ...(p.est ? { est: p.est } : {}) });
  const saveLater = (p: Pending) => {
    const a = asApp(p);
    setApps((prev) => (prev.some((x) => x.jobId === p.jobId) ? prev : [...prev, a]));
    setCal((cal) => [...cal, ...calForSaved(a, p.est).filter((i) => !cal.some((c) => c.id === i.id))]);
  };
  const stage = ask && apps.find((a) => a.jobId === ask.jobId)?.stage;
  if (!ask || (stage && stage !== "Saved")) return null;

  return (
    <div role="dialog" aria-label="Did you apply?" className="fixed inset-x-3 bottom-[84px] z-40 mx-auto max-w-[460px] rounded-2xl border border-line bg-card p-4 shadow-[0_24px_60px_-20px_rgba(15,26,51,.55)] lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:w-[440px]">
      <div className="flex items-start gap-3.5">
        <Logo name={ask.company} domain={ask.domain} size={48} />
        <div className="min-w-0 flex-1">
          <p className="display text-[18px] font-bold leading-snug">Did you apply?</p>
          <p className="mt-0.5 text-[15px] text-muted"><span className="font-semibold text-ink">{ask.title}</span> at {ask.company}</p>
        </div>
        <button onClick={close} aria-label="Dismiss" className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink">✕</button>
      </div>
      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary flex-1" onClick={() => { markApplied(ask.jobId, asApp(ask)); close(); }}>Yes, I applied</button>
        {!stage && <button className="btn flex-1" onClick={() => { saveLater(ask); close(); }}>Save for later</button>}
        <button className="btn flex-1" onClick={close}>Not now</button>
      </div>
      <p className="mt-2.5 text-[13.5px] text-muted">Applied adds it to your tracker with a follow-up. Save for later puts it in Saved. Not now leaves it out.</p>
    </div>
  );
}
