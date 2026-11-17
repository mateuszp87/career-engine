// The GradRise email: new roles that match you, saved roles about to close, and what's on today.
// Runs every morning from GitHub Actions. Only for students who turned it on (user_state "ce.digest").
// Uses the same scoring as the site, so the email and the feed always agree.
//
//   SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY   required
//   DRY_RUN=1        build every email and print a summary, send nothing
//   ONLY_EMAIL=x@y   send to this one address only (for testing)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { calendarItems } from "../src/lib/calitems";
import { makeCtx, passes, score } from "../src/lib/score";
import { PROFILE_DEFAULTS, type Application, type CalItem, type Contact } from "../src/lib/store";
import { EMPTY_FILTERS, type Company, type Job, type Path, type Profile, type Scored, type Season } from "../src/lib/types";
import { headsUp, type Heads } from "../src/lib/openings";

const SB = process.env.SUPABASE_URL ?? "", KEY = process.env.SUPABASE_SERVICE_KEY ?? "", RESEND = process.env.RESEND_API_KEY ?? "";
const DRY = !!process.env.DRY_RUN, ONLY = (process.env.ONLY_EMAIL ?? "").toLowerCase();
const SITE = "https://gradrise.app";
const DATA = path.join(__dirname, "..", "data");
// The big files ship gzipped (name.json.gz); small ones are plain
const load = <T,>(f: string): T => {
  const gz = path.join(DATA, `${f}.gz`);
  return JSON.parse(fs.existsSync(gz) ? zlib.gunzipSync(fs.readFileSync(gz)).toString("utf8") : fs.readFileSync(path.join(DATA, f), "utf8"));
};

// The student's calendar day in Pacific time (the job runs early morning there)
const todayPT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
const weekdayPT = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short" }).format(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function sb<T>(p: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SB}${p}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!r.ok) throw new Error(`Supabase ${p.split("?")[0]} said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

interface Settings { freq?: "daily" | "weekly" | "off" }
interface Row { user_id: string; key: string; value: unknown }

function build(name: string, fresh: Scored[], closing: { a: Application; when: string; how: string }[], todo: CalItem[], token: string,
  big: Scored[] = [], heads: Heads[] = []) {
  const unsub = `${SITE}/api/unsubscribe?t=${token}`;
  const btn = (href: string, label: string) => `<a href="${href}" style="display:inline-block;background:#2f5bea;color:#fff;text-decoration:none;font-weight:600;padding:10px 16px;border-radius:10px">${label}</a>`;
  const sec = (title: string, body: string) => `<h2 style="font-size:16px;margin:28px 0 8px;color:#14213d">${title}</h2>${body}`;
  const html: string[] = [`<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#14213d;font-size:15px;line-height:1.5">`,
    `<p style="font-size:13px;color:#5a6680;margin:0 0 4px">GradRise, ${nice(todayPT)}</p>`,
    `<h1 style="font-size:22px;margin:0 0 4px">Morning${name ? `, ${esc(name)}` : ""}.</h1>`];
  const text: string[] = [`GradRise, ${nice(todayPT)}`, ""];

  if (todo.length) {
    html.push(sec("Today", `<ul style="padding-left:18px;margin:0">${todo.map((i) => `<li style="margin:4px 0">${esc(i.title)}${i.start ? ` at ${new Date(i.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })} PT` : ""}</li>`).join("")}</ul>`));
    text.push("TODAY", ...todo.map((i) => `- ${i.title}`), "");
  }
  if (closing.length) {
    html.push(sec("Saved roles closing soon", `<ul style="padding-left:18px;margin:0">${closing.map(({ a, when, how }) => `<li style="margin:6px 0"><a href="${SITE}/jobs/${a.jobId}" style="color:#2f5bea;font-weight:600">${esc(a.title)}</a>, ${esc(a.company)}<br><span style="color:#b42318">${when}</span> <span style="color:#5a6680;font-size:13px">${how}</span></li>`).join("")}</ul>`));
    text.push("CLOSING SOON", ...closing.map(({ a, when }) => `- ${a.title}, ${a.company}: ${when} ${SITE}/jobs/${a.jobId}`), "");
  }
  if (fresh.length) {
    html.push(sec(`${fresh.length} new ${fresh.length === 1 ? "role matches" : "roles match"} you`, fresh.map((j) => {
      const est = j.closeEst?.c === "high" ? `Closes ${nice(j.closeEst.d)}` : j.closeEst?.rolling ? "Rolling, apply early" : "";
      return `<div style="border:1px solid #e3e8f0;border-radius:12px;padding:12px 14px;margin:8px 0"><a href="${SITE}/jobs/${j.id}" style="color:#14213d;font-weight:600;text-decoration:none">${esc(j.title)}</a><div style="color:#5a6680;font-size:13px">${esc(j.company)}${j.location ? `, ${esc(j.location.slice(0, 60))}` : ""}${est ? ` · <span style="color:#b42318">${est}</span>` : ""}</div></div>`;
    }).join("")));
    text.push("NEW MATCHES", ...fresh.map((j) => `- ${j.title}, ${j.company} ${SITE}/jobs/${j.id}`), "");
  }
  // Monday extras: what big firms posted this week, and who usually opens soon
  if (big.length) {
    html.push(sec("Posted at big firms this week", `<ul style="padding-left:18px;margin:0">${big.map((j) => `<li style="margin:6px 0"><a href="${SITE}/jobs/${j.id}" style="color:#2f5bea;font-weight:600">${esc(j.title)}</a>, ${esc(j.company)}</li>`).join("")}</ul><p style="margin:6px 0 0"><a href="${SITE}/feed?tab=big" style="color:#2f5bea">See all on the Big firms tab</a></p>`));
    text.push("POSTED AT BIG FIRMS THIS WEEK", ...big.map((j) => `- ${j.title}, ${j.company} ${SITE}/jobs/${j.id}`), "");
  }
  if (heads.length) {
    html.push(sec("Opening soon", `<ul style="padding-left:18px;margin:0">${heads.map((h) => `<li style="margin:6px 0">${esc(h.text)}</li>`).join("")}</ul>`));
    text.push("OPENING SOON", ...heads.map((h) => `- ${h.text}`), "");
  }
  html.push(`<p style="margin:24px 0">${btn(`${SITE}/feed`, "Open my feed")}</p>`,
    `<p style="font-size:12px;color:#8a94a8;margin-top:32px">You get this because you turned on email updates at GradRise. <a href="${unsub}" style="color:#8a94a8">Turn off these emails</a> · <a href="${SITE}/account" style="color:#8a94a8">Change how often</a></p></div>`);
  text.push(`Open your feed: ${SITE}/feed`, "", `Turn off these emails: ${unsub}`);
  return { html: html.join(""), text: text.join("\n") };
}

