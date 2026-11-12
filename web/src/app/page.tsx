import { companies, jobs, openByPath, pathInfo, paths, seasons, stats } from "@/lib/data";
import Home from "./Home";

const SHOWCASE = ["stripe", "ramp", "coinbase", "notion", "databricks", "anthropic", "robinhood", "blackstone", "jane-street", "figma", "airbnb", "palantir", "plaid", "doordash", "snowflake", "openai", "nvidia", "point72", "brex", "scale-ai", "perplexity", "duolingo", "mercury", "roblox"];

export default function Page() {
  const adj = Object.fromEntries(paths().map((p) => [p.id, p.adjacent]));
  const c = companies();
  const logos = SHOWCASE.map((s) => c[s]).filter((x) => x?.domain).map((x) => ({ name: x.name, domain: x.domain! }));
  // A few real, open, student-friendly roles at recognizable companies for the landing preview
  const picks = new Set(SHOWCASE);
  const sample = jobs()
    .filter((j) => picks.has(j.companySlug) && j.reach === "student" && j.domain && j.paths.some((p) => !["software_eng", "eng_other"].includes(p)) && ["US", "Remote", "US + Non-US"].includes(j.region))
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen))
    .filter((j, i, arr) => arr.findIndex((x) => x.companySlug === j.companySlug) === i)
    .slice(0, 3);
  return <Home seasons={seasons()} info={pathInfo()} adjacent={adj} open={openByPath()} stats={stats()} logos={logos} sample={sample} />;
}
