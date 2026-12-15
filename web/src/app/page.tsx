import { companies, jobs, openByPath, pathInfo, paths, playbooks, seasons, stats } from "@/lib/data";
import Home from "./Home";

const SHOWCASE = ["stripe", "ramp", "coinbase", "notion", "databricks", "anthropic", "robinhood", "blackstone", "jane-street", "figma", "airbnb", "palantir", "plaid", "doordash", "snowflake", "openai", "nvidia", "point72", "brex", "scale-ai", "perplexity", "duolingo", "mercury", "roblox"];

// Names students already know, for the "open now at big names" row on the landing page
const BIG = ["jpmorgan-chase", "goldman-sachs", "morgan-stanley", "bank-of-america", "citi", "boston-consulting-group", "deloitte", "pwc", "ey", "accenture", "amazon", "meta", "salesforce", "adobe", "nike", "pepsico", "procter-gamble", "intel", "oracle", "uber", "blackrock", "wells-fargo"];

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export default function Page() {
  const adj = Object.fromEntries(paths().map((p) => [p.id, p.adjacent]));
  const c = companies();
  const logos = SHOWCASE.map((s) => c[s]).filter((x) => x?.domain).map((x) => ({ name: x.name, domain: x.domain! }));
  // A few real, open, student-friendly roles at recognizable companies for the landing preview
  // Three different fields, so every student sees themselves: one business, one engineering, one from anything else
  const fam = Object.fromEntries(paths().map((p) => [p.id, p.family]));
  const BUSINESS = new Set(["Finance", "Strategy & Ops", "Consulting", "Sales & BD", "Marketing", "Product", "Operations", "Accounting & Tax", "Data", "People", "Legal", "Risk & Compliance", "Real Estate", "Retail & Consumer"]);
  const ENGINEERING = new Set(["Engineering", "Engineering & Tech"]);
  const GOV = new Set(["Government", "Public Sector"]);
  const pool = jobs()
    .filter((j) => j.reach === "student" && j.domain && j.paths.length && ["US", "Remote", "US + Non-US"].includes(j.region) && j.industry !== "Federal Government")
    .sort((a, b) => Number(SHOWCASE.includes(b.companySlug)) - Number(SHOWCASE.includes(a.companySlug)) || (b.posted || b.firstSeen).localeCompare(a.posted || a.firstSeen));
  const famOf = (j: (typeof pool)[number]) => fam[j.paths[0]] ?? "";
  const pick = (test: (f: string) => boolean, not: string[]) => pool.find((j) => test(famOf(j)) && !not.includes(j.companySlug));
  const a = pick((f) => BUSINESS.has(f), []);
  const b = pick((f) => ENGINEERING.has(f), [a?.companySlug ?? ""]);
  const d = pick((f) => !!f && !BUSINESS.has(f) && !ENGINEERING.has(f) && !GOV.has(f), [a?.companySlug ?? "", b?.companySlug ?? ""]);
  // Open now at big names: newest student role at each, one per company, posted in the last six weeks
  const recent = daysAgo(42), used = new Set<string>();
  const big = jobs()
    .filter((j) => BIG.includes(j.companySlug) && j.reach === "student" && ["US", "Remote", "US + Non-US"].includes(j.region) && (j.posted || j.firstSeen) >= recent
      && ["intern", "new_grad"].includes(j.level) && (BUSINESS.has(famOf(j)) || ENGINEERING.has(famOf(j)))
      && !/military|apprentice|technician|driver|catering|government|federal|clearance|warehouse|associate program|working student|[fmwd]\/[fmwd]\/[fmwd]/i.test(j.title) && !!j.location.trim())
    .sort((x, y) => (y.posted || y.firstSeen).localeCompare(x.posted || x.firstSeen))
    .filter((j) => !used.has(j.companySlug) && used.add(j.companySlug))
    .slice(0, 8);
  const sample = [a, b, d].filter((x): x is NonNullable<typeof x> => !!x);
  // Browse by field: the biggest families by open roles (government left out of the default view)
  const FIELDS: [string, string[], string, string][] = [
    ["Finance", ["Finance"], "finance", "chart"], ["Engineering", ["Engineering", "Engineering & Tech"], "engineering", "code"],
    ["Marketing", ["Marketing"], "marketing", "megaphone"], ["Consulting", ["Consulting"], "consulting", "chat"],
    ["Strategy & Operations", ["Strategy & Ops", "Operations"], "operations", "bolt"], ["Sales", ["Sales & BD"], "sales", "send"],
    ["Data", ["Data"], "data analyst", "bars"], ["Product", ["Product"], "product manager", "box"],
    ["Design", ["Design & Creative"], "design", "pen"], ["Science & Research", ["Science & Research"], "research", "flask"],
    ["Accounting", ["Accounting & Tax"], "accounting", "calc"], ["Healthcare", ["Healthcare"], "healthcare", "plus"],
  ];
  const all = jobs();
  const fields = FIELDS.map(([name, fams, q, icon]) => ({ name, q, icon, open: all.filter((j) => j.paths.some((x) => fams.includes(fam[x]))).length }))
    .filter((f) => f.open > 0).sort((x, y) => y.open - x.open).slice(0, 12);
  // Hiring this week: companies with the most roles first seen in the last 7 days
  const weekAgo = daysAgo(7);
  const freshBy = new Map<string, number>(), openBy = new Map<string, number>();
  for (const j of all) {
    openBy.set(j.companySlug, (openBy.get(j.companySlug) ?? 0) + 1);
    if (j.firstSeen >= weekAgo && j.reach !== "reach") freshBy.set(j.companySlug, (freshBy.get(j.companySlug) ?? 0) + 1);
  }
  // Staffing agencies and job boards (no industry once checked) aren't who students think of as hiring
  const AGENCY = /\b(staffing|recruit\w*|talent|agency|jobs?|careers?|hr)\b/i;
  const hiring = [...freshBy.entries()].filter(([sl]) => c[sl]?.domain && c[sl].industry && c[sl].industry !== "Federal Government" && !AGENCY.test(c[sl].name)).sort((x, y) => y[1] - x[1]).slice(0, 14)
    .map(([sl, fresh]) => ({ slug: sl, name: c[sl].name.trim(), domain: c[sl].domain!, industry: c[sl].industry, fresh, open: openBy.get(sl) ?? 0 }));
  return <Home fields={fields} hiring={hiring} seasons={seasons()} info={pathInfo()} adjacent={adj} open={openByPath()} stats={stats()} logos={logos} sample={sample} big={big} books={playbooks().playbooks} checked={playbooks().checked} />;
}
