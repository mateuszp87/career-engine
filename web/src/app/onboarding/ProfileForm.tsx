"use client";
import { SCHOOL_NAMES, schoolColors, themeCSS } from "@/lib/schools";
import { useEffect, useMemo, useState } from "react";
import { MAJORS, MAJOR_NAMES } from "@/lib/majors";
import { useRouter } from "next/navigation";
import { CITIES } from "@/lib/score";
import { useProfile } from "@/lib/store";
import type { Level, Path, Profile } from "@/lib/types";
import ResumeCard from "./ResumeCard";
import QuickStart from "./QuickStart";

const BLANK: Profile = {
  name: "", school: "", classYear: "", levels: ["new_grad", "entry"], paths: [], showAdjacent: true, cities: [],
  remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true,
};
const year = new Date().getFullYear();
const YEARS = [year, year + 1, year + 2, year + 3, year + 4].map(String);

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`chip !px-3 !py-1.5 !text-sm ${on ? "chip-on font-semibold" : ""}`}>
      {children}
    </button>
  );
}

// A big, obvious choice: title, one line of help, a check when picked
function Choice({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-card hover:border-faint"}`}>
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-accent bg-accent text-[var(--accent-ink)]" : "border-faint"}`}>
        {on && <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      </span>
      <span><span className="block font-semibold">{title}</span>{sub && <span className="block text-[14px] text-muted">{sub}</span>}</span>
    </button>
  );
}

const GOV = new Set(["Government", "Public Sector"]);
type Props = { paths: Path[]; companyNames: string[]; industries: string[] };
const STEPS = [
  ["About you", "School, class year, what you're looking for"],
  ["Career interests", "Your major and target career paths"],
  ["Location", "Cities, remote, work authorization"],
  ["Preferences", "Optional: resume, industries, companies"],
] as const;

// Wait for the saved profile to load, then start the form from it
export default function ProfileForm(props: Props) {
  const [saved, setSaved, ready] = useProfile();
  const [full, setFull] = useState(false);
  // Which step a link asked for (?step=2). Read after mount: on in-app navigation the URL updates after render.
  const [jump, setJump] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read the link once
  useEffect(() => { setJump(Number(new URLSearchParams(location.search).get("step")) || 0); }, []);
  if (!ready || jump === null) return null;
  // Brand new: the two-question start. Coming back (or asked for the full setup): the whole form.
  if (!saved && !full && !jump) return <QuickStart paths={props.paths} base={BLANK} save={setSaved} full={() => setFull(true)} />;
  return <Form {...props} saved={saved} setSaved={setSaved} start={jump} />;
}

function Form({ paths, companyNames, industries, saved, setSaved, start = 0 }: Props & { saved: Profile | null; setSaved: (p: Profile) => void; start?: number }) {
  const [p, setP] = useState<Profile>(() => ({ ...BLANK, ...(saved ?? {}) }));
  const [step, setStep] = useState(Math.min(Math.max(0, start), STEPS.length - 1));
  const [pathQ, setPathQ] = useState("");
  const [coQ, setCoQ] = useState("");
  const [majorQ, setMajorQ] = useState("");
  const [openFam, setOpenFam] = useState<string | null>(null);
  const router = useRouter();
  const colors = schoolColors(p.school);

  // Try the school's colors on as soon as it's picked
  useEffect(() => {
    const el = document.getElementById("school-theme");
    if (!el) return;
    el.textContent = colors && p.schoolColors !== false ? themeCSS(colors[0], colors[1]) : "";
    // Leaving: show whatever is saved (the new colors once they finish, the old ones if they back out)
    return () => { try { el.textContent = localStorage.getItem("ce.themecss") ?? ""; } catch { /* keep what's showing */ } };
  }, [colors, p.schoolColors]);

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
  const pathName = (id: string) => paths.find((x) => x.id === id)?.name ?? id;

  const done = [!!p.classYear && p.levels.length > 0, p.paths.length > 0, p.cities.length > 0 || p.remoteOk, !!p.resume || p.industries.length > 0 || p.companies.length > 0];
  const submit = () => {
    setSaved({ ...p, quick: undefined });
    router.push("/feed");
  };
  const last = step === STEPS.length - 1;

  return (
    <div className="mx-auto grid grid-cols-1 max-w-5xl gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-[80px] lg:self-start">
        <h1 className="!text-[22px]">{saved ? "Your profile" : "Create your profile"}</h1>
        <p className="mt-1 text-[14.5px] text-muted">Takes about two minutes. Your matches, fit scores and calendar are based on it.</p>
        <ol className="mt-4 flex gap-1.5 lg:flex-col lg:gap-1">
          {STEPS.map(([t, sub], i) => (
            <li key={t} className="flex-1">
              <button type="button" onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined}
                className={`flex w-full items-start gap-3 rounded-xl p-2 text-left lg:p-2.5 ${step === i ? "bg-card shadow-[var(--shadow)] ring-1 ring-line" : "hover:bg-card/60"}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[14px] font-bold ${done[i] ? "bg-accent text-[var(--accent-ink)]" : step === i ? "bg-ink text-card" : "bg-line text-muted"}`}>
                  {done[i] ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : i + 1}
                </span>
                <span className="hidden min-w-0 lg:block"><span className="block text-[15px] font-semibold">{t}</span><span className="block text-[13.5px] text-muted">{sub}</span></span>
              </button>
            </li>
          ))}
        </ol>
        {colors && p.schoolColors !== false && (
          <div className="mt-4 hidden overflow-hidden rounded-xl lg:block">
            <div className="bg-brand px-3.5 py-3 text-[14px] font-semibold text-brand-ink">GradRise now wears {p.school} colors.</div>
            <div className="h-1.5 bg-pop" />
          </div>
        )}
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="panel p-5 sm:p-7">
          <p className="text-[14px] font-semibold text-muted">Step {step + 1} of {STEPS.length}</p>
          <h2 className="!text-[24px]">{STEPS[step][0]}</h2>

          {step === 0 && (
            <div className="mt-5 space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5"><span className="label">First name</span>
                  <input className="input !py-2.5" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Mateusz" /></label>
                <label className="block space-y-1.5"><span className="label">School</span>
                  <input className="input !py-2.5" list="schools" value={p.school} onChange={(e) => setP({ ...p, school: e.target.value })} placeholder="Start typing your school" />
                  <datalist id="schools">{SCHOOL_NAMES.map((n) => <option key={n} value={n} />)}</datalist></label>
              </div>
              {colors && (
                <label className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                  <span className="flex shrink-0 overflow-hidden rounded-md border border-line">{colors.map((c) => <span key={c} className="h-7 w-7" style={{ background: c }} />)}</span>
                  <span className="flex-1">Use my school&apos;s colors on GradRise</span>
                  <input type="checkbox" className="h-4 w-4" checked={p.schoolColors !== false} onChange={(e) => setP({ ...p, schoolColors: e.target.checked })} />
                </label>
              )}
              <div className="space-y-2"><span className="label">When do you graduate?</span>
                <p className="text-[14.5px] text-muted">This times every recruiting step for you, so it&apos;s required.</p>
                <div className="grid grid-cols-5 gap-2">
                  {YEARS.map((y) => <button key={y} type="button" aria-pressed={p.classYear === y} onClick={() => setP({ ...p, classYear: y })}
                    className={`tabular rounded-xl border py-2.5 text-[16px] font-semibold ${p.classYear === y ? "border-accent bg-accent text-[var(--accent-ink)]" : "border-line bg-card hover:border-faint"}`}>{y}</button>)}
                </div></div>
              <div className="space-y-2"><span className="label">What are you looking for?</span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {([["intern", "Internships", "Summer or during the school year"], ["new_grad", "New grad", "Full-time, starting after you graduate"], ["entry", "Entry level", "Open to 0 to 2 years of experience"]] as [Level, string, string][]).map(([v, l, sub]) =>
                    <Choice key={v} on={p.levels.includes(v)} onClick={() => flip("levels", v)} title={l} sub={sub} />)}
                </div></div>
            </div>
          )}

          {step === 1 && (
            <div className="mt-5 space-y-6">
              <div className="space-y-2">
                <span className="label">Your major</span>
                <p className="text-[14.5px] text-muted">Any major works. We pre-pick the paths people with your major usually start in, and you can change them.</p>
                <div className="relative">
                  <input className="input !py-2.5" placeholder="Type your major: mechanical engineering, psychology, finance…" value={majorQ} onChange={(e) => setMajorQ(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && majorHits[0]) { e.preventDefault(); addMajor(majorHits[0]); } }} aria-label="Major" />
                  {majorHits.length > 0 && (
                    <ul className="panel absolute z-20 mt-1 w-full p-1 text-sm shadow-lg">
                      {majorHits.map((m) => <li key={m}><button type="button" className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-accent-soft" onClick={() => addMajor(m)}>{m}</button></li>)}
                    </ul>
                  )}
                </div>
                {majors.length > 0 && <div className="flex flex-wrap gap-2">{majors.map((m) => <Toggle key={m} on onClick={() => setP({ ...p, majors: majors.filter((x) => x !== m) })}>{m} ✕</Toggle>)}</div>}
                {majorQ.length >= 2 && !majorHits.length && <p className="text-xs text-muted">Not on our list yet. Pick paths below that match what you want to do.</p>}
              </div>

              <div className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <div><span className="label">Career paths</span><p className="text-[14.5px] text-muted">Pick 2 to 8. Open a field to see its paths.</p></div>
                  <span className="tabular text-sm font-semibold text-accent">{p.paths.length} picked</span>
                </div>
                {p.paths.length > 0 && (
                  <div className="rounded-xl bg-sunk p-3">
                    <p className="mb-2 text-[13.5px] text-muted">Your first 2 are your top fields. Their recruiting dates go on your calendar; the rest stay in your timeline.</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {p.paths.map((id, i) => (
                        <span key={id} className="inline-flex items-center gap-1">
                          {i < 2 && <span className="rounded-full bg-accent px-2 py-0.5 text-[11.5px] font-bold text-[var(--accent-ink)]">Top {i + 1}</span>}
                          <Toggle on onClick={() => flip("paths", id)}>{pathName(id)} ✕</Toggle>
                          {i >= 2 && <button type="button" className="text-[12.5px] font-semibold text-accent hover:underline" onClick={() => setP({ ...p, paths: [id, ...p.paths.filter((x) => x !== id)] })}>Make top</button>}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <input className="input" placeholder="Search paths: mechanical, nursing, UX, banking, sales…" value={pathQ} onChange={(e) => setPathQ(e.target.value)} />
                <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                  {families.map(([fam, list]) => {
                    const picked = list.filter((x) => p.paths.includes(x.id)).length;
                    const isOpen = !!pathQ || openFam === fam;
                    return (
                      <div key={fam}>
                        <button type="button" onClick={() => setOpenFam(isOpen ? null : fam)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sunk">
                          <span className="font-semibold">{fam} <span className="font-normal text-faint">{list.length}</span></span>
                          <span className="flex items-center gap-2">
                            {picked > 0 && <span className="chip chip-on">{picked} picked</span>}
                            <svg viewBox="0 0 24 24" className={`h-4 w-4 text-faint transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                          </span>
                        </button>
                        {isOpen && <div className="flex flex-wrap gap-2 bg-sunk/60 px-3.5 py-3">{list.map((x) => <Toggle key={x.id} on={p.paths.includes(x.id)} onClick={() => flip("paths", x.id)}>{x.name}</Toggle>)}</div>}
                      </div>
                    );
                  })}
                  {!families.length && <p className="p-3.5 text-sm text-muted">No paths match that. Try a broader word.</p>}
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.showAdjacent} onChange={(e) => setP({ ...p, showAdjacent: e.target.checked })} /> Also show paths close to mine</label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mt-5 space-y-6">
              <div className="space-y-2"><span className="label">Cities you&apos;d work in</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {Object.keys(CITIES).map((c) => <button key={c} type="button" aria-pressed={p.cities.includes(c)} onClick={() => flip("cities", c)}
                    className={`rounded-xl border px-3 py-2.5 text-left text-[15px] font-medium ${p.cities.includes(c) ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-card hover:border-faint"}`}>{c}</button>)}
                </div>
                <p className="text-[14px] text-muted">Somewhere else? You can search any city or state from the Search page.</p></div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Choice on={p.remoteOk} onClick={() => setP({ ...p, remoteOk: !p.remoteOk })} title="Remote is fine" sub="Include roles you can do from anywhere" />
                <Choice on={p.needsSponsorship} onClick={() => setP({ ...p, needsSponsorship: !p.needsSponsorship })} title="I'll need visa sponsorship" sub="F-1, OPT or H-1B. Roles that say no drop in your feed" />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="mt-5 space-y-6">
              <p className="text-[14.5px] text-muted">All optional. Skip it and come back any time.</p>
              <ResumeCard p={p} setP={setP} paths={paths} />
              <div className="space-y-2"><span className="label">Industries you like</span>
                <div className="flex flex-wrap gap-2">{industries.map((c) => <Toggle key={c} on={p.industries.includes(c)} onClick={() => flip("industries", c)}>{c}</Toggle>)}</div></div>
              <div className="space-y-2"><span className="label">Companies you follow</span>
                {p.companies.length > 0 && <div className="flex flex-wrap gap-2">{p.companies.map((c) => <Toggle key={c} on onClick={() => flip("companies", c)}>{c} ✕</Toggle>)}</div>}
                <input className="input" placeholder="Type a company…" value={coQ} onChange={(e) => setCoQ(e.target.value)} />
                {coMatches.length > 0 && <div className="flex flex-wrap gap-2">{coMatches.map((c) => <Toggle key={c} on={false} onClick={() => { flip("companies", c); setCoQ(""); }}>+ {c}</Toggle>)}</div>}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button type="button" className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          <div className="flex items-center gap-2">
            {!last && p.paths.length > 0 && <button type="button" className="btn" disabled={!p.classYear} onClick={submit}>{saved ? "Save" : "Finish now"}</button>}
            {last
              ? <button type="button" className="btn btn-primary !px-6 !py-2.5" disabled={!p.paths.length || !p.classYear} onClick={submit}>{!p.classYear ? "Pick your class year first" : p.paths.length ? "Save and see my feed" : "Pick at least one path first"}</button>
              : <button type="button" className="btn btn-primary !px-6 !py-2.5" disabled={step === 0 && !p.classYear} onClick={() => setStep(step + 1)}>{step === 0 && !p.classYear ? "Pick your class year" : "Continue"}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
