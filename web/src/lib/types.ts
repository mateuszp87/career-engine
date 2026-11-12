export type Level = "intern" | "new_grad" | "entry";

export interface Job {
  id: string;
  company: string;
  companySlug: string;
  title: string;
  level: Level;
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
  url: string;
  reopened: number;
  isNew: boolean;
  industry: string;
  size: string;
  source: string;
}

export interface Path {
  id: string;
  name: string;
  family: string;
  adjacent: string[];
  searchTerms: string[];
  resumeSignals: string[];
}

export interface Company {
  name: string;
  slug: string;
  size: string;
  industry: string;
  paths: string[];
  source: string;
  entrySalary: string;
  visaFilings: string;
  entryFilings: string;
}

export interface Season {
  path: string;
  level: string;
  opens_month: string;
  closes_month: string;
  note: string;
}

export interface Profile {
  name: string;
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
}

export interface FitParts {
  path: number;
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
  hideGhost: true,
  usOnly: true,
  undergradOnly: true,
};