async function main() {
  if (!SB || !KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are needed");
  if (!RESEND && !DRY) throw new Error("RESEND_API_KEY is needed (or set DRY_RUN=1)");
  // Never send an email whose unsubscribe link wouldn't work
  const probe = await fetch(`${SB}/rest/v1/rpc/digest_unsubscribe`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ feed_token: "00000000-0000-0000-0000-000000000000" }) });
  if (!probe.ok && !DRY) throw new Error("The unsubscribe function isn't in the database yet (run the last part of supabase/schema.sql). Not sending.");
  const jobs = load<Job[]>("jobs.json"), paths = load<Path[]>("paths.json"), seasons = load<Season[]>("seasons.json");
  const names = Object.fromEntries(paths.map((p) => [p.id, p.name]));
  const companies = load<Record<string, Company>>("companies.json");

  const settings = await sb<Row[]>(`/rest/v1/user_state?key=eq.ce.digest&select=user_id,value`);
  const due = settings.filter((r) => {
    const f = (r.value as Settings)?.freq;
    return f === "daily" || (f === "weekly" && weekdayPT === "Mon");
  });
  console.log(`${settings.length} students have email settings, ${due.length} due today (${weekdayPT})`);
  let sent = 0, skipped = 0;

  for (const { user_id: uid } of due) {
    try {
      const rows = await sb<Row[]>(`/rest/v1/user_state?user_id=eq.${uid}&key=in.(ce.profile,ce.apps,ce.cal,ce.contacts,ce.digest.sent)&select=key,value`);
      const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      const user = await sb<{ email?: string }>(`/auth/v1/admin/users/${uid}`);
      const email = (user.email ?? "").toLowerCase();
      if (!email || (ONLY && email !== ONLY)) { skipped++; continue; }
      const raw = v["ce.profile"] as Profile | undefined;
      const profile: Profile | null = raw ? { ...PROFILE_DEFAULTS, ...raw } : null;
      const apps = (v["ce.apps"] as Application[] | undefined) ?? [];
      const since = ((v["ce.digest.sent"] as { last?: string } | undefined)?.last) ?? addDays(todayPT, -7);
      if (since >= todayPT) { skipped++; continue; } // already sent today

      // New roles since the last email that land in their top two feed groups, not already saved, not reposts
      const ctx = makeCtx(profile, paths, null);
      const filters = { ...EMPTY_FILTERS, levels: profile?.levels ?? [], hideNoSponsor: !!profile?.needsSponsorship, usOnly: profile?.usOnly ?? true };
      const savedIds = new Set(apps.map((a) => a.jobId));
      const fresh = profile ? jobs
        .filter((j) => j.firstSeen > since && j.freshness !== "repost" && !savedIds.has(j.id) && passes(j, filters, ctx, new Date()))
        .map((j) => score(j, ctx))
        .filter((s) => s.group === "Strong match" || s.group === "Your paths, other cities")
        .sort((a, b) => (a.group === b.group ? b.fit - a.fit : a.group === "Strong match" ? -1 : 1))
        .slice(0, 8) : [];

      // Saved roles inside their closing window
      const closing = apps.filter((a) => a.stage === "Saved").flatMap((a) => {
        const stated = a.closes || (a.est?.c === "high" ? a.est.d : "");
        if (stated && stated >= todayPT && stated <= addDays(todayPT, 7)) return [{ a, when: stated === todayPT ? "Closes today" : `Closes ${nice(stated)}`, how: "Date from the posting." }];
        if (!stated && a.est?.c === "medium" && a.est.d <= addDays(todayPT, 10)) return [{ a, when: `Likely closes around ${nice(a.est.d)}`, how: a.est.why }];
        if (!stated && a.est?.rolling && a.savedOn <= addDays(todayPT, -3)) return [{ a, when: "Rolling review, still not applied", how: "Earlier applications get read first." }];
        return [];
      }).slice(0, 6);

      // Today's plan: apply days, interviews, follow-ups, networking nudges due today, and tomorrow's interviews
      const all = calendarItems((v["ce.cal"] as CalItem[]) ?? [], profile, (v["ce.contacts"] as Contact[]) ?? [], seasons, names, todayPT);
      const todo = all.filter((i) => (i.date === todayPT && i.kind !== "season" && (!i.id.startsWith("net:") || weekdayPT === "Mon")) || (i.kind === "interview" && i.date === addDays(todayPT, 1))).slice(0, 8);

      // Mondays: new student roles at big firms this week, and companies/paths that usually open soon
      const monday = weekdayPT === "Mon";
      const follow = new Set((profile?.companies ?? []).map((c) => c.toLowerCase()));
      const shown = new Set(fresh.map((j) => j.id));
      const big = monday && profile ? jobs
        .filter((j) => j.level && j.firstSeen > addDays(todayPT, -7) && j.freshness !== "repost" && !shown.has(j.id) && !savedIds.has(j.id)
          && (companies[j.companySlug]?.known || follow.has(j.company.toLowerCase())) && passes(j, filters, ctx, new Date()))
        .map((j) => score(j, ctx)).sort((a, b) => b.fit - a.fit).slice(0, 6) : [];
      const heads = monday ? headsUp(profile, companies, seasons, (id) => names[id] ?? id, new Date(`${todayPT}T12:00:00Z`)).slice(0, 6) : [];

      if (!fresh.length && !closing.length && !todo.length && !big.length && !heads.length) { skipped++; continue; }

      // The private calendar token doubles as the one-click unsubscribe token
      let tok = (await sb<{ token: string }[]>(`/rest/v1/cal_tokens?user_id=eq.${uid}&select=token`))[0]?.token;
      if (!tok) tok = (await sb<{ token: string }[]>(`/rest/v1/cal_tokens`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid }) }))[0].token;

      const subject = fresh.length ? `${fresh.length} new ${fresh.length === 1 ? "role" : "roles"} for you${closing.length ? `, ${closing.length} closing soon` : ""}` : closing.length ? `${closing.length} saved ${closing.length === 1 ? "role closes" : "roles close"} soon` : big.length ? `${big.length} new ${big.length === 1 ? "role" : "roles"} at big firms this week` : todo.length ? "Your plan for today" : "Who's opening soon";
      const { html, text } = build(profile?.name ?? "", fresh, closing, todo, tok, big, heads);
      if (DRY) { console.log(`[dry run] ${email}: ${subject}`); continue; }
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "GradRise <updates@gradrise.app>", to: [email], subject, html, text, reply_to: "hello@gradrise.app",
          headers: { "List-Unsubscribe": `<${SITE}/api/unsubscribe?t=${tok}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        }),
      });
      if (!r.ok) throw new Error(`Resend said ${r.status}: ${(await r.text()).slice(0, 200)}`);
      await sb(`/rest/v1/user_state`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: uid, key: "ce.digest.sent", value: { last: todayPT }, updated_at: new Date().toISOString() }) });
      sent++;
    } catch (e) {
      console.log(`couldn't do one student: ${(e as Error).message}`);
    }
  }
  console.log(`sent ${sent}, skipped ${skipped} (nothing new, or already sent today)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
