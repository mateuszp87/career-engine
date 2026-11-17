"use client";
// Resume grader: a score out of 100, where it came from, and the exact lines to fix, biggest gain first.
// The file is read in the browser and the text stays on this device.
import Link from "next/link";
import { useMemo, useState } from "react";
import BulletCheckList from "@/components/BulletCheck";
import PageHeader, { Icon, type IconName } from "@/components/PageHeader";
import { gradeResume, type Cat, type Finding } from "@/lib/grade";
import { report } from "@/lib/report";
import { parseResume, readResumeFile } from "@/lib/resume";
import { PROFILE_DEFAULTS, today, useApps, useProfile, useResumeText } from "@/lib/store";
import type { Path } from "@/lib/types";

const CAT_ICON: Record<Cat, IconName> = { reads: "search", bullets: "chart", structure: "building", polish: "check" };
const tone = (pct: number) => (pct >= 0.85 ? "var(--good)" : pct >= 0.6 ? "var(--warn)" : "var(--bad)");

function Ring({ score, label }: { score: number; label: string }) {
  const c = 2 * Math.PI * 16;
  return (
    <div className="relative h-[150px] w-[150px] shrink-0" data-score={score}>
      <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
        <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="3.4" />
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--pop)" strokeWidth="3.4" strokeDasharray={`${(score / 100) * c} ${c}`} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="display tabular text-[46px] font-extrabold leading-none">{score}</span>
        <span className="mt-1 text-[13.5px] font-semibold opacity-75">out of 100</span>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function Fix({ f, open, onToggle }: { f: Finding; open: boolean; onToggle: () => void }) {
  return (
    <li className="border-b border-line last:border-0">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3.5 px-5 py-4 text-left hover:bg-sunk/60">
        <span className="tabular grid h-10 w-14 shrink-0 place-items-center rounded-xl bg-accent-soft text-[15.5px] font-extrabold text-accent">+{f.points}</span>
        <span className="min-w-0 flex-1 text-[16.5px] font-semibold">{f.title}</span>
        <Icon name="chevron" className={`h-5 w-5 text-faint transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="space-y-3 px-5 pb-5 sm:pl-[90px]">
          <p className="text-[15.5px] text-muted">{f.why}</p>
          {f.lines.length > 0 && (
            <div>
              <div className="mb-1.5 text-[14px] font-semibold text-muted">From your resume</div>
              <ul className="space-y-1.5">
                {f.lines.map((l) => <li key={l} className="rounded-lg border-l-[3px] border-warn bg-sunk px-3 py-2 text-[15px]">{l}</li>)}
              </ul>
              {f.more > 0 && <p className="mt-1.5 text-[14px] text-muted">and {f.more} more like {f.more === 1 ? "it" : "these"}</p>}
            </div>
          )}
          <p className="flex items-start gap-2.5 rounded-xl bg-accent-soft px-3.5 py-2.5 text-[15.5px]"><Icon name="check" className="mt-[3px] h-[18px] w-[18px] text-accent" /><span><b className="font-semibold">Fix: </b>{f.fix}</span></p>
        </div>
      )}
    </li>
  );
}

export default function ResumeGrader({ paths }: { paths: Path[] }) {
  const [profile, setProfile] = useProfile();
  const [saved, setSaved] = useResumeText();
  const [apps] = useApps();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [paste, setPaste] = useState(false);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const data = useMemo(() => (saved ? parseResume(saved.text, paths) : null), [saved, paths]);
  const grade = useMemo(() => (saved && data ? gradeResume(saved.text, data, saved.pages) : null), [saved, data]);

  const take = (text: string, pages: number, name: string) => {
    if (text.replace(/\s/g, "").length < 200) { setErr("Couldn't read enough text from that. If it's a scanned image or a photo, use Paste text instead."); setPaste(true); return; }
    setErr("");
    setSaved({ text, pages, name, on: today() });
    // The same read feeds your fit scores and the per-role check on each job page
    const d = parseResume(text, paths);
    const p = profile ?? PROFILE_DEFAULTS;
    setProfile({ ...p, resume: d, school: p.school || d.school, classYear: p.classYear || d.gradYear });
    setOpen(null);
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await readResumeFile(f);
      take(r.text, r.pages, f.name);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      setErr(why === "old-format" ? "That file type can't be read here. Save it as a PDF or .docx and upload that, or paste the text." : "Couldn't open that file. Try saving it as a PDF again, or use Paste text.");
      if (why !== "old-format") report(`resume read failed: ${why}`, `${f.type || "no type"} ${f.name.split(".").pop()} ${f.size}b`);
      setPaste(true);
    } finally { setBusy(false); }
  };
  const gain = grade ? grade.findings.reduce((s, f) => s + f.points, 0) : 0;
  const top3 = grade ? grade.findings.slice(0, 3).reduce((s, f) => s + f.points, 0) : 0;
  const toScan = apps.filter((a) => a.stage === "Saved" && !a.jobId.startsWith("ext-") && !a.jobId.startsWith("mail-")).slice(0, 4);

  const upload = (
    <div className="flex flex-wrap gap-2">
      <label className="btn btn-primary cursor-pointer">{busy ? "Reading…" : saved ? "Upload a new version" : "Upload resume"}
        <input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <button className="btn" onClick={() => setPaste(!paste)}>Paste text</button>
    </div>
  );

  return (
    <div>
      <PageHeader title="Resume grader" sub="A score out of 100, and the exact lines costing you points. Read on this device. Your resume is never uploaded." actions={saved ? upload : undefined} />

      {paste && (
        <div className="panel mb-5 space-y-3 p-5">
          <textarea className="input min-h-48 font-mono !text-[14px]" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Paste your resume text here" aria-label="Resume text" />
          <button className="btn btn-primary" onClick={() => { take(draft, 0, "Pasted text"); setPaste(false); }}>Grade it</button>
        </div>
      )}
      {err && <p className="mb-4 rounded-xl border border-bad/30 bg-card px-4 py-3 text-bad">{err}</p>}

      {!grade ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="match flex flex-col items-start justify-center gap-4 rounded-[20px] p-8">
            <h2 className="!text-[26px]">Find out what a recruiter sees in six seconds</h2>
            <p className="max-w-md text-[16.5px] opacity-85">Upload your resume as a PDF or Word file. You get a score, a breakdown, and a fix list ranked by how many points each fix is worth.</p>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-xl bg-pop px-6 py-3 text-[16.5px] font-bold text-pop-ink hover:brightness-95">{busy ? "Reading…" : "Upload resume"}
                <input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
              <button className="rounded-xl border border-current/30 px-5 py-3 text-[16px] font-semibold hover:bg-white/10" onClick={() => setPaste(true)}>Paste text</button>
            </div>
          </section>
          <section className="panel p-6">
            <h2>What it checks</h2>
            <ul className="mt-4 space-y-4">
              {([["search", "Reads cleanly", "Whether hiring software and a skimming recruiter can find your sections, dates and contact details."], ["chart", "Bullet strength", "How your bullets open, and how many prove a result with a number."], ["building", "Structure", "One page, graduation date, GPA, and enough roles to show a pattern."], ["check", "Consistency", "Date formats, punctuation, pronouns and filler words."]] as [IconName, string, string][]).map(([i, t, d]) => (
                <li key={t} className="flex gap-3.5"><span className="icon-chip h-11 w-11 !rounded-xl"><Icon name={i} className="h-5 w-5" /></span><div><div className="text-[16.5px] font-bold">{t}</div><p className="text-[15px] text-muted">{d}</p></div></li>
              ))}
            </ul>
            <p className="mt-5 border-t border-line pt-4 text-[14.5px] text-muted">It grades and points to the line. It does not rewrite your resume, so the words stay yours.</p>
          </section>
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
            <section className="match flex flex-wrap items-center gap-x-8 gap-y-5 rounded-[20px] p-6 sm:p-8">
              <Ring score={grade.score} label={grade.label} />
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-[14.5px] font-semibold opacity-75">{saved?.name}{saved?.on ? `, graded ${new Date(`${saved.on}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}</p>
                <h2 className="mt-1 !text-[30px] !leading-tight">{grade.label}</h2>
                <p className="mt-2 max-w-lg text-[16.5px] opacity-90">
                  {grade.findings.length
                    ? <>{grade.findings.length} fix{grade.findings.length > 1 ? "es" : ""} worth <b>+{gain}</b> points. {grade.findings.length > 3 && <>The top three alone get you to <b>{Math.min(100, grade.score + top3)}</b>.</>}</>
                    : "Nothing to fix by these checks. Have one person in your field read it, then send it."}
                </p>
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              {grade.cats.map((c) => (
                <div key={c.id} className="card p-5" title={c.about}>
                  <div className="flex items-center gap-3">
                    <span className="icon-chip h-10 w-10 !rounded-xl"><Icon name={CAT_ICON[c.id]} className="h-5 w-5" /></span>
                    <span className="flex-1 text-[16.5px] font-bold">{c.label}</span>
                    <span className="tabular text-[15px] text-muted"><b className="display text-[22px] font-extrabold text-ink">{c.score}</b> / {c.max}</span>
                  </div>
                  <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full" style={{ width: `${(c.score / c.max) * 100}%`, background: tone(c.score / c.max) }} /></div>
                  <p className="mt-2.5 text-[14.5px] text-muted">{c.about}</p>
                </div>
              ))}
            </section>

            {grade.checks.length > 0 && <BulletCheckList checks={grade.checks} />}

            {grade.findings.length > 0 && (
              <section className="panel overflow-hidden">
                <div className="border-b border-line px-5 py-4"><h2>Fix list</h2><p className="mt-0.5 text-[15px] text-muted">Biggest gain first. Open one to see the lines it found.</p></div>
                <ul>{grade.findings.map((f) => <Fix key={f.id} f={f} open={open === f.id} onToggle={() => setOpen(open === f.id ? null : f.id)} />)}</ul>
              </section>
            )}
          </div>

          <aside className="space-y-5">
            <section className="panel p-5">
              <h3>By the numbers</h3>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                {[[grade.stats.bullets, "bullets"], [grade.stats.bullets ? `${Math.round((grade.stats.withNumbers / grade.stats.bullets) * 100)}%` : "0%", "have a number"], [grade.stats.pages || "?", grade.stats.pages === 1 ? "page" : "pages"], [grade.stats.words, "words"]].map(([v, l]) => (
                  <div key={String(l)} className="sunk rounded-xl p-3"><dd className="display tabular text-[24px] font-extrabold leading-none">{v}</dd><dt className="mt-1 text-[14px] text-muted">{l}</dt></div>
                ))}
              </dl>
            </section>
            {grade.wins.length > 0 && (
              <section className="panel p-5">
                <h3>What&apos;s working</h3>
                <ul className="mt-3 space-y-2.5">{grade.wins.map((w) => <li key={w} className="flex items-start gap-2.5 text-[15px]"><Icon name="check" className="mt-[3px] h-[18px] w-[18px] text-good" /><span>{w}</span></li>)}</ul>
              </section>
            )}
            <section className="panel p-5">
              <h3>Check it against a role</h3>
              <p className="mt-1.5 text-[15px] text-muted">Every job page shows what the posting asks for next to the line on your resume that covers it, and what&apos;s missing.</p>
              {toScan.length > 0 ? (
                <ul className="mt-3 space-y-1.5">{toScan.map((a) => <li key={a.jobId}><Link href={`/jobs/${a.jobId}#fit`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] hover:bg-sunk"><span className="min-w-0 flex-1 truncate"><b className="font-semibold">{a.title}</b> <span className="text-muted">{a.company}</span></span><Icon name="chevron" className="h-4 w-4 text-faint" /></Link></li>)}</ul>
              ) : <Link href="/feed" className="btn mt-3 w-full">Pick a role</Link>}
            </section>
            <button className="text-[14.5px] text-muted underline" onClick={() => { setSaved(null); if (profile) setProfile({ ...profile, resume: undefined }); }}>Remove my resume from this device</button>
          </aside>
        </div>
      )}
    </div>
  );
}
