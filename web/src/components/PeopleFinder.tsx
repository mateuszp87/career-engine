"use client";
// Who to reach out to at this company, opened in the student's own LinkedIn. We never read LinkedIn.
// Every label says exactly what its link does (checked by hand in a real LinkedIn account, Nov 2026):
// - the company page and its People tab open only when we have the company's checked LinkedIn address
// - LinkedIn ignores search words on the People tab, and its real filters need LinkedIn's own ID numbers,
//   so the search button is a keyword search: profiles that mention the company and the words picked.
import { useMemo, useState } from "react";

type Who = "anyone" | "recruiters" | "analysts" | "managers";
const WHO: [Who, string, string][] = [
  ["anyone", "Anyone", ""],
  ["recruiters", "Recruiters", "recruiter"],
  ["analysts", "Analysts", "analyst"],
  ["managers", "Managers", "manager"],
];

// Clubs and campus groups aren't past employers to search by
const notEmployer = (name: string, school: string) => {
  const schoolWords = school.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !["university", "college", "state", "school"].includes(w));
  return /\b(club|society|association|chapter|student|fraternity|sorority|council|ambassador)\b/i.test(name) || schoolWords.some((w) => name.toLowerCase().includes(w));
};

function Toggle({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: React.ReactNode }) {
  return <button onClick={() => set(!on)} aria-pressed={on} className={`chip ${on ? "chip-on font-semibold" : ""}`}>{children}</button>;
}

export default function PeopleFinder({ company, li, pathName, school, employers }: {
  company: string; li?: string; pathName: string; school: string; employers: string[];
}) {
  const past = useMemo(() => employers.filter((e) => e && e.toLowerCase() !== company.toLowerCase() && !notEmployer(e, school)).slice(0, 2), [employers, company, school]);
  const [who, setWho] = useState<Who>("anyone");
  const [alumni, setAlumni] = useState(!!school);
  const [team, setTeam] = useState(false);
  const [from, setFrom] = useState("");

  const words = [alumni && school, team && pathName, from, WHO.find((w) => w[0] === who)?.[2]].filter(Boolean) as string[];
  const enc = (s: string) => encodeURIComponent(s.trim());
  const url = `https://www.linkedin.com/search/results/people/?keywords=${enc([`"${company}"`, ...words.map((w) => (w.includes(" ") ? `"${w}"` : w))].join(" "))}`;
  const pageUrl = li ? `https://www.linkedin.com/company/${li}/` : `https://www.linkedin.com/search/results/companies/?keywords=${enc(company)}`;
  const describe = [
    who === "anyone" ? "people" : WHO.find((w) => w[0] === who)?.[1].toLowerCase(),
    alumni && school ? `from ${school}` : "",
    team ? `on the ${pathName} team` : "",
    from ? `who also worked at ${from}` : "",
  ].filter(Boolean).join(" ");

  return (
    <div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="btn !py-1.5 text-sm">
          {li ? `${company}'s LinkedIn page ↗` : `Find ${company} on LinkedIn ↗`}
        </a>
        {li && <a href={`https://www.linkedin.com/company/${li}/people/`} target="_blank" rel="noopener noreferrer" className="btn !py-1.5 text-sm">People who work there now ↗</a>}
      </div>
      {li && <p className="mt-1.5 text-xs text-muted">The People tab shows current employees, with shortcuts like &ldquo;employees who attended {school || "your school"}&rdquo; near the top.</p>}

      <p className="mt-5 text-sm font-semibold">Or search LinkedIn for</p>
      <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Who to find">
        {WHO.map(([id, label]) => (
          <button key={id} role="radio" aria-checked={who === id} onClick={() => setWho(id)} className={`chip ${who === id ? "chip-on font-semibold" : ""}`}>{label}</button>
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold">Narrow it to</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {school && <Toggle on={alumni} set={setAlumni}>{school} alumni</Toggle>}
        {pathName && <Toggle on={team} set={setTeam}>{pathName}</Toggle>}
        {past.map((e) => <Toggle key={e} on={from === e} set={(v) => setFrom(v ? e : "")}>Also worked at {e}</Toggle>)}
      </div>

      <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-4 w-full justify-center text-center">
        Search {describe} who mention {company} ↗
      </a>
      <p className="mt-2 text-xs text-muted">
        This finds profiles that mention {company}, so it can include people who used to work there. On LinkedIn, click <b>Current companies</b> and pick {company} to keep only people there now.
      </p>
    </div>
  );
}
