"use client";
import { useEffect } from "react";
import { report } from "@/lib/report";

export default function ErrorReporter() {
  useEffect(() => {
    // After we ship an update, a page left open can ask for a file that no longer exists. Reload once to get the new version.
    const stale = (m: string) => {
      if (!/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m)) return false;
      try { if (sessionStorage.getItem("ce.reloaded")) return false; sessionStorage.setItem("ce.reloaded", "1"); } catch { return false; }
      location.reload();
      return true;
    };
    const onErr = (e: ErrorEvent) => { if (!stale(e.message)) report(e.message, e.error?.stack ?? ""); };
    const onRej = (e: PromiseRejectionEvent) => { const m = String(e.reason?.message ?? e.reason); if (!stale(m)) report(m, e.reason?.stack ?? ""); };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}
