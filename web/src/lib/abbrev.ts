// Abbreviations a recruiter in business, finance, tech or a campus office reads without thinking, so the grader
// leaves them alone (and counts the method ones as "how"). Anything else in capitals that's never spelled out
// is a club, a team or a company's internal shorthand, and a stranger reading the page won't know it.

// Methods and tools: these show *how* the work was done
export const METHOD_ABBR = new Set(["DCF", "LBO", "NPV", "IRR", "CLV", "LTV", "CAC", "ROI", "ROAS", "KPI", "KPIs", "OKR", "OKRs", "SQL", "VBA", "ETL", "API", "APIs",
  "CRM", "ERP", "BI", "ML", "AI", "NLP", "LLM", "LLMs", "RAG", "GIS", "SEO", "SEM", "PPC", "CRO", "A/B", "SaaS", "GAAP", "IFRS", "SOX", "FP&A", "M&A", "GTM",
  "PRD", "PRDs", "QA", "UX", "UI", "R&D", "P&L", "EBITDA", "EPS", "AUM", "ARR", "MRR", "YoY", "QoQ", "MoM", "CAGR", "TAM", "SAM", "SOM", "NPS", "CSAT",
  "B2B", "B2C", "D2C", "DTC", "S&OP", "SKU", "SKUs", "CPG", "AWS", "GCP", "CI/CD", "HTML", "CSS", "JS", "SQL", "NoSQL", "PDF", "SPSS", "STATA", "SAS", "MATLAB"]);

// Everything else a reader knows: degrees, credentials, places, firms known by their letters, common words
const KNOWN = new Set([...METHOD_ABBR,
  "BA", "BS", "BSc", "BBA", "MBA", "MS", "MSc", "MA", "PhD", "JD", "MD", "CPA", "CFA", "CFP", "CMA", "PMP", "SHRM", "FINRA", "SIE", "GPA", "AP", "IB", "SAT", "ACT",
  "US", "USA", "UK", "EU", "NYC", "SF", "LA", "DC", "NY", "CA", "TX", "WA", "OR", "IL", "MA", "FL", "GA", "NC", "CO", "AZ", "PA", "NJ", "VA", "UO", "UCLA", "USC", "NYU", "MIT", "UC", "UW", "ASU", "BYU", "LSE", "UT",
  "CEO", "CFO", "COO", "CTO", "CMO", "VP", "SVP", "EVP", "MD", "HR", "PR", "IT", "PM", "APM", "SDR", "BDR", "ADR", "AE", "SWE", "TA", "RA", "TBD", "ASAP", "FAQ",
  "LLC", "LLP", "INC", "CO", "NGO", "NASA", "FBI", "IRS", "SEC", "FDA", "EPA", "UN", "WHO", "NCAA", "NFL", "NBA", "MLB", "NHL", "ESPN", "IBM", "HP", "AMD", "GE", "UPS",
  "PwC", "EY", "KPMG", "BCG", "MBB", "JPM", "GS", "MS", "BofA", "RBC", "UBS", "BNY", "AT&T", "S&P", "NYSE", "NASDAQ", "ETF", "ETFs", "IPO", "VC", "PE", "HF", "REIT", "REITs",
  "ESG", "DEI", "STEM", "K-12", "AM", "PM", "EST", "PST", "Q1", "Q2", "Q3", "Q4", "ID", "OK", "TV", "AI", "AR", "VR", "IoT", "3D", "GPU", "CPU", "OS", "iOS", "PC", "USB", "URL",
  "LinkedIn", "GitHub", "SQL", "R", "C", "C++", "C#", "GPT", "LLM", "CRM", "SMS", "CEO's", "TEDx", "MUN", "DECA", "FBLA", "NSBE", "SHPE", "SWE", "ALPFA", "AMA", "FMA"]);

