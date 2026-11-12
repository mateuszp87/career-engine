"use client";
// What your resume shows vs what this posting asks for, with the line from each side.
import Link from "next/link";
import SKILLS from "@/lib/skills.json";
import { experienceMatch } from "@/lib/score";
import type { Job, Profile } from "@/lib/types";

function postingLine(text: string, skill: string) {
  const rx = new RegExp((SKILLS as Record<string, string>)[skill] ?? "$^", "i");
  return text.split(/(?<=[.!?])\s+|\n+/).find((s) => rx.test(s))?.trim().slice(0, 220) ?? "";
}

export default function ExperienceMatch({ job, profile, description }: { job: Job; profile: Profile | null; description: string }) {
  const ev = experienceMatch(job, profile);
  if (!profile?.resume) return (
    <p className="text-sm text-muted"><Link href="/onboarding" className="link">Add your resume</Link> to see which of this role&apos;s asks you already meet.</p>
  );
  if (!ev) return null;
  const mine = new Map(profile.resume.skills.map((s) => [s.name, s.line]));
  const title = profile.resume.paths.find((p) => p.id === ev.titlePath);
  return (
    <div className="space-y-3 text-sm">
      {title && <p className="rounded-lg bg-accent-soft p-2.5">You&apos;ve held a role on this path: &ldquo;{title.evidence[0].line}&rdquo;</p>}
      {ev.matched.length > 0 && (
        <div><div className="mb-1 font-semibold text-good">You show {ev.matched.length} of the {ev.matched.length + ev.missing.length} specific things it asks for</div>
          <ul className="space-y-1">{ev.matched.map((m) => <li key={m}><b>{m}</b> <span className="text-muted">from your resume: &ldquo;{mine.get(m)?.slice(0, 110)}&rdquo;</span></li>)}</ul></div>
      )}
      {ev.missing.length > 0 && (
        <div><div className="mb-1 font-semibold text-warn">Not on your resume yet</div>
          <ul className="space-y-1">{ev.missing.map((m) => {
            const q = description ? postingLine(description, m) : "";
            return <li key={m}><b>{m}</b>{q && <span className="text-muted"> the posting says: &ldquo;{q}&rdquo;</span>}</li>;
          })}</ul>
          <p className="mt-1 text-xs text-faint">If you&apos;ve done these, put them in a bullet. If you haven&apos;t, it&apos;s fine: postings list more than they require.</p></div>
      )}
      {!ev.matched.length && !ev.missing.length && <p className="text-muted">This posting doesn&apos;t list specific skills we can check.</p>}
    </div>
  );
}
