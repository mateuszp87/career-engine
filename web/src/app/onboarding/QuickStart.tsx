"use client";
// First visit: two questions, then straight to real jobs. Everything else (cities, resume, companies) can wait
// until they've seen GradRise is worth it, and the feed nudges them to finish once.
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { MAJORS, MAJOR_NAMES } from "@/lib/majors";
import type { Level, Path, Profile } from "@/lib/types";

// Broad fields a student would say out loud, each mapped to the paths GradRise matches on
export const FIELDS: [string, string[]][] = [
  ["Consulting", ["mgmt_consulting", "big4_advisory", "tech_consulting"]],
  ["Investment banking", ["ib", "sales_trading", "equity_research"]],
  ["Corporate finance", ["fpa", "strat_fin", "corp_dev", "treasury"]],
  ["Investing (PE, VC, asset mgmt)", ["asset_mgmt", "pe", "vc", "wealth_mgmt"]],
  ["Accounting and tax", ["audit", "tax", "corp_accounting"]],
  ["Strategy and business ops", ["corp_strategy", "bizops", "business_analyst", "rotational_program"]],
  ["Sales and BD", ["sales_dev", "account_exec", "bd_partnerships", "customer_success"]],
  ["Marketing", ["brand_marketing", "product_marketing", "growth_marketing", "marketing_analytics"]],
  ["Product", ["product_mgmt", "product_ops"]],
  ["Data and analytics", ["data_analytics", "data_science"]],
  ["Software and tech", ["software_eng", "ml_eng", "data_eng", "it_cyber"]],
  ["Engineering", ["mech_eng", "hardware_eng", "civil_eng", "aero_eng", "manufacturing_eng"]],
  ["Operations and supply chain", ["ops_supply_chain", "procurement", "program_mgmt"]],
  ["Healthcare", ["healthcare_clinical", "healthcare_admin"]],
  ["Science and research", ["life_sci_research", "clinical_research", "physical_sci"]],
  ["Design", ["product_design", "graphic_design", "architecture"]],
  ["Media, sports and entertainment", ["media_business", "sports_business", "film_video", "writing_editorial"]],
  ["Real estate", ["real_estate", "re_finance"]],
  ["HR and people", ["people_hr", "people_analytics"]],
  ["Nonprofit, education and policy", ["nonprofit", "education_programs", "public_policy"]],
];

const year = new Date().getFullYear();
const YEARS = [year, year + 1, year + 2, year + 3, year + 4].map(String);

export default function QuickStart({ paths, base, save, full }: { paths: Path[]; base: Profile; save: (p: Profile) => void; full: () => void }) {
  const router = useRouter();
  const [cy, setCy] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const known = useMemo(() => new Set(paths.map((p) => p.id)), [paths]);
  const majorHits = q.length >= 2 ? MAJOR_NAMES.filter((m) => m.toLowerCase().includes(q.toLowerCase())).slice(0, 5) : [];
  const [major, setMajor] = useState<string | null>(null);
  const flip = (f: string) => setPicked((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]));
  const chosenPaths = [...new Set([...picked.flatMap((f) => FIELDS.find(([n]) => n === f)?.[1] ?? []), ...(major ? MAJORS[major] ?? [] : [])])].filter((p) => known.has(p)).slice(0, 10);
  // Graduating within about 18 months: full-time plus internships. Further out: internships.
  const levels: Level[] = cy && Number(cy) <= (new Date().getMonth() >= 6 ? year + 1 : year) ? ["new_grad", "entry", "intern"] : ["intern"];
  const ready = !!cy && chosenPaths.length > 0;
  const go = () => {
    save({ ...base, classYear: cy, levels, paths: chosenPaths, majors: major ? [major] : [], quick: true } as Profile);
    router.push("/feed?welcome=1");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="!text-[28px]">Two questions, then your jobs</h1>
        <p className="mt-1 text-[15.5px] text-muted">That&apos;s all it takes to show internships and new grad roles that fit, with your field&apos;s recruiting dates. You can add cities, your resume and companies later.</p>
      </div>

      <section className="panel space-y-3 p-5 sm:p-6">
        <h2 className="!text-[19px]">1. When do you graduate?</h2>
        <div className="grid grid-cols-5 gap-2">
          {YEARS.map((y) => <button key={y} type="button" aria-pressed={cy === y} onClick={() => setCy(y)}
            className={`tabular rounded-xl border py-3 text-[16px] font-semibold ${cy === y ? "border-accent bg-accent text-[var(--accent-ink)]" : "border-line bg-card hover:border-faint"}`}>{y}</button>)}
        </div>
        {cy && <p className="text-[14px] text-muted">{levels.includes("new_grad") ? "We'll show full-time roles and internships." : "We'll show internships. Full-time roles join when you get closer."}</p>}
      </section>

      <section className="panel space-y-3 p-5 sm:p-6">
        <h2 className="!text-[19px]">2. What do you want to do?</h2>
        <p className="text-[14.5px] text-muted">Pick one or more. Not sure? Type your major instead.</p>
        <div className="flex flex-wrap gap-2">
          {FIELDS.map(([f]) => <button key={f} type="button" aria-pressed={picked.includes(f)} onClick={() => flip(f)} className={`chip !px-3.5 !py-2 !text-[14.5px] ${picked.includes(f) ? "chip-on font-semibold" : ""}`}>{f}</button>)}
        </div>
        <div className="relative">
          {major ? (
            <div className="flex items-center gap-2 text-[14.5px]"><span className="chip chip-on font-semibold">{major}</span><button type="button" className="text-muted hover:text-ink" onClick={() => setMajor(null)}>Remove</button></div>
          ) : (
            <input className="input !py-2.5" placeholder="Or type your major: psychology, biology, finance…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Major" />
          )}
          {!major && majorHits.length > 0 && (
            <ul className="panel absolute z-20 mt-1 w-full p-1 text-sm shadow-lg">
              {majorHits.map((m) => <li key={m}><button type="button" className="w-full rounded-md px-2.5 py-2 text-left hover:bg-accent-soft" onClick={() => { setMajor(m); setQ(""); }}>{m}</button></li>)}
            </ul>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="text-[14.5px] text-muted underline hover:text-ink" onClick={full}>Set up everything now instead</button>
        <button type="button" className="btn btn-primary !px-6 !py-3 text-[16px]" disabled={!ready} onClick={go}>{!cy ? "Pick your class year" : !chosenPaths.length ? "Pick what you want to do" : "Show me jobs"}</button>
      </div>
    </div>
  );
}
