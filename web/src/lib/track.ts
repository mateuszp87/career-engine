"use client";
// What students do in GradRise, so the pilot shows what works: opened a job, clicked Apply, said they applied,
// saved a role, graded a resume, came back. Goes to our own Supabase table (usage_events), never to ad companies.
// Signed-in students are counted by account; everyone else by a random id kept on this device.
import { supabase } from "./supabase";

export type EventKind = "visit" | "page" | "job_open" | "apply_click" | "applied" | "save" | "unsave" | "stage" | "search" | "resume_graded" | "install" | "report" | "signin_ask" | "signin_ask_yes" | "share" | "install_ask" | "install_ask_yes" | "feedback" | "similar_open" | "hide" | "timing_check";

interface Ev { kind: EventKind; job_key?: string; meta?: Record<string, string | number | boolean>; anon_id: string; at: string }
const queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function anonId() {
  try {
    let id = localStorage.getItem("ce.anon");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("ce.anon", id); }
    return id;
  } catch { return "private"; }
}

async function flush() {
  timer = undefined;
  const sb = supabase();
  if (!sb || !queue.length) return;
  const batch = queue.splice(0, queue.length);
  const { data } = await sb.auth.getSession();
  const uid = data.session?.user.id ?? null;
  await sb.from("usage_events").insert(batch.map((e) => ({ ...e, user_id: uid })));
}

// Our own site checks, test runs and search crawlers aren't students, so they'd skew the pilot numbers
const robot = () => typeof navigator !== "undefined" && (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent));

export function track(kind: EventKind, job_key?: string, meta?: Ev["meta"]) {
  if (typeof window === "undefined" || robot()) return;
  queue.push({ kind, job_key, meta, anon_id: anonId(), at: new Date().toISOString() });
  clearTimeout(timer);
  timer = setTimeout(() => { flush().catch(() => {}); }, queue.length >= 20 ? 0 : 4000);
}

// Send what's waiting when the tab is hidden or closed
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { flush().catch(() => {}); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush().catch(() => {}); });
}
