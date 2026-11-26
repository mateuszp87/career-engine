// The resume grader must find what a recruiter would, on text exactly as a PDF gives it (no bullet marks).
//   npx tsx tests/grade.test.ts
import fs from "node:fs";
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
assert.ok(f("order-experience"), "a current role listed under a role that ended should be flagged");
assert.equal(f("edu-order"), undefined, "Education is already on top");
assert.equal(f("leadership"), undefined, "Led 5 consultants counts as leading");
assert.equal(f("lone"), undefined);
const soft = gradeResume(R.replace("Excel, PowerPoint, SQL, Tableau", "Excel, SQL, Communication, Leadership, Microsoft Office"), d, 1);
assert.ok(soft.findings.some((x) => x.id === "soft-skills") && soft.findings.some((x) => x.id === "office"));
const eduLast = "Jordan Example\njordan@example.com | 555-010-2000\n\nEXPERIENCE\n\nTax Intern , Jun 2026 - Aug 2026\nPrepared 40 returns\nFiled 12 extensions\n\nEDUCATION\n\nUniversity of Oregon\nB.S. in Finance, Expected June 2027\n\nSKILLS\n\nExcel";
assert.ok(gradeResume(eduLast, parseResume(eduLast, []), 1).findings.some((x) => x.id === "edu-order"));
assert.ok(g.score > 55 && g.score < 85, `score ${g.score} should sit in the middle for a thin but clean resume`);

// A resume with nothing wrong loses nothing for things it does right
const clean = R.replace("Responsible for organizing client documents", "Organized documents for 40 clients").replace("Worked on research memos for partners", "Wrote 6 research memos for 2 partners")
  .replace("September 2025", "Sep 2025").replace("credit union.", "credit union").replace("Presenting findings to the client board", "Presented findings to a 7-person client board");
const g2 = gradeResume(clean, parseResume(clean, []), 1);
assert.ok(g2.score >= g.score + 12, `fixing the flagged lines should raise the score (${g.score} -> ${g2.score})`);
assert.equal(g2.findings.filter((x) => ["weak", "dates", "periods", "ing", "numbers"].includes(x.id)).length, 0);

// Bullet by bullet: What / How / Outcome and a fill-in shape in the student's own words
import { checkBullet } from "../src/lib/bullets";
const b1 = checkBullet("Responsible for updating pitch books for senior bankers", "", false);
assert.equal(b1.strength, "weak");
assert.ok(b1.shape.startsWith("Updated pitch books for senior bankers"), b1.shape);
assert.ok(b1.shape.includes("[the outcome]"));
const b2 = checkBullet("Grew membership from 30 to 85 by launching a weekly stock pitch competition");
assert.equal(b2.strength, "strong");
assert.deepEqual(b2.has, { action: true, how: true, result: true, number: true });
assert.equal(checkBullet("Helping plan events for 200 attendees").shape.split(",")[0], "Planned events for 200 attendees");
assert.equal(checkBullet("Processed ticket sales").has.how, false, "a job function is not a how");

// Real PDF layouts: one column with dates on the right, a two-column sidebar template, a Word-style table
(async () => {
  const { readPdf } = await import("./readpdf");
  const want: Record<string, { roles: string[]; school: string; grad: string; gpa: string; bullets: number }> = {
    "single-column": { roles: ["Investment Banking Summer Analyst", "Project Lead", "Vice President"], school: "University of Oregon", grad: "2027", gpa: "3.62", bullets: 7 },
    "two-column": { roles: ["Marketing Analyst Intern", "Peer Tutor"], school: "University of Washington", grad: "2026", gpa: "3.4", bullets: 5 },
    "table-layout": { roles: ["Audit Intern", "Ticket Office Associate"], school: "University of Oregon", grad: "2026", gpa: "3.8", bullets: 4 },
  };
  for (const [f, w] of Object.entries(want)) {
    const r = await readPdf(`${__dirname}/resumes/${f}.pdf`);
    const d = parseResume(r.text, []);
    assert.deepEqual(d.roles.map((x) => x.title), w.roles, `${f}: roles`);
    assert.equal(d.school, w.school, `${f}: school`);
    assert.equal(d.gradYear, w.grad, `${f}: grad year`);
    assert.equal(d.gpa, w.gpa, `${f}: gpa`);
    const gr = gradeResume(r.text, d, r.pages);
    assert.equal(gr.checks.length, w.bullets, `${f}: bullets found`);
    assert.ok(gr.checks.every((c) => c.role), `${f}: every bullet sits under a role`);
  }
  console.log(`grader ok: ${g.score} -> ${g2.score} after fixes; 3 PDF layouts read correctly`);
})();

// Graded like a person would: a strong senior's resume (experience first, education last, a Campus Leadership
// section, roles grouped under one organization, outcomes written as "lifting 550%" or "at a 65% win rate")
// is an A, and the same resume with weak bullets swapped in drops a full grade or more.
{
  const strong = fs.readFileSync(new URL("./resumes/strong-senior.txt", import.meta.url), "utf8");
  const gs = gradeResume(strong, parseResume(strong, []), 1);
  const ids = gs.findings.map((x) => x.id);
  assert.ok(gs.score >= 90, `strong senior resume scored ${gs.score} (${ids.join(", ")})`);
  assert.ok(!ids.includes("edu-order"), "education last is fine once there are 2+ real roles");
  assert.ok(!ids.includes("order-experience"), "roles grouped under one organization aren't out of order");
  const weak = strong
    .replace(/^Built an AI business development agent.*$/m, "Responsible for building an AI tool for the business development team")
    .replace(/^Rebuilt 20 Excel.*$/m, "Worked on Excel workpapers for clients")
    .replace(/^Researched and qualified.*$/m, "Helped research companies in Spain")
    .replace(/^Rewrote LinkedIn.*$/m, "Managed LinkedIn page")
    .replace(/^Led a 5-person.*$/m, "Participated in an ERP project for a client")
    .replace(/^Designed risk limits.*$/m, "Designed risk rules for the bot");
  const gw = gradeResume(weak, parseResume(weak, []), 1);
  assert.ok(gs.score - gw.score >= 10, `weak bullets only cost ${gs.score - gw.score} points`);
  console.log(`human-style grading ok: strong ${gs.score} (${gs.letter}), weakened ${gw.score} (${gw.letter})`);

  // Dates, places, coursework, skills, a client name or "Member since 2023" are facts, not bullets that need a result
  const facts = fs.readFileSync(new URL("./resumes/fact-lines.txt", import.meta.url), "utf8");
  const gf = gradeResume(facts, parseResume(facts, []), 1);
  for (const t of ["June 2026 – August 2026", "San Jose, CA", "Relevant Coursework", "Languages:", "Interests:", "Member since 2023", "Client:", "GPA:"])
    assert.ok(!gf.checks.some((c) => c.text.includes(t)), `"${t}" was graded as a bullet`);
  assert.ok(gf.skipped.length >= 8, `only ${gf.skipped.length} fact lines left alone`);
  assert.ok(gf.checks.length === 4 && gf.checks.every((c) => c.strength === "strong"), "the four real bullets should be graded, and all are strong");
  console.log(`fact lines ok: ${gf.skipped.length} left alone, ${gf.checks.length} real bullets graded, score ${gf.score}`);
}
