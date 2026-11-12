// Reads a calendar invite (.ics) attached to a recruiting email: when, where, and whether it was cancelled.
// Invites are the most reliable source of an interview time, so we read them instead of guessing from prose.

export interface Invite { start: string; end: string; summary: string; location: string; cancelled: boolean }

// Wall-clock time in an IANA zone -> UTC milliseconds
function zoned(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const off = (t: number) => {
      const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
    };
    const first = guess - off(guess);
    return guess - off(first);
  } catch {
    return guess; // unknown zone name: treat as UTC rather than fail
  }
}

// Outlook writes Windows zone names; map the common US ones
const WINDOWS_TZ: Record<string, string> = {
  "Pacific Standard Time": "America/Los_Angeles", "Mountain Standard Time": "America/Denver", "Central Standard Time": "America/Chicago",
  "Eastern Standard Time": "America/New_York", "US Mountain Standard Time": "America/Phoenix", "GMT Standard Time": "Europe/London",
  "UTC": "UTC", "India Standard Time": "Asia/Kolkata", "W. Europe Standard Time": "Europe/Berlin", "Romance Standard Time": "Europe/Paris",
};

function when(line: string): number | null {
  const m = line.match(/^DT(?:START|END)((?:;[^:]*)?):(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  const [, params, y, mo, d, h = "0", mi = "0", s = "0", z] = m;
  if (z) return Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const tzid = params.match(/TZID=("?)([^;:"]+)\1/)?.[2];
  const tz = tzid ? WINDOWS_TZ[tzid] ?? tzid : Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zoned(+y, +mo, +d, +h, +mi, +s, tz);
}

export function parseInvite(ics: string): Invite | null {
  // Unfold continued lines (RFC 5545: a line starting with a space continues the previous one)
  const lines = ics.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const cancelled = lines.some((l) => /^METHOD:CANCEL/i.test(l) || /^STATUS:CANCELLED/i.test(l));
  const ev = lines.slice(lines.findIndex((l) => l === "BEGIN:VEVENT"));
  if (!ev.length) return null;
  const get = (k: string) => (ev.find((l) => l.startsWith(`${k}:`) || l.startsWith(`${k};`)) ?? "").replace(/^[^:]*:/, "").replace(/\\n/g, " ").replace(/\\([,;\\])/g, "$1").trim();
  const s = when(ev.find((l) => l.startsWith("DTSTART")) ?? "");
  if (s === null) return null;
  const e = when(ev.find((l) => l.startsWith("DTEND")) ?? "") ?? s + 3600000;
  return { start: new Date(s).toISOString(), end: new Date(e).toISOString(), summary: get("SUMMARY"), location: get("LOCATION"), cancelled };
}
