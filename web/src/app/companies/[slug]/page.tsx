import Link from "next/link";
import RoleList from "@/components/RoleList";
import { companies, jobs, paths } from "@/lib/data";

const US = new Set(["US", "US + Non-US", "Remote", ""]);

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  return { title: `${companies()[slug]?.name ?? "Company"} · Career Engine` };
}

export default async function Page({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const c = companies()[slug];
  const roles = jobs().filter((j) => j.companySlug === slug).sort((a, b) => b.firstSeen.localeCompare(a.firstSeen));
  if (!c && !roles.length)
    return <div className="card mx-auto max-w-lg p-8 text-center"><h1 className="text-xl font-bold">We don&apos;t track this company yet</h1><Link href="/search" className="btn btn-primary mt-4">Search roles</Link></div>;
  const name = c?.name ?? roles[0].company;
  const pathName = new Map(paths().map((p) => [p.id, p.name]));
  const us = roles.filter((j) => US.has(j.region) && j.reach !== "reach");
  const other = roles.filter((j) => !us.includes(j));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <div className="panel p-5">
          <h1 className="text-2xl font-bold">{name}</h1>
          <p className="text-muted">{[c?.industry, c?.size].filter(Boolean).join(", ")}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{(c?.paths ?? []).map((p) => <Link key={p} href={`/paths/${p}`} className="chip hover:text-ink">{pathName.get(p) ?? p}</Link>)}</div>
        </div>
        <div className="panel p-5">
          <h2 className="font-semibold">Open roles for students and early career ({us.length})</h2>
          <RoleList jobs={us} />
        </div>
        {other.length > 0 && (
          <details className="panel p-5"><summary className="cursor-pointer font-semibold">Other roles: outside the US or a reach ({other.length})</summary><RoleList jobs={other} /></details>
        )}
      </div>
      <aside className="space-y-5">
        <div className="card p-5 text-sm">
          <h2 className="font-semibold">Hiring signals</h2>
          <dl className="mt-2 space-y-2">
            <div className="flex justify-between"><dt className="text-muted">Student and early roles open</dt><dd>{roles.length}</dd></div>
            {c?.entrySalary && <div className="flex justify-between"><dt className="text-muted">Median entry salary</dt><dd>${Math.round(Number(c.entrySalary) / 1000)}k</dd></div>}
            {c?.visaFilings && <div className="flex justify-between"><dt className="text-muted">Business-role visa filings</dt><dd>{c.visaFilings}</dd></div>}
            {c?.entryFilings && <div className="flex justify-between"><dt className="text-muted">Entry-level visa filings</dt><dd>{c.entryFilings}</dd></div>}
          </dl>
          {(c?.entrySalary || c?.visaFilings) && <p className="mt-2 text-xs text-muted">Salary and visa numbers come from public US Department of Labor filings, so they lean toward roles where the company sponsored a visa.</p>}
        </div>
        <Link href={`/search?company=${slug}`} className="btn w-full">Search {name} roles with filters</Link>
      </aside>
    </div>
  );
}
