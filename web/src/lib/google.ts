"use client";
// Gmail and Google Calendar, called straight from the student's browser with their own Google token.
// Nothing passes through our servers. Gmail: only messages matching the recruiting search are opened.
// Calendar: only free/busy times are read (never what events are), and we only add events they click to add.
import { supabase } from "./supabase";

export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");
const KEY = "ce.gtoken";

export async function connectGoogle(next = "/tracker") {
  const sb = supabase();
  if (!sb) throw new Error("Accounts aren't switched on for this site yet.");
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { scopes: SCOPES, redirectTo: `${location.origin}${next}?google=1`, queryParams: { prompt: "consent", access_type: "offline" } },
  });
  if (error) throw new Error(/provider is not enabled|Unsupported provider/i.test(error.message) ? "Google sign-in isn't set up yet." : error.message);
}

// Google gives the token once, right after the redirect. Keep it for this browser session (it lasts about an hour).
export async function googleToken(): Promise<string | null> {
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  const fresh = data.session?.provider_token;
  if (fresh && data.session?.user.app_metadata?.provider === "google") {
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: fresh, exp: Date.now() + 55 * 60000 })); } catch { /* ignore */ }
    return fresh;
  }
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (s && s.exp > Date.now()) return s.t;
  } catch { /* ignore */ }
  return null;
}
export function forgetGoogle() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

async function g<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (r.status === 401) { forgetGoogle(); throw new Error("Your Google connection expired. Connect again to refresh it."); }
  if (!r.ok) throw new Error(`Google said ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json() as Promise<T>;
}

// ---------- Gmail ----------
type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };
const b64 = (s: string) => {
  try { return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))); } catch { return ""; }
};
function textOf(p: Part): string {
  if (p.mimeType === "text/plain" && p.body?.data) return b64(p.body.data);
  for (const c of p.parts ?? []) { const t = textOf(c); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return b64(p.body.data).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  return "";
}

export interface RawMail { id: string; from: string; fromName: string; subject: string; body: string; received: Date }

export async function recruitingMail(token: string, query: string, max = 60): Promise<RawMail[]> {
  const list = await g<{ messages?: { id: string }[] }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${max}&q=${encodeURIComponent(query)}`);
  const out: RawMail[] = [];
  for (const m of list.messages ?? []) {
    const msg = await g<{ id: string; internalDate: string; payload: Part & { headers: { name: string; value: string }[] } }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`);
    const h = (n: string) => msg.payload.headers.find((x) => x.name.toLowerCase() === n)?.value ?? "";
    const from = h("from");
    const addr = from.match(/<([^>]+)>/)?.[1] ?? from;
    out.push({ id: msg.id, from: addr.toLowerCase(), fromName: from.replace(/<[^>]+>/, "").replace(/"/g, "").trim(), subject: h("subject"), body: textOf(msg.payload).slice(0, 8000), received: new Date(Number(msg.internalDate)) });
  }
  return out;
}

// ---------- Calendar ----------
export async function busyTimes(token: string, fromMs: number, toMs: number): Promise<[number, number][]> {
  const r = await g<{ calendars: Record<string, { busy: { start: string; end: string }[] }> }>(token, "https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    body: JSON.stringify({ timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), items: [{ id: "primary" }] }),
  });
  return (r.calendars.primary?.busy ?? []).map((b) => [Date.parse(b.start), Date.parse(b.end)]);
}

export async function addEvent(token: string, ev: { title: string; start: number; end: number; description?: string }) {
  return g<{ htmlLink: string }>(token, "https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify({
      summary: ev.title, description: ev.description ?? "Added by Career Engine",
      start: { dateTime: new Date(ev.start).toISOString() }, end: { dateTime: new Date(ev.end).toISOString() },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
    }),
  });
}
