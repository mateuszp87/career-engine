// The student's GradRise email, laid out to read in 20 seconds on a phone: what's urgent first (closing
// soon, today), then new roles as cards that say where, how realistic, why it matched, and when it closes.
// Tables and inline styles only, so Gmail, Outlook and Apple Mail all show it the same way.
import type { Heads } from "./openings";
import type { Application, CalItem } from "./store";
import { REACH, type Scored } from "./types";

export const SITE = "https://gradrise.app";
const NAVY = "#0F1A33", INK = "#14213D", MUTED = "#5A6680", LINE = "#E3E8F0", BG = "#F3F5F9", MINT = "#22C993", BLUE = "#2F5BEA", RED = "#B42318";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const REACH_STYLE: Record<string, [string, string]> = { student: ["#E3F7EF", "#11734F"], open: ["#E6F0FF", "#1D4ED8"], stretch: ["#FFF4DB", "#8A5A00"], reach: ["#FDE8E8", "#A12626"] };

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const place = (loc: string) => esc((loc.split(/[;|]/)[0] || "").trim().slice(0, 48));
const pill = (text: string, [bg, fg]: [string, string]) => `<span style="display:inline-block;background:${bg};color:${fg};font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap">${text}</span>`;

export interface DigestParts {
  name: string; today: string; weekly: boolean;
  fresh: Scored[]; closing: { a: Application; when: string; how: string }[]; todo: CalItem[]; big: Scored[]; heads: Heads[]; unsub: string;
  coming?: { id?: string; sure?: string; field: string; title: string; tip: string; now: boolean; start: string; end: string }[];
}

const edit = (id: string) => `${SITE}/calendar?edit=${encodeURIComponent(id)}`;
const change = (id: string) => `<a href="${edit(id)}" style="font-size:13px;color:${BLUE};white-space:nowrap">Move or remove</a>`;

function head(title: string, sub = "") {
  return `<tr><td style="padding:26px 22px 8px"><div style="font-size:17px;font-weight:800;color:${INK}">${title}</div>${sub ? `<div style="font-size:13px;color:${MUTED};margin-top:2px">${sub}</div>` : ""}</td></tr>`;
}

function roleCard(j: Scored, why = true) {
  const fit = REACH[j.reach];
  const close = j.closeEst?.c === "high" ? pill(`Closes ${nice(j.closeEst.d)}`, ["#FDE8E8", RED]) : j.closeEst?.rolling ? pill("Rolling, apply early", ["#FFF4DB", "#8A5A00"]) : "";
  const reason = why && j.reasons?.length ? `<div style="font-size:13px;color:${MUTED};margin-top:8px">Why you: ${esc(j.reasons.slice(0, 2).join(", "))}</div>` : "";
  return `<tr><td style="padding:0 22px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ${LINE};border-radius:14px">
<tr><td style="padding:14px 16px">
  <div style="font-size:13px;font-weight:700;color:${MUTED}">${esc(j.company)}</div>
  <a href="${SITE}/jobs/${encodeURIComponent(j.id)}" style="display:block;font-size:16px;font-weight:700;line-height:1.3;color:${INK};text-decoration:none;margin-top:2px">${esc(j.title)}</a>
  <div style="margin-top:8px">${fit ? pill(fit.label, REACH_STYLE[j.reach]) : ""} ${close} <span style="font-size:13px;color:${MUTED}">${place(j.location)}</span></div>
  ${reason}
  <div style="margin-top:12px"><a href="${SITE}/jobs/${encodeURIComponent(j.id)}" style="display:inline-block;background:${BLUE};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:9px 14px;border-radius:10px">See the role</a></div>
</td></tr></table></td></tr>`;
}

