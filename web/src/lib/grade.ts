// Resume grader. Fixed rules, runs in the browser, and every point taken off names the exact line it came from.
// It grades and points. It never rewrites: the words on a resume should be the student's own.
import { checkBullet, type BulletCheck } from "./bullets";
import { bulletsOf, clean, DATE_RANGE, HEADER, LOCATION, sections, type ResumeData } from "./resume";
import { metricText, SHORTHAND, unexplained } from "./abbrev";

export type Cat = "reads" | "bullets" | "structure" | "polish";
export const CATS: { id: Cat; label: string; max: number; about: string }[] = [
  { id: "reads", label: "Reads cleanly", max: 25, about: "Can hiring software and a skimming recruiter find your sections, dates and contact details?" },
  { id: "bullets", label: "Bullet strength", max: 35, about: "Do your bullets start strong and show results with numbers?" },
  { id: "structure", label: "Structure", max: 20, about: "Length, and the facts a student resume is expected to carry." },
  { id: "polish", label: "Consistency", max: 20, about: "Small things that read as careless when they don't match." },
];
export interface Finding {
  id: string; cat: Cat;
  points: number;     // points this costs right now
  title: string;      // what's wrong
  why: string;        // why it matters
  fix: string;        // what to do (an instruction, never a rewrite)
  lines: string[];    // the exact lines from the resume
  more: number;       // how many more lines than shown
}
export interface Grade {
  score: number; label: string; letter: string;
  cats: { id: Cat; label: string; max: number; score: number; about: string }[];
  findings: Finding[];
  wins: string[];
  checks: BulletCheck[];   // every bullet, checked on its own
  skipped: { line: string; why: string }[]; // lines that are facts, not bullets, so they don't need an outcome
  order: string[];         // section headings in the order they appear
  stats: { bullets: number; withNumbers: number; words: number; pages: number; roles: number };
}

const WEAK = /^(responsible for|duties includ\w*|tasked with|in charge of|helped?\b|helping\b|assist(ed|ing|s)?\b|worked (on|with|in|as|closely)|participated in|involved in|served as|was\b|were\b|various\b|utiliz(ed|ing)\b|exposure to|gained\b|learned\b|shadowed\b)/i;
const NUMBER = /(\$\s?\d|\d+(\.\d+)?\s?(%|x\b|k\b|m\b|mm\b|bn\b|b\b|\+)|\b\d{1,3}(,\d{3})+\b|\b(?!(?:19|20)\d\d\b)\d+(\.\d+)?\b)/i;
const FILLER = /\b(hard[- ]?working|team[- ]player|detail[- ]oriented|results[- ](driven|oriented)|self[- ]starter|go[- ]getter|highly motivated|passionate|synerg\w+|think outside the box|dynamic|fast learner|quick learner|people person|strong work ethic|excellent communication skills)\b/i;
const FIRST_PERSON = /(^|\s)(I|I'm|I've|my|me|we|our)(\s|$)/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE = /(\+?\d[\d\s().-]{8,}\d)/;
const MON_S = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)";

const words = (s: string) => s.split(/\s+/).filter(Boolean);
const show = (ls: string[], n = 4) => ({ lines: ls.slice(0, n).map((l) => (l.length > 190 ? l.slice(0, 190) + "…" : l)), more: Math.max(0, ls.length - n) });

// "Jun 2026", "June 2026", "06/2026", "Summer 2026", "2026": which style a date range uses
function dateStyle(d: string) {
  if (/\b\d{1,2}\/\d{2,4}\b/.test(d)) return "numbers (06/2026)";
  if (/\b(summer|fall|spring|winter)\b/i.test(d)) return "seasons (Summer 2026)";
  if (new RegExp(`\\b${MON_S}\\.?\\s+\\d{4}`, "i").test(d)) return "short months (Jun 2026)";
  if (/\b(january|february|march|april|june|july|august|september|october|november|december)\s+\d{4}/i.test(d)) return "full months (June 2026)";
  return "years only (2026)";
}

// A line that opens with something done ("Built", "Led", "Organizing") is a bullet even when it's short
const VERB_START = /^([A-Z][a-z]+(ed|ing)|Led|Built|Ran|Drove|Grew|Won|Wrote|Cut|Sold|Made|Set|Taught|Oversaw|Spoke|Held|Kept|Brought|Raised|Saved|Responsible|Helped|Managed|Created)\b/;

