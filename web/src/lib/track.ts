"use client";
// What students do in GradRise, so the pilot shows what works: opened a job, clicked Apply, said they applied,
// saved a role, graded a resume, came back. Goes to our own Supabase table (usage_events), never to ad companies.
// Signed-in students are counted by account; everyone else by a random id kept on this device.
import { supabase } from "./supabase";

export type EventKind = "visit" | "page" | "job_open" | "apply_click" | "applied" | "save" | "unsave" | "stage" | "search" | "resume_graded" | "install" | "report" | "signin_ask" | "signin_ask_yes" | "share" | "install_ask" | "install_ask_yes" | "feedback" | "similar_open" | "hide" | "timing_check" | "fit_feedback";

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

// Our own site checks, test runs and search crawlers aren't students, so they'd skew the pilot numbers.
// Google's crawler runs page code like a browser, so the name check alone isn't enough (see "human" below).
const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|google(other|-inspectiontool|-read-aloud|-extended)|mediapartners|adsbot|feedfetcher|bingpreview|facebookexternalhit|meta-externalagent|embedly|preview|prerender|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|okhttp|scrapy|phantom|puppeteer|playwright|selenium|vercel|uptime|monitor|pingdom|semrush|ahrefs|mj12|dotbot|petal|yandex|baidu|bytespider|amazonbot|applebot|duckduck|ccbot|gptbot|claude|perplexity|anthropic|cohere/i;
const robot = () => typeof navigator !== "undefined" && (navigator.webdriver || BOTS.test(navigator.userAgent) || navigator.languages?.length === 0);

// Nothing is sent until someone actually uses the page: a tap, click, key or scroll. Google's crawler loads job
// pages and sits on them without touching anything (it got past an "on screen for 6 seconds" rule about 11,000
// times in a week), so only real input counts. Once a browser has done that, later visits count straight away.
let human = false;
const remembered = () => { try { return localStorage.getItem("ce.human") === "1"; } catch { return false; } };
const becomeHuman = () => {
  if (human) return;
  human = true;
  try { localStorage.setItem("ce.human", "1"); } catch { /* private mode */ }
  if (queue.length) timer = setTimeout(() => { flush().catch(() => {}); }, 1500);
};
if (typeof window !== "undefined") {
  if (remembered()) human = true;
  // A scroll only counts if a person moved the page: crawlers can fire scroll events while laying out the page
  const onScroll = () => { if (window.scrollY > 120) { becomeHuman(); window.removeEventListener("scroll", onScroll); } };
  for (const ev of ["pointerdown", "keydown", "touchstart", "wheel"]) window.addEventListener(ev, becomeHuman, { once: true, passive: true, capture: true });
  window.addEventListener("scroll", onScroll, { passive: true });
}

export function track(kind: EventKind, job_key?: string, meta?: Ev["meta"]) {
  if (typeof window === "undefined" || robot()) return;
  queue.push({ kind, job_key, meta, anon_id: anonId(), at: new Date().toISOString() });
  if (!human) return; // held until we know it's a person
  clearTimeout(timer);
  timer = setTimeout(() => { flush().catch(() => {}); }, queue.length >= 20 ? 0 : 4000);
}

// Send what's waiting when the tab is hidden or closed (only for real visits)
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { if (human) flush().catch(() => {}); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && human) flush().catch(() => {}); });
}
