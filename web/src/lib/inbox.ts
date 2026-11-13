// Recruiting email reader and free-time finder. TypeScript ports of planner/inbox.py and planner/slots.py.
// Rules only: job systems send templated email, so fixed patterns cover nearly all of it.
// Nothing here stores an email: only the type, company, deadline, the one line it came from, and a link.
import { parseInvite } from "./invite";

export const ATS_DOMAINS = [
  "greenhouse.io", "greenhouse-mail.io", "lever.co", "hire.lever.co", "ashbyhq.com", "myworkday.com",
  "myworkdayjobs.com", "workday.com", "smartrecruiters.com", "icims.com", "taleo.net", "oraclecloud.com",
  "successfactors.com", "jobvite.com", "eightfold.ai", "phenom.com", "avature.net", "rippling.com",
  "workablemail.com", "workable.com", "breezy.hr", "recruitee.com", "bamboohr.com", "paylocity.com",
  "hirevue.com", "codesignal.com", "hackerrank.com", "hackerrankforwork.com", "pymetrics.ai", "harver.com",
  "modernhire.com", "sparkhire.com", "spark-hire.com", "vidcruiter.com", "willo.video", "karat.com",
  "codility.com", "testgorilla.com", "criteriacorp.com", "shl.com", "goodtime.io", "calendly.com",
  "yello.co", "joinhandshake.com", "gem.com", "beamery.com", "paradox.ai",
];
const SUBJECT_WORDS = ["application", "applying", "interview", "assessment", "hirevue", "next steps", "offer",
  "candidacy", "your candidacy", "position", "role", "opportunity", "coding challenge", "online assessment",
  "superday", "phone screen"];

export function gmailQuery(days = 30) {
  const froms = ATS_DOMAINS.map((d) => `from:${d}`).join(" OR ");
  const subj = SUBJECT_WORDS.map((w) => (w.includes(" ") ? `subject:"${w}"` : `subject:${w}`)).join(" OR ");
  return `newer_than:${days}d (${froms} OR ${subj}) -category:promotions -category:social`;
}