export function gradeResume(text: string, data: ResumeData | null, pages = 0): Grade {
  const lines = clean(text);
  const sec = sections(lines);
  const all = lines.join("\n");
  // Not every line under a dot is a bullet that needs a result. Dates, places, coursework, skills, a client name or
  // "Member since 2023" are facts; grading them for an outcome is how a strong resume gets marked down.
  const skipped: { line: string; why: string }[] = [];
  const factSections = new Set([...(sec.education ?? []), ...(sec.skills ?? []), ...(sec.interests ?? []), ...(sec.certifications ?? []), ...(sec.awards ?? [])].map((l) => l.replace(/^[•·▪◦‣●○■□➢►\-*]\s*/, "").trim()));
  const kind = (b: string): string => {
    const t = b.trim(), w = t.split(/\s+/).length;
    if (factSections.has(t)) return "Education or skills detail";
    if (DATE_RANGE.test(t) && t.replace(DATE_RANGE, "").replace(/[\s|,–—-]+/g, "").length < 4) return "A date";
    if (LOCATION.test(t.replace(/\s*\|.*$/, ""))) return "A place";
    if (/^[A-Z][A-Za-z0-9 &/'’.-]{1,28}:\s*\S/.test(t) && !/^(Result|Impact|Outcome)s?:/i.test(t)) return "A label and its details";
    if (w <= 6 && !VERB_START.test(t)) return "Context, not an action";
    return "";
  };
  const bullets = bulletsOf(lines).filter((b) => { const k = kind(b); if (k) skipped.push({ line: b, why: k }); return !k; });
  const n = bullets.length;
  const wc = words(all).length;
  const roles = data?.roles ?? [];
  const F: Finding[] = [];
  const wins: string[] = [];
  const add = (id: string, cat: Cat, points: number, title: string, why: string, fix: string, ls: string[] = []) => {
    const pts = Math.round(points);
    if (pts >= 1) F.push({ id, cat, points: pts, title, why, fix, ...show(ls) });
  };

  // ---------- Reads cleanly (25) ----------
  const has = { edu: !!sec.education?.length, exp: !!sec.experience?.length, skills: !!sec.skills?.length };
  if (!has.edu) add("no-edu", "reads", 5, "No Education heading found", "Hiring software sorts a resume by its headings. Without a plain \"Education\" heading your school and degree can be missed.", "Add a heading that says exactly \"Education\" on its own line.");
  if (!has.exp) add("no-exp", "reads", 5, "No Experience heading found", "Software looks for \"Experience\" or \"Work Experience\" to find your jobs. A creative heading can hide them.", "Use a heading that says \"Experience\" or \"Work Experience\" on its own line.");
  if (!has.skills) add("no-skills", "reads", 3, "No Skills section found", "Recruiters search by skill. A Skills section is where they and the software look first.", "Add a \"Skills\" heading with the tools you can actually use (Excel, SQL, and so on).");
  if (has.edu && has.exp && has.skills) wins.push("Education, Experience and Skills headings are all there and easy to find.");
  const top = lines.slice(0, 8).join(" ");
  if (!EMAIL.test(all)) add("no-email", "reads", 3, "No email address found", "A recruiter can't reply without it, and software uses it to file you.", "Put your email in the top lines as plain text, not inside an image or header graphic.");
  if (!PHONE.test(top) && !PHONE.test(all)) add("no-phone", "reads", 2, "No phone number found", "Many recruiters call or text for a first screen.", "Add your phone number next to your email.");
  if (!/linkedin\.com\/in\//i.test(all)) add("no-linkedin", "reads", 1, "No LinkedIn link", "Most recruiters open it. If it's missing they have to search for you.", "Add your LinkedIn address (linkedin.com/in/yourname) to the top line.");
  if (has.exp && !roles.some((r) => r.section === "experience")) add("no-roles", "reads", 4, "Couldn't find job titles with dates", "If we can't pair a title with dates, hiring software probably can't either. This usually means dates sit in a table, a column, or a text box.", "Put each role's title, company and dates on normal lines of text, with the dates written like \"Jun 2026 - Aug 2026\".");
  const garbled = lines.filter((l) => /\(cid:\d+\)|\uFFFD/.test(l) || (words(l).length >= 6 && words(l).filter((w) => w.length === 1).length / words(l).length > 0.6));
  if (garbled.length) add("garbled", "reads", 2, "Some text doesn't read as text", "These lines came out scrambled when read by a machine. Letter-spaced headings, icons and unusual fonts cause it.", "Use a standard font, remove letter spacing and icons, then check again.", garbled);

  // ---------- Bullet strength (35) ----------
  // Each bullet against What / How / Outcome, tagged with the role it sits under
  const checks: BulletCheck[] = [];
  {
    let role = "", current = true;
    const roleAt = new Map(roles.map((r) => [r.line, r]));
    for (const l of lines) {
      const d = !/^(•|-\s)/.test(l) ? l.match(DATE_RANGE)?.[0] : undefined;
      const r = roleAt.get(l) ?? roles.find((x) => x.line && l.includes(x.line.slice(0, 30))) ?? (d ? roles.find((x) => x.dates && (x.dates === d || x.dates.includes(d) || d.includes(x.dates))) : undefined);
      if (r && !/^(•|-\s)/.test(l)) { role = [r.title, r.company].filter(Boolean).join(", "); current = /present|current|now/i.test(r.dates); continue; }
      const b = l.replace(/^(•|-|–|\*)\s*/, "");
      if (bullets.includes(b)) checks.push(checkBullet(b, role, current));
    }
    for (const b of bullets) if (!checks.some((c) => c.text === b.trim().replace(/\.$/, ""))) checks.push(checkBullet(b, "", true));
  }
  let withNum = 0;
  if (!n) {
    add("no-bullets", "bullets", 35, "No bullet points found", "Recruiters skim. Paragraphs get skipped, and bullets are where your results go.", "Under each role, list what you did as bullets: one line each, starting with what you did and ending with the result.");
  } else {
    const noNum = bullets.filter((b) => !NUMBER.test(metricText(b)));
    withNum = n - noNum.length;
    const share = withNum / n;
    add("numbers", "bullets", 10 * (1 - Math.min(1, share / 0.5)), `${noNum.length} of ${n} bullets have no number`, "A number is proof. \"Built a model\" is a claim; \"cut quote time 30% for 12 analysts\" is a result. Aim for a number in at least half your bullets.", "For each line, add how many, how much, how often, or how fast. Team size, dollars, percent, hours saved and number of clients all count.", noNum);
    if (share >= 0.5) wins.push(`${withNum} of ${n} bullets have a number in them.`);

    const noResult = checks.filter((c) => c.has.action && !c.has.result).map((c) => c.text);
    add("results", "bullets", Math.min(12, Math.round((noResult.length / n) * 20)), `${noResult.length} bullet${noResult.length > 1 ? "s have" : " has"} no outcome`, "A strong bullet is what you did, how, and the outcome. A task with no outcome reads like a job description, and the outcome is what a recruiter remembers.", "End each with what changed because of you: time saved, money made, people reached, a decision made. The Bullets tab has a shape to fill in for each one.", noResult);
    if (n && noResult.length <= n * 0.25) wins.push("Most of your bullets show what came of your work, not just the task.");

    const weak = bullets.filter((b) => WEAK.test(b));
    add("weak", "bullets", Math.min(12, weak.length * 3), `${weak.length} bullet${weak.length > 1 ? "s" : ""} open${weak.length > 1 ? "" : "s"} weak`, "Openers like \"Responsible for\", \"Helped\" and \"Assisted with\" describe a job, not what you did. Recruiters read the first two words of each bullet.", "Start with the action you took: built, led, analyzed, sold, wrote, cut, launched.", weak);
    if (!weak.length) wins.push("Every bullet opens with what you did, not \"Responsible for\" or \"Helped\".");

    // About two printed lines on a one-page resume is ~230 characters; past that the end of the bullet stops being read
    const long = bullets.filter((b) => b.length > 235), short = bullets.filter((b) => words(b).length < 6);
    add("long", "bullets", Math.min(3, long.length * 1.5), `${long.length} bullet${long.length > 1 ? "s run" : " runs"} long`, "Past about two lines a bullet stops being read. The result at the end gets lost.", "Cut to two lines. Keep the action and the result, drop the background.", long);
    add("short", "bullets", Math.min(2, short.length), `${short.length} bullet${short.length > 1 ? "s are" : " is"} too short to say anything`, "A few words can't show what you did or what came of it.", "Add what you did it with and what happened because of it.", short);

    // The same verb three times under one role or section reads as the same work; across a whole page it's normal
    const first = new Map<string, string[]>();
    for (const c of checks) { const v = c.verb.toLowerCase().replace(/[^a-z]/g, ""); if (v.length > 2) { const k = `${v}|${c.role.split(",").slice(-1)[0]}`; first.set(k, [...(first.get(k) ?? []), c.text]); } }
    const overall = new Map<string, number>();
    for (const c of checks) { const v = c.verb.toLowerCase().replace(/[^a-z]/g, ""); overall.set(v, (overall.get(v) ?? 0) + 1); }
    const repeats = [...first.entries()].filter(([k, ls]) => ls.length >= 3 || (overall.get(k.split("|")[0]) ?? 0) >= 5).map(([k, ls]) => [k.split("|")[0], ls] as [string, string[]]);
    if (repeats.length) add("repeat", "bullets", Math.min(3, repeats.length * 1.5), `"${repeats.map(([v]) => v[0].toUpperCase() + v.slice(1)).join("\", \"")}" starts ${repeats[0][1].length}${repeats.length > 1 ? "+" : ""} bullets`, "The same opening word over and over makes different work look like the same work.", "Vary the verb to match what you actually did each time.", repeats.flatMap(([, ls]) => ls));

    // Bullets per role: one bullet looks like filler, seven or more buries the best one
    const perRole = new Map<string, string[]>();
    for (const c of checks) if (c.role) perRole.set(c.role, [...(perRole.get(c.role) ?? []), c.text]);
    const lone = [...perRole.entries()].filter(([, b]) => b.length === 1).map(([r]) => r);
    const heavy = [...perRole.entries()].filter(([, b]) => b.length >= 7);
    if (lone.length) add("lone", "bullets", Math.min(2, lone.length), `${lone.length} role${lone.length > 1 ? "s have" : " has"} a single bullet`, "One bullet reads like the role didn't matter. Two to four is the usual range for a student role.", "Add a second bullet with a different part of the job, or fold the role into another section.", lone);
    if (heavy.length) add("heavy", "bullets", 2, `${heavy.map(([r]) => r.split(",")[0]).join(", ")} ${heavy.length > 1 ? "have" : "has"} ${heavy[0][1].length}+ bullets`, "Past five or six bullets a recruiter stops reading, and your best result may be the one they skip.", "Keep the four strongest and move the best one to the top.", heavy.flatMap(([, b]) => b.slice(5)));

    if (n < 6) add("thin", "bullets", 3, `Only ${n} bullet${n > 1 ? "s" : ""} on the page`, "There isn't enough here for a recruiter to judge. Most strong student resumes carry 10 to 16.", "Add bullets for class projects, clubs, part-time jobs and volunteering. They count.");
    else if (n < 10) add("thin", "bullets", 1, `${n} bullets is on the light side`, "Most strong student resumes carry 10 to 16 bullets across their roles.", "Add one more bullet to your two most relevant roles.");
  }

  // ---------- Structure (20) ----------
  if (pages > 1) add("pages", "structure", 7, `${pages} pages`, "For a student or new grad, one page is the standard. A second page usually goes unread.", "Cut older and less relevant items until it fits one page. Tighten margins before shrinking the font below 10pt.");
  else if (!pages && wc > 750) add("pages", "structure", 5, `About ${wc} words, likely over one page`, "For a student or new grad, one page is the standard.", "Cut older and less relevant items until it fits one page.");
  else if (wc < 220) add("too-thin", "structure", 5, `Only about ${wc} words`, "The page looks empty, which reads as little experience even when that isn't true.", "Add projects, clubs, coursework and part-time work with bullets under each.");
  else if (pages === 1) wins.push("One page, which is what recruiters expect from a student.");
  if (!data?.gradYear) add("no-grad", "structure", 4, "No graduation date found", "Student and new grad roles are filtered by class year. Without it you can be screened out before anyone reads further.", "Write it in Education as \"Expected June 2027\" or \"May 2026\".");
  if (!data?.school) add("no-school", "structure", 2, "Couldn't find your school", "Your school name should be easy to spot in the Education section.", "Write the full name, like \"University of Oregon\", on its own line under Education.");
  if (!data?.gpa) add("no-gpa", "structure", 2, "No GPA listed", "Many student postings set a GPA floor, and a missing GPA is often read as a low one.", "If yours is 3.0 or higher, list it. If not, leave it off.");
  if (roles.length < 2) add("few-roles", "structure", 5, roles.length ? "Only one role with dates" : "No roles with dates", "One entry can't show a pattern. Recruiters look for two or three things you've stuck with.", "Add clubs, projects, part-time jobs or volunteering as their own entries with a title and dates.");
  else wins.push(`${roles.length} roles with titles and dates.`);

  // Order: students lead with Education, and roles run newest first
  const order = Object.keys(sec).filter((k) => k !== "top" && sec[k]?.length);
  const year = new Date().getFullYear();
  const student = !data?.gradYear || +data.gradYear >= year;
  // Education first is the rule while school is your strongest line. Once you have two or more real roles, putting
  // experience first is a normal choice recruiters and reviewers often recommend, so it costs nothing.
  const jobs = roles.filter((r) => r.section === "experience").length;
  if (student && has.edu && has.exp && jobs < 2 && order.indexOf("education") > order.indexOf("experience"))
    add("edu-order", "structure", 2, "Education sits below Experience", "For a student, school, major, graduation date and GPA are the first things a recruiter screens on. They should be at the top.", "Move Education to right under your name and contact line.");
  const endOf = (d: string) => {
    if (/present|current|now/i.test(d)) return 999999;
    const m = d.match(/((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d\d)\s*$/i) ?? d.match(/(\d{1,2})\/((?:19|20)\d\d)\s*$/);
    if (!m) return 0;
    const mon = m[1] ? (/^\d/.test(m[1]) ? +m[1] : "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[1].slice(0, 3).toLowerCase()) / 3 + 1) : 12;
    return +m[2] * 100 + mon;
  };
  // Newest first, the way a person reads it: within each heading (Leadership and Projects are separate lists), and
  // several roles at one organization stay grouped under it, so the group sorts by its latest role
  {
    // A role line can be two printed lines joined ("Company, City | Title Dates"): find where its title line sits
    const lineAt = (r: (typeof roles)[number]) => {
      const parts = (r.line || "").split(" | ").map((x) => x.slice(0, 30)).filter(Boolean);
      return Math.max(-1, ...parts.map((p) => lines.findIndex((l) => l.includes(p))));
    };
    const heads = lines.map((l, i) => (l.length < 40 && !/\d/.test(l) && !/,/.test(l) && l.split(/\s+/).length <= 4 && HEADER.test(l.replace(/[:|]+$/, "")) ? i : -1)).filter((i) => i >= 0);
    const blocks = new Map<number, { r: (typeof roles)[number]; end: number }[][]>();
    for (const r of roles.filter((x) => x.dates)) {
      const at = lineAt(r), end = endOf(r.dates);
      if (at < 0 || !end) continue;
      const h = Math.max(-1, ...heads.filter((i) => i < at));
      const groups = blocks.get(h) ?? [];
      if (r.company || !groups.length) groups.push([{ r, end }]); else groups[groups.length - 1].push({ r, end });
      blocks.set(h, groups);
    }
    const out: string[] = [];
    for (const groups of blocks.values()) {
      const ends = groups.map((g) => Math.max(...g.map((x) => x.end)));
      groups.forEach((g, i) => { if (i > 0 && ends[i] > ends[i - 1] + 1) out.push(g[0].r.line || `${g[0].r.title}, ${g[0].r.dates}`); });
      for (const g of groups) g.forEach((x, i) => { if (i > 0 && x.end > g[i - 1].end + 1) out.push(x.r.line || `${x.r.title}, ${x.r.dates}`); });
    }
    if (out.length) add("order-experience", "structure", 3, "Some sections aren't newest first", "Recruiters expect your most recent role at the top of each section and read it first. Out of order, your latest work gets skipped.", "Sort each section by end date, current roles first. Roles at the same organization can stay grouped together.", out);
  }
  if (roles.length >= 2 && !/\b(led|lead|president|vice president|founder|co-?founded|founded|captain|chair|director|head of|organized|managed a team|mentored|treasurer|officer)\b/i.test(all))
    add("leadership", "structure", 2, "No sign of leading anything", "For business, consulting and finance roles, recruiters look for at least one time you led people or a project.", "If you ran a club role, a project team or an event, make that visible in the title or the first bullet. Don't add it if it isn't true.");
  else if (roles.length >= 2) wins.push("Shows you've led something, which recruiters look for.");

  // ---------- Consistency (20) ----------
  const styles = new Map<string, string>();
  for (const r of roles) if (r.dates) { const s = dateStyle(r.dates); if (!styles.has(s)) styles.set(s, r.line.match(/\b\d{1,2}\/\d{2,4}\s*[-–—]\s*[\w/]+/)?.[0] ?? r.dates); }
  if (styles.size > 1) add("dates", "polish", 6, `Dates are written ${styles.size} different ways`, "Mixed date formats are the most common sign of a resume put together in a hurry. Software can also misread them.", `Pick one style and use it everywhere. You use: ${[...styles.keys()].join(", ")}.`, [...styles.values()]);
  else if (roles.length > 1) wins.push("Dates are written the same way throughout.");
  if (n >= 4) {
    const dot = bullets.filter((b) => /\.\s*$/.test(b));
    if (dot.length && dot.length < n) {
      const minority = dot.length <= n / 2 ? dot : bullets.filter((b) => !/\.\s*$/.test(b));
      add("periods", "polish", 4, "Some bullets end with a period and some don't", "It's a small thing, but it's the kind a careful reader notices.", `${dot.length <= n / 2 ? "Remove the periods from" : "Add periods to"} these so every bullet matches.`, minority);
    }
  }
  const fp = bullets.filter((b) => FIRST_PERSON.test(b));
  add("first-person", "polish", Math.min(3, fp.length * 1.5), `${fp.length} bullet${fp.length > 1 ? "s use" : " uses"} "I", "my" or "we"`, "Resumes drop the pronoun. It saves space and reads more direct.", "Remove the pronoun and start with the verb.", fp);
  const fill = lines.filter((l) => FILLER.test(l)).map((l) => l.replace(/^(•|-|–|\*)\s*/, ""));
  add("filler", "polish", Math.min(4, fill.length * 2), `${fill.length} line${fill.length > 1 ? "s lean" : " leans"} on filler words`, "Words like \"hard-working\" and \"detail-oriented\" are on every resume, so they tell a recruiter nothing.", "Delete the adjective and show it with something you did.", fill);
  const ing = bullets.filter((b) => /^[A-Za-z]+ing\b/.test(b) && !WEAK.test(b));
  add("ing", "polish", Math.min(3, ing.length), `${ing.length} bullet${ing.length > 1 ? "s start" : " starts"} with an -ing word`, "\"Managing\" and \"Creating\" read softer than \"Managed\" and \"Created\", and they clash with your other bullets.", "Use past tense for past roles and plain present tense for a current one.", ing);
  // Skills lists: soft skills say nothing there, and "Microsoft Office" is assumed
  const skillLines = sec.skills ?? [];
  const soft = skillLines.filter((l) => /\b(communication|teamwork|team player|leadership|problem[- ]solving|time management|critical thinking|interpersonal|work ethic|adaptab\w+|organized|organizational skills)\b/i.test(l));
  add("soft-skills", "polish", Math.min(2, soft.length * 1.5), "Soft skills listed under Skills", "Anyone can type \"communication\" or \"leadership\". Recruiters skip them in a Skills list and look for them in your bullets instead.", "Keep Skills to tools, languages and methods. Show the soft skills through what you did.", soft);
  const office = skillLines.filter((l) => /(microsoft|ms) office(?!\s*(suite\s*)?\()/i.test(l));
  add("office", "polish", Math.min(1, office.length), "\"Microsoft Office\" without specifics", "Everyone has used Office. Recruiters want to know which tools and how far you can go with them.", "Name the tool and the level: \"Excel (pivot tables, VLOOKUP, financial models)\".", office);

  // Abbreviations: business shorthand (DCF, KPI, M&A) is fine; a club or team's own letters (OCG, PDC) never spelled
  // out means nothing to a stranger, and texting shorthand (w/, mgmt) reads rushed
  {
    const skip = new Set([...lines.slice(0, 3), ...(sec.skills ?? []), ...(sec.certifications ?? [])]);
    const unk = unexplained(lines, skip);
    add("acronyms", "polish", Math.min(3, unk.length), `${unk.map((u) => u.abbr).slice(0, 4).join(", ")}${unk.length > 4 ? " and more" : ""} never spelled out`,
      "A recruiter outside your school or team won't know what these letters stand for, and software can't match them to anything.",
      "Write the full name once with the letters after it, like \"Oregon Consulting Group (OCG)\", then use the letters after that.", unk.map((u) => u.line));
    const sh = bullets.filter((b) => SHORTHAND.test(b));
    add("shorthand", "polish", Math.min(2, sh.length), `${sh.length} bullet${sh.length > 1 ? "s use" : " uses"} texting shorthand`, "\"w/\", \"mgmt\" and \"approx\" save a few letters and read as rushed.", "Write the words out: with, management, about.", sh);
    const passive = bullets.filter((b) => /\b(was|were|been|being|is|are)\s+(\w+ly\s+)?\w+(ed|en)\b(\s+by\b)?/i.test(b) && !/^(was|were)\b/i.test(b));
    add("passive", "polish", Math.min(2, passive.length), `${passive.length} bullet${passive.length > 1 ? "s hide" : " hides"} who did the work`, "\"Was selected\" or \"were reduced by\" hides that it was you. Recruiters read for what you did.", "Put yourself back in as the doer: \"Cut costs\" instead of \"Costs were reduced\".", passive);
  }

  // What a recruiter screens a student for beyond the job itself (the same idea as VMock's competencies):
  // working with people, explaining your work, analysis, and starting things. Leadership is checked above.
  if (n >= 4) {
    const COMP: [string, RegExp][] = [
      ["working on a team", /\b(collaborat\w*|partner(ed|ing) with|cross[- ]functional|team of \d+|with (a|an) \d+[- ]person|alongside|co-?(led|authored|founded))\b/i],
      ["explaining your work", /\b(present(ed|ing)|pitch(ed|ing)|brief(ed|ing)|wrote|writ(ing|ten)|published|taught|train(ed|ing)|spoke|communicat\w*)\b/i],
      ["analysis", /\b(analy\w+|model(ed|ing|led)?|research(ed)?|forecast\w*|evaluat\w+|assess\w*|quantif\w+|survey(ed)?|valu(ed|ation))\b/i],
      ["starting something", /\b(found(ed)?|co-?founded|launch(ed)?|start(ed)?|initiat\w+|propos(ed)|pilot(ed)?|creat(ed)|built|introduc(ed))\b/i],
    ];
    const missing = COMP.filter(([, rx]) => !bullets.some((b) => rx.test(b))).map(([k]) => k);
    if (missing.length >= 2) add("competencies", "structure", Math.min(3, missing.length), `Nothing shows ${missing.join(" or ")}`, "Recruiters look for proof you can work with people, explain your work, analyze, and start things. Bullets are where that proof goes.", "If you've done it, say so in a bullet: who you worked with, who you presented to, what you started. Don't add it if it isn't true.");
    else if (!missing.length) wins.push("Your bullets show teamwork, communication, analysis and initiative.");
  }

  if (/references (available|upon request)/i.test(all)) add("refs", "polish", 2, "\"References available upon request\"", "It's assumed, and it uses a line you need.", "Delete the line.", lines.filter((l) => /references (available|upon request)/i.test(l)));
  if (/^\s*(objective|career objective)\b/im.test(all)) add("objective", "polish", 2, "An Objective section", "Objectives say what you want. The space is better spent on what you've done.", "Remove it. If you keep a summary, make it two lines of facts.", lines.filter((l) => /^(objective|career objective)\b/i.test(l)));

  const cats = CATS.map((c) => ({ ...c, score: Math.max(0, c.max - F.filter((f) => f.cat === c.id).reduce((s, f) => s + f.points, 0)) }));
  const score = cats.reduce((s, c) => s + c.score, 0);
  const letter = score >= 95 ? "A+" : score >= 90 ? "A" : score >= 86 ? "A-" : score >= 82 ? "B+" : score >= 78 ? "B" : score >= 74 ? "B-" : score >= 70 ? "C+" : score >= 64 ? "C" : score >= 58 ? "C-" : score >= 50 ? "D" : "F";
  const label = score >= 90 ? "Ready to send" : score >= 78 ? "Strong" : score >= 62 ? "Getting there" : score >= 45 ? "Needs work" : "Rough draft";
  const NAMES: Record<string, string> = { education: "Education", experience: "Experience", activities: "Activities and projects", skills: "Skills", other: "Other" };
  return { score, label, letter, cats, findings: F.sort((a, b) => b.points - a.points), wins, checks, skipped, order: order.map((k) => NAMES[k] ?? k), stats: { bullets: n, withNumbers: withNum, words: wc, pages, roles: roles.length } };
}
