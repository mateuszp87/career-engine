import type { Metadata } from "next";
import { jobs, paths } from "@/lib/data";
import ResumeGrader, { type PathSkills } from "./ResumeGrader";

export const metadata: Metadata = {
  title: "Resume grader for students: a score, and the exact lines to fix",
  description: "Upload your resume and get a score out of 100. Every point taken off shows the exact line and what to change. The file is read in your browser and never uploaded.",
  alternates: { canonical: "/resume" },
};

// For each career path: the skills student postings in that path ask for most, and how often
function pathSkills(): PathSkills {
  const count = new Map<string, Map<string, number>>(), total = new Map<string, number>();
  for (const j of jobs()) {
    if (!j.level || !j.skills?.length) continue;
    for (const p of j.paths) {
      total.set(p, (total.get(p) ?? 0) + 1);
      const m = count.get(p) ?? new Map<string, number>();
      for (const s of j.skills) m.set(s, (m.get(s) ?? 0) + 1);
      count.set(p, m);
    }
  }
  const out: PathSkills = {};
  for (const [p, m] of count) {
    const n = total.get(p) ?? 0;
    if (n < 15) continue; // too few postings to say what a path asks for
    out[p] = { postings: n, skills: [...m].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([skill, c]) => ({ skill, share: c / n })).filter((s) => s.share >= 0.06) };
  }
  return out;
}

export default function Page() {
  return <ResumeGrader paths={paths()} pathSkills={pathSkills()} />;
}
