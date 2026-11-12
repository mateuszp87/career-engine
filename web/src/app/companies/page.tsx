import { Suspense } from "react";
import { addedOn, companies, jobs, paths } from "@/lib/data";
import CompanySearch, { type CoRow } from "./CompanySearch";

export const metadata = { title: "Companies · Career Engine" };
const US = new Set(["US", "US + Non-US", "Remote", ""]);

export default function Page() {
  // "Today" is the latest data day, so the page stays the same between data refreshes
  const today = jobs().reduce((m, j) => (j.firstSeen > m ? j.firstSeen : m), "");
  const weekAgo = new Date(Date.parse(today) - 7 * 864e5).toISOString().slice(0, 10);
  const known = new Set(paths().map((p) => p.id));
  const rows = new Map<string, CoRow>();
  for (const c of Object.values(companies())) {
    rows.set(c.slug, { slug: c.slug, name: c.name, domain: c.domain, industry: c.industry || "Other", size: c.size || "", paths: c.paths.filter((p) => known.has(p)),
      open: 0, intern: 0, newGrad: 0, entry: 0, fresh: 0, remote: 0, newest: "", states: [], cities: [], titles: "",
      salary: Number(c.entrySalary) || 0, visa: Number(c.visaFilings) || 0 });
  }
  const cityCount = new Map<string, Map<string, number>>();
  for (const j of jobs()) {
    if (!US.has(j.region) || j.reach === "reach") continue;
    let r = rows.get(j.companySlug);
    if (!r) {
      r = { slug: j.companySlug, name: j.company, domain: j.domain, industry: j.industry || "Other", size: j.size || "", paths: [], open: 0, intern: 0,
        newGrad: 0, entry: 0, fresh: 0, remote: 0, newest: "", states: [], cities: [], titles: "", salary: 0, visa: 0 };
      rows.set(j.companySlug, r);
    }
    r.open++;
    if (j.level === "intern") r.intern++; else if (j.level === "new_grad") r.newGrad++; else r.entry++;
    const added = addedOn(j);
    if (added >= weekAgo) r.fresh++;
    if (/remote/i.test(j.location)) r.remote++;
    if (added > r.newest) r.newest = added;
    for (const s of j.states ?? []) if (!r.states.includes(s)) r.states.push(s);
    const cc = cityCount.get(r.slug) ?? new Map();
    for (const p of j.places ?? []) cc.set(p, (cc.get(p) ?? 0) + 1);
    cityCount.set(r.slug, cc);
    if (r.titles.length < 1500) r.titles += j.title.toLowerCase() + " | ";
    for (const p of j.paths) if (!r.paths.includes(p) && known.has(p)) r.paths.push(p);
  }
  for (const [slug, cc] of cityCount) rows.get(slug)!.cities = [...cc].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p);
  const list = [...rows.values()].sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  return (
    <Suspense>
      <CompanySearch rows={list} paths={paths().map((p) => ({ id: p.id, name: p.name }))} today={today} />
    </Suspense>
  );
}
