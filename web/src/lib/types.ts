export type Level = "intern" | "new_grad" | "entry";

export interface Job {
  id: string;
  company: string;
  companySlug: string;
  title: string;
  level: Level | "";
  degree: string;
  paths: string[];
  region: string;
  term: string;
  classYear: string;
  location: string;
  department: string;
  firstSeen: string;
  posted: string;
  closes: string;
  closeEst?: CloseEst; // when it will probably stop taking applications, and how sure we are
  url: string;
  reopened: number;
  isNew: boolean; // brand new: first time this role exists, found this week
  freshness: "new" | "repost" | "old" | ""; // repost = up before under another ID, or came back after closing
  firstPosted: string; // earliest date this role (or an earlier copy) was up
  reposts: number;
  industry: string;
  size: string;
  source: string;
  reach: Reach;
  years: string; // years of experience asked for, "" when the posting doesn't say
  yearsQuote: string;
  facts: Record<string, [string, string]>; // field -> [value, exact sentence from the posting]
  domain?: string; // company website, for the logo
  skills?: string[]; // skills the posting asks for (shared list with the resume reader)
  geo?: [number, number][]; // coordinates of each US place in the posting
  places?: string[]; // "Seattle, WA"
  states?: string[];
  countries?: string[]; // "United States", "United Kingdom"...
}

// How gettable a role is straight out of school
export type Reach = "student" | "open" | "stretch" | "reach";
export const REACH: Record<Reach, { label: string; short: string; dot: string; help: string }> = {
  student: { label: "Built for students", short: "Student", dot: "bg-emerald-500", help: "Internship, new grad, or a program, and it doesn't ask for years of experience." },
  open: { label: "Open to you", short: "Open", dot: "bg-sky-500", help: "No student label, but it asks for 0 to 1 years, or it's an entry-type title that doesn't say. Easy to miss, and realistic for a new graduate." },
  stretch: { label: "Stretch", short: "Stretch", dot: "bg-amber-500", help: "Asks for 2 to 3 years. Worth it with strong internships. Many hire new grads anyway." },
  reach: { label: "Reach", short: "Reach", dot: "bg-rose-500", help: "Asks for 4+ years or an MBA/PhD. Hidden unless you turn it on." },
};

export interface Path {
  id: string;
  name: string;
  family: string;
  adjacent: string[];
  searchTerms: string[];
  resumeSignals: string[];
}

export interface Company {
  domain?: string;
  name: string;
  slug: string;
  size: string;
  industry: string;
  paths: string[];
  source: string;
  entrySalary: string;
  visaFilings: string;
  entryFilings: string;
  timeline?: [string, number, number, number][]; // month (YYYY-MM), intern, new grad, entry-level roles posted
  openings?: import("./openings").Openings; // when it opened student roles in past seasons
  li?: string; // the company's LinkedIn page address (linkedin.com/company/<li>), only when checked
  known?: string; // group on the well-known firms list ("Big 4", "Investment banking"...), if it's on it
}

export interface Season {
  path: string;
  level: string;
  opens_month: string;
  closes_month: string;
  note: string;
}

export interface Profile {
  resume?: import("./resume").ResumeData;
  name: string;
  school: string;
  schoolColors?: boolean; // false = keep GradRise's own colors
  classYear: string;
  levels: Level[];
  paths: string[];
  showAdjacent: boolean;
  cities: string[];
  remoteOk: boolean;
  industries: string[];
  companies: string[];
  needsSponsorship: boolean;
  usOnly: boolean;
  majors?: string[];
  quick?: boolean; // made with the two-question start; the feed offers to finish setup once
}

export interface Filters {
  paths: string[];
  includeAdjacent: boolean;
  levels: Level[];
  cities: string[];
  industries: string[];
  sizes: string[];
  postedWithin: number; // days, 0 = any
  closingSoon: boolean;
  newOnly: boolean;
  hideGhost: boolean;
  usOnly: boolean;
  undergradOnly: boolean;
  reach: Reach[];
  hideNoSponsor: boolean;
  near: Near | null; // any US city, with a radius
  states: string[]; // two-letter codes
  includeRemote: boolean; // with a place filter, also keep remote roles
  workModes: ("remote" | "hybrid" | "onsite")[];
  minPay: number; // yearly dollars; hourly pay counts as x2080
  exclude: string[]; // words that knock a role out ("sales", "sdr")
  excludeCompanies: string[];
  companies: string[];
  countries: string[]; // empty = use usOnly
}
export interface Near { label: string; lat: number; lng: number; miles: number }

export interface FitParts {
  path: number;
  experience: number;
  search: number;
  location: number;
  level: number;
  eligibility: number;
  company: number;
}

export interface Scored extends Job {
  fit: number;
  parts: FitParts;
  reasons: string[];
  group: "Strong match" | "Your paths, other cities" | "Worth a look" | "Your companies" | "";
}

export const EMPTY_FILTERS: Filters = {
  paths: [],
  includeAdjacent: true,
  levels: [],
  cities: [],
  industries: [],
  sizes: [],
  postedWithin: 0,
  closingSoon: false,
  newOnly: false,
  hideGhost: false,
  usOnly: true,
  undergradOnly: true,
  reach: ["student", "open", "stretch"],
  hideNoSponsor: false,
  near: null,
  states: [],
  includeRemote: true,
  workModes: [],
  minPay: 0,
  exclude: [],
  excludeCompanies: [],
  companies: [],
  countries: [],
};

export interface CloseEst { d: string; c: "high" | "medium" | "low"; why: string; rolling?: boolean }
