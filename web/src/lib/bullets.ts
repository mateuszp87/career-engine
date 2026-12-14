// One bullet at a time, the way a recruiter reads it, in the What / How / Outcome shape: open with what you did,
// say how you did it, and end with the outcome, proved with a number where there is one. (The same idea as
// Google's X-Y-Z formula and the Action and Result of STAR.) The fix is a fill-in-the-blank shape made from the
// student's own words, plus questions to dig the numbers out. It never writes the bullet for them.
import SKILLS from "./skills.json";
import { hasMethodAbbr, metricText } from "./abbrev";

export type Part = "action" | "how" | "result" | "number";
export type Strength = "strong" | "good" | "weak";
export interface BulletCheck {
  text: string;
  role: string;            // "Investment Banking Summer Analyst, Northwind Advisors"
  verb: string;            // the opening word
  has: Record<Part, boolean>;
  strength: Strength;
  note: string;            // one line on what's missing
  shape: string;           // the student's words with blanks where the missing parts go
  ask: string[];           // questions that turn up a number or a result
  tense: string;           // "" or a note about tense
}

export const PART_LABEL: Record<Part, string> = { action: "What", how: "How", result: "Outcome", number: "Number" };

const WEAK = /^(responsible for|duties includ\w*|tasked with|in charge of|helped?( to| with)?|helping( to| with)?|assist(ed|ing|s)?( with| in)?|work(ed|ing) (on|with|in|as|closely with|alongside)|participated in|involved in|served as|was|were|various|utiliz(ed|ing)|exposure to|gained|learned|shadowed|handled|did)\b/i;
const NUMBER = /(\$\s?\d|\d+(\.\d+)?\s?(%|x\b|k\b|m\b|mm\b|bn\b|b\b|\+)|\b\d{1,3}(,\d{3})+\b|\b(?!(?:19|20)\d\d\b)\d+(\.\d+)?\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?)\b)/i;
const RESULT = /\b(result(ing|ed)? in|lead(ing)? to|led to|which|so that|enabling|allowing|sav(ed|ing)|cut(ting)?|reduc\w+|increas\w+|gr[eo]w(ing|th)?|grew|improv\w+|boost\w+|rais(ed|ing)|generat\w+|won|earn(ed|ing)|adopted|used by|selected|ranked|achiev\w+|exceed\w+|surpass\w+|doubl\w+|tripl\w+|accelerat\w+|shortened|eliminat\w+|recover\w+|secur(ed|ing)|clos(ed|ing) \$|award\w*|top \d+|from \S+ to \S+|resulted|outcome|recognized|lift(ed|ing)|winning|returning|keeping|deliver(ed|ing)|launch(ed|ing)|handing off|now (owns?|uses?|runs?)|took .{3,40} from|first (place|of)|\d+% (win|success|accuracy|conversion|retention|response|open) rate|win rate|turning .{3,80} into)\b/i;
// Outcomes that need context: work shown to people who decide, or work that produced something others used
const RESULT_CTX = /\b(presented|pitched|briefed|recommended)\b.{0,60}\b(leadership|executives?|partners?|board|clients?|founders?|investors?|bank|leaders|managers?|vps?|ceo|cfo)\b|\bto (build|deliver|create|produce|launch|shape|inform|set)\b.{3,}|\b(used|adopted|selected|approved|funded|implemented) (by|for|as)\b|\bthat (the )?\w+ (used|uses|adopted|owns|runs|took)\b|\bthat (cap|cut|save|grow|set|took|keep)s?\b/i;
// The method can sit in a clause instead of a "by": "..., running 200+ surveys and a CLV model" or "with scenario analysis"
const HOW_CLAUSE = /[,;]\s+(?:and\s+)?[a-z]+ing\b|\b(with|under|on|in) (a |an |the )?[\w'&.-]+( [\w'&.-]+)? (analysis|model|models|framework|api|survey|surveys|interviews|focus groups|data|playbook|scoring|criteria)\b|\b(in|on) (python|excel|sql|the \w+ api)\b/i;
const HOW = /\b(by|using|through|via|leveraging|with (a|an|the)?\s*\w+ (model|tool|dashboard|script|process|framework|system|survey|campaign)|in (excel|sql|python|r|tableau|power bi|sheets|salesforce|figma))\b/i;
// Tools and methods count as "how"; job functions like Sales or Strategy don't
const TOOLS = ["Excel", "Financial modeling", "Valuation", "SQL", "Python", "R", "Tableau", "Power BI", "Looker", "PowerPoint", "Salesforce / CRM", "Bloomberg / CapIQ / FactSet", "Market research", "Due diligence"];
const RX = TOOLS.map((n) => (SKILLS as Record<string, string>)[n]).filter(Boolean).map((r) => new RegExp(r, "i"));

