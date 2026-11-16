// Each line of a posting's requirements, sorted into what kind of ask it is and checked against the student's
// own profile and resume. The answer is always one of a few plain states, with the reason, never a guess
// dressed up as a fact: when we can't tell, we say "Check".
import SKILLS from "./skills.json";
import type { Profile } from "./types";

export type ReqType = "education" | "experience" | "skill" | "authorization" | "logistics" | "credential" | "soft" | "other";
export type ReqStatus = "met" | "partial" | "missing" | "blocker" | "check";
export interface Req { text: string; type: ReqType; status: ReqStatus; why: string; skills: string[] }

export const TYPE_LABEL: Record<ReqType, string> = {
  education: "Education", experience: "Experience", skill: "Skills and tools", authorization: "Work authorization",
  logistics: "Location and schedule", credential: "Certification", soft: "Soft skills", other: "Other",
};
export const STATUS_LABEL: Record<ReqStatus, string> = {
  met: "You have this", partial: "Partly", missing: "Not on your resume", blocker: "Rules you out", check: "Check yourself",
};

const RX = SKILLS as Record<string, string>;
const T: [ReqType, RegExp][] = [
  ["authorization", /\b(u\.?s\.? citizen|citizenship|authori[sz]ed to work|work authori[sz]ation|sponsor(ship)?|visa|security clearance|clearance|green card|permanent resident|background (check|investigation)|adjudicated)\b/i],
  ["credential", /\b(certif(ied|ication)|licen[sc]e|cpa\b|cfa\b|series \d+|sie\b|pmp\b|board[- ]certified|bar admission|cma\b|cia\b)\b/i],
  ["education", /\b(bachelor'?s?|master'?s?|mba|phd|degree|b\.?[as]\.?|m\.?s\.?|undergraduate|graduat(e|ing)|enrolled|pursuing|major(ing)? in|gpa|coursework|class of|university|college)\b/i],
  ["experience", /\b(\d+\s*(\+|-|–|to)?\s*\d*\s*(\+\s*)?years?|years? of|prior (work )?experience|experience (in|with|working)|internship experience|track record|proven experience|previous experience)\b/i],
  ["logistics", /\b(on[- ]?site|in[- ]office|hybrid|relocat|travel|commute|weekends?|evenings?|shifts?|hours|full[- ]time availability|available to (start|work)|start date|reliable transportation|lift \d+)\b/i],
  ["soft", /\b(communicat|interpersonal|team ?(player|work|oriented)|collaborat|detail[- ]oriented|attention to detail|organi[sz]ed|organi[sz]ational|self[- ]starter|proactive|curious|curiosity|ownership|problem[- ]solv|critical think|adaptab|fast[- ]paced|multitask|time management|work ethic|leadership|growth mindset|initiative|presentation skills|written and verbal|verbal and written)\b/i],
];

const WORDNUM: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
const numify = (t: string) => t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORDNUM[w.toLowerCase()]);
const YEARS = /(\d+)\s*(?:\+|-|–|to)?\s*(\d+)?\s*\+?\s*(?:\(\d+\)\s*)?years?/i;

export function classify(raw: string): ReqType {
  const text = numify(raw);
  const sk = Object.values(RX).some((rx) => new RegExp(rx, "i").test(text));
  const years = YEARS.test(text);
  for (const [t, rx] of T) {
    if (t === "experience") {
      // A number of years always makes it an experience line
      if (years) return "experience";
      // Otherwise tools named win ("experience with Excel"), then soft skills ("attention to detail with experience in...")
      if (sk) continue;
      if (T.find(([k]) => k === "soft")![1].test(text)) return "soft";
    }
    if (rx.test(text)) return t;
  }
  if (sk) return "skill";
  return /\bexperience\b|\bbackground in\b|\bfamiliarity with\b|\bexposure to\b/i.test(text) ? "experience" : "other";
}

