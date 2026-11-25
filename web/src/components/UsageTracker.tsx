"use client";
// Records the pilot's key actions in one place instead of in every button:
// pages and jobs opened, one "visit" a day, roles saved or removed, stage changes (Applied, Interview, Offer...),
// and Apply clicks. Changes that arrive from another device (sync) aren't counted twice.
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { readRaw, type Application } from "@/lib/store";
import { track } from "@/lib/track";

const appsNow = () => new Map(((readRaw("ce.apps") as Application[] | null) ?? []).map((a) => [a.jobId, a]));

export default function UsageTracker() {
  const path = usePathname();
  const prev = useRef<Map<string, Application> | null>(null);

  useEffect(() => {
    if (!path) return;
    const job = path.match(/^\/jobs\/([^/]+)/)?.[1];
    if (job) track("job_open", decodeURIComponent(job));
    else track("page", undefined, { path });
  }, [path]);

  useEffect(() => {
    try {
      const day = new Date().toISOString().slice(0, 10);
      // Which link brought them: gradrise.app/?ref=ocg, kept from their first landing so each group can be compared
      const ref = new URLSearchParams(location.search).get("ref")?.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
      if (ref && !localStorage.getItem("ce.ref")) localStorage.setItem("ce.ref", ref);
      const from = localStorage.getItem("ce.ref") || "";
      if (localStorage.getItem("ce.visit") !== day) { localStorage.setItem("ce.visit", day); track("visit", undefined, from ? { ref: from } : undefined); }
    } catch { /* private window */ }
    if (window.matchMedia?.("(display-mode: standalone)").matches) {
      try { if (!localStorage.getItem("ce.installed")) { localStorage.setItem("ce.installed", "1"); track("install"); } } catch { /* ignore */ }
    }

    prev.current = appsNow();
    // Only changes made on this device fire store:changed (cloud writes don't), so these are real actions
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "ce.apps") return;
      const before = prev.current ?? new Map(), after = appsNow();
      for (const [id, a] of after) {
        const b = before.get(id);
        if (!b) track("save", id, { company: a.company });
        else if (b.stage !== a.stage) track(a.stage === "Applied" ? "applied" : "stage", id, { stage: a.stage, from: b.stage });
      }
      for (const id of before.keys()) if (!after.has(id)) track("unsave", id);
      prev.current = after;
    };
    // Cloud writes still need to move the baseline
    // (store:ce.apps fires just before store:changed, so wait a tick to let a local change be compared first)
    const onCloud = () => { setTimeout(() => { prev.current = appsNow(); }, 0); };
    const onApply = () => {
      try { const p = JSON.parse(localStorage.getItem("ce.pending") || "null"); if (p?.jobId) track("apply_click", p.jobId, { company: p.company }); } catch { /* ignore */ }
    };
    window.addEventListener("store:changed", onChange);
    window.addEventListener("store:ce.apps", onCloud);
    window.addEventListener("ce:apply", onApply);
    return () => {
      window.removeEventListener("store:changed", onChange);
      window.removeEventListener("store:ce.apps", onCloud);
      window.removeEventListener("ce:apply", onApply);
    };
  }, []);
  return null;
}
