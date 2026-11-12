"use client";
// Gmail and Google Calendar, called straight from the student's browser with their own Google token.
// Nothing passes through our servers. Gmail: only messages matching the recruiting search are opened.
// Calendar: only free/busy times are read (never what events are), and we only add events they click to add.
import { forgetToken, oauth, providerToken } from "./oauth";

export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

export async function connectGoogle(next = "/tracker") {
  await oauth("google", SCOPES, `${location.origin}${next}?google=1`, { prompt: "consent", access_type: "offline" });
}

export const googleToken = () => providerToken("google");
export const forgetGoogle = () => forgetToken("google");

async function g<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (r.status === 401) { forgetGoogle(); throw new Error("Your Google connection expired. Connect again to refresh it."); }
  if (!r.ok) throw new Error(`Google said ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json() as Promise<T>;
}

// ---------- Gmail ----------
type Part = { mimeType?: string; filename?: string; body?: { data?: string; attachmentId?: string }; parts?: Part[] };
const b64 = (s: string) => {
  try { return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))); } catch { return ""; }
};
function textOf(p: Part): string {
  if (p.mimeType === "text/plain" && p.body?.data) return b64(p.body.data);
  for (const c of p.parts ?? []) { const t = textOf(c); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return b64(p.body.data).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  return "";
}

// A calendar invite rides along as a text/calendar part, inline or as an .ics attachment
function invitePart(p: Part): Part | null {
  if (p.mimeType === "text/calendar" || /\.ics$/i.test(p.filename ?? "")) return p;
  for (const c of p.parts ?? []) { const f = invitePart(c); if (f) return f; }
  return null;
}

export interface RawMail { id: string; from: string; fromName: string; subject: string; body: string; received: Date; invite?: string; link?: string }

export async function recruitingMail(token: string, query: string, max = 60): Promise<RawMail[]> {
  const list = await g<{ messages?: { id: string }[] }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${max}&q=${encodeURIComponent(query)}`);
  const out: RawMail[] = [];
  for (const m of list.messages ?? []) {
    const msg = await g<{ id: string; internalDate: string; payload: Part & { headers: { name: string; value: string }[] } }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`);
    const h = (n: string) => msg.payload.headers.find((x) => x.name.toLowerCase() === n)?.value ?? "";
    const from = h("from");
    const addr = from.match(/<([^>]+)>/)?.[1] ?? from;
    const ip = invitePart(msg.payload);
    let invite = ip?.body?.data ? b64(ip.body.data) : "";
    if (ip && !invite && ip.body?.attachmentId) {
      const a = await g<{ data?: string }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}/attachments/${ip.body.attachmentId}`).catch(() => ({ data: "" }));
      invite = a.data ? b64(a.data) : "";
    }
    out.push({ id: msg.id, from: addr.toLowerCase(), fromName: from.replace(/<[^>]+>/, "").replace(/"/g, "").trim(), subject: h("subject"), body: textOf(msg.payload).slice(0, 8000), received: new Date(Number(msg.internalDate)), invite: invite || undefined, link: `https://mail.google.com/mail/u/0/#all/${msg.id}` });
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
      summary: ev.title, description: ev.description ?? "Added by GradRise",
      start: { dateTime: new Date(ev.start).toISOString() }, end: { dateTime: new Date(ev.end).toISOString() },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
    }),
  });
}
