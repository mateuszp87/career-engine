import { Suspense } from "react";
import { companies, jobs, pathInfo, paths } from "@/lib/data";
import Search from "./Search";

export const metadata = { title: "Search · Career Engine" };

export default function Page() {
  const inds = [...new Set(Object.values(companies()).map((c) => c.industry).filter(Boolean))].sort();
  const names = [...new Set(jobs().map((j) => j.company))].sort();
  return (
    <Suspense>
      <Search paths={paths().map((p) => ({ id: p.id, name: p.name, family: p.family }))} info={pathInfo()} industries={inds} companyNames={names} />
    </Suspense>
  );
}