const words = (s: string) => s.match(/\b[A-Z][A-Za-z&/+#]*[A-Z][A-Za-z&/+#]*\b|\b[A-Z]{2,}\b/g) ?? [];
/** Capital-letter shorthand on the page that's not a known abbreviation and is never spelled out. */
export function unexplained(lines: string[], skip: Set<string> = new Set()): { abbr: string; line: string }[] {
  const all = lines.join("\n");
  const seen = new Map<string, string>();
  for (const l of lines) {
    if (skip.has(l)) continue;
    // Headings in capitals ("CAMPUS LEADERSHIP", "SKILLS & TOOLS") are words, not abbreviations
    const letters = l.replace(/[^A-Za-z]/g, "");
    if (letters.length && (letters.match(/[A-Z]/g)?.length ?? 0) / letters.length > 0.6) continue;
    for (const w of words(l)) {
      const k = w.replace(/[’']s$/, "");
      if (k.length < 2 || k.length > 6 || KNOWN.has(k) || seen.has(k)) continue;
      if (!/^[A-Z&/]+$/.test(k.replace(/[a-z]/g, "")) || (k.match(/[A-Z]/g)?.length ?? 0) < 2) continue; // "McKinsey" isn't an acronym
      if (/^[A-Z][a-z]+[A-Z][a-z]+$/.test(k)) continue; // CamelCase product names: "HubSpot", "PowerPoint"
      // A brand written in capitals as part of its full name: "SELCO Community Credit Union", "NVIDIA Corporation"
      if (new RegExp(`\\b${k.replace(/[&/+]/g, "\\$&")}(\\s+[A-Z][a-z]+){1,4}\\s+(Credit Union|Bank|Inc\\.?|LLC|Group|Foods|Corporation|Corp\\.?|Company|Co\\.|University|College|Capital|Partners|Systems|Labs|Health|Energy|Holdings|Technologies|Foundation|Association)\\b`).test(all)
        || new RegExp(`\\b${k.replace(/[&/+]/g, "\\$&")}\\s+(Credit Union|Bank|Inc\\.?|LLC|Group|Foods|Corporation|Corp\\.?|Company|University|Capital|Partners|Systems|Labs|Health|Energy|Holdings|Technologies)\\b`).test(all)) continue;
      // Spelled out somewhere: "Oregon Consulting Group (OCG)" or "OCG (Oregon Consulting Group)"
      const letters = k.replace(/[^A-Z]/g, "");
      const spelled = new RegExp(`\\(\\s*${k.replace(/[&/+]/g, "\\$&")}\\s*\\)|${k.replace(/[&/+]/g, "\\$&")}\\s*\\(`).test(all)
        || new RegExp(letters.split("").map((c) => `\\b${c}[a-z]+`).join("[\\s,&-]+(?:(?:of|and|for|the|&)\\s+)?"), "").test(all);
      if (!spelled) seen.set(k, l);
    }
  }
  return [...seen.entries()].map(([abbr, line]) => ({ abbr, line }));
}

// Texting-style shorthand that reads as rushed on a resume
export const SHORTHAND = /(^|\s)(w\/o?|b\/c|thru|mgmt|mktg|dept|govt|approx|acct|ppl)(?=[\s,.;:)]|$)/i;

// Numbers that are names, not measures: "Q3", "B2B", "10-K", "401(k)", "S&P 500", "Big 4", "Series A", "K-12"
export const NOT_A_METRIC = /\b(Q[1-4]|[BD]2[BC]|P2P|10-[KQ]|8-K|401\s?\(?k\)?|S&P\s?500|Big\s?(4|Four|3|Ten)|Series\s[A-F]|K-12|COVID-19|Web3|Rule\s\d+\w*|Title\s(IX|\d+)|ISO\s?\d+|Fortune\s\d+|Section\s\d+|Level\s\d|Tier\s\d|[A-Z]+\d+[A-Z\d]*)\b/g;

/** A bullet with the name-like numbers taken out, so "Q3" or "B2B" doesn't pass for a result. */
export const metricText = (t: string) => t.replace(NOT_A_METRIC, " ");
/** Method abbreviations in a line ("built a DCF", "ran A/B tests"): they show how the work was done. */
export const hasMethodAbbr = (t: string) => (t.match(/[A-Za-z&/+#]{2,}/g) ?? []).some((w) => METHOD_ABBR.has(w) || METHOD_ABBR.has(w.toUpperCase()));