const IRREGULAR: Record<string, string> = {
  running: "Ran", leading: "Led", building: "Built", writing: "Wrote", making: "Made", teaching: "Taught", selling: "Sold",
  getting: "Got", doing: "Did", bringing: "Brought", overseeing: "Oversaw", setting: "Set", winning: "Won", speaking: "Spoke",
  keeping: "Kept", holding: "Held", meeting: "Met", finding: "Found", paying: "Paid", sending: "Sent", spending: "Spent",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// "updating" -> "Updated", "managing" -> "Managed", "planning" -> "Planned"
function past(gerund: string) {
  const g = gerund.toLowerCase();
  if (IRREGULAR[g]) return IRREGULAR[g];
  if (!g.endsWith("ing")) return cap(g);
  let stem = g.slice(0, -3);
  if (/([bdgklmnprt])\1$/.test(stem)) stem = stem.slice(0, -1) + stem.slice(-1); // planning -> plann -> planned
  else if (/[^aeiou][aeiou][bcdfgkmnprstvz]$/.test(stem) && stem.length <= 4) stem += ""; // short stems keep as is
  else if (/(at|iz|ag|ar|ur|uc|ov|ap|dg|rg|nc|ut|id|ib|ot|ol|v|us)$/.test(stem)) stem += "e"; // updat -> update, organiz -> organize
  return cap(stem.endsWith("e") ? stem + "d" : stem + "ed");
}

function pastBase(v: string) {
  if (IRREGULAR[v + "ing"]) return IRREGULAR[v + "ing"];
  if (v.endsWith("e")) return cap(v + "d");
  if (/[^aeiou][aeiou][bdgmnpt]$/.test(v) && v.length <= 4) return cap(v + v.slice(-1) + "ed");
  if (/[^aeiou]y$/.test(v)) return cap(v.slice(0, -1) + "ied");
  return cap(v + "ed");
}

// What to ask yourself to find the number or the result, by the kind of work the bullet describes
function questions(t: string): string[] {
  if (/\b(led|lead|manag|supervis|coordinat|organi[sz]|direct|oversaw|mentor|train)/i.test(t)) return ["How many people, events or projects?", "What did the group deliver, and by when?"];
  if (/\b(built|creat|design|develop|launch|automat|implement|wrote|program|code)/i.test(t)) return ["Who used it, and how many of them?", "What changed because of it: hours saved, errors cut, money made?"];
  if (/\b(analy|research|model|forecast|evaluat|assess|audit|test|review)/i.test(t)) return ["How much data, how many accounts or companies?", "What decision did your work feed, and what was decided?"];
  if (/\b(sold|sell|sales|grew|grow|rais|fundrais|recruit|market|promot|campaign|outreach)/i.test(t)) return ["By how much, in dollars, people or percent?", "Over what time, compared to before?"];
  if (/\b(present|pitch|communicat|report|brief|wrote|draft|publish)/i.test(t)) return ["To whom, and how senior or how many?", "What did they do with it afterwards?"];
  if (/\b(serv|answer|process|handl|support|assist|help|customer|client)/i.test(t)) return ["How many a day or week?", "What part did you own yourself, and what came of it?"];
  return ["How many, how much, or how often?", "What changed because you did it?"];
}

export function checkBullet(text: string, role = "", current = true): BulletCheck {
  const t = text.trim().replace(/\.$/, "");
  const first = t.split(/\s+/)[0] ?? "";
  const weak = WEAK.exec(t);
  const action = !weak && /^[A-Z][a-z]+/.test(first) && !/^(I|My|We|Our|The|A|An|This|Responsible)$/.test(first);
  const number = NUMBER.test(metricText(t));
  // A result can live in the opening verb itself ("Grew membership from 30 to 85")
  const result = RESULT.test(t) || RESULT_CTX.test(t) || /^(Grew|Increased|Reduced|Cut|Saved|Raised|Won|Doubled|Tripled|Generated|Boosted|Improved|Exceeded|Secured|Closed)\b/.test(first);
  const how = HOW.test(t) || HOW_CLAUSE.test(t) || RX.some((rx) => rx.test(t)) || hasMethodAbbr(t);
  const has = { action, how, result, number };
  // Strong: all three parts, with a number. Almost: what you did plus an outcome or a number.
  const strength: Strength = action && how && result && number ? "strong" : action && (number || result) ? "good" : "weak";

  const missing = (Object.keys(has) as Part[]).filter((p) => !has[p]);
  const note = !missing.length ? "Has all three: what you did, how, and the outcome, with a number."
    : `Add ${missing.map((p) => ({ action: "what you did, as the opening verb", how: "how you did it", result: "the outcome", number: "a number" })[p]).join(", ").replace(/, ([^,]*)$/, " and $1")}.`;

  // The fill-in shape: their own words, with a stronger opener if the old one was weak, and blanks for what's missing
  let body = t;
  if (weak) {
    const rest = t.slice(weak[0].length).trim();
    const g = rest.match(/^([a-z]+ing)\b\s*(.*)$/i);
    // "Helped plan events" -> "Planned events"; "Responsible for updating" -> "Updated"
    const base = rest.match(/^(?:to\s+)?([a-z]{3,})\b\s*(.*)$/);
    const verbish = base && !/^(the|a|an|with|in|on|for|of|our|my|various|several|research|email|social|data|team|client|customer|daily|weekly)$/.test(base[1]);
    body = g ? `${past(g[1])} ${g[2]}` : /^work/i.test(weak[0]) ? `[What you did] ${weak[0].replace(/^work(ed|ing)\s+/i, "")} ${rest}` : verbish && /^help|^assist/i.test(weak[0]) ? `${pastBase(base![1])} ${base![2]}` : `[Your verb] ${rest}`;
  }
  const blanks = [!how && "by [how you did it]", !result && "[the outcome]", !number && !result && "[by how much]", !number && result && "[how many or how much]"].filter(Boolean);
  const shape = blanks.length ? `${body}${body.endsWith(",") ? "" : ","} ${blanks.join(", ")}` : body;

  const ing = /^[A-Z][a-z]+ing\b/.test(first) && !weak;
  const tense = !current && ing ? "This role has ended, so use past tense." : current && /ed$/.test(first) && first.length > 4 ? "" : "";
  return { text: t, role, verb: first, has, strength, note, shape, ask: strength === "strong" ? [] : questions(t), tense };
}
