"use client";
// On a phone, the second day someone comes back, offer once to put GradRise on their home screen.
// An icon next to their other apps is what brings people back without remembering to, and on iPhone
// it's also the only way notifications work. Never on the first visit, never twice, never once installed.
import { useEffect, useState } from "react";
import { useInstall } from "./InstallApp";
import { track } from "@/lib/track";

const KEY = "ce.installask";

export default function InstallNudge() {
  const { prompt, installed, ios } = useInstall();
  const [show, setShow] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (installed || !(prompt || ios)) return;
    try {
      if (localStorage.getItem(KEY) || !window.matchMedia("(pointer: coarse)").matches) return;
      // Days this device has opened GradRise, kept here so the second day can be spotted
      const today = new Date().toISOString().slice(0, 10);
      const seen: string[] = JSON.parse(localStorage.getItem("ce.days") || "[]");
      if (!seen.includes(today)) { seen.push(today); localStorage.setItem("ce.days", JSON.stringify(seen.slice(-10))); }
      if (seen.length < 2) return;
      localStorage.setItem(KEY, "1");
      // Wait if another card (Did you apply? / sign in) is up, so two never stack
      const t = setTimeout(() => { if (document.querySelector('[role="dialog"]')) { localStorage.removeItem(KEY); return; } setShow(true); track("install_ask"); }, 2500);
      return () => clearTimeout(t);
    } catch { /* private window */ }
  }, [installed, prompt, ios]);

  if (!show || installed) return null;
  const add = async () => {
    track("install_ask_yes");
    if (prompt) { await prompt.prompt(); setShow(false); } else setSteps(true);
  };
  return (
    <div role="dialog" aria-label="Add GradRise to your home screen" className="fixed inset-x-3 bottom-[84px] z-40 mx-auto max-w-[460px] rounded-2xl border border-line bg-card p-4 shadow-[0_24px_60px_-20px_rgba(15,26,51,.55)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="display text-[18px] font-bold leading-snug">Put GradRise on your home screen?</p>
          <p className="mt-1 text-[15px] text-muted">Opens like an app, no App Store needed. {ios ? "It's also how iPhone lets us tell you about new roles." : "One tap and it's next to your other apps."}</p>
        </div>
        <button onClick={() => setShow(false)} aria-label="Dismiss" className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink">✕</button>
      </div>
      {steps ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-[15px]">
          <li>Tap the Share button <span aria-hidden>(the square with an arrow)</span> at the bottom of Safari</li>
          <li>Scroll down and tap <b>Add to Home Screen</b></li>
          <li>Tap <b>Add</b></li>
        </ol>
      ) : (
        <div className="mt-4 flex gap-2">
          <button className="btn btn-primary flex-1" onClick={add}>{prompt ? "Add it" : "Show me how"}</button>
          <button className="btn flex-1" onClick={() => setShow(false)}>Not now</button>
        </div>
      )}
    </div>
  );
}