export function checkReq(text: string, profile: Profile | null): Req {
  const type = classify(text);
  const num = numify(text);
  const r = profile?.resume;
  const named = Object.entries(RX).filter(([, rx]) => new RegExp(rx, "i").test(text)).map(([n]) => n);
  const have = new Set((r?.skills ?? []).map((s) => s.name));
  const base = { text, type, skills: named };

  if (type === "authorization") {
    const citizen = /citizen(ship)?\b[^.]{0,20}(required|only)|must be a u\.?s\.? citizen|u\.?s\.? citizenship|security clearance|clearance (is )?required/i.test(text);
    const noSponsor = citizen || /(no|not|unable to|cannot|won't|will not|without)\b[^.]{0,40}sponsor/i.test(text);
    if (profile?.needsSponsorship && noSponsor) return { ...base, status: "blocker", why: "You said you'll need visa sponsorship" };
    if (citizen) return { ...base, status: "check", why: "Requires U.S. citizenship or a clearance. We don't ask about citizenship" };
    if (profile && !profile.needsSponsorship) return { ...base, status: "met", why: "You don't need sponsorship" };
    return { ...base, status: "check", why: "Depends on your work authorization" };
  }
  if (type === "education") {
    if (!r && !profile?.classYear) return { ...base, status: "check", why: "Add your resume to check this" };
    const gpaAsk = text.match(/(\d\.\d{1,2})\s*(\+|or (higher|above|better)|minimum)?/);
    if (gpaAsk && /gpa/i.test(text)) {
      if (!r?.gpa) return { ...base, status: "check", why: `Asks for a ${gpaAsk[1]} GPA, and yours isn't on your resume` };
      return Number(r.gpa) >= Number(gpaAsk[1])
        ? { ...base, status: "met", why: `Your GPA is ${r.gpa}` }
        : { ...base, status: "missing", why: `Asks for ${gpaAsk[1]}, yours is ${r.gpa}` };
    }
    if (/\b(master'?s?|mba|phd|doctorate)\b/i.test(text) && !/bachelor|or equivalent|preferred/i.test(text)) return { ...base, status: "missing", why: "Asks for a graduate degree" };
    const majors = [r?.major, ...(profile?.majors ?? [])].filter(Boolean) as string[];
    const fields = text.match(/\bin ([A-Za-z ,/&-]{3,120})/)?.[1] ?? "";
    if (majors.length && fields && !/related|equivalent|any (field|major)|quantitative/i.test(fields)) {
      const hit = majors.find((m) => new RegExp(m.split(/\s+/)[0], "i").test(fields));
      return hit ? { ...base, status: "met", why: `Your major: ${hit}` } : { ...base, status: "partial", why: `Lists specific majors; yours is ${majors[0]}` };
    }
    return { ...base, status: "met", why: profile?.classYear ? `You graduate in ${profile.classYear}` : "You're working on a degree" };
  }
  if (type === "experience") {
    const m = num.match(YEARS);
    const n = m ? Number(m[1]) : 0;
    const roles = r?.roles.length ?? 0;
    if (n >= 3) return { ...base, status: "missing", why: `Asks for ${n}+ years. Apply only if the rest fits well` };
    if (n >= 1) return roles >= 2 ? { ...base, status: "partial", why: `Asks for ${n}+ year${n > 1 ? "s" : ""}; your internships and roles may count` } : { ...base, status: "missing", why: `Asks for ${n}+ year${n > 1 ? "s" : ""}` };
    if (!r) return { ...base, status: "check", why: "Add your resume to check this" };
    if (!roles) return { ...base, status: "missing", why: "No roles with dates on your resume" };
    // General asks ("prior internship experience") are met by any role; specific ones need a human look
    return /\b(internship|work|prior|previous|professional|any|relevant) experience\b/i.test(text) && !/\bin (a|an|the)?\s*\w+ (industry|sector|firm|bank)/i.test(text)
      ? { ...base, status: "met", why: `${roles} role${roles > 1 ? "s" : ""} on your resume` }
      : { ...base, status: "check", why: "Asks for specific experience. See if one of your roles fits" };
  }
  if (type === "skill" || named.length) {
    if (!r) return { ...base, type: type === "other" ? "skill" : type, status: "check", why: "Add your resume to check this" };
    const got = named.filter((s) => have.has(s));
    const t = type === "other" ? "skill" : type;
    if (!named.length) return { ...base, type: t, status: "check", why: "" };
    if (got.length === named.length) return { ...base, type: t, status: "met", why: `On your resume: ${got.join(", ")}` };
    // "Excel or Google Sheets", "e.g., Power BI, Tableau": one is enough
    if (got.length && /\b(or|e\.g\.|such as|like|any of|one of)\b/i.test(text)) return { ...base, type: t, status: "met", why: `On your resume: ${got.join(", ")}` };
    if (got.length) return { ...base, type: t, status: "partial", why: `You have ${got.join(", ")}; not ${named.filter((s) => !have.has(s)).join(", ")}` };
    return { ...base, type: t, status: "missing", why: `Not on your resume: ${named.join(", ")}` };
  }
  if (type === "soft") return { ...base, status: "check", why: "Show it with a result in one of your bullets" };
  if (type === "credential") return { ...base, status: /preferred|plus|or willing|obtain within|within \d+/i.test(text) ? "partial" : "check", why: /preferred|plus/i.test(text) ? "Preferred, not required" : "Check whether you hold it" };
  if (type === "logistics") return { ...base, status: "check", why: "Make sure this works for you" };
  return { ...base, status: "check", why: "" };
}

// Wrap the skills and tools a line names, so they can be shown highlighted
export function highlight(text: string): { t: string; skill?: string }[] {
  const hits: { s: number; e: number; skill: string }[] = [];
  for (const [name, rx] of Object.entries(RX)) {
    const re = new RegExp(rx, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && m[0]) {
      if (!hits.some((h) => m!.index < h.e && m!.index + m![0].length > h.s)) hits.push({ s: m.index, e: m.index + m[0].length, skill: name });
      if (re.lastIndex === m.index) re.lastIndex++;
    }
  }
  hits.sort((a, b) => a.s - b.s);
  const out: { t: string; skill?: string }[] = [];
  let at = 0;
  for (const h of hits) { if (h.s > at) out.push({ t: text.slice(at, h.s) }); out.push({ t: text.slice(h.s, h.e), skill: h.skill }); at = h.e; }
  if (at < text.length) out.push({ t: text.slice(at) });
  return out;
}

// What kind of work a duty is, so a student can see the shape of the job at a glance
export type Duty = "Analysis" | "Reporting" | "Client-facing" | "Building" | "Research" | "Coordination" | "Sales" | "Strategy" | "Operations" | "Writing" | "Design" | "Finance";
const D: [Duty, RegExp][] = [
  ["Operations", /\b(compl(y|ies|iance)|governance|regulat(ory|ions?))\w*/i],
  ["Sales", /\b(sell|sales|prospect|pipeline|quota|outbound|cold (call|email)|close deals|lead generation|book meetings)\b/i],
  ["Client-facing", /\b(client|customer|stakeholder|partner|patient|guest|vendor)s?\b/i],
  ["Finance", /\b(financial|budget|forecast|p&l|accounting|valuation|model(ing|s)?|underwrit|reconcil|invoice|audit|tax)\b/i],
  ["Analysis", /\b(analy[sz]|data|metrics|kpis?|insights?|statistic|trends?|quantitative|sql|excel|dashboard)\w*/i],
  ["Reporting", /\b(report|present|brief|deck|slides|summar|update leadership|communicate (results|findings))\w*/i],
  ["Strategy", /\b(strateg|roadmap|prioriti|go[- ]to[- ]market|market sizing|recommend)\w*/i],
  ["Research", /\b(research|investigat|benchmark|competitive|due diligence|literature)\w*/i],
  ["Building", /\b(build|develop|implement|code|engineer|automate|prototype|launch|ship)\w*/i],
  ["Design", /\b(design|figma|creative|brand|visual|content|social media)\w*/i],
  ["Writing", /\b(write|writing|draft|document|memo|copy|editorial)\w*/i],
  ["Coordination", /\b(coordinat|manage|schedul|organi[sz]|collaborat|cross[- ]functional|work with|support (the|our))\w*/i],
  ["Operations", /\b(operation|process|workflow|logistic|inventory|compliance|quality|maintain|track)\w*/i],
];
export function dutyOf(text: string): Duty | null {
  for (const [d, rx] of D) if (rx.test(text)) return d;
  return null;
}