export function digestEmail(p: DigestParts) {
  const { fresh, closing, todo, big, heads } = p;
  const counts = [p.coming?.some((c) => c.now) && "a window open now", fresh.length && `${fresh.length} new for you`, closing.length && `${closing.length} closing soon`, todo.length && `${todo.length} on today`].filter(Boolean) as string[];
  const rows: string[] = [];
  const text: string[] = [`GradRise, ${nice(p.today)}`, ""];

  if (closing.length) {
    rows.push(head("Closing soon", "Saved roles you haven't applied to yet"));
    rows.push(...closing.map(({ a, when, how }) => `<tr><td style="padding:0 22px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ${LINE};border-left:4px solid ${RED};border-radius:12px"><tr><td style="padding:12px 14px">
<a href="${SITE}/jobs/${encodeURIComponent(a.jobId)}" style="font-size:15px;font-weight:700;color:${INK};text-decoration:none">${esc(a.title)}</a><div style="font-size:13px;color:${MUTED}">${esc(a.company)}</div>
<div style="font-size:13px;margin-top:6px"><b style="color:${RED}">${esc(when)}</b> <span style="color:${MUTED}">${esc(how)}</span></div></td></tr></table></td></tr>`));
    text.push("CLOSING SOON", ...closing.map(({ a, when }) => `- ${a.title}, ${a.company}: ${when} ${SITE}/jobs/${a.jobId}`), "");
  }
  if (todo.length) {
    const t = (i: CalItem) => (i.start ? new Date(i.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }) : "Any time");
    rows.push(head("On your calendar today", "Tap one to move it to another day or take it off"));
    rows.push(`<tr><td style="padding:0 22px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ${LINE};border-radius:12px">${todo.map((i, n) => `<tr><td style="padding:11px 14px;font-size:13px;color:${MUTED};width:72px;${n ? `border-top:1px solid ${LINE}` : ""}">${t(i)}</td><td style="padding:11px 14px 11px 0;font-size:14px;color:${INK};${n ? `border-top:1px solid ${LINE}` : ""}">${i.jobId && !i.jobId.startsWith("mail-") ? `<a href="${SITE}/jobs/${encodeURIComponent(i.jobId)}" style="color:${INK}">${esc(i.title)}</a>` : esc(i.title)}<div style="margin-top:3px">${change(i.id)}</div></td></tr>`).join("")}</table></td></tr>`);
    text.push("TODAY", ...todo.map((i) => `- ${i.title}`), "");
  }
  if (p.coming?.length) {
    const when = (c: NonNullable<DigestParts["coming"]>[number]) => c.now ? `Open now, usually through ${nice(c.end)}` : nice(c.start);
    rows.push(head("Coming up on your calendar", `Next two weeks. <a href="${SITE}/calendar?tab=timeline" style="color:${BLUE}">See your whole timeline</a>`));
    rows.push(...p.coming.map((c) => `<tr><td style="padding:0 22px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ${LINE};border-left:4px solid ${MINT};border-radius:12px"><tr><td style="padding:12px 14px">
<div style="font-size:12px;font-weight:700;color:${MUTED}">${esc(c.field)}</div>
<div style="font-size:15px;font-weight:700;color:${INK};margin-top:2px">${esc(c.title)}</div>
<div style="font-size:13px;color:${MUTED};margin-top:2px">${esc(when(c))}${c.sure ? ` &middot; ${esc(c.sure)}` : ""}</div>
<div style="font-size:14px;color:${INK};margin-top:6px">${esc(c.tip)}</div>${c.id ? `<div style="margin-top:8px">${change(c.id)}</div>` : ""}</td></tr></table></td></tr>`));
    text.push("COMING UP ON YOUR CALENDAR", ...p.coming.map((c) => `- ${c.field}: ${c.title} (${when(c)}). ${c.tip}`), "");
  }
  if (fresh.length) {
    rows.push(head(`${fresh.length} new ${fresh.length === 1 ? "role" : "roles"} for you`, p.weekly ? "Posted this past week, picked from your paths and cities" : "Posted since your last email, picked from your paths and cities"));
    rows.push(...fresh.map((j) => roleCard(j)));
    text.push("NEW FOR YOU", ...fresh.map((j) => `- ${j.title}, ${j.company} ${SITE}/jobs/${j.id}`), "");
  }
  if (big.length) {
    rows.push(head("Posted at big firms this week", `<a href="${SITE}/feed?tab=big" style="color:${BLUE}">See all</a>`));
    rows.push(...big.map((j) => roleCard(j, false)));
    text.push("BIG FIRMS THIS WEEK", ...big.map((j) => `- ${j.title}, ${j.company} ${SITE}/jobs/${j.id}`), "");
  }
  if (heads.length) {
    rows.push(head("Just opened, or opening soon", `New this season, from company career sites. <a href="${SITE}/account#email" style="color:${BLUE}">Choose which companies</a>`));
    rows.push(`<tr><td style="padding:0 22px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ${LINE};border-radius:12px">${heads.map((h, n) => `<tr><td style="padding:11px 14px;font-size:14px;color:${INK};${n ? `border-top:1px solid ${LINE}` : ""}">${esc(h.text)}${h.slug ? `<div style="margin-top:3px"><a href="${SITE}/feed?hideco=${encodeURIComponent(h.slug)}" style="font-size:13px;color:${MUTED}">Not interested in ${esc(h.company ?? "them")}</a></div>` : ""}</td></tr>`).join("")}</table></td></tr>`);
    text.push("JUST OPENED OR OPENING SOON", ...heads.map((h) => `- ${h.text}`), "");
  }
  text.push(`Open your feed: ${SITE}/feed`, `Choose what's in this email: ${SITE}/account#email`, `Turn off these emails: ${p.unsub}`);

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${BG};font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden">${esc(counts.join(", ") || "Your GradRise update")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG}"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:${NAVY};border-radius:16px;padding:20px 22px">
  <div style="font-size:14px;font-weight:800;color:#fff">Grad<span style="color:${MINT}">Rise</span> <span style="font-weight:500;color:#C9D2E6">${nice(p.today)}</span></div>
  <div style="font-size:22px;font-weight:800;color:#fff;margin-top:8px">${p.weekly ? "Your week" : "Morning"}${p.name ? `, ${esc(p.name.split(" ")[0])}` : ""}.</div>
  ${counts.length ? `<div style="margin-top:10px">${counts.map((c) => pill(esc(c), ["rgba(255,255,255,.12)", "#fff"])).join(" ")}</div>` : ""}
</td></tr>
${rows.join("")}
<tr><td align="center" style="padding:22px"><a href="${SITE}/feed" style="display:inline-block;background:${NAVY};color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 20px;border-radius:12px">Open my feed</a></td></tr>
<tr><td style="padding:4px 22px 28px;font-size:12px;line-height:1.6;color:#8A94A8;text-align:center">
  You get this because you turned on email updates at GradRise.<br>
  <a href="${SITE}/account#email" style="color:#8A94A8">Choose what's in this email</a> &nbsp;|&nbsp; <a href="${SITE}/onboarding" style="color:#8A94A8">Change your paths and cities</a> &nbsp;|&nbsp; <a href="${p.unsub}" style="color:#8A94A8">Turn off these emails</a>
</td></tr>
</table></td></tr></table></body></html>`;
  return { html, text: text.join("\n") };
}