export type InboxType = "offer" | "rejection" | "assessment" | "interview" | "applied";
const RULES: [InboxType, RegExp][] = [
  ["offer", /\b(pleased|excited|delighted|happy) to (extend|offer)|offer (letter|of employment)|we('d| would) like to offer you/i],
  ["rejection", /\bunfortunately\b|not (be )?(moving|move) forward|decided to (pursue|move forward with) other|other candidates|will not be (proceeding|moving)|no longer (being )?considered|position has been filled|not selected/i],
  ["assessment", /hirevue|codesignal|hackerrank|codility|pymetrics|harver|modern ?hire|spark ?hire|vidcruiter|karat|testgorilla|\bshl\b|online assessment|video (interview|assessment)|on-?demand interview|one-way interview|coding (challenge|assessment)|skills assessment|game-?based assessment/i],
  ["interview", /\binterview\b|superday|phone screen|schedule (a|your) (call|time|chat|conversation)|availability|calendly\.com|goodtime\.io|speak with (you|our)|meet with (you|the team)/i],
  ["applied", /thank(s| you) for (your )?(applying|application|interest)|(we|we've|we have) received your application|application (has been )?(received|submitted)|successfully (applied|submitted)/i],
];
export const STAGE_OF: Record<InboxType, "Applied" | "Online assessment" | "Interviewing" | "Closed" | "Offer"> = {
  applied: "Applied", assessment: "Online assessment", interview: "Interviewing", rejection: "Closed", offer: "Offer",
};
export const ACTION_OF: Record<InboxType, string> = {
  applied: "Mark as applied", assessment: "Complete the assessment", interview: "Schedule or prepare for the interview",
  rejection: "Mark as closed", offer: "Review the offer",
};

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATE_RX = new RegExp(`(?:(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\\s+)?(?<m>${MONTHS})\\.?\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(?<y>20\\d\\d))?|(?<mm>\\d{1,2})/(?<dd>\\d{1,2})(?:/(?<yy>\\d{2,4}))?`, "gi");
const CUE = /(complete|submit|finish|due|deadline|expire|no later than|by|before|within)/i;
const WITHIN = /within (?<n>\d+|one|two|three|four|five|seven) (?<u>days?|hours?|business days?)/i;
const WORDNUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7 };
const MON_IDX = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sentences = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function findDeadline(text: string, received: Date): [string, string] {
  for (const s of sentences(text)) {
    if (!CUE.test(s)) continue;
    const w = WITHIN.exec(s);
    if (w?.groups) {
      const n = /^\d+$/.test(w.groups.n) ? Number(w.groups.n) : WORDNUM[w.groups.n.toLowerCase()];
      let days = w.groups.u.toLowerCase().includes("day") ? n : Math.max(1, Math.floor(n / 24));
      if (w.groups.u.toLowerCase().includes("business")) days = Math.round((days * 7) / 5);
      return [iso(new Date(received.getTime() + days * 86400000)), s];
    }
    for (const m of s.matchAll(DATE_RX)) {
      const g = m.groups!;
      let d: Date;
      if (g.m) d = new Date(g.y ? Number(g.y) : received.getFullYear(), MON_IDX.indexOf(g.m.slice(0, 3).toLowerCase()), Number(g.d));
      else {
        const y = g.yy ? (g.yy.length === 2 ? 2000 + Number(g.yy) : Number(g.yy)) : received.getFullYear();
        d = new Date(y, Number(g.mm) - 1, Number(g.dd));
      }
      if (isNaN(d.getTime()) || d.getMonth() < 0) continue;
      if (!g.y && !g.yy && d.getTime() < received.getTime() - 7 * 86400000) d.setFullYear(d.getFullYear() + 1);
      return [iso(d), s];
    }
  }
  return ["", ""];
}

// Interview time written in the email text ("Tuesday, Nov 17 at 10:00 AM PT"). Only a single, confirmed-sounding
// time counts: an email listing several options ("are any of these good?") is a request for availability, not a booking.
const ZONES: Record<string, string> = {
  pt: "America/Los_Angeles", pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pacific: "America/Los_Angeles",
  mt: "America/Denver", mst: "America/Denver", mdt: "America/Denver", mountain: "America/Denver",
  ct: "America/Chicago", cst: "America/Chicago", cdt: "America/Chicago", central: "America/Chicago",
  et: "America/New_York", est: "America/New_York", edt: "America/New_York", eastern: "America/New_York",
  gmt: "Etc/UTC", utc: "Etc/UTC", bst: "Europe/London",
};
const TIME_RX = /\b(?<h>\d{1,2})(?::(?<mi>\d{2}))?\s*(?<ap>a\.?m\.?|p\.?m\.?)(?:\s*(?:\(|-)?\s*(?<z>[pmce][sd]?t|pacific|mountain|central|eastern|gmt|utc|bst)\b)?/gi;
const OPTIONS = /\b(options?|slots?|which (of these|time)|any of (these|the following)|availability|available times|let us know (what|which)|please (choose|select|pick))\b/i;

// Wall-clock time in an IANA zone → ISO instant
function zoned(y: number, mo: number, d: number, h: number, mi: number, zone?: string) {
  const guess = Date.UTC(y, mo, d, h, mi);
  if (!zone) return new Date(y, mo, d, h, mi).toISOString(); // no zone written: the student's own time
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
    .formatToParts(new Date(guess)).map((p) => [p.type, Number(p.value)]));
  const asZone = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return new Date(guess - (asZone - guess)).toISOString();
}

export function findInterviewTime(text: string, received: Date): { start: string; end: string; evidence: string } | null {
  if (OPTIONS.test(text)) return null;
  const hits: { start: string; end?: string; evidence: string }[] = [];
  for (const s of sentences(text)) {
    const dm = [...s.matchAll(DATE_RX)][0];
    const times = [...s.matchAll(TIME_RX)];
    // One time, or one range ("9:00 am - 3:00 pm ET", "2 to 3pm")
    const range = times.length === 2 && /^\s*(-|–|—|to|until)\s*$/i.test(s.slice(times[0].index! + times[0][0].length, times[1].index));
    if (!dm || !(times.length === 1 || range)) continue;
    const g = dm.groups!, t = times[0].groups!;
    const zone = (t.z ?? times[range ? 1 : 0].groups!.z)?.toLowerCase();
    let y: number, mo: number, d: number;
    if (g.m) { y = g.y ? Number(g.y) : received.getFullYear(); mo = MON_IDX.indexOf(g.m.slice(0, 3).toLowerCase()); d = Number(g.d); }
    else { y = g.yy ? (g.yy.length === 2 ? 2000 + Number(g.yy) : Number(g.yy)) : received.getFullYear(); mo = Number(g.mm) - 1; d = Number(g.dd); }
    if (mo < 0 || !d || d > 31) continue;
    if (!g.y && !g.yy && new Date(y, mo, d).getTime() < received.getTime() - 7 * 86400000) y += 1;
    let h = Number(t.h) % 12;
    if (/p/i.test(t.ap)) h += 12;
    const start = zoned(y, mo, d, h, Number(t.mi ?? 0), zone ? ZONES[zone] : undefined);
    if (new Date(start).getTime() < received.getTime() - 86400000) continue;
    let end: string | undefined;
    if (range) {
      const t2 = times[1].groups!;
      let h2 = Number(t2.h) % 12;
      if (/p/i.test(t2.ap)) h2 += 12;
      end = zoned(y, mo, d, h2, Number(t2.mi ?? 0), zone ? ZONES[zone] : undefined);
      if (end <= start) end = undefined;
    }
    if (!hits.some((x) => x.start === start)) hits.push({ start, end, evidence: s });
  }
  if (hits.length !== 1) return null;
  const mins = Number(text.match(/\b(\d{2,3})[- ]?min(?:ute)?s?\b/i)?.[1] ?? 0) || (/\b(one|1)[- ]hour\b/i.test(text) ? 60 : 30);
  return { start: hits[0].start, end: hits[0].end ?? new Date(new Date(hits[0].start).getTime() + Math.min(mins, 240) * 60000).toISOString(), evidence: hits[0].evidence };
}

export function companyFrom(senderName: string, senderAddr: string, subject: string, known: string[]) {
  const hay = `${senderName} ${subject}`.toLowerCase();
  for (const c of [...known].sort((a, b) => b.length - a.length)) {
    if (c.length >= 3 && new RegExp(`(?<![a-z])${c.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`).test(hay)) return c;
  }
  const name = (senderName || "").replace(/\b(recruiting|careers|talent( acquisition)?|hiring team|university recruiting|no-?reply|jobs)\b/gi, "").replace(/^[\s\-|@,]+|[\s\-|@,]+$/g, "");
  if (name && !ATS_DOMAINS.some((d) => name.toLowerCase().includes(d.split(".")[0]))) return name;
  const dom = (senderAddr || "").split("@").pop()?.toLowerCase() ?? "";
  if (dom && !ATS_DOMAINS.some((d) => dom.endsWith(d)) && !["gmail.com", "outlook.com"].includes(dom)) {
    const parts = dom.split(".");
    const c = parts[parts.length - 2] ?? "";
    return c.charAt(0).toUpperCase() + c.slice(1);
  }
  return "";
}

export interface InboxEvent {
  id: string; // provider message id
  received: string;
  type: InboxType;
  company: string;
  deadline: string;
  evidence: string;
  link: string;
  subject: string;
  action: string;
  when?: { start: string; end: string; where: string }; // from a calendar invite: the real interview time
  cancelled?: boolean;
}

export function classify(o: { id: string; from: string; fromName: string; subject: string; body: string; received: Date; known: string[]; invite?: string; link?: string }): InboxEvent | null {
  const dom = o.from.split("@").pop()?.toLowerCase() ?? "";
  const recruiting = ATS_DOMAINS.some((d) => dom.endsWith(d)) || SUBJECT_WORDS.some((w) => o.subject.toLowerCase().includes(w));
  const inv = o.invite ? parseInvite(o.invite) : null;
  // A calendar invite counts when it's from a job system or reads like an interview, never a random meeting
  const interviewInvite = !!inv && (recruiting || /interview|screen|superday|recruit|candidate|hiring|chat with|conversation/i.test(`${o.subject} ${inv.summary}`));
  if (!recruiting && !interviewInvite) return null;
  const text = `${o.subject}\n${o.body}`;
  let type = RULES.find(([, rx]) => rx.test(text))?.[0];
  if (interviewInvite && (!type || type === "applied")) type = "interview";
  if (!type) return null;
  const [deadline, evidence] = ["assessment", "interview", "offer"].includes(type) && !interviewInvite ? findDeadline(o.body, o.received) : ["", ""];
  const links = (o.body.match(/https?:\/\/[^\s<>")']+/gi) ?? []).filter((u) => !/unsubscribe|privacy|facebook|linkedin\.com\/company|twitter|instagram/i.test(u));
  const meet = links.find((u) => /zoom\.us|teams\.microsoft|meet\.google|webex/i.test(u));
  // No invite attached: a single interview time written in the email still goes on the calendar
  const typed = !interviewInvite && type === "interview" ? findInterviewTime(o.body, o.received) : null;
  const cancelledText = /\b(cancel(l?ed|l?ing)?|reschedul(e|ed|ing))\b/i.test(text);
  return {
    id: o.id, received: iso(o.received), type, company: companyFrom(o.fromName, o.from, o.subject, o.known),
    deadline: typed ? "" : deadline,
    evidence: interviewInvite ? `Calendar invite: ${inv!.summary || o.subject}` : typed ? typed.evidence : evidence,
    link: links[0] ?? o.link ?? "", subject: o.subject, action: ACTION_OF[type],
    ...(interviewInvite ? { when: { start: inv!.start, end: inv!.end, where: inv!.location || meet || "" }, cancelled: inv!.cancelled } : {}),
    ...(typed && !cancelledText ? { when: { start: typed.start, end: typed.end, where: meet || "" } } : {}),
  };
}

// ---------- free time (port of planner/slots.py) ----------
type Span = [number, number]; // ms
const HOURS: Record<number, [number, number]> = { 1: [9, 22], 2: [9, 22], 3: [9, 22], 4: [9, 22], 5: [9, 20], 6: [11, 18], 0: [12, 21] }; // JS weekday: 0 = Sunday

function merge(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (out.length && s <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);
    else out.push([s, e]);
  }
  return out;
}

export function freeWindows(busy: Span[], start: number, end: number, bufferMin = 10): Span[] {
  const buf = bufferMin * 60000;
  const blocked = merge(busy.map(([s, e]) => [s - buf, e + buf]));
  const out: Span[] = [];
  const day = new Date(start);
  day.setHours(0, 0, 0, 0);
  while (day.getTime() <= end) {
    const [h0, h1] = HOURS[day.getDay()];
    const ws = Math.max(start, new Date(day).setHours(h0, 0, 0, 0));
    const we = Math.min(end, new Date(day).setHours(h1, 0, 0, 0));
    let cur = ws;
    for (const [bs, be] of blocked) {
      if (be <= cur || bs >= we) continue;
      if (bs > cur) out.push([cur, bs]);
      cur = Math.max(cur, be);
    }
    if (cur < we) out.push([cur, we]);
    day.setDate(day.getDate() + 1);
  }
  return out;
}

// One block of `minutes` before `notAfter`, leadDays early if possible, evenings preferred, never on top of `taken`.
export function findSlot(busy: Span[], minutes: number, notAfter: number, now: number, leadDays = 2, taken: Span[] = []): Span | null {
  const dur = minutes * 60000;
  for (const lead of [leadDays, 0]) {
    const latest = notAfter - lead * 86400000;
    if (latest <= now) continue;
    const byDay = new Map<string, Span[]>();
    for (const [s, e] of freeWindows([...busy, ...taken], now, latest)) {
      if (e - s < dur) continue;
      const k = new Date(s).toDateString();
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k)!.push([s, e]);
    }
    for (const wins of byDay.values()) {
      const evening = wins.find(([s, e]) => new Date(s).getHours() >= 17 || new Date(e).getHours() >= 19);
      if (evening) {
        const [s, e] = evening;
        const seven = new Date(s).setHours(19, 0, 0, 0);
        let st = new Date(s).getHours() < 17 ? Math.max(s, e - dur) : s;
        st = Math.max(s, Math.min(st, seven));
        if (st + dur <= e) return [st, st + dur];
      }
      return [wins[0][0], wins[0][0] + dur];
    }
  }
  return null;
}
