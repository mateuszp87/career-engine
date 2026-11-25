// Turns a posting's raw text into the parts a student actually reads: what the role is, what you'd do,
// what they want (must-have vs nice-to-have), pay and perks, the company, and the legal fine print.
// Pure rules on the posting's own words, so every line shown is the company's line, never rewritten.
import SKILLS from "./skills.json";

export type Kind = "about" | "role" | "do" | "need" | "nice" | "pay" | "perks" | "where" | "how" | "legal" | "other";
export interface Section { kind: Kind; title: string; paras: string[]; bullets: string[] }
export interface Posting {
  sections: Section[];
  brief: string;          // two or three sentences on what the job is
  perks: string[];        // short labels: "Health insurance", "401(k) match", ...
  tools: string[];        // skills and tools named anywhere in the posting
  counts: { do: number; need: number; nice: number };
}

// Heading words, checked in this order (the first match wins)
const KINDS: [Kind, RegExp][] = [
  ["legal", /equal (employment )?opportunit|\beeo\b|e-?verify|accommodation|privacy|arbitration|pay transparency|disclaimer|fraud|recruit(ing)? (agencies|scam)|background check|right to work|applicant notice|our commitment|diversity|inclusion|\bdei\b/i],
  ["nice", /nice[- ]to[- ]have|preferred|bonus (points|if)|plus(es)?\b|would be great|ideal(ly)?|extra credit|stand out|desired/i],
  ["need", /qualifications?|requirements?|what you('ll)? (need|bring)|who you are|about you|you (have|bring|are)\b|you (might|may|should|must|will) (have|be|bring)|must[- ]have|skills|experience|looking for|you might be a fit|is this you|you('re| are) a (great )?fit|basic|minimum|competenc|ideal candidate/i],
  ["do", /responsibilit|what you('ll| will)? do|you will\b|you'll\b|day[- ]to[- ]day|in this role|your (role|impact|day)|what (the|this) (role|job) (does|involves)|key (duties|accountabilit)|duties|the work|^you might$|projects?|what to expect|what you('ll| will) (work on|own|learn)/i],
  ["pay", /compensation|salary|pay\b|pay range|base pay|wage|hourly rate|stipend/i],
  ["perks", /benefits?|perks|what we offer|why (join|work)|we offer|total rewards|life at|culture|discount/i],
  ["where", /location|where you('ll| will) work|work(ing)? (model|arrangement|location)|in[- ]office|hybrid|remote/i],
  ["how", /how to apply|application process|interview process|hiring process|next steps|timeline/i],
  ["role", /about the (role|job|position|team|opportunity|internship|program)|the (role|opportunity|position|team|internship|program)\b|overview|summary|description|job details|position details|objective|purpose|mission of the role/i],
  ["about", /about (us|the company|[a-z0-9&.' ]{2,30})$|who we are|our (mission|story|company)|company overview|why [a-z]/i],
];
const BULLET = /^\s*(?:[-•*·▪●○◦–—]|\d{1,2}[.)]|[a-z][.)])\s+/;
const TITLE = (t: string) => {
  const s = t.replace(/[:：]\s*$/, "").trim();
  return s === s.toUpperCase() && /[A-Z]/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s;
};

function headingKind(line: string): Kind | null {
  const l = line.trim();
  if (!l || l.length > 70 || BULLET.test(l)) return null;
  const words = l.split(/\s+/).length;
  const looks = /[:：]\s*$/.test(l) || (words <= 7 && !/[.!,;]$/.test(l) && (l === l.toUpperCase() || /^[A-Z]/.test(l)));
  if (!looks) return null;
  const bare = l.replace(/[:：?]\s*$/, "").trim();
  for (const [k, rx] of KINDS) if (rx.test(bare)) return k;
  // A short title-like line we don't recognise is still a heading, of its own kind
  return words <= 6 && (/[:：]$/.test(l) || l === l.toUpperCase()) ? "other" : null;
}

const PERKS: [string, RegExp][] = [
  ["Health insurance", /\b(medical|health)( insurance| coverage| benefits| plan)|\bhealth, dental/i],
  ["Dental and vision", /\bdental|vision\b/i],
  ["401(k)", /401\s?\(?k\)?|retirement (plan|savings|match)/i],
  ["Equity", /\b(equity|stock options?|rsus?|ownership)\b/i],
  ["Bonus", /\b(bonus|incentive pay|profit sharing)\b/i],
  ["Paid time off", /\b(pto|paid time off|vacation|unlimited time off|holidays)\b/i],
  ["Parental leave", /parental leave|maternity|paternity|family leave/i],
  ["Housing or relocation", /\b(housing|relocation|corporate apartment)\b/i],
  ["Learning budget", /learning (budget|stipend)|tuition|professional development|education (stipend|assistance)/i],
  ["Wellness", /wellness|gym|fitness|mental health/i],
  ["Meals", /\b(meals|lunch|snacks|catered)\b/i],
  ["Commuter benefits", /commut(er|ing) (benefit|stipend)|transit/i],
  ["Remote setup", /home office|wfh stipend|work[- ]from[- ]home stipend|equipment stipend/i],
  ["Mentorship", /\bmentor(ship|s)?\b/i],
];

function clean(raw: string) {
  return raw
    .replace(/\r/g, "")
    .replace(/https?:\/\/\S+/g, (u) => (u.length > 60 ? "" : u))
    .replace(/[ \t]+/g, " ")
    .replace(/[-=_*~]{4,}/g, " ")
    .split("\n")
    .map((l) => l.trim())
    // Filler that points somewhere else isn't a requirement: "Please see the requirements listed above."
    .filter((l) => !/^(please )?(see|refer to) (the )?(requirements?|qualifications?|above|below)\b|^for complementary skills, please see/i.test(l))
    .filter((l) => !/^#[a-z]+-?\w*(\s+#[a-z]+-?\w*)*$/i.test(l))
    .filter((l, i, a) => l || (a[i - 1] ?? "") !== "");
}

// Split a run-on paragraph into sentences, for the brief
const sentences = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter((s) => s.length > 20);

export function parsePosting(raw: string, company = ""): Posting {
  const lines = clean(raw);
  const sections: Section[] = [];
  let cur: Section = { kind: "about", title: "", paras: [], bullets: [] };
  const push = () => { if (cur.paras.length || cur.bullets.length) sections.push(cur); };
  for (const line of lines) {
    if (!line) continue;
    const k = headingKind(line);
    if (k) { push(); cur = { kind: k, title: TITLE(line), paras: [], bullets: [] }; continue; }
    // "Requirements: Excel, SQL..." on one line
    const inline = line.match(/^([A-Z][A-Za-z' /&-]{2,40}):\s+(.{8,})$/);
    if (inline && headingKind(inline[1] + ":")) {
      push(); cur = { kind: headingKind(inline[1] + ":")!, title: TITLE(inline[1]), paras: [], bullets: [] };
      cur.paras.push(inline[2]); continue;
    }
    if (BULLET.test(line)) cur.bullets.push(line.replace(BULLET, ""));
    else if (cur.bullets.length && /^[a-z(]/.test(line)) cur.bullets[cur.bullets.length - 1] += " " + line;
    else cur.paras.push(line);
  }
  push();

  // An untitled first block that talks about the role, not the company, is the role summary
  if (sections[0] && !sections[0].title) {
    const first = sections[0];
    const text = first.paras.join(" ");
    const aboutCo = company && new RegExp(`^${company.split(/\s/)[0].replace(/[^\w]/g, "")}\\b|\\bwe are\\b|\\bwe're\\b|our mission|founded`, "i").test(text);
    first.kind = aboutCo ? "about" : "role";
    first.title = aboutCo ? `About ${company}` : "About the role";
  }
  for (const s of sections) {
    // Fine print under a friendly heading ("Our commitment") is still fine print
    if ((s.kind === "other" || s.kind === "about") && /equal (employment )?opportunity|without regard to|e-verify|reasonable accommodation/i.test([...s.paras, ...s.bullets].join(" "))) s.kind = "legal";
    // List sections written as one line per item read better as bullets
    const listy = ["need", "nice", "do", "perks"].includes(s.kind);
    const short = s.paras.filter((p) => p.length < 260).length;
    if (listy && !s.bullets.length && s.paras.length >= 3 && short >= s.paras.length * 0.75) { s.bullets = s.paras; s.paras = []; }
  }

  const all = lines.join("\n");
  const role = sections.find((s, i) => s.kind === "role" && (i > 0 || s.title !== "About the role"))
    ?? sections.find((s) => s.kind === "do" && s.paras.length)
    ?? sections.find((s) => s.kind === "role");
  const brief = sentences((role?.paras ?? []).join(" ").replace(/https?:\/\/\S+/g, "")).slice(0, 2).join(" ").slice(0, 360);
  const perks = PERKS.filter(([, rx]) => rx.test(all)).map(([l]) => l);
  const tools = Object.entries(SKILLS as Record<string, string>).filter(([, rx]) => new RegExp(rx, "i").test(all)).map(([n]) => n).slice(0, 14);
  const n = (k: Kind) => sections.filter((s) => s.kind === k).reduce((t, s) => t + s.bullets.length, 0);
  return { sections, brief, perks, tools, counts: { do: n("do"), need: n("need"), nice: n("nice") } };
}
