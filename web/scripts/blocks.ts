// Work blocks: books the student's next few blocks of real job-search work and emails each one as a calendar
// invite they can say Yes or No to. Runs every few hours from GitHub Actions.
//   - A No (or Maybe) gets rebooked at the next good time, at most twice for the same thing.
//   - If they apply before the block, it's marked done and the invite is pulled from their calendar.
//   - Never more than the weekly number they picked, never two on one day.
//   - If they linked their own calendar, never on top of something there. If something new lands on a block
//     already sent, the block moves to the next free time.
//
//   SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY   required
//   DRY_RUN=1        plan everything and print it, send and save nothing
//   ONLY_EMAIL=x@y   only this student (for testing)
import { BLOCK_DEFAULTS, inviteICS, openSlots, spread, tasksFor, whenLabel, type Block, type BlockSettings } from "../src/lib/blocks";
import { fetchBusy, overlaps, type Span } from "../src/lib/busy";
import type { Application, Contact } from "../src/lib/store";

const SB = process.env.SUPABASE_URL ?? "", KEY = process.env.SUPABASE_SERVICE_KEY ?? "", RESEND = process.env.RESEND_API_KEY ?? "";
const DRY = !!process.env.DRY_RUN, ONLY = (process.env.ONLY_EMAIL ?? "").toLowerCase();
const SITE = "https://gradrise.app";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function sb<T>(p: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SB}${p}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!r.ok) throw new Error(`Supabase ${p.split("?")[0]} said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
const setStatus = (id: string, status: Block["status"], seq?: number) =>
  sb(`/rest/v1/work_blocks?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ status, updated_at: new Date().toISOString(), ...(seq !== undefined ? { seq } : {}) }) });

function emailFor(b: Block, minutes: number, tz: string, cancel: boolean) {
  const when = whenLabel(b.starts, tz);
  const done = `${SITE}/api/block?t=${b.rsvp_token}`;
  const open = b.link || `${SITE}/tracker`;
  const desc = cancel
    ? "You already did this one, so GradRise took it off your calendar."
    : `GradRise booked ${minutes} minutes for this. Open: ${open}\nDid it? Mark it done: ${done}\nChange how often you get these: ${SITE}/calendar`;
  const html = cancel
    ? `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;color:#14213d">You already did this, so it's off your calendar: <b>${esc(b.title)}</b>.</div>`
    : `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;color:#14213d;font-size:15px;line-height:1.5">
<p style="margin:0 0 6px;font-size:13px;color:#5a6680">GradRise work block, ${esc(when)}</p>
<h1 style="font-size:20px;margin:0 0 10px">${esc(b.title)}</h1>
<p style="margin:0 0 14px">${minutes} minutes. Say <b>Yes</b> to keep it on your calendar. Say <b>No</b> and we'll find another time.</p>
<p style="margin:0 0 18px"><a href="${open}" style="display:inline-block;background:#2f5bea;color:#fff;text-decoration:none;font-weight:600;padding:10px 16px;border-radius:10px">Open it</a>
&nbsp; <a href="${done}" style="color:#2f5bea;font-weight:600">I did it</a></p>
<p style="font-size:12px;color:#8a94a8">You get these because you turned on work blocks. <a href="${SITE}/calendar?tab=settings#work-blocks" style="color:#8a94a8">Change how many, when, or turn them off</a>.</p></div>`;
  return { desc, html, subject: cancel ? `Done, removed: ${b.title}` : `${b.title}, ${when}` };
}

