"use client";
import { SCHOOL_NAMES, schoolColors } from "@/lib/schools";
import { useMemo, useState } from "react";
import { MAJORS, MAJOR_NAMES } from "@/lib/majors";
import { useRouter } from "next/navigation";
import { CITIES } from "@/lib/score";
import { useProfile } from "@/lib/store";
import type { Level, Path, Profile } from "@/lib/types";
import ResumeCard from "./ResumeCard";

const BLANK: Profile = {
  name: "", school: "", classYear: "", levels: ["new_grad", "entry"], paths: [], showAdjacent: true, cities: [],
  remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true,
};
const year = new Date().getFullYear();
const YEARS = [year, year + 1, year + 2, year + 3, year + 4].map(String);

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`chip !px-3 !py-1 !text-sm ${on ? "chip-on" : "hover:text-ink"}`}>
      {children}
    </button>
  );
}

const GOV = new Set(["Government", "Public Sector"]);
type Props = { paths: Path[]; companyNames: string[]; industries: string[] };

// Wait for the saved profile to load, then start the form from it
export default function ProfileForm(props: Props) {
  const [saved, setSaved, ready] = useProfile();
  if (!ready) return null;
  return <Form {...props} saved={saved} setSaved={setSaved} />;
}

function Form({ paths, companyNames, industries, saved, setSaved }: Props & { saved: Profile | null; setSaved: (p: Profile) => void }) {
  const [p, setP] = useState<Profile>(() => ({ ...BLANK, ...(saved ?? {}) }));
  const [pathQ, setPathQ] = useState("");
  const [coQ, setCoQ] = useState("");
  const [majorQ, setMajorQ] = useState("");
  const router = useRouter();

  const families = useMemo(() => {
    const m = new Map<string, Path[]>();
    const q = pathQ.toLowerCase();
    for (const x of paths) {
      if (q && !`${x.name} ${x.family} ${x.searchTerms.join(" ")}`.toLowerCase().includes(q)) continue;
      if (!m.has(x.family)) m.set(x.family, []);
      m.get(x.family)!.push(x);
    }
    // Government paths go last: they're there if you want them, not the default
    return [...m.entries()].sort((a, b) => Number(GOV.has(a[0])) - Number(GOV.has(b[0])));
  }, [paths, pathQ]);
  const majors = p.majors ?? [];
  const majorHits = majorQ.length >= 2 ? MAJOR_NAMES.filter((m) => m.toLowerCase().includes(majorQ.toLowerCase()) && !majors.includes(m)).slice(0, 6) : [];
  const addMajor = (m: string) => {
    setP({ ...p, majors: [...majors, m], paths: [...new Set([...p.paths, ...MAJORS[m]])].slice(0, 12) });
    setMajorQ("");
  };

  const flip = <K extends keyof Profile>(k: K, v: string) => {
    const arr = p[k] as unknown as string[];
    setP({ ...p, [k]: arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v] });
  };
  const coMatches = coQ.length >= 2 ? companyNames.filter((c) => c.toLowerCase().includes(coQ.toLowerCase()) && !p.companies.includes(c)).slice(0, 8) : [];

  const submit = () => {
    setSaved(p);
    router.push("/feed");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{saved ? "Your setup" : "Set up your search"}</h1>
        <p className="text-muted">Two minutes. This drives your feed, your fit scores, and when the calendar tells you to network. Saved on this device, and to your account when you sign in.</p>
      </div>

      <section className="card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1"><span className="label">First name</span>
            <input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Mateusz" /></label>
          <label className="block space-y-1"><span className="label">School</span>
            <input className="input" list="schools" value={p.school} onChange={(e) => setP({ ...p, school: e.target.value })} placeholder="University of Oregon" />
            <datalist id="schools">{SCHOOL_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
            {schoolColors(p.school) && (
              <span className="flex items-center gap-2 pt-1 text-[13px] text-muted">
                <span className="flex overflow-hidden rounded border border-line">{schoolColors(p.school)!.map((c) => <span key={c} className="h-4 w-4" style={{ background: c }} />)}</span>
                <input type="checkbox" checked={p.schoolColors !== false} onChange={(e) => setP({ ...p, schoolColors: e.target.checked })} aria-label="Use my school's colors" />
                Use my school&apos;s colors on GradRise
              </span>
            )}</label>
        </div>
        <div className="space-y-2"><span className="label">Graduating class</span>
          <div className="flex flex-wrap gap-2">{YEARS.map((y) => <Toggle key={y} on={p.classYear === y} onClick={() => setP({ ...p, classYear: y })}>{y}</Toggle>)}</div></div>
        <div className="space-y-2"><span className="label">Looking for</span>
          <div className="flex flex-wrap gap-2">
            {([["intern", "Internships"], ["new_grad", "New grad"], ["entry", "Entry level"]] as [Level, string][]).map(([v, l]) =>
              <Toggle key={v} on={p.levels.includes(v)} onClick={() => flip("levels", v)}>{l}</Toggle>)}
          </div></div>
      </section>

      <section className="card space-y-3 p-5">
        <div><span className="label">Your major</span><p className="text-sm text-muted">Any major works: engineering, nursing, design, history, all of it. We pre-pick the paths people with your major usually start in. Change them below.</p></div>
        <div className="relative">
          <input className="input" placeholder="Type your major: mechanical engineering, psychology, finance…" value={majorQ} onChange={(e) => setMajorQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && majorHits[0]) { e.preventDefault(); addMajor(majorHits[0]); } }} aria-label="Major" />
          {majorHits.length > 0 && (
            <ul className="panel absolute z-20 mt-1 w-full p-1 text-sm shadow-lg">
              {majorHits.map((m) => <li key={m}><button type="button" className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-accent-soft" onClick={() => addMajor(m)}>{m}</button></li>)}
            </ul>
          )}
        </div>
        {majors.length > 0 && <div className="flex flex-wrap gap-2">{majors.map((m) => <Toggle key={m} on onClick={() => setP({ ...p, majors: majors.filter((x) => x !== m) })}>{m} ✕</Toggle>)}</div>}
        {majorQ.length >= 2 && !majorHits.length && <p className="text-xs text-muted">Not on our list yet. Pick paths below that match what you want to do.</p>}
      </section>

      <section className="card space-y-3 p-5">
        <div className="flex items-end justify-between gap-3">
          <div><span className="label">Career paths</span><p className="text-sm text-muted">Pick 2 to 8. We also show the paths next to them unless you turn that off.</p></div>
          <span className="text-sm font-semibold text-accent">{p.paths.length} picked</span>
        </div>
        <input className="input" placeholder="Search paths: mechanical, nursing, UX, banking, sales…" value={pathQ} onChange={(e) => setPathQ(e.target.value)} />
        <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
          {families.map(([fam, list]) => (
            <div key={fam}>
              <div className="mb-1 text-xs font-semibold text-muted">{fam}</div>
              <div className="flex flex-wrap gap-2">{list.map((x) => <Toggle key={x.id} on={p.paths.includes(x.id)} onClick={() => flip("paths", x.id)}>{x.name}</Toggle>)}</div>
            </div>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.showAdjacent} onChange={(e) => setP({ ...p, showAdjacent: e.target.checked })} /> Show paths next to mine (Worth a look)</label>
      </section>

      <ResumeCard p={p} setP={setP} paths={paths} />

      <section className="card space-y-3 p-5">
        <span className="label">Cities</span>
        <div className="flex flex-wrap gap-2">{Object.keys(CITIES).map((c) => <Toggle key={c} on={p.cities.includes(c)} onClick={() => flip("cities", c)}>{c}</Toggle>)}</div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.remoteOk} onChange={(e) => setP({ ...p, remoteOk: e.target.checked })} /> Remote is fine</label>
      </section>

      <section className="card space-y-3 p-5">
        <span className="label">Industries you like (optional)</span>
        <div className="flex flex-wrap gap-2">{industries.map((c) => <Toggle key={c} on={p.industries.includes(c)} onClick={() => flip("industries", c)}>{c}</Toggle>)}</div>
        <span className="label block pt-2">Companies you follow (optional)</span>
        <div className="flex flex-wrap gap-2">{p.companies.map((c) => <Toggle key={c} on onClick={() => flip("companies", c)}>{c} ✕</Toggle>)}</div>
        <input className="input" placeholder="Type a company…" value={coQ} onChange={(e) => setCoQ(e.target.value)} />
        {coMatches.length > 0 && <div className="flex flex-wrap gap-2">{coMatches.map((c) => <Toggle key={c} on={false} onClick={() => { flip("companies", c); setCoQ(""); }}>+ {c}</Toggle>)}</div>}
      </section>

      <section className="card space-y-2 p-5">
        <span className="label">Work authorization</span>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.needsSponsorship} onChange={(e) => setP({ ...p, needsSponsorship: e.target.checked })} /> I&apos;ll need visa sponsorship (F-1 / OPT / H-1B)</label>
        <p className="text-xs text-muted">Roles that say they don&apos;t sponsor drop in your fit score, and you can hide them. We only go by what the posting says.</p>
      </section>

      <div className="flex justify-end gap-2">
        <button className="btn btn-primary" disabled={!p.paths.length} onClick={submit}>{p.paths.length ? "Save and see my feed" : "Pick at least one path"}</button>
      </div>
    </div>
  );
}
