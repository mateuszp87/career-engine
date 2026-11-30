"use client";
// Tracker: scan Gmail or Outlook for recruiting updates and interview invites.
// Calendar: put apply blocks into real free time on Google or Outlook calendar.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/auth";
import { addEvent, busyTimes, connectGoogle, googleToken, recruitingMail, type RawMail } from "@/lib/google";
import { classify, findSlot, gmailQuery, STAGE_OF, type InboxEvent } from "@/lib/inbox";
import { forwardAddress, forwardedMail } from "@/lib/forward";
import { addEventMs, busyTimesMs, connectMicrosoft, microsoftToken, recruitingMailMs } from "@/lib/microsoft";
import { disconnect } from "@/lib/oauth";
import { STAGES, readRaw, today, useApps, useCal, useInbox, type Application, type CalItem } from "@/lib/store";

// The latest saved copy, read at the moment of writing (never one captured when the page opened)
const fresh = <T,>(key: string) => ((readRaw(key) as T | null) ?? ([] as unknown as T));

export type Kind = "google" | "microsoft";
export const P = {
  google: {
    mailName: "Gmail", calName: "Google Calendar", token: googleToken, connect: connectGoogle,
    mail: (t: string, days: number) => recruitingMail(t, gmailQuery(days)), busy: busyTimes, add: addEvent,
  },
  microsoft: {
    mailName: "Outlook", calName: "Outlook Calendar", token: microsoftToken, connect: connectMicrosoft,
    mail: (t: string, days: number) => recruitingMailMs(t, days), busy: busyTimesMs, add: addEventMs,
  },
} as const;

export function useConnections() {
  const [tokens, setTokens] = useState<Record<Kind, string | null>>({ google: null, microsoft: null });
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    Promise.all([googleToken(), microsoftToken()]).then(([google, microsoft]) => {
      setTokens({ google, microsoft });
      setChecked(true);
      // Drop ?google=1 / ?microsoft=1 so a reload doesn't re-read a stale token
      if (/[?&](google|microsoft)=1/.test(location.search)) history.replaceState(null, "", location.pathname);
    });
  }, []);
  const connected = (Object.keys(tokens) as Kind[]).filter((k) => tokens[k]);
  return { tokens, connected, checked };
}

function ConnectButtons({ next, what, missing }: { next: string; what: "mail" | "cal"; missing: Kind[] }) {
  const [err, setErr] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {missing.map((k) => (
        <button key={k} className={k === "google" && missing.length > 1 ? "btn btn-primary" : "btn"} onClick={() => P[k].connect(next).catch((e) => setErr(e.message))}>
          Connect {what === "mail" ? P[k].mailName : P[k].calName}
        </button>
      ))}
      {err && <p className="w-full text-sm text-bad">{err}</p>}
    </div>
  );
}

