"use client";
// Outlook and Microsoft 365 (school and personal accounts), through Microsoft Graph, called straight from the
// student's browser with their own token. Same rules as Gmail: we only open messages that match recruiting
// words, keep only the facts we find, and only read busy times from the calendar.
import type { RawMail } from "./google";
import { forgetToken, oauth, providerToken } from "./oauth";

export const MS_SCOPES = "openid email offline_access User.Read Mail.Read Calendars.ReadWrite";

export async function connectMicrosoft(next = "/tracker") {
  await oauth("azure", MS_SCOPES, `${location.origin}${next}?microsoft=1`);
}

export const microsoftToken = () => providerToken("microsoft");
export const forgetMicrosoft = () => forgetToken("microsoft");

async function m<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url.startsWith("http") ? url : `https://graph.microsoft.com/v1.0${url}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: 'outlook.body-content-type="text"', ...(init?.headers ?? {}) },
  });
  if (r.status === 401) { forgetMicrosoft(); throw new Error("Your Outlook connection expired. Connect again to refresh it."); }
  if (r.status === 403) throw new Error("Your school or work account blocked mail access for outside apps. Ask IT, or connect a personal Outlook or Gmail.");
  if (!r.ok) throw new Error(`Outlook said ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json() as Promise<T>;
}

interface GraphMail {
  id: string; subject?: string; receivedDateTime: string; webLink?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  body?: { content?: string };
  "@odata.type"?: string;
  // Present on meeting invites (eventMessageRequest)
  startDateTime?: { dateTime: string; timeZone: string };
  endDateTime?: { dateTime: string; timeZone: string };
  location?: { displayName?: string };
  meetingMessageType?: string;
}

// Graph gives invite times as wall-clock time plus a zone name; asking for UTC keeps it simple
const asUtc = (t?: { dateTime: string; timeZone: string }) => (t ? new Date(t.timeZone === "UTC" ? `${t.dateTime.replace(/Z?$/, "Z")}` : t.dateTime).toISOString() : "");

const WORDS = ["interview", "application", "applying", "assessment", "hirevue", "candidacy", "offer", "superday", "screen", "recruiting", "codesignal", "hackerrank", "greenhouse", "lever", "workday", "ashby"];

export async function recruitingMailMs(token: string, days = 45, max = 60): Promise<RawMail[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const search = `(${WORDS.join(" OR ")}) AND received>=${since}`;
  const r = await m<{ value: GraphMail[] }>(token, `/me/messages?$top=${max}&$search=${encodeURIComponent(`"${search}"`)}`, {
    headers: { Prefer: 'outlook.body-content-type="text", outlook.timezone="UTC"' },
  });
  return r.value.map((x) => {
    const isInvite = /eventMessage/i.test(x["@odata.type"] ?? "") && x.startDateTime;
    const cancelled = /cancel/i.test(x.meetingMessageType ?? "");
    const invite = isInvite
      ? ["BEGIN:VCALENDAR", ...(cancelled ? ["METHOD:CANCEL"] : []), "BEGIN:VEVENT", `DTSTART:${asUtc(x.startDateTime).replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
        `DTEND:${asUtc(x.endDateTime).replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`, `SUMMARY:${x.subject ?? ""}`, `LOCATION:${x.location?.displayName ?? ""}`, "END:VEVENT", "END:VCALENDAR"].join("\n")
      : undefined;
    return {
      id: x.id, from: (x.from?.emailAddress?.address ?? "").toLowerCase(), fromName: x.from?.emailAddress?.name ?? "",
      subject: x.subject ?? "", body: (x.body?.content ?? "").slice(0, 8000), received: new Date(x.receivedDateTime), invite, link: x.webLink,
    };
  });
}

export async function busyTimesMs(token: string, fromMs: number, toMs: number): Promise<[number, number][]> {
  const q = `startDateTime=${new Date(fromMs).toISOString()}&endDateTime=${new Date(toMs).toISOString()}&$select=start,end,showAs&$top=200`;
  const r = await m<{ value: { start: { dateTime: string }; end: { dateTime: string }; showAs?: string }[] }>(token, `/me/calendarView?${q}`, {
    headers: { Prefer: 'outlook.timezone="UTC"' },
  });
  // Only times marked busy or away count; we read when, never what
  return r.value.filter((e) => e.showAs !== "free").map((e) => [Date.parse(`${e.start.dateTime}Z`), Date.parse(`${e.end.dateTime}Z`)]);
}

export async function addEventMs(token: string, ev: { title: string; start: number; end: number; description?: string; location?: string }) {
  const r = await m<{ webLink: string }>(token, "/me/events", {
    method: "POST",
    body: JSON.stringify({
      subject: ev.title, body: { contentType: "text", content: ev.description ?? "Added by GradRise" },
      start: { dateTime: new Date(ev.start).toISOString().replace("Z", ""), timeZone: "UTC" },
      end: { dateTime: new Date(ev.end).toISOString().replace("Z", ""), timeZone: "UTC" },
      ...(ev.location ? { location: { displayName: ev.location } } : {}),
      isReminderOn: true, reminderMinutesBeforeStart: 30,
    }),
  });
  return { htmlLink: r.webLink };
}
