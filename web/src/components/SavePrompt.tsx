"use client";
// After a signed-out student saves their first role, ask once to sign in, so the role doesn't live only in this
// browser. Shown one time per device, never again after Sign in or Not now.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useUser } from "@/lib/auth";
import { readRaw, type Application } from "@/lib/store";
import { track } from "@/lib/track";

const KEY = "ce.signask";
const count = () => ((readRaw("ce.apps") as Application[] | null) ?? []).length;
const asked = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };

export default function SavePrompt() {
  const { user, ready, enabled } = useUser();
  const [show, setShow] = useState(false);
  const before = useRef(0);

  useEffect(() => {
    if (!ready || !enabled || user || asked()) return;
    before.current = count();
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "ce.apps") return;
      const now = count();
      if (before.current === 0 && now > 0 && !asked()) {
        try { localStorage.setItem(KEY, "1"); } catch { /* private window */ }
        // Let the Did-you-apply card close first
        setTimeout(() => setShow(true), 400);
        track("signin_ask");
      }
      before.current = now;
    };
    window.addEventListener("store:changed", on);
    return () => window.removeEventListener("store:changed", on);
  }, [user, ready, enabled]);

  if (!show || user) return null;
  return (
    <div role="dialog" aria-label="Keep your saved roles" className="fixed inset-x-3 bottom-[84px] z-40 mx-auto max-w-[460px] rounded-2xl border border-line bg-card p-4 shadow-[0_24px_60px_-20px_rgba(15,26,51,.55)] lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:w-[440px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="display text-[18px] font-bold leading-snug">Saved. Want it on your phone too?</p>
          <p className="mt-1 text-[15px] text-muted">Right now your saved roles only live in this browser. Sign in to keep them on every device and get a morning email when new roles match you.</p>
        </div>
        <button onClick={() => setShow(false)} aria-label="Dismiss" className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink">✕</button>
      </div>
      <div className="mt-4 flex gap-2">
        <Link href="/account" className="btn btn-primary flex-1" onClick={() => { track("signin_ask_yes"); setShow(false); }}>Sign in</Link>
        <button className="btn flex-1" onClick={() => setShow(false)}>Not now</button>
      </div>
      <p className="mt-2.5 text-[13.5px] text-muted">Google, Microsoft or school email. Takes about ten seconds.</p>
    </div>
  );
}
