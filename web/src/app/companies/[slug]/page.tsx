import Link from "next/link";
import RoleList from "@/components/RoleList";
import { companies, jobs, paths } from "@/lib/data";

const US = new Set(["US", "US + Non-US", "Remote", ""]);

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const name = companies()[slug]?.name ?? "Company";
  return {
    title: `${name} internships and new grad jobs: open roles and hiring timeline · GradRise`,
    description: `Every open ${name} internship, new grad, and entry-level role, when ${name} posts student roles each month, and what it pays. Updated three times a day.`,
    alternates: { canonical: `/companies/${slug}` },
  };
}

const monthName = (m: string, long = false) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });

// When this company posts student roles, month by month. Built from posting dates, so it's only as old as what we've seen.
function Timeline({ name, rows }: { name: string; rows: [string, number, number, number][] }) {
  const total = (r: [string, number, number, number]) => r[1] + r[2] + r[3];
  // The last 12 months in a row, with empty months shown as empty, so gaps read as gaps
  const byMonth = new Map(rows.map((r) => [r[0], r]));
  const last = rows[rows.length - 1][0];
  const recent: [string, number, number, number][] = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(`${last}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (11 - i));
    const m = d.toISOString().slice(0, 7);
    return byMonth.get(m) ?? [m, 0, 0, 0];
  });
  const max = Math.max(...recent.map(total), 1);
  const busiest = [...rows].sort((a, b) => total(b) - total(a))[0];
  const firstIntern = rows.find((r) => r[1] > 0), firstNg = rows.find((r) => r[2] > 0);
  return (
    <div className="panel p-5">
      <h2 className="font-semibold">When {name} posts student roles</h2>
      <p className="mt-1 text-sm text-muted">
        Busiest month so far: <b className="text-ink">{monthName(busiest[0], true)}</b> ({total(busiest)} roles).
        {firstIntern && <> Earliest internship we&apos;ve seen posted: {monthName(firstIntern[0], true)}.</>}
        {firstNg && <> Earliest new grad: {monthName(firstNg[0], true)}.</>}
      </p>
      <div className="mt-4 flex h-32 items-end gap-1.5" role="img" aria-label={`Student roles posted per month by ${name}`}>
        {recent.map((r) => (
          <div key={r[0]} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${monthName(r[0], true)}: ${r[1]} intern, ${r[2]} new grad, ${r[3]} entry level`}>
            <div className="flex w-full flex-col-reverse overflow-hidden rounded-md" style={{ height: total(r) ? `${Math.max(6, (total(r) / max) * 100)}%` : "2px", background: total(r) ? undefined : "var(--line)" }}>
              {r[1] > 0 && <div style={{ flex: r[1], background: "var(--accent)" }} />}
              {r[2] > 0 && <div style={{ flex: r[2], background: "#0e9f6e" }} />}
              {r[3] > 0 && <div style={{ flex: r[3], background: "var(--warn)" }} />}
            </div>
            <span className="text-[10.5px] text-muted">{monthName(r[0])}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />Internships</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "#0e9f6e" }} />New grad</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "var(--warn)" }} />Entry level</span>
      </div>
      <p className="mt-2 text-xs text-muted">From the posting dates of roles we&apos;ve tracked. It fills in more each month, so last year&apos;s pattern is the best guide to this year&apos;s.</p>
    </div>
  );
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
        {c?.timeline && c.timeline.length > 0 && <Timeline name={name} rows={c.timeline} />}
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
