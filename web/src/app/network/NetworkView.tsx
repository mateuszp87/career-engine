"use client";
import Logo from "@/components/Logo";
import PageHeader, { Icon, Stat } from "@/components/PageHeader";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TEMPLATES, normCompany, parseConnections } from "@/lib/network";
import { OUT_STAGES, addDays, today, useConnections, useContacts, useGoal, useProfile, type Contact, type OutStage } from "@/lib/store";

type Co = { name: string; slug: string; open: number; paths: string[]; domain?: string };

export default function NetworkView({ companies, pathNames }: { companies: Co[]; pathNames: Record<string, string> }) {
  const [profile] = useProfile();
  const [conns, setConns] = useConnections();
  const [contacts, setContacts] = useContacts();
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"people" | "known" | "templates">("people");
  const [draft, setDraft] = useState({ name: "", company: "", how: "Alum" });
  const [copied, setCopied] = useState("");

  // Match the student's connections to companies we track
  const known = useMemo(() => {
    const byNorm = new Map(companies.map((c) => [normCompany(c.name), c]));
    const m = new Map<string, { co: Co; people: typeof conns }>();
    for (const p of conns) {
      const n = normCompany(p.company);
      const co = byNorm.get(n) ?? [...byNorm.entries()].find(([k]) => k.length > 3 && (n.startsWith(k + " ") || k.startsWith(n + " ")))?.[1];
      if (!co) continue;
      if (!m.has(co.slug)) m.set(co.slug, { co, people: [] });
      m.get(co.slug)!.people.push(p);
    }
    return [...m.values()].sort((a, b) => b.co.open - a.co.open || b.people.length - a.people.length);
  }, [conns, companies]);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    try {
      const list = parseConnections(await f.text());
      setConns(list);
      setErr("");
      setTab("known");
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const update = (c: Contact, patch: Partial<Contact>) => setContacts(contacts.map((x) => (x.id === c.id ? { ...x, ...patch, lastTouch: patch.stage ? today() : x.lastTouch } : x)));
  const add = (name: string, company: string, how: string, link = "") => {
    if (!name || !company) return;
    setContacts([...contacts, { id: `${Date.now()}`, name, company, role: "", how, stage: "To contact", lastTouch: today(), link }]);
  };
  const fill = (t: string) =>
    t.replaceAll("{school}", profile?.school || "{school}").replaceAll("{me}", profile?.name || "{me}")
      .replaceAll("{year}", profile?.classYear ? `class of ${profile.classYear} student` : "{year}");
  const copy = async (name: string, body: string) => {
    await navigator.clipboard.writeText(fill(body));
    setCopied(name);
    setTimeout(() => setCopied(""), 1500);
  };
  const due = contacts.filter((c) => c.stage === "Messaged" && addDays(c.lastTouch, 7) <= today());
  // Weekly outreach goal: people you moved past "To contact" in the last 7 days
  const [goal, setGoal] = useGoal();
  const weekAgo = addDays(today(), -7);
  const sent = contacts.filter((c) => c.stage !== "To contact" && c.lastTouch >= weekAgo).length;
  // People you know, grouped by your paths
  const mine = new Set(profile?.paths ?? []);
  const byPath = new Map<string, { co: Co; people: typeof conns }[]>();
  for (const k of known) for (const p of k.co.paths.filter((x) => mine.has(x))) { if (!byPath.has(p)) byPath.set(p, []); byPath.get(p)!.push(k); }

  return (
    <div className="space-y-5">
      <div className="-mb-1"><PageHeader title="Network" sub="Who you know, who to reach out to, and who you're waiting on. A steady few messages a week beats a burst before deadlines."
        actions={<select className="input !w-auto !py-1.5 !text-[13px]" value={goal} onChange={(e) => setGoal(Number(e.target.value))} aria-label="Weekly goal">{[3, 5, 8, 10].map((n) => <option key={n} value={n}>Goal: {n} a week</option>)}</select>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon="send" n={<>{sent}<span className="text-[15px] font-semibold opacity-70"> of {goal}</span></>} label="Messages sent this week" />
          <Stat icon="clock" n={due.length} label="Follow-ups due" />
          <Stat icon="people" n={contacts.length} label="People you're tracking" />
          <Stat icon="check" n={conns.length} label="LinkedIn connections loaded" />
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-current/15" role="progressbar" aria-valuenow={sent} aria-valuemax={goal} aria-label="Weekly outreach goal"><div className="h-full rounded-full bg-pop transition-[width]" style={{ width: `${Math.min(100, (sent / Math.max(goal, 1)) * 100)}%` }} /></div>
      </PageHeader></div>
      {due.length > 0 && (
        <div className="panel flex items-center gap-3 p-4 text-sm" style={{ borderLeft: "4px solid var(--warn)" }}>
          <span className="icon-chip h-9 w-9" style={{ color: "var(--warn)", background: "color-mix(in srgb, var(--warn) 12%, var(--card))" }}><Icon name="clock" /></span>
          <span><b>{due.length} follow-up{due.length > 1 ? "s" : ""} due:</b> {due.map((c) => `${c.name} (${c.company})`).join(", ")}. A short bump after a week is normal.</span>
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {([["people", `Outreach`, contacts.length], ["known", `People you know`, conns.length], ["templates", "Message templates", 0]] as const).map(([k, l, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-[14px] font-semibold ${tab === k ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`} onClick={() => setTab(k)}>{l}{n > 0 && <span className="ml-1.5 font-normal text-faint">{n}</span>}</button>
        ))}
      </div>

      {tab === "people" && (
        <div className="space-y-3">
          <div className="panel grid gap-2 p-4 sm:grid-cols-[1fr_1fr_160px_auto]">
            <input className="input" placeholder="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <input className="input" placeholder="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
            <select className="input" value={draft.how} onChange={(e) => setDraft({ ...draft, how: e.target.value })}>
              {["Alum", "Team member", "Recruiter", "Connection", "Met at event", "Other"].map((h) => <option key={h}>{h}</option>)}
            </select>
            <button className="btn btn-primary" onClick={() => { add(draft.name, draft.company, draft.how); setDraft({ name: "", company: "", how: draft.how }); }}>Add</button>
          </div>
          {!contacts.length && <p className="text-sm text-muted">Add people as you find them, or hit Track on a job page. Each role&apos;s page has one-click LinkedIn searches for alumni, team members, and recruiters.</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {contacts.map((c) => (
              <div key={c.id} className="card lift space-y-2.5 p-3.5 text-sm">
                <div className="flex items-start gap-3">
                  <Logo name={c.name} size={40} />
                  <div className="min-w-0 flex-1">
                    {c.link ? <a href={c.link} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">{c.name}</a> : <span className="font-semibold">{c.name}</span>}
                    <div className="truncate text-[13px] text-muted">{c.company}, {c.how.toLowerCase()}</div>
                  </div>
                  <button className="text-xs text-faint hover:text-bad" onClick={() => setContacts(contacts.filter((x) => x.id !== c.id))}>Remove</button>
                </div>
                <select className="input !py-1.5 !text-[13px] font-medium" value={c.stage} onChange={(e) => update(c, { stage: e.target.value as OutStage })}>{OUT_STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                <div className="text-xs text-muted">Last touch {new Date(`${c.lastTouch}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{c.jobId ? <>, <Link href={`/jobs/${c.jobId}`} className="link">the role</Link></> : null}</div>
                <textarea className="input !text-[13px]" rows={2} placeholder="Notes" value={c.notes ?? ""} onChange={(e) => update(c, { notes: e.target.value })} />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "known" && (
        <div className="space-y-3">
          <div className="card space-y-2 p-4 text-sm">
            <b>Bring in your LinkedIn connections</b>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>On LinkedIn: Me → Settings &amp; Privacy → Data privacy → Get a copy of your data.</li>
              <li>Pick <b>Connections</b> only. LinkedIn emails you a download link, usually within 10 minutes.</li>
              <li>Unzip it and upload <b>Connections.csv</b> here. It never leaves this device.</li>
            </ol>
            <input type="file" accept=".csv" onChange={(e) => upload(e.target.files?.[0])} className="text-sm" />
            {err && <p className="text-bad">{err}</p>}
            {conns.length > 0 && <p>{conns.length} connections loaded. <button className="text-muted underline" onClick={() => setConns([])}>Clear</button></p>}
          </div>
          {byPath.size > 0 && (
            <div className="panel p-4 text-sm">
              <b>Who you know, by your paths</b>
              <ul className="mt-2 space-y-1.5">{[...byPath.entries()].map(([p, list]) => (
                <li key={p}><span className="font-semibold">{pathNames[p] ?? p}:</span> <span className="text-muted">{list.reduce((n, x) => n + x.people.length, 0)} people at {list.map((x) => x.co.name).slice(0, 5).join(", ")}{list.length > 5 ? ` and ${list.length - 5} more` : ""}</span></li>
              ))}</ul>
            </div>
          )}
          {known.map(({ co, people }) => (
            <div key={co.slug} className="card p-4 text-sm">
              <div className="flex justify-between"><Link href={`/companies/${co.slug}`} className="font-semibold hover:text-accent">{co.name}</Link><span className="text-muted">{co.open} open roles</span></div>
              <ul className="mt-2 space-y-1">{people.slice(0, 6).map((p) => (
                <li key={p.url || p.name} className="flex justify-between gap-2">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{p.name} <span className="text-muted">{p.position}</span></a>
                  <button className="shrink-0 text-xs text-accent" onClick={() => add(p.name, co.name, "Connection", p.url)}>Track</button>
                </li>))}</ul>
            </div>
          ))}
          {conns.length > 0 && !known.length && <p className="text-sm text-muted">None of your connections work at companies we track yet.</p>}
        </div>
      )}

      {tab === "templates" && (
        <div className="grid gap-3 md:grid-cols-2">
          {TEMPLATES.map((t) => (
            <div key={t.name} className="card space-y-2 p-4 text-sm">
              <div className="flex justify-between gap-2"><b>{t.name}</b><button className="text-xs text-accent" onClick={() => copy(t.name, t.body)}>{copied === t.name ? "Copied" : "Copy"}</button></div>
              <p className="whitespace-pre-line text-muted">{fill(t.body)}</p>
            </div>
          ))}
          <p className="text-xs text-muted md:col-span-2">Fill in the {"{brackets}"} yourself. A specific detail about their work beats any template.</p>
        </div>
      )}
    </div>
  );
}
