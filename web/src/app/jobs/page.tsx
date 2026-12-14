import { Suspense } from "react";
import { companies, jobs, paths, stats } from "@/lib/data";
import Jobs from "./Jobs";

export const metadata = { title: "Jobs · GradRise", description: "Search every internship, new grad and entry-level role we track, ranked by fit to you." };

export default function Page() {
  const inds = [...new Set(Object.values(companies()).map((c) => c.industry).filter(Boolean))].sort();
  const names = [...new Set(jobs().map((j) => j.company))].sort();
  return (
    <Suspense>
      <Jobs paths={paths().map((p) => ({ id: p.id, name: p.name, family: p.family }))} industries={inds} companyNames={names} asOf={stats().asOf} />
    </Suspense>
  );
}
