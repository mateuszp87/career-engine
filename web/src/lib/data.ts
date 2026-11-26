import "server-only";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { Company, Job, Path, Season } from "./types";

// Data exported nightly by tools/export_web.py. Read once per server process.
const DIR = path.join(process.cwd(), "data");
const cache = new Map<string, unknown>();

function load<T>(name: string): T {
  if (!cache.has(name)) {
    // Posting text ships gzipped: the plain file is over GitHub's 100 MB limit
    const gz = path.join(DIR, `${name}.json.gz`);
    const text = fs.existsSync(gz) ? zlib.gunzipSync(fs.readFileSync(gz)).toString("utf8") : fs.readFileSync(path.join(DIR, `${name}.json`), "utf8");
    cache.set(name, JSON.parse(text));
  }
  return cache.get(name) as T;
}

export const jobs = () => load<Job[]>("jobs");
export const paths = () => load<Path[]>("paths");
export const seasons = () => load<Season[]>("seasons");
export const playbooks = () => load<import("./playbooks").PlaybookFile>("playbooks");
export const companies = () => load<Record<string, Company>>("companies");
export const stats = () => load<{ asOf: string; openRoles: number; studentRoles: number; companies: number }>("stats");
// One shard per lookup: tools/descshards.py splits posting text into 16 files by a hash of the company,
// so a job page unzips about a sixteenth of it
export const description = (id: string, companySlug: string) => {
  const n = String(zlib.crc32(Buffer.from(companySlug, "utf8")) % 16).padStart(2, "0");
  const shard = path.join(DIR, "desc", `${n}.json.gz`);
  if (!fs.existsSync(shard)) { try { return load<Record<string, string>>("descriptions")[id] ?? ""; } catch { return ""; } }
  return load<Record<string, string>>(`desc/${n}`)[id] ?? "";
};

export const pathById = () => new Map(paths().map((p) => [p.id, p]));
export const jobById = (id: string) => jobs().find((j) => j.id === id);

// Path names and families for coloring lines on the client
export const pathInfo = () => Object.fromEntries(paths().map((p) => [p.id, { name: p.name, family: p.family, term: p.searchTerms[0] ?? p.name }]));

// Open US roles a student could realistically get, per path
export const openByPath = () => {
  const m: Record<string, number> = {};
  for (const j of jobs()) {
    if (j.reach === "reach" || !["US", "US + Non-US", "Remote"].includes(j.region)) continue;
    for (const p of j.paths) m[p] = (m[p] ?? 0) + 1;
  }
  return m;
};

// Every US city with coordinates and how many open roles it has (also served to the browser for autocomplete)
let _cities: import("./score").City[] | null = null;
export const cityList = () => (_cities ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "us-cities.json"), "utf8")));

// The first day we tracked. Roles found that day may be months old, so "new" uses the posting date when there is one.
let start = "";
export const dataStart = () => (start ||= jobs().reduce((m, j) => (!m || j.firstSeen < m ? j.firstSeen : m), ""));
export const addedOn = (j: { posted: string; firstSeen: string }) => j.posted || (j.firstSeen > dataStart() ? j.firstSeen : "");
