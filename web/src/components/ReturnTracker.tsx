"use client";
// Remembers the page (and scroll spot) a role was opened from, wherever the link was: a list, the home page, a
// company page, the calendar. The role page's back link and the Jobs list read it.
import { useEffect } from "react";
import { rememberSpot } from "./useSearch";

export default function ReturnTracker() {
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      const href = a?.getAttribute("href") ?? "";
      if (/^\/jobs\/[^/?#]+/.test(href) && !location.pathname.startsWith("/jobs/")) rememberSpot();
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, []);
  return null;
}
