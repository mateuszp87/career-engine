"use client";
// Mateusz's live view of how students use GradRise. Reads through admin-only database functions, so it shows
// nothing to anyone else, even if they find the page. Same counting rules as the Monday pilot email:
// one person per device, joined to their account once they sign in on it.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type Ev = { at: string; user_id: string | null; anon_id: string | null; kind: string; job_key: string | null; meta: Record<string, unknown> | null };
type Person = { id: string; name: string; joined: string; email_on: boolean };

const PT = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const addD = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const PAGE = (p: string) => p.replace(/^\/jobs\/.+/, "/jobs (a role)").replace(/^\/companies\/.+/, "/companies (one)").replace(/^\/paths\/.+/, "/paths (one)").split("?")[0] || "/";
const PAGE_NAME: Record<string, string> = { "/": "Home", "/feed": "Jobs feed", "/search": "Search", "/tracker": "Tracker", "/calendar": "Calendar", "/network": "Network", "/resume": "Resume grader", "/account": "Account", "/onboarding": "Setup", "/jobs (a role)": "A job page", "/companies (one)": "A company page", "/feedback": "Feedback" };

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return <div className="panel p-4"><div className="text-[13.5px] font-semibold text-muted">{label}</div><div className="tabular mt-1 text-[30px] font-extrabold leading-none">{value}</div>{sub && <div className="mt-1.5 text-[13px] text-muted">{sub}</div>}</div>;
}
function Bars({ rows, max }: { rows: [string, number, string?][]; max?: number }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r[1]));
  return (
    <ul className="space-y-2">
      {rows.map(([l, n, note]) => (
        <li key={l} className="text-[14px]">
          <div className="flex justify-between gap-3"><span>{l}</span><span className="tabular font-semibold">{n}{note ? <span className="ml-1.5 font-normal text-muted">{note}</span> : null}</span></div>
          <div className="mt-1 h-2 rounded-full bg-sunk"><div className="h-2 rounded-full bg-accent" style={{ width: `${(100 * n) / m}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default function StatsView() {
  const { user, ready } = useUser();
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [err, setErr] = useState("");
  const [days, setDays] = useState(7);
  const [loadedAt, setLoadedAt] = useState("");

  const load = useCallback(async () => {
    const sb = supabase();
    if (!sb) return;
    setErr("");
    const { data: ok, error: e0 } = await sb.rpc("is_admin");
    if (e0) { setErr(/function|schema cache/i.test(e0.message) ? "setup" : e0.message); return; }
    if (!ok) { setErr("not-admin"); return; }
    const out: Ev[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb.rpc("admin_events", { since: "2026-01-01T00:00:00Z" }).range(off, off + 999);
      if (error) { setErr(error.message); return; }
      out.push(...(data as Ev[]));
      if ((data as Ev[]).length < 1000) break;
    }
    const { data: ppl } = await sb.rpc("admin_people");
    setPeople((ppl as Person[]) ?? []);
    setEvents(out);
    setLoadedAt(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load once signed in
  useEffect(() => { if (user) load(); }, [user, load]);

  const s = useMemo(() => {
    if (!events) return null;
    // Before Dec 1 we counted Google's crawler: it opens one job page and leaves within seconds, hundreds at a
    // time. A device whose whole history is under 10 seconds of just loading pages is left out (and counted).
    const span = new Map<string, { a: number; b: number; acted: boolean }>();
    for (const r of events) {
      const k = r.anon_id ?? "?", t = Date.parse(r.at), x = span.get(k) ?? { a: t, b: t, acted: false };
      x.a = Math.min(x.a, t); x.b = Math.max(x.b, t);
      if (!["visit", "page", "job_open"].includes(r.kind) || r.user_id) x.acted = true;
      span.set(k, x);
    }
    const crawler = new Set([...span.entries()].filter(([, x]) => !x.acted && x.b - x.a < 10000).map(([k]) => k));
    const evs = events.filter((r) => !crawler.has(r.anon_id ?? "?"));
    const names = new Map(people.map((p) => [p.id, p.name]));
    const emailOn = new Set(people.filter((p) => p.email_on).map((p) => p.id));
    const acct = new Map<string, string>();
    for (const r of evs) if (r.user_id && r.anon_id && !acct.has(r.anon_id)) acct.set(r.anon_id, r.user_id);
    const pid = (r: Ev) => r.user_id ?? (r.anon_id && acct.get(r.anon_id)) ?? `g:${r.anon_id ?? "?"}`;
    const label = (p: string) => (p.startsWith("g:") ? `guest ${p.slice(2, 8)}` : names.get(p) ?? p.slice(0, 8));
    const today = PT(new Date().toISOString()), start = addD(today, -(days - 1));
    const first = new Map<string, string>(), last = new Map<string, string>(), active = new Map<string, Set<string>>();
    const kinds = new Map<string, Map<string, number>>(), day1 = new Set<string>(), ref = new Map<string, string>();
    const pages = new Map<string, Set<string>>(), dailyP = new Map<string, Set<string>>();
    const fb: Ev[] = [], tc: Ev[] = [], flags: Ev[] = [], fit: Ev[] = [];
    for (const r of evs) {
      const p = pid(r), d = PT(r.at);
      if (!first.has(p)) first.set(p, d);
      last.set(p, r.at);
      if (!active.has(p)) active.set(p, new Set());
      active.get(p)!.add(d);
      if ((r.kind === "save" || r.kind === "applied") && d === first.get(p)) day1.add(p);
      if (r.kind === "visit" && typeof r.meta?.ref === "string" && !ref.has(p)) ref.set(p, r.meta.ref);
      if (d < start) continue;
      if (!kinds.has(p)) kinds.set(p, new Map());
      kinds.get(p)!.set(r.kind, (kinds.get(p)!.get(r.kind) ?? 0) + 1);
      if (!dailyP.has(d)) dailyP.set(d, new Set());
      dailyP.get(d)!.add(p);
      if (r.kind === "page" && typeof r.meta?.path === "string") { const k = PAGE(r.meta.path); if (!pages.has(k)) pages.set(k, new Set()); pages.get(k)!.add(p); }
      if (r.kind === "feedback") fb.push(r);
      if (r.kind === "timing_check") tc.push(r);
      if (r.kind === "report") flags.push(r);
      if (r.kind === "fit_feedback") fit.push(r);
    }
    const inRange = [...kinds.keys()];
    const fresh = inRange.filter((p) => first.get(p)! >= start);
    const signed = inRange.filter((p) => !p.startsWith("g:"));
    const k = (p: string, ...ks: string[]) => ks.some((x) => (kinds.get(p)?.get(x) ?? 0) > 0);
    const hit = (...ks: string[]) => inRange.filter((p) => k(p, ...ks)).length;
    // Came back: of people who first came 7 to 14 days ago, how many returned within their first week
    const cohort = [...first.entries()].filter(([, d]) => d >= addD(today, -14) && d < addD(today, -7)).map(([p]) => p);
    const back = cohort.filter((p) => [...active.get(p)!].some((d) => d > first.get(p)! && d <= addD(first.get(p)!, 7)));
    const multi = inRange.filter((p) => active.get(p)!.size >= 2);
    const daily: [string, number][] = Array.from({ length: Math.min(days, 30) }, (_, i) => addD(today, -(Math.min(days, 30) - 1 - i))).map((d) => [d, dailyP.get(d)?.size ?? 0]);
    const refs = new Map<string, { n: number; saved: number; signed: number }>();
    for (const p of fresh) { const r = ref.get(p) ?? "(no link)"; const x = refs.get(r) ?? { n: 0, saved: 0, signed: 0 }; x.n++; if (day1.has(p)) x.saved++; if (!p.startsWith("g:")) x.signed++; refs.set(r, x); }
    const rows = inRange.map((p) => ({ p, name: label(p), first: first.get(p)!, days: active.get(p)!.size, last: last.get(p)!, saves: kinds.get(p)?.get("save") ?? 0, opens: kinds.get(p)?.get("job_open") ?? 0, applied: kinds.get(p)?.get("applied") ?? 0, email: emailOn.has(p) }))
      .sort((a, b) => b.days - a.days || b.last.localeCompare(a.last));
    const ans = (a: string) => tc.filter((r) => r.meta?.answer === a).length;
    const why = (k: string) => fit.filter((r) => r.meta?.why === k).length;
    return { hidden: crawler.size, inRange, fresh, signed, cohort, back, multi, daily, refs, rows, fb, tc, flags, fit, why, pages, hit, day1, ans, accounts: people.length, emailOnN: emailOn.size };
  }, [events, people, days]);

  if (!ready) return null;
  if (!user) return <div className="panel mx-auto max-w-lg p-6"><h1 className="!text-[22px]">Usage</h1><p className="mt-2 text-muted">Sign in with your GradRise admin account to see this.</p><Link href="/account" className="btn btn-primary mt-4">Sign in</Link></div>;
  if (err === "not-admin") return <div className="panel mx-auto max-w-lg p-6"><h1 className="!text-[22px]">Usage</h1><p className="mt-2 text-muted">You&apos;re signed in as {user.email}, which isn&apos;t an admin account.</p></div>;
  if (err === "setup") return <div className="panel mx-auto max-w-lg p-6"><h1 className="!text-[22px]">Usage</h1><p className="mt-2 text-muted">The usage page isn&apos;t switched on in the database yet. Run supabase/2026-12-01-admin-stats.sql in the Supabase SQL editor.</p></div>;
  if (err) return <div className="panel mx-auto max-w-lg p-6"><h1 className="!text-[22px]">Usage</h1><p className="mt-2 text-bad">{err}</p><button className="btn mt-4" onClick={load}>Try again</button></div>;
  if (!s) return <div className="panel p-6 text-muted">Loading usage…</div>;

  const maxDay = Math.max(1, ...s.daily.map((d) => d[1]));
  const pageRows = [...s.pages.entries()].map(([k, set]) => [PAGE_NAME[k] ?? k, set.size] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="!text-[28px]">How students use GradRise</h1><p className="text-[14.5px] text-muted">Live from the database, updated {loadedAt}. Each browser counts as one person until it signs in, so one student on a laptop and a phone counts twice. Your own visits count too.{s.hidden ? ` Left out: ${s.hidden} one-page visits under 10 seconds with no taps, mostly Google's crawler.` : ""}</p></div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-line bg-card p-0.5">{[[7, "7 days"], [30, "30 days"], [365, "All"]].map(([d, l]) => <button key={d} onClick={() => setDays(d as number)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${days === d ? "bg-accent-soft text-accent" : "text-muted"}`}>{l}</button>)}</div>
          <button className="btn" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="People" value={s.inRange.length} sub={`${s.fresh.length} new, ${s.inRange.length - s.fresh.length} returning`} />
        <Stat label="Came back on another day" value={pct(s.multi.length, s.inRange.length)} sub={`${s.multi.length} used it on 2+ days`} />
        <Stat label="Came back within 7 days" value={pct(s.back.length, s.cohort.length)} sub={`${s.back.length} of ${s.cohort.length} who started 1 to 2 weeks ago`} />
        <Stat label="Saved a role first visit" value={pct(s.fresh.filter((p) => s.day1.has(p)).length, s.fresh.length)} sub="Of new people. Aim for 40%+" />
        <Stat label="Accounts" value={s.accounts} sub={`${s.emailOnN} with the email on`} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="!text-[18px]">People each day</h2>
          <div className="mt-4 flex h-40 items-end gap-1">
            {s.daily.map(([d, n]) => <div key={d} className="flex flex-1 flex-col items-center gap-1" title={`${short(d)}: ${n}`}><span className="tabular text-[11px] text-muted">{n || ""}</span><div className="w-full rounded-t bg-accent" style={{ height: `${(100 * n) / maxDay}%`, minHeight: n ? 3 : 0 }} /></div>)}
          </div>
          <div className="mt-1 flex justify-between text-[11.5px] text-muted"><span>{short(s.daily[0][0])}</span><span>Today</span></div>
        </section>
        <section className="panel p-5">
          <h2 className="!text-[18px]">What they did</h2>
          <div className="mt-3"><Bars max={s.inRange.length} rows={[["Used GradRise", s.inRange.length], ["Searched", s.hit("search")], ["Opened a job", s.hit("job_open")], ["Saved a role", s.hit("save", "applied")], ["Clicked Apply", s.hit("apply_click")], ["Said they applied", s.hit("applied")], ["Graded a resume", s.hit("resume_graded")], ["Shared a role", s.hit("share")]]} /></div>
        </section>
        <section className="panel p-5">
          <h2 className="!text-[18px]">Pages people opened</h2>
          <p className="text-[13px] text-muted">Number of people, not visits</p>
          <div className="mt-3">{pageRows.length ? <Bars rows={pageRows} /> : <p className="text-muted">No page views yet.</p>}</div>
        </section>
        <section className="panel p-5">
          <h2 className="!text-[18px]">Where new people came from</h2>
          <p className="text-[13px] text-muted">From your ?ref= links, like gradrise.app/?ref=ocg</p>
          <table className="mt-3 w-full text-[14px]"><thead><tr className="text-left text-muted"><th className="py-1 font-semibold">Link</th><th className="font-semibold">New</th><th className="font-semibold">Saved first visit</th><th className="font-semibold">Signed in</th></tr></thead>
            <tbody>{[...s.refs.entries()].sort((a, b) => b[1].n - a[1].n).map(([r, x]) => <tr key={r} className="border-t border-line"><td className="py-1.5">{r}</td><td className="tabular">{x.n}</td><td className="tabular">{pct(x.saved, x.n)}</td><td className="tabular">{pct(x.signed, x.n)}</td></tr>)}</tbody></table>
          {!s.refs.size && <p className="mt-2 text-muted">No new people in this range.</p>}
        </section>
      </div>

      <section className="panel overflow-x-auto p-5">
        <h2 className="!text-[18px]">Each person</h2>
        <table className="mt-3 w-full min-w-[620px] text-[14px]">
          <thead><tr className="text-left text-muted">{["Person", "First seen", "Days active", "Last seen", "Jobs opened", "Saved", "Applied", "Email"].map((h) => <th key={h} className="py-1 pr-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{s.rows.slice(0, 100).map((r) => (
            <tr key={r.p} className="border-t border-line"><td className="py-1.5 pr-3 font-medium">{r.name}</td><td className="tabular pr-3">{short(r.first)}</td><td className="tabular pr-3">{r.days}</td><td className="tabular pr-3">{new Date(r.last).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td><td className="tabular pr-3">{r.opens}</td><td className="tabular pr-3">{r.saves}</td><td className="tabular pr-3">{r.applied}</td><td>{r.email ? "On" : ""}</td></tr>
          ))}</tbody>
        </table>
      </section>

      <section className="panel p-5">
        <h2 className="!text-[18px]">Is the matching right? ({s.fit.length} answers)</h2>
        <p className="text-[13px] text-muted">From &ldquo;Not for me&rdquo; on job cards and the match question on job pages. A pile of &ldquo;Too senior&rdquo; or &ldquo;Wrong field&rdquo; on similar titles means a tagging rule to fix.</p>
        {s.fit.length ? (
          <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Bars max={s.fit.length} rows={[["Good match", s.fit.filter((r) => r.meta?.vote === "yes").length], ["Too senior", s.why("senior")], ["Wrong field", s.why("field")], ["Wrong place", s.why("place")], ["Not this company", s.why("company")], ["Something's off", s.why("off")]]} />
            <ul className="space-y-1.5 text-[14px]">
              {s.fit.filter((r) => r.meta?.vote === "no").slice(-10).reverse().map((r, i) => (
                <li key={i}><span className="chip mr-2 !py-0 !text-[12px]">{String(r.meta?.why ?? "")}</span><Link className="link" href={`/jobs/${r.job_key}`}>{String(r.meta?.title ?? r.job_key ?? "").slice(0, 60)}</Link> <span className="text-muted">{String(r.meta?.company ?? "")}{r.meta?.years ? `, asks ${String(r.meta.years)}+ yrs` : ""}</span></li>
              ))}
            </ul>
          </div>
        ) : <p className="mt-2 text-muted">No answers yet in this range.</p>}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="!text-[18px]">Feedback ({s.fb.length})</h2>
          {s.fb.length ? <ul className="mt-3 space-y-3">{s.fb.slice().reverse().map((r, i) => <li key={i} className="text-[14px]"><div className="text-[12.5px] text-muted">{short(PT(r.at))}, would use again: {String(r.meta?.again ?? "no answer")}</div>{r.meta?.liked ? <div><b>Liked:</b> {String(r.meta.liked)}</div> : null}{r.meta?.issue ? <div><b>Problem:</b> {String(r.meta.issue)}</div> : null}</li>)}</ul> : <p className="mt-2 text-muted">None in this range. The form is at gradrise.app/feedback.</p>}
        </section>
        <section className="panel p-5">
          <h2 className="!text-[18px]">Were our dates right? ({s.tc.length})</h2>
          {s.tc.length ? <div className="mt-3"><Bars max={s.tc.length} rows={[["About right", s.ans("right")], ["Opened earlier", s.ans("early")], ["Opened later", s.ans("late")], ["Not sure", s.ans("unsure")]]} /></div> : <p className="mt-2 text-muted">No answers yet. Students see the question on the Calendar after an opening date passes.</p>}
          <h3 className="mt-5 text-[15px] font-semibold">Flagged roles ({s.flags.length})</h3>
          {s.flags.length ? <ul className="mt-2 space-y-1 text-[14px]">{s.flags.slice(-8).reverse().map((r, i) => <li key={i}><Link className="link" href={`/jobs/${r.job_key}`}>{r.job_key?.slice(0, 40)}</Link> <span className="text-muted">{String(r.meta?.reason ?? "")}</span></li>)}</ul> : <p className="mt-1 text-muted">None.</p>}
        </section>
      </div>
    </div>
  );
}
