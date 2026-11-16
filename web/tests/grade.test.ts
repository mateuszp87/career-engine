// The resume grader must find what a recruiter would, on text exactly as a PDF gives it (no bullet marks).
//   npx tsx tests/grade.test.ts
import assert from "node:assert/strict";
import { gradeResume } from "../src/lib/grade";
import { parseResume } from "../src/lib/resume";

const R = "Jordan Example\n\njordan@example.com | 555-010-2000 | linkedin.com/in/jordanexample\n\nEDUCATION\n\nUniversity of Oregon , Eugene, OR\nB.S. in Finance, Expected June 2027\nGPA: 3.55\n\nEXPERIENCE\n\nNorthwind Advisors , San Jose, CA\n\nTax Intern , Jun 2026 - Aug 2026\nPrepared 40 individual returns with a team of 6, cutting review time by 20%\nResponsible for organizing client documents\nWorked on research memos for partners\n\nCampus Consulting Group\n\nProject Lead , September 2025 - Present\nLed 5 consultants on a pricing study for a local credit union.\nPresenting findings to the client board\n\nSKILLS\n\nExcel, PowerPoint, SQL, Tableau";

const d = parseResume(R, []);
assert.equal(d.school, "University of Oregon");
assert.equal(d.gradYear, "2027");
assert.equal(d.gpa, "3.55");
assert.deepEqual(d.roles.map((r) => r.title), ["Tax Intern", "Project Lead"]);
assert.ok(d.skills.some((s) => s.name === "SQL"));

const g = gradeResume(R, d, 1);
const f = (id: string) => g.findings.find((x) => x.id === id);
assert.equal(g.stats.bullets, 5);
assert.equal(g.stats.withNumbers, 2);
assert.equal(g.cats.find((c) => c.id === "reads")?.score, 25, "contact details and headings are all present");
assert.deepEqual(f("weak")?.lines, ["Responsible for organizing client documents", "Worked on research memos for partners"]);
assert.ok(f("dates"), "Jun 2026 and September 2025 are two date styles");
assert.ok(f("periods"));
assert.deepEqual(f("ing")?.lines, ["Presenting findings to the client board"]);
assert.equal(f("no-gpa"), undefined);
assert.equal(g.score, g.cats.reduce((s, c) => s + c.score, 0));
assert.ok(g.score > 55 && g.score < 85, `score ${g.score} should sit in the middle for a thin but clean resume`);

// A resume with nothing wrong loses nothing for things it does right
const clean = R.replace("Responsible for organizing client documents", "Organized documents for 40 clients").replace("Worked on research memos for partners", "Wrote 6 research memos for 2 partners")
  .replace("September 2025", "Sep 2025").replace("credit union.", "credit union").replace("Presenting findings to the client board", "Presented findings to a 7-person client board");
const g2 = gradeResume(clean, parseResume(clean, []), 1);
assert.ok(g2.score > g.score + 15, `fixing the flagged lines should raise the score (${g.score} -> ${g2.score})`);
assert.equal(g2.findings.filter((x) => ["weak", "dates", "periods", "ing", "numbers"].includes(x.id)).length, 0);

console.log(`grader ok: ${g.score} -> ${g2.score} after fixes`);
