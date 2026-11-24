// Networking helpers. We never pull LinkedIn data: we build search links the student opens
// while signed in to their own account, and read the connections file they export themselves.
import type { Connection } from "./store";

const li = (q: string) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q.replace(/\s+/g, " ").trim())}`;

export interface Suggestion {
  who: string;
  why: string;
  url: string;
}

export function whoToContact(company: string, pathName: string, pathTerm: string, school: string, employers: string[] = []): Suggestion[] {
  const out: Suggestion[] = [];
  if (school) {
    out.push({ who: `${school} alumni at ${company}`, why: "Highest reply rate. Lead with the school.", url: li(`${school} ${company}`) });
    out.push({ who: `${school} students who interned at ${company}`, why: "Went through it last cycle. Ask how they got the interview.", url: li(`${school} student ${company} intern`) });
  }
  for (const e of employers.filter((x) => x && x.toLowerCase() !== company.toLowerCase()).slice(0, 2))
    out.push({ who: `People from ${e} now at ${company}`, why: `You share ${e}. That's an easy opener.`, url: li(`${company} ${e}`) });
  out.push({ who: `${pathName} people at ${company}`, why: "They know the team and can refer you.", url: li(`${company} ${pathTerm}`) });
  out.push({ who: `Analysts 1 to 2 years in`, why: "Went through this exact process recently.", url: li(`${company} analyst ${pathTerm}`) });
  out.push({ who: `Campus or university recruiters`, why: "Can tell you timing and flag your application.", url: li(`${company} university recruiter`) });
  return out;
}

// --- the student's own LinkedIn export (Settings > Data privacy > Get a copy of your data > Connections) ---
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function parseConnections(text: string): Connection[] {
  const rows = parseCSV(text);
  const h = rows.findIndex((r) => r.includes("First Name") && r.includes("Company"));
  if (h < 0) throw new Error("This doesn't look like LinkedIn's Connections.csv. Look for the columns First Name, Last Name, Company.");
  const col = (n: string) => rows[h].indexOf(n);
  const [fn, ln, url, co, pos] = ["First Name", "Last Name", "URL", "Company", "Position"].map(col);
  return rows.slice(h + 1)
    .filter((r) => r[co])
    .map((r) => ({ name: `${r[fn] ?? ""} ${r[ln] ?? ""}`.trim(), company: r[co] ?? "", position: r[pos] ?? "", url: r[url] ?? "" }));
}

export const normCompany = (s: string) =>
  s.toLowerCase().replace(/[.,]/g, " ").replace(/\b(inc|llc|ltd|corp|corporation|co|company|group|holdings|technologies|labs)\b/g, " ").replace(/\s+/g, " ").trim();

export function connectionsAt(company: string, conns: Connection[]) {
  const c = normCompany(company);
  if (!c) return [];
  return conns.filter((x) => {
    const n = normCompany(x.company);
    return n === c || (c.length > 3 && (n.startsWith(c + " ") || c.startsWith(n + " ")));
  });
}

// Written by people, filled in by the student. No AI-written messages.
export const TEMPLATES = [
  {
    name: "Alum, first message (LinkedIn note, under 300 characters)",
    body: "Hi {name}, I'm a {year} at {school} studying {major}, and I saw you went from {school} to {company}. I'm recruiting for {path} roles and would love 15 minutes to hear how you got there. Totally fine if you're busy!",
  },
  {
    name: "Someone on the team (email)",
    body: "Hi {name},\n\nI'm {me}, a {year} at {school}. I'm really interested in {path} at {company}, especially {something specific you read}. Would you be open to a 15 to 20 minute call in the next couple of weeks? I'd love to learn what the work looks like day to day.\n\nThanks,\n{me}",
  },
  {
    name: "Follow-up after a week of no reply",
    body: "Hi {name}, just bumping this in case it got buried. Happy to work around your schedule, even 10 minutes would be great. Thanks!",
  },
  {
    name: "Thank-you after a call",
    body: "Hi {name}, thanks again for the time today. {one thing you learned} was really helpful. I'm applying to {role} this week. If you think I'd be a fit, I'd be grateful for a referral, and no worries at all if not.",
  },
  {
    name: "Asking for a referral (after you've talked)",
    body: "Hi {name}, I just applied to {role} ({link}). Based on our conversation I think it's a strong fit because {one reason}. Would you be comfortable referring me? I can send my resume and a two-line summary to make it easy.",
  },
];

// --- the filterable people finder on each job page ---
// Each filter adds words to one LinkedIn people search the student runs in their own account.
// Quotes keep names together; OR lets one search cover a role type ("recruiter OR talent").
export interface PeopleFilter { id: string; label: string; words: string }
export function peopleFilters(job: { company: string; location: string; places?: string[] }, pathName: string, pathTerm: string, school: string, employers: string[]): PeopleFilter[] {
  const city = (job.places?.[0] || job.location || "").split(/[,;|+]/)[0].trim();
  const out: PeopleFilter[] = [];
  if (school) out.push({ id: "school", label: `${school} alumni`, words: `"${school}"` });
  if (pathTerm) out.push({ id: "team", label: `${pathName} team`, words: `"${pathTerm}"` });
  out.push({ id: "recruiters", label: "Recruiters", words: "(recruiter OR \"talent acquisition\" OR \"university recruiting\")" });
  out.push({ id: "analysts", label: "Analysts and associates", words: "(analyst OR associate)" });
  out.push({ id: "managers", label: "Managers and up", words: "(manager OR director OR VP)" });
  if (city && !/remote|multiple|locations/i.test(city)) out.push({ id: "city", label: `In ${city}`, words: `"${city}"` });
  for (const e of employers.filter((x) => x && x.toLowerCase() !== job.company.toLowerCase()).slice(0, 2))
    out.push({ id: `from-${e}`, label: `Also worked at ${e}`, words: `"${e}"` });
  return out;
}
// Role types are alternatives (pick recruiters OR analysts), so several of them join with OR
export function peopleSearch(company: string, filters: PeopleFilter[], on: Set<string>) {
  const picked = filters.filter((f) => on.has(f.id));
  const roles = picked.filter((f) => ["recruiters", "analysts", "managers"].includes(f.id)).map((f) => f.words);
  const rest = picked.filter((f) => !["recruiters", "analysts", "managers"].includes(f.id)).map((f) => f.words);
  const q = [`"${company}"`, ...rest, ...(roles.length > 1 ? [`(${roles.join(" OR ")})`] : roles)].join(" ");
  return { q, url: li(q) };
}
export const companyOnLinkedIn = (company: string) => `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(company)}`;
