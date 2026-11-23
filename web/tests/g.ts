// npx tsx tests/g.ts tests/resumes/x.txt  -> score, categories, findings, bullet strengths
import fs from "node:fs";
import { gradeResume } from "../src/lib/grade";
import { parseResume, sections, clean } from "../src/lib/resume";
const t = fs.readFileSync(process.argv[2], "utf8");
const d = parseResume(t, []);
const g = gradeResume(t, d, 1);
console.log("SCORE", g.score, g.label, g.cats.map((c) => `${c.id} ${c.score}/${c.max}`).join(" | "));
console.log("sections", Object.keys(sections(clean(t))), "roles", d.roles.map((r) => `${r.title} @ ${r.company} [${r.dates}] ${r.section}`));
for (const f of g.findings) console.log(` -${f.points} ${f.id}: ${f.title}`, f.lines.slice(0, 2).map((l) => l.slice(0, 60)));
const c = { strong: 0, good: 0, weak: 0 }; for (const b of g.checks) c[b.strength]++;
console.log("bullets", c); for (const b of g.checks) if (b.strength !== "strong") console.log("  ", b.strength, JSON.stringify(b.has), b.text.slice(0, 70));
