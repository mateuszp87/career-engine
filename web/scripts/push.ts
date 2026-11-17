// Phone and browser notifications: new student roles at big firms (and companies you follow) that fit your levels.
// Runs after each job fetch but only sends after the afternoon one: one notification per device a day at most,
// and only when there's something new since the last one. Devices the browser says are gone (404/410) are removed.
//
//   SUPABASE_URL, SUPABASE_SERVICE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   required
//   DRY_RUN=1   work out every notification and print it, send nothing
//   FORCE=1     send now, whatever the time of day (still once per 20 hours per device)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import webpush from "web-push";
import { makeCtx, passes, score } from "../src/lib/score";
import { PROFILE_DEFAULTS } from "../src/lib/store";
import { EMPTY_FILTERS, type Company, type Job, type Path, type Profile } from "../src/lib/types";

const SB = process.env.SUPABASE_URL ?? "", KEY = process.env.SUPABASE_SERVICE_KEY ?? "";
const PUB = process.env.VAPID_PUBLIC_KEY ?? "", PRIV = process.env.VAPID_PRIVATE_KEY ?? "";
const DRY = !!process.env.DRY_RUN;
const DATA = path.join(__dirname, "..", "data");
const load = <T,>(f: string): T => {
  const gz = path.join(DATA, `${f}.gz`);
  return JSON.parse(fs.existsSync(gz) ? zlib.gunzipSync(fs.readFileSync(gz)).toString("utf8") : fs.readFileSync(path.join(DATA, f), "utf8"));
};
async function sb<T>(p: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SB}${p}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!r.ok) throw new Error(`Supabase ${p.split("?")[0]} said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
interface Sub { endpoint: string; user_id: string; p256dh: string; auth: string; created: string; last_sent: string | null }

async function main() {
  if (!SB || !KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are needed");
  if (!PUB || !PRIV) { console.log("VAPID keys aren't set yet, so notifications are off. Nothing sent."); return; }
  // Once a day: only after the afternoon fetch (it lands around 4-5pm Pacific), unless run by hand
  const hourUTC = new Date().getUTCHours();
  if (!process.env.FORCE && hourUTC > 5 && hourUTC < 23) { console.log(`Notifications go out once a day after the afternoon fetch; it's ${hourUTC}:00 UTC, so not now.`); return; }
  webpush.setVapidDetails("mailto:hello@gradrise.app", PUB, PRIV);
  const subs = await sb<Sub[]>("/rest/v1/push_subs?select=*");
  console.log(`${subs.length} devices have notifications on`);
  if (!subs.length) return;
  const jobs = load<Job[]>("jobs.json"), paths = load<Path[]>("paths.json"), companies = load<Record<string, Company>>("companies.json");
  const now = Date.now();
  let sent = 0, quiet = 0, gone = 0;

  const profiles = new Map<string, Profile | null>();
  for (const s of subs) {
    if (s.last_sent && now - Date.parse(s.last_sent) < 20 * 3600e3) { quiet++; continue; }
    if (!profiles.has(s.user_id)) {
      const rows = await sb<{ value: Profile }[]>(`/rest/v1/user_state?user_id=eq.${s.user_id}&key=eq.ce.profile&select=value`);
      profiles.set(s.user_id, rows[0]?.value ? { ...PROFILE_DEFAULTS, ...rows[0].value } : null);
    }
    const profile = profiles.get(s.user_id);
    if (!profile) { quiet++; continue; }
    // New since the last notification (or since the device turned them on), at big firms or followed companies
    const since = new Date(Date.parse(s.last_sent ?? s.created) - 86400e3).toISOString().slice(0, 10);
    const follow = new Set(profile.companies.map((c) => c.toLowerCase()));
    const ctx = makeCtx(profile, paths, null);
    const filters = { ...EMPTY_FILTERS, levels: profile.levels, hideNoSponsor: !!profile.needsSponsorship, usOnly: profile.usOnly ?? true };
    const hits = jobs
      .filter((j) => j.level && j.firstSeen > since && j.freshness !== "repost" && (companies[j.companySlug]?.known || follow.has(j.company.toLowerCase())) && passes(j, filters, ctx, new Date()))
      .map((j) => score(j, ctx))
      .filter((x) => x.group)
      .sort((a, b) => b.fit - a.fit);
    if (!hits.length) { quiet++; continue; }
    const firms = [...new Set(hits.map((h) => h.company))];
    const title = hits.length === 1 ? `New at ${hits[0].company}` : `${hits.length} new roles at big firms`;
    const body = hits.length === 1 ? hits[0].title : `${firms.slice(0, 3).join(", ")}${firms.length > 3 ? ` and ${firms.length - 3} more` : ""}. Top match: ${hits[0].title}`;
    const url = hits.length === 1 ? `/jobs/${hits[0].id}` : "/feed?tab=big";
    if (DRY) { console.log(`[dry run] ${s.user_id.slice(0, 8)}: ${title} | ${body}`); continue; }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, url }), { TTL: 12 * 3600 });
      await sb(`/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "PATCH", body: JSON.stringify({ last_sent: new Date().toISOString() }) });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await sb(`/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE" });
        gone++;
      } else console.log(`couldn't send to one device: ${code ?? ""} ${(e as Error).message.slice(0, 120)}`);
    }
  }
  console.log(`sent ${sent}, nothing new or too soon for ${quiet}, removed ${gone} devices that turned notifications off`);
}

main().catch((e) => { console.error(e); process.exit(1); });