async function send(b: Block, email: string, s: Required<BlockSettings>, cancel = false) {
  const { desc, html, subject } = emailFor(b, s.minutes, s.tz, cancel);
  const ics = inviteICS(b, email, desc, cancel ? "CANCEL" : "REQUEST");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "GradRise <updates@gradrise.app>", to: [email], subject, html, text: desc, reply_to: `rsvp-${b.rsvp_token}@gradrise.app`,
      attachments: [{ filename: cancel ? "cancel.ics" : "invite.ics", content: Buffer.from(ics).toString("base64"), content_type: `text/calendar; charset=UTF-8; method=${cancel ? "CANCEL" : "REQUEST"}` }],
    }),
  });
  if (!r.ok) throw new Error(`Resend said ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

interface Row { user_id: string; key: string; value: unknown }

async function main() {
  if (!SB || !KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are needed");
  if (!RESEND && !DRY) throw new Error("RESEND_API_KEY is needed (or set DRY_RUN=1)");
  const now = new Date();
  const settings = await sb<Row[]>(`/rest/v1/user_state?key=eq.ce.blocks&select=user_id,value`);
  const on = settings.filter((r) => (r.value as BlockSettings)?.on);
  console.log(`${on.length} students have work blocks on`);
  let booked = 0, cancelled = 0;

  for (const { user_id: uid, value } of on) {
    try {
      const s = { ...BLOCK_DEFAULTS, ...(value as BlockSettings) } as Required<BlockSettings>;
      s.perWeek = Math.min(7, Math.max(1, Math.round(s.perWeek)));
      if (!s.times.length) continue;
      const user = await sb<{ email?: string }>(`/auth/v1/admin/users/${uid}`);
      const email = (user.email ?? "").toLowerCase();
      if (!email || (ONLY && email !== ONLY)) continue;
      const rows = await sb<Row[]>(`/rest/v1/user_state?user_id=eq.${uid}&key=in.(ce.apps,ce.contacts,ce.busy)&select=key,value`);
      const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      const apps = (v["ce.apps"] as Application[] | undefined) ?? [];
      const contacts = (v["ce.contacts"] as Contact[] | undefined) ?? [];
      const since = new Date(now.getTime() - 30 * 86400000).toISOString();
      const blocks = await sb<Block[]>(`/rest/v1/work_blocks?user_id=eq.${uid}&starts=gte.${since}&select=*&order=starts`);
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: s.tz }).format(now);
      const tasks = tasksFor(apps, contacts, s.kinds, today, SITE);
      const wanted = new Set(tasks.map((t) => t.ref));
      const future = (b: Block) => Date.parse(b.starts) > now.getTime();
      const active = (b: Block) => b.status === "sent" || b.status === "accepted";

      // Their real calendar, if they linked one. If it can't be read, carry on as before rather than skip them.
      let busy: Span[] = [];
      const link = (v["ce.busy"] as { link?: string } | undefined)?.link;
      if (link) {
        try { busy = await fetchBusy(link, now.getTime(), now.getTime() + 9 * 86400000); }
        catch (e) { console.log(`one student: couldn't read their calendar (${(e as Error).message})`); } // no emails in logs, they can be public
      }
      // A block shows up as its own event once they say Yes, so it never counts as a clash with itself
      const mine = (b: Pick<Block, "starts" | "ends">) => (sp: Span) => Math.abs(sp[0] - Date.parse(b.starts)) < 60000 && Math.abs(sp[1] - Date.parse(b.ends)) < 60000;
      const clash = (b: Pick<Block, "starts" | "ends">) => overlaps(busy.filter((sp) => !mine(b)(sp)), Date.parse(b.starts), Date.parse(b.ends));

      // 1. Blocks that no longer need doing: they applied, followed up, or removed the role
      for (const b of blocks.filter((b) => active(b) && !wanted.has(b.ref))) {
        const applied = b.ref.startsWith("apply:") && apps.some((a) => `apply:${a.jobId}` === b.ref && a.stage !== "Saved");
        if (DRY) { console.log(`[dry] ${email.replace(/^(.).*@/, "$1***@")}: ${applied ? "done" : "cancel"} ${b.title}`); continue; }
        if (future(b)) { await send({ ...b, seq: b.seq + 1 }, email, s, true); cancelled++; }
        await setStatus(b.id, applied ? "done" : "cancelled", b.seq + 1);
      }

      // 1b. Something new landed on a block that's already out: pull it, and step 3 books it at a free time
      const moved: string[] = [];
      for (const b of blocks.filter((b) => active(b) && wanted.has(b.ref) && future(b) && clash(b))) {
        if (DRY) { console.log(`[dry] ${email.replace(/^(.).*@/, "$1***@")}: ${b.title} at ${whenLabel(b.starts, s.tz)} clashes with their calendar, moving`); continue; }
        await send({ ...b, seq: b.seq + 1 }, email, s, true);
        await setStatus(b.id, "replaced", b.seq + 1);
        b.status = "replaced";
        moved.push(b.starts);
        cancelled++;
      }

      // 2. How much room this week: rolling 7 days, counting what's already booked
      const weekEnd = now.getTime() + 7 * 86400000;
      const booked7 = blocks.filter((b) => active(b) && wanted.has(b.ref) && future(b) && Date.parse(b.starts) < weekEnd);
      const room = s.perWeek - booked7.length;
      const declines = (ref: string) => blocks.filter((b) => b.ref === ref && (b.status === "declined" || b.status === "replaced")).length;
      const busyRefs = new Set(blocks.filter((b) => (active(b) && future(b)) || b.status === "done").map((b) => b.ref));
      const todo = tasks.filter((t) => !busyRefs.has(t.ref) && declines(t.ref) < 3);
      if (room <= 0 || !todo.length) continue;

      // 3. Pick times: their preferred slots, one a day, spread out, never the exact slot they said No to
      const isFree = (iso: string) => !overlaps(busy, Date.parse(iso), Date.parse(iso) + s.minutes * 60000);
      const slots = openSlots(s, now, booked7.map((b) => b.starts), [...moved, ...blocks.filter((b) => b.status === "declined" || b.status === "replaced").map((b) => b.starts)], 7, isFree);
      const picks = spread(slots, Math.min(room, todo.length));
      const used = new Set<string>();
      for (const slot of picks) {
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: s.tz }).format(new Date(slot));
        // Most urgent task that still fits before its deadline
        const t = todo.find((x) => !used.has(x.ref) && (!x.due || day <= x.due));
        if (!t) continue;
        used.add(t.ref);
        const ends = new Date(Date.parse(slot) + s.minutes * 60000).toISOString();
        if (DRY) { console.log(`[dry] ${email.replace(/^(.).*@/, "$1***@")}: book "${t.title}" at ${whenLabel(slot, s.tz)}`); continue; }
        const [b] = await sb<Block[]>(`/rest/v1/work_blocks`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid, ref: t.ref, title: t.title, kind: t.kind, link: t.link, starts: slot, ends }) });
        try {
          await send(b, email, s);
        } catch (e) {
          await sb(`/rest/v1/work_blocks?id=eq.${b.id}`, { method: "DELETE" });
          throw e;
        }
        // A rebooked No: the old one is now history
        for (const d of blocks.filter((x) => x.ref === t.ref && x.status === "declined")) await setStatus(d.id, "replaced");
        booked++;
      }
    } catch (e) {
      console.log(`couldn't do one student: ${(e as Error).message}`);
    }
  }
  console.log(`booked ${booked}, pulled ${cancelled}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
