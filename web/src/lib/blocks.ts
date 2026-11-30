// Work blocks: short, real calendar invites for the work that actually gets you hired
// ("Apply: Analyst at Ramp", "Follow up with Sam"), sent to the student's own email so they can say Yes or No.
// Pure functions shared by the planner job and the site.
import type { Application, Contact } from "./store";

export type BlockKind = "apply" | "network" | "follow-up";
export type BlockTime = "evening" | "morning" | "weekend";
export interface BlockSettings {
  on?: boolean;
  perWeek?: number; // 1 to 7
  times?: BlockTime[];
  minutes?: 30 | 45 | 60;
  kinds?: BlockKind[];
  tz?: string; // IANA zone, from the student's browser
}
export const BLOCK_DEFAULTS: Required<BlockSettings> = { on: false, perWeek: 3, times: ["evening"], minutes: 45, kinds: ["apply", "network", "follow-up"], tz: "America/Los_Angeles" };
export const TIME_LABEL: Record<BlockTime, string> = { evening: "Weeknights, 7pm", morning: "Weekday mornings, 8:30am", weekend: "Weekends, 11am" };

export interface Block {
  id: string;
  ref: string;
  title: string;
  kind: string;
  link: string | null;
  starts: string;
  ends: string;
  seq: number;
  status: "sent" | "accepted" | "declined" | "done" | "cancelled" | "replaced";
  rsvp_token: string;
}

export interface Task { ref: string; kind: BlockKind; title: string; link: string; due: string; rank: number }

