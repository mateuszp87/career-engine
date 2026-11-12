import { companies, jobs, openByPath, pathInfo, paths, seasons, stats } from "@/lib/data";
import Home from "./Home";

const SHOWCASE = ["stripe", "ramp", "coinbase", "notion", "databricks", "anthropic", "robinhood", "blackstone", "jane-street", "figma", "airbnb", "palantir", "plaid", "doordash", "snowflake", "openai", "nvidia", "point72", "brex", "scale-ai", "perplexity", "duolingo", "mercury", "roblox"];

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
  const sample = [a, b, d].filter((x): x is NonNullable<typeof x> => !!x);
  return <Home seasons={seasons()} info={pathInfo()} adjacent={adj} open={openByPath()} stats={stats()} logos={logos} sample={sample} />;
}
