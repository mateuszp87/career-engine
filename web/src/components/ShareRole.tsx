"use client";
// Send a role to a friend: the phone's share sheet where there is one, otherwise copy the link.
import { useState } from "react";
import { track } from "@/lib/track";

export default function ShareRole({ id, title, company, icon = false }: { id: string; title: string; company: string; icon?: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = `https://gradrise.app/jobs/${encodeURIComponent(id)}`;
  const share = async () => {
    const text = `${title} at ${company}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: text, text: `${text}, found on GradRise`, url });
        track("share", id, { how: "sheet" });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      track("share", id, { how: "copy" });
    } catch { /* closed the share sheet */ }
  };
  return (
    <button className={icon ? "btn !px-3.5" : "btn !py-3"} onClick={share} aria-live="polite" aria-label={icon ? "Send to a friend" : undefined}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" /></svg>
      {icon ? (copied ? "Copied" : null) : copied ? "Link copied" : "Send to a friend"}
    </button>
  );
}
