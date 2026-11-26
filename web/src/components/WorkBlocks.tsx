"use client";
// Work blocks: a few short calendar invites a week for applying, reaching out, and following up.
// Settings sync to the account; a job books and sends the invites. Yes keeps a block, No moves it.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@/lib/auth";
import { BLOCK_DEFAULTS, TIME_LABEL, whenLabel, type Block, type BlockKind, type BlockSettings, type BlockTime } from "@/lib/blocks";
import { useBlockSettings } from "@/lib/store";
import { supabase } from "@/lib/supabase";

const KINDS: [BlockKind, string][] = [["apply", "Applying"], ["network", "Reaching out"], ["follow-up", "Following up"]];
const STATUS: Record<Block["status"], [string, string]> = {
  sent: ["Waiting on your answer", "var(--muted)"],
  accepted: ["On your calendar", "var(--accent)"],
  declined: ["You said no, moving it", "var(--muted)"],
  replaced: ["Moved", "var(--muted)"],
  done: ["Done", "var(--good)"],
  cancelled: ["Removed", "var(--muted)"],
};

export default function WorkBlocks() {
  const { user, enabled, ready } = useUser();
  const [raw, setRaw] = useBlockSettings();
  const s = { ...BLOCK_DEFAULTS, ...raw };
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [now, setNow] = useState(0); // set when blocks load, so render stays pure

  const save = (patch: BlockSettings) => setRaw({ ...raw, ...patch, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || BLOCK_DEFAULTS.tz });

  const load = useCallback(async () => {
    const sb = supabase();
    if (!sb || !user) return;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const { data } = await sb.from("work_blocks").select("id,ref,title,kind,link,starts,ends,seq,status,rsvp_token").gte("starts", since).order("starts").limit(40);
    setNow(Date.now());
    setBlocks((data as Block[] | null) ?? []);
  }, [user]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the database once signed in
  useEffect(() => { load(); }, [load]);

  const markDone = async (b: Block) => {
    const sb = supabase();
    if (!sb) return;
    setBlocks((bs) => bs?.map((x) => (x.id === b.id ? { ...x, status: "done" } : x)) ?? null);
    await sb.from("work_blocks").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", b.id);
  };

  // This week's score: the last 7 days plus what's coming in the next 7, without moved or removed ones
  const shown = useMemo(() => (blocks ?? []).filter((b) => b.status !== "replaced" && b.status !== "cancelled"), [blocks]);
  const done = shown.filter((b) => b.status === "done").length;
  const past = shown.filter((b) => Date.parse(b.ends) < now && b.status !== "declined");

  if (!enabled || !ready) return null;
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <section className="panel space-y-4 p-5" id="work-blocks">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Work blocks</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">A few short blocks a week for the stuff that gets you hired: applying, reaching out, following up. Each one shows up as a calendar invite. Say Yes and it stays. Say No and we find another time.</p>
        </div>
        {user && (
          <div className="flex rounded-xl border border-line bg-card p-0.5" role="radiogroup" aria-label="Work blocks on or off">
            {[true, false].map((v) => (
              <button key={String(v)} role="radio" aria-checked={!!s.on === v} onClick={() => save({ on: v })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${!!s.on === v ? "bg-accent-soft text-accent" : "text-muted"}`}>{v ? "On" : "Off"}</button>
            ))}
          </div>
        )}
      </div>

      {!user ? (
        <Link href="/account" className="btn btn-primary">Sign in to get work blocks</Link>
      ) : s.on ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm font-semibold">How many a week</div>
              <div className="mt-1.5 flex items-center gap-3">
                <button className="btn !px-3 !py-1" aria-label="Fewer" disabled={s.perWeek <= 1} onClick={() => save({ perWeek: s.perWeek - 1 })}>−</button>
                <span className="tabular w-6 text-center text-lg font-semibold">{s.perWeek}</span>
                <button className="btn !px-3 !py-1" aria-label="More" disabled={s.perWeek >= 7} onClick={() => save({ perWeek: s.perWeek + 1 })}>+</button>
              </div>
              {s.perWeek > 5 && <p className="mt-1 text-xs text-muted">That&apos;s a lot. Most people keep up with 3 to 5. Never more than one a day.</p>}
            </div>
            <div>
              <div className="text-sm font-semibold">How long</div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {([30, 45, 60] as const).map((m) => <button key={m} className={`chip !px-3 !py-1.5 !text-sm ${s.minutes === m ? "chip-on" : ""}`} aria-pressed={s.minutes === m} onClick={() => save({ minutes: m })}>{m} min</button>)}
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold">When</div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(Object.keys(TIME_LABEL) as BlockTime[]).map((t) => (
                  <button key={t} className={`chip !px-3 !py-1.5 !text-sm ${s.times.includes(t) ? "chip-on" : ""}`} aria-pressed={s.times.includes(t)}
                    onClick={() => { const next = toggle(s.times, t) as BlockTime[]; if (next.length) save({ times: next }); }}>{TIME_LABEL[t]}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold">For</div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {KINDS.map(([k, label]) => (
                  <button key={k} className={`chip !px-3 !py-1.5 !text-sm ${s.kinds.includes(k) ? "chip-on" : ""}`} aria-pressed={s.kinds.includes(k)}
                    onClick={() => { const next = toggle(s.kinds, k) as BlockKind[]; if (next.length) save({ kinds: next }); }}>{label}</button>
                ))}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted">Invites go to {user.email}. Saved roles with the closest deadlines come first. Apply early and the block marks itself done and leaves your calendar.</p>

          <div className="border-t border-line pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold">Your blocks</h3>
              {past.length > 0 && <span className="text-sm text-muted"><b className="text-ink">{done} of {past.length}</b> done so far</span>}
            </div>
            {past.length > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((done / past.length) * 100)}%` }} /></div>}
            {blocks === null ? <p className="mt-2 text-sm text-muted">Loading…</p> : !shown.length ? (
              <p className="mt-2 text-sm text-muted">Your first invites show up in your inbox within a few hours. Save a few roles so there&apos;s something to book.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {shown.map((b) => {
                  const [label, color] = STATUS[b.status];
                  const over = Date.parse(b.ends) < now;
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                      <span className="tabular w-36 shrink-0 text-muted">{whenLabel(b.starts, s.tz)}</span>
                      <span className="min-w-0 flex-1">{b.link ? <a className="hover:text-accent" href={b.link} target={b.link.startsWith("https://gradrise.app") ? undefined : "_blank"} rel="noopener noreferrer">{b.title}</a> : b.title}</span>
                      <span className="chip" style={{ color, borderColor: "currentColor" }}>{over && (b.status === "sent" || b.status === "accepted") ? "How'd it go?" : label}</span>
                      {(b.status === "sent" || b.status === "accepted") && <button className="btn !px-3 !py-1 !text-xs" onClick={() => markDone(b)}>I did it</button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">Off. Turn it on to pick how many, when, and what for.</p>
      )}
    </section>
  );
}
