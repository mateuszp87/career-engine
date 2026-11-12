import { companies, jobs, paths } from "@/lib/data";
import NetworkView from "./NetworkView";

export const metadata = { title: "Network · Career Engine" };

export default function Page() {
  const open = new Map<string, number>();
  for (const j of jobs()) if (j.reach !== "reach") open.set(j.companySlug, (open.get(j.companySlug) ?? 0) + 1);
  const list = Object.values(companies()).map((c) => ({ name: c.name, slug: c.slug, open: open.get(c.slug) ?? 0, paths: c.paths, domain: c.domain }));
  const names = Object.fromEntries(paths().map((p) => [p.id, p.name]));
  return <NetworkView companies={list} pathNames={names} />;
}
