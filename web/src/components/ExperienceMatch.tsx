"use client";
// What your resume shows vs what this posting asks for, with the line from each side.
import Link from "next/link";
import { Icon } from "@/components/PageHeader";
import SKILLS from "@/lib/skills.json";
import { experienceMatch } from "@/lib/score";
import type { Job, Profile } from "@/lib/types";

function postingLine(text: string, skill: string) {
  const rx = new RegExp((SKILLS as Record<string, string>)[skill] ?? "$^", "i");
  return text.split(/(?<=[.!?])\s+|\n+/).find((s) => rx.test(s))?.trim().replace(/^[-•*·]\s*/, "").slice(0, 220) ?? "";
}

export default function ExperienceMatch({ job, profile, description }: { job: Job; profile: Profile | null; description: string }) {
  const ev = experienceMatch(job, profile);
  if (!profile?.resume) return (
    <p className="text-[16px] text-muted"><Link href="/resume" className="link">Add your resume</Link> to see which of this role&apos;s asks you already cover, line by line.</p>
  );
  if (!ev) return null;
  const mine = new Map(profile.resume.skills.map((s) => [s.name, s.line]));
  const title = profile.resume.paths.find((p) => p.id === ev.titlePath);
  const total = ev.matched.length + ev.missing.length;
  return (
    <div className="space-y-5">
      {title && <p className="flex items-start gap-2.5 rounded-xl bg-accent-soft px-4 py-3 text-[15.5px]"><Icon name="check" className="mt-[3px] h-[18px] w-[18px] text-accent" /><span>You&apos;ve held a role on this path: &ldquo;{title.evidence[0].line}&rdquo;</span></p>}
      {total > 0 && (
        <div>
          <div className="flex items-baseline justify-between gap-3"><span className="text-[17px] font-bold">Your resume shows {ev.matched.length} of the {total} things it asks for</span><span className="display tabular text-[22px] font-extrabold">{Math.round((ev.matched.length / total) * 100)}%</span></div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full bg-good" style={{ width: `${(ev.matched.length / total) * 100}%` }} /></div>
        </div>
      )}
      <div className="grid gap-5 @container md:grid-cols-2">
        {ev.matched.length > 0 && (
          <div>
            <div className="mb-2 text-[15px] font-bold text-good">On your resume</div>
            <ul className="space-y-2.5">{ev.matched.map((m) => (
              <li key={m} className="flex gap-2.5"><Icon name="check" className="mt-1 h-[18px] w-[18px] text-good" /><div className="min-w-0"><div className="text-[16px] font-semibold">{m}</div><div className="text-[14.5px] text-muted">&ldquo;{mine.get(m)?.slice(0, 120)}&rdquo;</div></div></li>
            ))}</ul>
          </div>
        )}
        {ev.missing.length > 0 && (
          <div>
            <div className="mb-2 text-[15px] font-bold text-warn">Not on your resume yet</div>
            <ul className="space-y-2.5">{ev.missing.map((m) => {
              const q = description ? postingLine(description, m) : "";
              return <li key={m} className="flex gap-2.5"><span className="mt-[9px] h-2 w-2 shrink-0 rounded-full bg-warn" /><div className="min-w-0"><div className="text-[16px] font-semibold">{m}</div>{q && <div className="text-[14.5px] text-muted">The posting says: &ldquo;{q}&rdquo;</div>}</div></li>;
            })}</ul>
          </div>
        )}
      </div>
      {ev.missing.length > 0 && <p className="text-[14.5px] text-muted">If you&apos;ve done these, say so in a bullet. If you haven&apos;t, apply anyway: postings list more than they require.</p>}
      {!total && <p className="text-muted">This posting doesn&apos;t list specific skills we can check.</p>}
    </div>
  );
}
