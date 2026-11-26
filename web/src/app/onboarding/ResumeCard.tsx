"use client";
import { useState } from "react";
import Link from "next/link";
import { parseResume, readResumeFile, type ResumeData } from "@/lib/resume";
import { today, useResumeText } from "@/lib/store";
import type { Path, Profile } from "@/lib/types";

// Upload or paste a resume. Read in the browser; what we keep is the summary below, each item tied to its line.
export default function ResumeCard({ p, setP, paths }: { p: Profile; setP: (p: Profile) => void; paths: Path[] }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [, setSaved] = useResumeText();
  const r = p.resume;
  const name = (id: string) => paths.find((x) => x.id === id)?.name ?? id;

  const apply = (data: ResumeData, raw: string, pages: number, file: string) => {
    if (!data.roles.length && !data.skills.length && !data.school) {
      setErr("Couldn't read much from that. If it's a scanned image, paste the text instead.");
      return;
    }
    setErr("");
    setSaved({ text: raw, pages, name: file, on: today() });
    setP({ ...p, resume: data, school: p.school || data.school, classYear: p.classYear || data.gradYear });
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await readResumeFile(f);
      apply(parseResume(r.text, paths), r.text, r.pages, f.name);
    } catch {
      setErr("Couldn't open that file. Try a PDF, or paste the text.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="label">Resume (optional, makes your fit scores sharper)</span>
          <p className="max-w-xl text-sm text-muted">Read in your browser; the file is never uploaded. Only your own titles and bullets count, never company names or clients you worked with. Your picks above always come first; the resume only suggests.</p>
        </div>
        <div className="flex gap-2">
          <label className="btn btn-primary cursor-pointer">{busy ? "Reading…" : r ? "Replace resume" : "Upload resume"}
            <input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} /></label>
          <button className="btn" onClick={() => setPaste(!paste)}>Paste text</button>
        </div>
      </div>
      {paste && (
        <div className="space-y-2">
          <textarea className="input min-h-40 font-mono !text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste your resume here" />
          <button className="btn" onClick={() => { apply(parseResume(text, paths), text, 0, "Pasted text"); setPaste(false); }}>Read it</button>
        </div>
      )}
      {err && <p className="text-sm text-bad">{err}</p>}

      {r && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-4">
            {[["School", r.school], ["Graduating", r.gradYear], ["Major", r.major], ["GPA", r.gpa]].map(([l, v]) => (
              <div key={l} className="sunk p-3"><div className="text-xs text-muted">{l}</div><div className="font-semibold">{v || "Not found"}</div></div>
            ))}
          </div>

          {r.paths.length > 0 && (
            <div>
              <div className="label mb-1.5">Paths your experience shows</div>
              <ul className="space-y-2">
                {r.paths.map((h) => {
                  const on = p.paths.includes(h.id);
                  return (
                    <li key={h.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <button className={`chip !px-3 !py-1 ${on ? "chip-on" : ""}`} onClick={() => setP({ ...p, paths: on ? p.paths.filter((x) => x !== h.id) : [...p.paths, h.id] })}>
                        {on ? "✓ " : "+ "}{name(h.id)}
                      </button>
                      {!h.sure && <span className="text-xs text-warn">maybe</span>}
                      <span className="text-xs text-muted">from &ldquo;{h.evidence[0].line.slice(0, 90)}&rdquo;</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {r.roles.length > 0 && (
            <div>
              <div className="label mb-1.5">Roles we read</div>
              <ul className="divide-y divide-line text-sm">
                {r.roles.map((x, i) => <li key={i} className="flex justify-between gap-3 py-1.5"><span><b>{x.title || "Role"}</b>{x.company && `, ${x.company}`}</span><span className="text-muted">{x.dates}</span></li>)}
              </ul>
              <p className="mt-1 text-xs text-faint">Something wrong? Pasting the text usually reads cleaner than a fancy PDF layout.</p>
            </div>
          )}

          {r.skills.length > 0 && (
            <div>
              <div className="label mb-1.5">Skills we found (hover to see the line)</div>
              <div className="flex flex-wrap gap-1.5">{r.skills.map((s) => <span key={s.name} className="chip" title={s.line}>{s.name}</span>)}</div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/resume" className="btn">See your resume score</Link>
            <button className="text-sm text-muted underline" onClick={() => { setSaved(null); setP({ ...p, resume: undefined }); }}>Remove resume</button>
          </div>
        </div>
      )}
    </section>
  );
}
