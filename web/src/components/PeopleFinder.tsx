"use client";
// Who to reach out to at this company: pick filters (your school, the team, recruiters, the city...) and open
// one LinkedIn search in your own account. We never read LinkedIn; we only build the link.
import { useMemo, useState } from "react";
import { companyOnLinkedIn, peopleFilters, peopleSearch } from "@/lib/network";

export default function PeopleFinder({ job, pathName, pathTerm, school, employers }: {
  job: { company: string; location: string; places?: string[] }; pathName: string; pathTerm: string; school: string; employers: string[];
}) {
  const filters = useMemo(() => peopleFilters(job, pathName, pathTerm, school, employers), [job, pathName, pathTerm, school, employers]);
  const [on, setOn] = useState<Set<string>>(() => new Set(filters.filter((f) => f.id === "school" || (!school && f.id === "team")).map((f) => f.id)));
  const { url } = peopleSearch(job.company, filters, on);
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const quick: [string, string[]][] = [
    ...(school ? [[`${school} alumni`, ["school"]] as [string, string[]]] : []),
    [`${pathName} people`, ["team"]],
    ["Campus recruiters", ["recruiters"]],
    ...(school ? [[`Alumni on the ${pathName} team`, ["school", "team"]] as [string, string[]]] : []),
  ];
  const quickUrl = (ids: string[]) => peopleSearch(job.company, filters, new Set(ids)).url;

  return (
    <div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={companyOnLinkedIn(job.company)} target="_blank" rel="noopener noreferrer" className="btn !py-1.5 text-sm">{job.company} on LinkedIn ↗</a>
        <a href={peopleSearch(job.company, filters, new Set()).url} target="_blank" rel="noopener noreferrer" className="btn !py-1.5 text-sm">Everyone who works there ↗</a>
      </div>

      <p className="mt-4 text-sm font-semibold">Find people at {job.company}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="People filters">
        {filters.map((f) => (
          <button key={f.id} onClick={() => toggle(f.id)} aria-pressed={on.has(f.id)} className={`chip ${on.has(f.id) ? "chip-on font-semibold" : ""}`}>{f.label}</button>
        ))}
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-3 w-full justify-center">Search LinkedIn{on.size ? ` with ${on.size} filter${on.size > 1 ? "s" : ""}` : ""} ↗</a>

      <p className="mt-4 text-sm font-semibold">Good places to start</p>
      <ul className="mt-1.5 space-y-1.5">
        {quick.map(([label, ids]) => (
          <li key={label}><a href={quickUrl(ids)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-accent hover:underline">{label} ↗</a></li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Opens LinkedIn in your own account. We never read or store anything from LinkedIn.</p>
    </div>
  );
}