const TYPE_LABEL: Record<InboxEvent["type"], string> = { applied: "Application received", assessment: "Assessment", interview: "Interview", rejection: "Rejection", offer: "Offer" };
const fmtTime = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function InboxScan() {
  const { enabled } = useUser();
  const { tokens, connected, checked } = useConnections();
  const [, setApps] = useApps();
  const [, setCal] = useCal();
  const [inbox, setInbox] = useInbox();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const [fwd, setFwd] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (enabled) forwardAddress().then(setFwd).catch(() => {}); }, [enabled]);
  async function scan(quiet = false) {
    try { localStorage.setItem("ce.inbox.last", String(Date.now())); } catch { /* ignore */ }
    setBusy(true);
    setNote("");
    const errors: string[] = [];
    try {
      const known = [...new Set(fresh<Application[]>("ce.apps").map((a) => a.company))];
      const mail: RawMail[] = await forwardedMail().catch(() => []);
      for (const k of connected) {
        try { mail.push(...(await P[k].mail(tokens[k]!, 45))); } catch (e) { errors.push((e as Error).message); }
      }
      const seen = new Set(fresh<InboxEvent[]>("ce.inbox").map((e) => e.id));
      const found = mail.map((m) => classify({ ...m, known })).filter((e): e is InboxEvent => !!e && !seen.has(e.id));
      // Apply each update to the tracker: move a matching role forward, or add the company if it's new.
      // Built from the latest saved tracker at write time, and only written when something changed.
      if (found.length) {
        const apply = (curApps: Application[], curCal: CalItem[]) => {
          let next = [...curApps];
          let nextCal: CalItem[] = [...curCal];
          for (const e of [...found].sort((a, b) => a.received.localeCompare(b.received))) {
            const stage = STAGE_OF[e.type];
            const i = next.findIndex((a) => e.company && a.company.toLowerCase() === e.company.toLowerCase() && a.stage !== "Closed");
            if (i >= 0) {
              if (STAGES.indexOf(stage) > STAGES.indexOf(next[i].stage) || stage === "Closed") next[i] = { ...next[i], stage, appliedOn: next[i].appliedOn ?? (stage === "Applied" ? e.received : undefined) };
            } else if (e.company && e.type !== "rejection" && !next.some((a) => a.jobId === `mail-${e.id}`)) {
              next = [...next, { jobId: `mail-${e.id}`, company: e.company, title: e.subject.slice(0, 90), url: e.link, closes: "", stage, savedOn: today(), appliedOn: e.received }];
            }
            const jobId = i >= 0 ? next[i].jobId : undefined;
            if (e.when) {
              // Interview invites become real, timed events; a cancellation removes the one it replaced
              const id = `mail:iv:${e.company || e.id}:${e.when.start}`;
              // One the student moved, renamed or took off stays the way they left it
              const theirs = nextCal.find((c) => c.id === id && (c.moved || c.hidden));
              if (theirs && !e.cancelled) continue;
              nextCal = nextCal.filter((c) => c.id !== id);
              if (!e.cancelled) nextCal.push({ id, date: localDay(e.when.start), start: e.when.start, end: e.when.end, where: e.when.where, title: `Interview: ${e.company || e.subject.slice(0, 60)}`, kind: "interview", jobId });
            } else if (e.deadline) {
              const id = `mail:${e.id}`;
              if (!nextCal.some((c) => c.id === id)) nextCal.push({ id, date: e.deadline, title: `${e.company || "Recruiting"}: ${e.action.toLowerCase()}`, kind: "deadline", jobId });
            }
          }
          return [next, nextCal] as const;
        };
        const [a, c] = apply(fresh<Application[]>("ce.apps"), fresh<CalItem[]>("ce.cal"));
        setApps(a);
        setCal(c);
      }
      if (found.length) setInbox((cur) => [...found, ...cur.filter((x) => !found.some((f) => f.id === x.id))].slice(0, 200));
      const ivs = found.filter((e) => e.when && !e.cancelled).length;
      if (quiet && !found.length && !errors.length) return;
      setNote([
        found.length ? `Found ${found.length} new ${found.length === 1 ? "update" : "updates"} in ${mail.length} recruiting emails${ivs ? `, including ${ivs} interview ${ivs === 1 ? "time" : "times"} now on your calendar` : ""}.` : `Checked ${mail.length} recruiting emails. Nothing new.`,
        ...errors,
      ].join(" "));
    } finally {
      setBusy(false);
    }
  }

  // Check on its own when you open the tracker, at most every 3 hours
  useEffect(() => {
    if (!checked || !enabled) return;
    let last = 0;
    try { last = Number(localStorage.getItem("ce.inbox.last") || 0); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kicks off a background check on open
    if (Date.now() - last > 3 * 3600000 && (connected.length || fwd)) scan(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, enabled, fwd]);

  if (!enabled || !checked) return null;
  const missing = (["google", "microsoft"] as Kind[]).filter((k) => !tokens[k]);

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Inbox updates</h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">Finds application confirmations, assessments, interview invites, offers, and rejections, and moves your tracker for you. Interview invites go on your calendar with the real time. We only open emails from job systems or with words like interview in them, and keep the type, company, date, and the one line it came from. Never the email.</p>
        </div>
        {(connected.length > 0 || fwd) && <button className="btn btn-primary" disabled={busy} onClick={() => scan()}>{busy ? "Checking…" : "Check now"}</button>}
      </div>
      {connected.length > 0 && (
        <p className="text-sm text-muted">Connected: {connected.map((k) => (
          <span key={k} className="mr-3"><b className="text-ink">{P[k].mailName}</b> <button className="link text-xs" onClick={() => disconnect(k).then(() => location.reload())}>Disconnect</button></span>
        ))}</p>
      )}
      {missing.length > 0 && <ConnectButtons next="/tracker" what="mail" missing={missing} />}
      {fwd && (
        <div className="rounded-xl border border-line p-3 text-sm">
          <div className="font-semibold">Or forward job emails to your GradRise address</div>
          <p className="mt-0.5 text-muted">Works with any email, including school Outlook. Forward an interview invite, assessment link, or decision here and your tracker updates next time you open it.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-sunk px-2 py-1 text-[14px]">{fwd}</code>
            <button className="btn !py-1 !text-xs" onClick={() => { navigator.clipboard?.writeText(fwd); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
          </div>
        </div>
      )}
      {note && <p className="text-sm">{note}</p>}
      {inbox.length > 0 && (
        <ul className="divide-y divide-line">
          {inbox.slice(0, 10).map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
              <span className="tabular w-20 shrink-0 text-muted">{e.received}</span>
              <span className="font-semibold">{e.company || "Unknown company"}</span>
              <span className="chip">{e.cancelled ? "Interview cancelled" : TYPE_LABEL[e.type]}</span>
              {e.when && !e.cancelled && <span className="chip" style={{ color: "var(--accent)", borderColor: "currentColor" }}>{fmtTime(e.when.start)}</span>}
              {e.deadline && <span className="chip" title={e.evidence} style={{ color: "var(--bad)", borderColor: "currentColor" }}>Due {e.deadline}</span>}
              {e.link && <a className="link" href={e.link} target="_blank" rel="noopener noreferrer">Open ↗</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PlanBlocks() {
  const { enabled } = useUser();
  const { tokens, connected, checked } = useConnections();
  const [apps] = useApps();
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ app: Application; start: number; end: number; added?: string }[]>([]);
  const [note, setNote] = useState("");
  if (!enabled || !checked) return null;

  const kind: Kind | undefined = connected[0];
  const saved = apps.filter((a) => a.stage === "Saved");
  const propose = async () => {
    if (!kind) return;
    setBusy(true);
    setNote("");
    try {
      const now = Date.now();
      const horizon = now + 21 * 86400000;
      const b = await P[kind].busy(tokens[kind]!, now, horizon);
      const taken: [number, number][] = [];
      const out: typeof plan = [];
      // Soonest deadlines first; at most 5 blocks so the calendar stays livable
      for (const a of [...saved].sort((x, y) => (x.closes || "9999").localeCompare(y.closes || "9999")).slice(0, 5)) {
        const due = a.closes ? Date.parse(`${a.closes}T23:00`) : now + 10 * 86400000;
        const s = findSlot(b, 45, Math.min(due, horizon), now + 3600000, 2, taken);
        if (s) { taken.push(s); out.push({ app: a, start: s[0], end: s[1] }); }
      }
      setPlan(out);
      setNote(out.length ? "" : saved.length ? "No open time before those deadlines. Try freeing an evening." : "Save a few roles first, then plan.");
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const add = async (i: number) => {
    if (!kind) return;
    const p = plan[i];
    try {
      const r = await P[kind].add(tokens[kind]!, { title: `Apply: ${p.app.company}, ${p.app.title}`, start: p.start, end: p.end, description: `${p.app.url}\n\nAdded by GradRise` });
      setPlan(plan.map((x, k) => (k === i ? { ...x, added: r.htmlLink } : x)));
    } catch (e) {
      setNote((e as Error).message);
    }
  };
  const fmt = (ms: number) => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Plan apply time</h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">Finds 45-minute blocks in your free time before each deadline, evenings first, with room around classes. We only see when you&apos;re busy, not what your events are. Nothing goes on your calendar until you add it.</p>
        </div>
        {kind && <button className="btn btn-primary" disabled={busy} onClick={propose}>{busy ? "Looking…" : `Find time for ${Math.min(saved.length, 5) || ""} saved roles`}</button>}
      </div>
      {!kind && <ConnectButtons next="/calendar" what="cal" missing={["google", "microsoft"]} />}
      {note && <p className="text-sm">{note}</p>}
      {plan.length > 0 && (
        <ul className="divide-y divide-line">
          {plan.map((p, i) => (
            <li key={p.app.jobId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="tabular w-44 shrink-0 font-semibold">{fmt(p.start)}</span>
              <span className="flex-1">{p.app.company}, {p.app.title}{p.app.closes && <span className="text-muted"> (closes {p.app.closes})</span>}</span>
              {p.added ? <a href={p.added} target="_blank" rel="noopener noreferrer" className="link">Added ↗</a> : <button className="btn !py-1" onClick={() => add(i)}>Add to {P[kind!].calName}</button>}
            </li>
          ))}
        </ul>
      )}
      {!saved.length && kind && <p className="text-sm text-muted">Nothing saved yet. <Link href="/feed" className="link">Save roles from your feed</Link>.</p>}
    </section>
  );
}