// ---------- time zones ----------
// Wall-clock time in an IANA zone, to an ISO instant
export function zoned(y: number, mo: number, d: number, h: number, mi: number, zone: string) {
  const guess = Date.UTC(y, mo, d, h, mi);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
    .formatToParts(new Date(guess)).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
  const asZone = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return new Date(guess - (asZone - guess)).toISOString();
}
export const dayIn = (iso: string, zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));
export const whenLabel = (iso: string, zone: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// ---------- what's worth a block ----------
export function tasksFor(apps: Application[], contacts: Contact[], kinds: BlockKind[], today: string, site: string): Task[] {
  const out: Task[] = [];
  const saved = apps.filter((a) => a.stage === "Saved");
  if (kinds.includes("apply")) {
    for (const a of saved) {
      const due = a.closes || (a.est && a.est.c !== "low" ? a.est.d : "");
      if (due && due < today) continue;
      const link = a.jobId.startsWith("ext-") || a.jobId.startsWith("mail-") ? a.url : `${site}/jobs/${a.jobId}`;
      // Order: dated applications (soonest first), follow-ups, undated applications, then networking
      out.push({ ref: `apply:${a.jobId}`, kind: "apply", title: `Apply: ${a.title} at ${a.company}`.slice(0, 120), link, due, rank: due ? Date.parse(due) : 6e15 + Date.parse(a.savedOn || today) });
    }
  }
  if (kinds.includes("follow-up")) {
    for (const c of contacts) {
      if (c.stage !== "Messaged" || !c.lastTouch) continue;
      const ready = new Date(Date.parse(c.lastTouch) + 7 * 86400000).toISOString().slice(0, 10);
      out.push({ ref: `fu:${c.id}`, kind: "follow-up", title: `Follow up with ${c.name}${c.company ? ` (${c.company})` : ""}`.slice(0, 120), link: `${site}/network`, due: "", rank: 5e15 + Date.parse(ready) });
    }
  }
  if (kinds.includes("network")) {
    const reached = new Set(contacts.map((c) => c.company.toLowerCase()));
    const seen = new Set<string>();
    for (const a of saved) {
      const k = a.company.toLowerCase();
      const due = a.closes || (a.est && a.est.c !== "low" ? a.est.d : "");
      if (!k || reached.has(k) || seen.has(k) || (due && due < today)) continue;
      seen.add(k);
      out.push({ ref: `net:${k}`, kind: "network", title: `Find 2 people to message at ${a.company}`.slice(0, 120), link: `${site}/network`, due: "", rank: 7e15 + Date.parse(a.savedOn || today) });
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}

// ---------- when ----------
const SLOT: Record<BlockTime, { days: number[]; h: number; m: number }> = {
  evening: { days: [1, 2, 3, 4], h: 19, m: 0 }, // Mon to Thu
  morning: { days: [1, 2, 3, 4, 5], h: 8, m: 30 },
  weekend: { days: [0, 6], h: 11, m: 0 },
};

// Open slots over the next `days` days, at most one block a day, never in the next 6 hours
// isFree: checks the student's real calendar. If their usual time is taken, try an hour later, then earlier.
const NUDGE = [0, 60, 120, -60, -90];
export function openSlots(s: Required<BlockSettings>, now: Date, taken: string[], avoid: string[], days = 7, isFree: (startIso: string) => boolean = () => true) {
  const takenDays = new Set(taken.map((t) => dayIn(t, s.tz)));
  const out: string[] = [];
  for (let i = 0; i <= days; i++) {
    const day = dayIn(new Date(now.getTime() + i * 86400000).toISOString(), s.tz);
    if (takenDays.has(day)) continue;
    const [y, mo, d] = day.split("-").map(Number);
    const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    const opts = s.times.map((t) => SLOT[t]).filter((x) => x.days.includes(dow))
      .flatMap((x) => NUDGE.map((n, k) => ({ k, iso: zoned(y, mo - 1, d, x.h + Math.floor((x.m + n) / 60), ((x.m + n) % 60 + 60) % 60, s.tz) })))
      .filter(({ iso }) => Date.parse(iso) > now.getTime() + 6 * 3600000 && !avoid.includes(iso) && isFree(iso))
      .sort((a, b) => a.k - b.k || a.iso.localeCompare(b.iso)).map((o) => o.iso);
    if (opts.length) out.push(opts[0]);
  }
  return out;
}

// Spread n picks across the open slots instead of stacking them on the first days
export function spread<T>(slots: T[], n: number): T[] {
  if (n >= slots.length) return slots;
  if (n <= 0) return [];
  const step = slots.length / n;
  return Array.from({ length: n }, (_, i) => slots[Math.floor(i * step)]);
}

// ---------- the invite ----------
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 74) {
    let cut = 74;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
};
const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function inviteICS(b: Pick<Block, "id" | "title" | "starts" | "ends" | "seq" | "rsvp_token" | "link">, email: string, description: string, method: "REQUEST" | "CANCEL" = "REQUEST") {
  const lines = [
    "BEGIN:VCALENDAR", "PRODID:-//GradRise//Work blocks//EN", "VERSION:2.0", "CALSCALE:GREGORIAN", `METHOD:${method}`,
    "BEGIN:VEVENT", `UID:${b.id}@gradrise.app`, `SEQUENCE:${b.seq}`, `DTSTAMP:${utc(new Date().toISOString())}`,
    `DTSTART:${utc(b.starts)}`, `DTEND:${utc(b.ends)}`, `SUMMARY:${esc(b.title)}`, `DESCRIPTION:${esc(description)}`,
    ...(b.link ? [`URL:${b.link}`] : []),
    `ORGANIZER;CN=GradRise:mailto:rsvp-${b.rsvp_token}@gradrise.app`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=${email}:mailto:${email}`,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`, "TRANSP:OPAQUE",
    ...(method === "REQUEST" ? ["BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:GradRise block starts in 10 minutes", "END:VALARM"] : []),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

// A Yes/No reply from a calendar app: the attendee's PARTSTAT, from the attached ICS or the subject line
export function rsvpOf(ics: string, subject: string): "ACCEPTED" | "DECLINED" | "TENTATIVE" | "" {
  const unfolded = ics.replace(/\r?\n[ \t]/g, "");
  const p = unfolded.match(/PARTSTAT=([A-Z-]+)/i)?.[1]?.toUpperCase();
  if (p === "ACCEPTED" || p === "DECLINED" || p === "TENTATIVE") return p;
  if (/^\s*accepted\b/i.test(subject)) return "ACCEPTED";
  if (/^\s*declined\b/i.test(subject)) return "DECLINED";
  if (/^\s*tentative/i.test(subject)) return "TENTATIVE";
  return "";
}
