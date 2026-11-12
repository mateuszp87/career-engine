"use client";
// Tracker: scan Gmail for recruiting updates. Calendar: put apply blocks into real free time.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/auth";
import { addEvent, busyTimes, connectGoogle, googleToken, recruitingMail } from "@/lib/google";
import { classify, findSlot, gmailQuery, STAGE_OF, type InboxEvent } from "@/lib/inbox";
import { STAGES, today, useApps, useCal, useInbox, type Application } from "@/lib/store";

function useGoogle() {
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    googleToken().then((t) => { setToken(t); setChecked(true); });
  }, []);
  return { token, checked };
}

function ConnectButton({ next, label }: { next: string; label: string }) {
  const [err, setErr] = useState("");
  return (
    <div>
      <button className="btn btn-primary" onClick={() => connectGoogle(next).catch((e) => setErr(e.message))}>{label}</button>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
    </div>
  );
}

const TYPE_LABEL: Record<InboxEvent["type"], string> = { applied: "Application received", assessment: "Assessment", interview: "Interview", rejection: "Rejection", offer: "Offer" };

export function InboxScan() {
  const { enabled } = useUser();
  const { token, checked } = useGoogle();
  const [apps, setApps] = useApps();
  const [cal, setCal] = useCal();
  const [inbox, setInbox] = useInbox();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  if (!enabled || !checked) return null;

  const scan = async () => {
    if (!token) return;
    setBusy(true);
    setNote("");
    try {
      const known = [...new Set(apps.map((a) => a.company))];
      const mail = await recruitingMail(token, gmailQuery(45));
      const seen = new Set(inbox.map((e) => e.id));
      const found = mail.map((m) => classify({ ...m, known })).filter((e): e is InboxEvent => !!e && !seen.has(e.id));
      // Apply each update to the tracker: move a matching role forward, or add the company if it's new
      let next = [...apps];
      const calAdds = [];
      for (const e of found.sort((a, b) => a.received.localeCompare(b.received))) {
        const stage = STAGE_OF[e.type];
        const i = next.findIndex((a) => e.company && a.company.toLowerCase() === e.company.toLowerCase() && a.stage !== "Closed");
        if (i >= 0) {
          if (STAGES.indexOf(stage) > STAGES.indexOf(next[i].stage) || stage === "Closed") next[i] = { ...next[i], stage, appliedOn: next[i].appliedOn ?? (stage === "Applied" ? e.received : undefined) };
        } else if (e.company && e.type !== "rejection") {
          const a: Application = { jobId: `mail-${e.id}`, company: e.company, title: e.subject.slice(0, 90), url: e.link, closes: "", stage, savedOn: today(), appliedOn: e.received };
          next = [...next, a];
        }
        if (e.deadline) calAdds.push({ id: `mail:${e.id}`, date: e.deadline, title: `${e.company || "Recruiting"}: ${e.action.toLowerCase()}`, kind: "deadline" as const });
      }
      setApps(next);
      setCal([...cal, ...calAdds.filter((c) => !cal.some((x) => x.id === c.id))]);
      setInbox([...found, ...inbox].slice(0, 200));
      setNote(found.length ? `Found ${found.length} new ${found.length === 1 ? "update" : "updates"} in ${mail.length} recruiting emails.` : `Checked ${mail.length} recruiting emails. Nothing new.`);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Inbox updates</h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">Reads only emails from job systems and ones with words like interview or application in the subject. We keep the type, company, deadline, and the one line it came from. Never the email.</p>
        </div>
        {token ? <button className="btn btn-primary" disabled={busy} onClick={scan}>{busy ? "Checking…" : "Check Gmail now"}</button>
          : <ConnectButton next="/tracker" label="Connect Gmail" />}
      </div>
      {note && <p className="text-sm">{note}</p>}
      {inbox.length > 0 && (
        <ul className="divide-y divide-line">
          {inbox.slice(0, 8).map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
              <span className="tabular w-20 shrink-0 text-muted">{e.received}</span>
              <span className="font-semibold">{e.company || "Unknown company"}</span>
              <span className="chip">{TYPE_LABEL[e.type]}</span>
              {e.deadline && <span className="chip" title={e.evidence} style={{ color: "var(--bad)", borderColor: "currentColor" }}>Due {e.deadline}</span>}
              {e.link && <a className="link" href={e.link} target="_blank" rel="noopener noreferrer">Open link ↗</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PlanBlocks() {
  const { enabled } = useUser();
  const { token, checked } = useGoogle();
  const [apps] = useApps();
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ app: Application; start: number; end: number; added?: string }[]>([]);
  const [note, setNote] = useState("");
  if (!enabled || !checked) return null;

  const saved = apps.filter((a) => a.stage === "Saved");
  const propose = async () => {
    if (!token) return;
    setBusy(true);
    setNote("");
    try {
      const now = Date.now();
      const horizon = now + 21 * 86400000;
      const b = await busyTimes(token, now, horizon);
      const taken: [number, number][] = [];
      const out: typeof plan = [];
      // Soonest deadlines first; at most 5 blocks a week so the calendar stays livable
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
    if (!token) return;
    const p = plan[i];
    try {
      const r = await addEvent(token, { title: `Apply: ${p.app.company}, ${p.app.title}`, start: p.start, end: p.end, description: `${p.app.url}\n\nAdded by Career Engine` });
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
          <p className="mt-0.5 max-w-xl text-sm text-muted">Finds 45-minute blocks in your free time before each deadline, evenings first, with room around classes. We only see when you&apos;re busy, not what the events are. Nothing goes on your calendar until you add it.</p>
        </div>
        {token ? <button className="btn btn-primary" disabled={busy} onClick={propose}>{busy ? "Looking…" : `Find time for ${Math.min(saved.length, 5) || ""} saved roles`}</button>
          : <ConnectButton next="/calendar" label="Connect Google Calendar" />}
      </div>
      {note && <p className="text-sm">{note}</p>}
      {plan.length > 0 && (
        <ul className="divide-y divide-line">
          {plan.map((p, i) => (
            <li key={p.app.jobId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="tabular w-44 shrink-0 font-semibold">{fmt(p.start)}</span>
              <span className="flex-1">{p.app.company}, {p.app.title}{p.app.closes && <span className="text-muted"> (closes {p.app.closes})</span>}</span>
              {p.added ? <a href={p.added} target="_blank" rel="noopener noreferrer" className="link">Added ↗</a> : <button className="btn !py-1" onClick={() => add(i)}>Add to Google Calendar</button>}
            </li>
          ))}
        </ul>
      )}
      {!saved.length && token && <p className="text-sm text-muted">Nothing saved yet. <Link href="/feed" className="link">Save roles from your feed</Link>.</p>}
    </section>
  );
}
