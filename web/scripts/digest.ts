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
import { calendarItems, firmTimings, sureOf, SURE } from "../src/lib/calitems";
import { makeCtx, passes, score } from "../src/lib/score";
import { PROFILE_DEFAULTS, type Application, type CalItem, type Contact } from "../src/lib/store";
import { EMPTY_FILTERS, type Company, type Job, type Path, type Profile, type Season } from "../src/lib/types";
import { headsUp } from "../src/lib/openings";
import { digestEmail } from "../src/lib/digestEmail";
import { myPlaybooks, timeline } from "../src/lib/playbooks";

const SB = process.env.SUPABASE_URL ?? "", KEY = process.env.SUPABASE_SERVICE_KEY ?? "", RESEND = process.env.RESEND_API_KEY ?? "";
const DRY = !!process.env.DRY_RUN, ONLY = (process.env.ONLY_EMAIL ?? "").toLowerCase();
const SITE = "https://gradrise.app";
const REACH_RANK: Record<string, number> = { student: 0, open: 1, stretch: 2, reach: 3 };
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

async function sb<T>(p: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SB}${p}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!r.ok) throw new Error(`Supabase ${p.split("?")[0]} said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

type Section = "new" | "closing" | "today" | "timeline" | "big" | "soon";
interface Settings { freq?: "daily" | "weekly" | "off"; skip?: Section[]; max?: number; soonFrom?: "follow" | "fields" | "industries" }
interface Row { user_id: string; key: string; value: unknown }

async function main() {
  if (!SB || !KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are needed");
  if (!RESEND && !DRY) throw new Error("RESEND_API_KEY is needed (or set DRY_RUN=1)");
  // Never send an email whose unsubscribe link wouldn't work
  const probe = await fetch(`${SB}/rest/v1/rpc/digest_unsubscribe`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ feed_token: "00000000-0000-0000-0000-000000000000" }) });
  if (!probe.ok && !DRY) throw new Error("The unsubscribe function isn't in the database yet (run the last part of supabase/schema.sql). Not sending.");
  const jobs = load<Job[]>("jobs.json"), paths = load<Path[]>("paths.json"), seasons = load<Season[]>("seasons.json");
  const names = Object.fromEntries(paths.map((p) => [p.id, p.name]));
  const companies = load<Record<string, Company>>("companies.json");
  const firms = firmTimings(companies);
  const books = load<{ playbooks: import("../src/lib/playbooks").Playbook[] }>("playbooks.json").playbooks;

  const settings = await sb<Row[]>(`/rest/v1/user_state?key=eq.ce.digest&select=user_id,value`);
  const due = settings.filter((r) => {
    const f = (r.value as Settings)?.freq;
    return f === "daily" || (f === "weekly" && weekdayPT === "Mon");
  });
  console.log(`${settings.length} students have email settings, ${due.length} due today (${weekdayPT})`);
  let sent = 0, skipped = 0;

  for (const { user_id: uid } of due) {
    try {
      const rows = await sb<Row[]>(`/rest/v1/user_state?user_id=eq.${uid}&key=in.(ce.profile,ce.apps,ce.cal,ce.contacts,ce.digest.sent,ce.timing,ce.hide)&select=key,value`);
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
      // Roles and companies this student hid from their feed stay out of their email too
      const hid = (v["ce.hide"] as { jobs?: string[]; companies?: string[] }) ?? {};
      const hidJobs = new Set(hid.jobs ?? []), hidCos = new Set(hid.companies ?? []);
      let fresh = profile ? jobs
        .filter((j) => j.firstSeen > since && j.freshness !== "repost" && !savedIds.has(j.id) && !hidJobs.has(j.id) && !hidCos.has(j.companySlug) && passes(j, filters, ctx, new Date()))
        .map((j) => score(j, ctx))
        .filter((s) => s.group === "Strong match" || s.group === "Your paths, other cities")
        // Strong matches first, roles built for students ahead of stretches, and no more than 2 from one company
        .sort((a, b) => (a.group !== b.group ? (a.group === "Strong match" ? -1 : 1) : (REACH_RANK[a.reach] - REACH_RANK[b.reach]) || b.fit - a.fit))
        .filter((j, _, all) => all.filter((x) => x.company === j.company).indexOf(j) < 2)
        .slice(0, 8) : [];

      // Saved roles inside their closing window
      let closing = apps.filter((a) => a.stage === "Saved").flatMap((a) => {
        const stated = a.closes || (a.est?.c === "high" ? a.est.d : "");
        if (stated && stated >= todayPT && stated <= addDays(todayPT, 7)) return [{ a, when: stated === todayPT ? "Closes today" : `Closes ${nice(stated)}`, how: "Date from the posting." }];
        if (!stated && a.est?.c === "medium" && a.est.d <= addDays(todayPT, 10)) return [{ a, when: `Likely closes around ${nice(a.est.d)}`, how: a.est.why }];
        if (!stated && a.est?.rolling && a.savedOn <= addDays(todayPT, -3)) return [{ a, when: "Rolling review, still not applied", how: "Earlier applications get read first." }];
        return [];
      }).slice(0, 6);

      // Today's plan: apply days, interviews, follow-ups, networking nudges due today, and tomorrow's interviews
      const all = calendarItems((v["ce.cal"] as CalItem[]) ?? [], profile, (v["ce.contacts"] as Contact[]) ?? [], seasons, names, todayPT, false, firms, books, (v["ce.timing"] as never) ?? {});
      let todo = all.filter((i) => (i.date === todayPT && i.kind !== "season" && (!i.id.startsWith("net:") || weekdayPT === "Mon")) || (i.kind === "interview" && i.date === addDays(todayPT, 1))).slice(0, 8);

      // Mondays: new student roles at big firms this week, and companies/paths that usually open soon
      const monday = weekdayPT === "Mon";
      const follow = new Set((profile?.companies ?? []).map((c) => c.toLowerCase()));
      const shown = new Set(fresh.map((j) => j.id));
      let big = monday && profile ? jobs
        .filter((j) => j.level && j.firstSeen > addDays(todayPT, -7) && j.freshness !== "repost" && !shown.has(j.id) && !savedIds.has(j.id) && !hidJobs.has(j.id) && !hidCos.has(j.companySlug)
          && (companies[j.companySlug]?.known || follow.has(j.company.toLowerCase())) && passes(j, filters, ctx, new Date()))
        .map((j) => score(j, ctx)).sort((a, b) => b.fit - a.fit).slice(0, 6) : [];
      // Recruiting timeline, read from the student's own calendar so anything they moved shows its new day and
      // anything they took off never comes back here. Mondays and Thursdays for daily readers, every weekly email.
      const dow = new Date(`${todayPT}T12:00:00Z`).getUTCDay();
      const weeklyReader = (due.find((r) => r.user_id === uid)?.value as Settings)?.freq === "weekly";
      const soon = addDays(todayPT, 14);
      const steps = new Map(myPlaybooks(profile, (v["ce.timing"] as never) ?? {}, books, todayPT).flatMap((m) => timeline(m, todayPT)).map((s) => [s.id, s]));
      const todoIds = new Set(todo.map((i) => i.id));
      let coming = weeklyReader || dow === 1 || dow === 4
        ? all.filter((i) => /^(pb|co):/.test(i.id) && i.date > todayPT && i.date <= soon && !todoIds.has(i.id)).slice(0, 3).map((i) => {
            const st = steps.get(i.id.split(":").slice(0, 4).join(":"));
            const su = sureOf(i);
            return { id: i.id, sure: su ? SURE[su].label : undefined, field: st ? st.pb.name : "Company timing", title: i.title, tip: st?.phase.tip ?? "An estimate from past seasons. Check their careers page around then.", now: false, start: i.date, end: i.date };
          })
        : [];
      // Opening soon: only companies they follow, never one they hid, and never something already on (or taken off) their calendar
      const onCal = new Set(((v["ce.cal"] as CalItem[]) ?? []).filter((i) => i.id.startsWith("co:")).map((i) => i.id.split(":")[1]));
      for (const i of all) if (i.id.startsWith("co:") && i.date <= soon) onCal.add(i.id.split(":")[1]);
      // Who counts is the student's choice: companies they follow, plus big names in their fields, plus their industries
      const from = (due.find((r) => r.user_id === uid)?.value as Settings)?.soonFrom ?? "industries";
      const scope = { fields: from !== "follow", industries: from === "industries" ? profile?.industries ?? [] : [] };
      // Mondays: the full list. Other days: only a company they follow that opened since the last email.
      let heads = profile ? headsUp(profile, companies, seasons, (id) => names[id] ?? id, new Date(`${todayPT}T12:00:00Z`), 45, scope)
        .filter((h) => h.kind !== "path" && h.slug && !hidCos.has(h.slug) && !onCal.has(h.slug) && (monday || (h.kind === "opened" && h.date > since && follow.has((h.company ?? "").toLowerCase()))))
        .sort((a, b) => Number(!follow.has((a.company ?? "").toLowerCase())) - Number(!follow.has((b.company ?? "").toLowerCase())) || a.date.localeCompare(b.date)).slice(0, 5) : [];

      // Sections the student switched off on their account page
      const skip = new Set(((due.find((r) => r.user_id === uid)?.value as Settings)?.skip) ?? []);
      const keep = <T,>(k: Section, xs: T[]) => (skip.has(k) ? [] : xs);
      const max = Math.min(8, Math.max(2, (due.find((r) => r.user_id === uid)?.value as Settings)?.max ?? 8));
      fresh = keep("new", fresh).slice(0, max); closing = keep("closing", closing); todo = keep("today", todo);
      big = keep("big", big); heads = keep("soon", heads); coming = keep("timeline", coming);

      if (!fresh.length && !closing.length && !todo.length && !big.length && !heads.length && !coming.length) { skipped++; continue; }

      // The private calendar token doubles as the one-click unsubscribe token
      let tok = (await sb<{ token: string }[]>(`/rest/v1/cal_tokens?user_id=eq.${uid}&select=token`))[0]?.token;
      if (!tok) tok = (await sb<{ token: string }[]>(`/rest/v1/cal_tokens`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid }) }))[0].token;

      const who = [...new Set(fresh.map((j) => j.company))];
      const named = who.length ? `: ${who.slice(0, 2).join(", ")}${who.length > 2 ? " and more" : ""}` : "";
      const subject = fresh.length ? `${fresh.length} new ${fresh.length === 1 ? "role" : "roles"} for you${named}${closing.length ? ` (${closing.length} saved closing soon)` : ""}` : closing.length ? `${closing.length} saved ${closing.length === 1 ? "role closes" : "roles close"} soon` : big.length ? `${big.length} new ${big.length === 1 ? "role" : "roles"} at big firms this week` : todo.length ? "Your plan for today" : "Who's opening soon";
      const weekly = (due.find((r) => r.user_id === uid)?.value as Settings)?.freq === "weekly";
      const { html, text } = digestEmail({ name: profile?.name ?? "", today: todayPT, weekly, fresh, closing, todo, big, heads, coming, unsub: `${SITE}/api/unsubscribe?t=${tok}` });
      if (DRY) { console.log(`[dry run] ${email.replace(/^(.).*@/, "$1***@")}: ${subject}`); continue; }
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
