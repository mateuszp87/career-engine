import Link from "next/link";
import RoleList from "@/components/RoleList";
import { jobs, paths, seasons } from "@/lib/data";
import { LEVEL_NAMES } from "@/lib/score";

const MON = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const US = new Set(["US", "US + Non-US", "Remote"]);

export async function generateMetadata({ params }: PageProps<"/paths/[id]">) {
  const { id } = await params;
  return { title: `${paths().find((p) => p.id === id)?.name ?? "Path"} · GradRise` };
}

export default async function Page({ params }: PageProps<"/paths/[id]">) {
  const { id } = await params;
  const all = paths();
  const p = all.find((x) => x.id === id);
  if (!p) return <div className="card p-8 text-center">Path not found. <Link className="text-accent" href="/onboarding">See all paths</Link></div>;
  const roles = jobs().filter((j) => j.paths.includes(id) && US.has(j.region) && j.reach !== "reach").sort((a, b) => b.firstSeen.localeCompare(a.firstSeen));
  const byCompany = new Map<string, number>();
  for (const r of roles) byCompany.set(r.company, (byCompany.get(r.company) ?? 0) + 1);
  const top = [...byCompany.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  const sea = seasons().filter((s) => s.path === id);
  const name = (x: string) => all.find((y) => y.id === x)?.name ?? x;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <div className="panel p-5">
          <div className="text-sm text-muted">{p.family}</div>
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <p className="mt-2 text-sm"><span className="text-muted">Titles look like:</span> {p.searchTerms.join(", ")}</p>
          {p.resumeSignals.length > 0 && <p className="mt-1 text-sm"><span className="text-muted">What recruiters look for:</span> {p.resumeSignals.join(", ")}</p>}
        </div>
        <div className="panel p-5">
          <div className="flex items-baseline justify-between"><h2 className="font-semibold">Open in the US ({roles.length})</h2><Link className="tap text-sm text-accent" href={`/search?path=${id}`}>Filter these</Link></div>
          <RoleList jobs={roles.slice(0, 60)} show="title" />
        </div>
      </div>
      <aside className="space-y-5">
        <div className="card p-5 text-sm">
          <h2 className="font-semibold">When it hires</h2>
          {sea.length ? sea.map((s) => (
            <p key={s.level} className="mt-2"><b>{LEVEL_NAMES[s.level as keyof typeof LEVEL_NAMES] ?? "All levels"}:</b> {s.opens_month === "year-round" ? "year-round" : `${MON[["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(s.opens_month.slice(0, 3)) + 1]} to ${MON[["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(s.closes_month.slice(0, 3)) + 1]}`}{s.note ? `. ${s.note}` : ""}</p>
          )) : <p className="mt-2 text-muted">Hires year-round, or we don&apos;t have a pattern yet.</p>}
          <p className="mt-2 text-xs text-muted">Typical US timing. Company-specific patterns get added as our posting history builds.</p>
        </div>
        <div className="card p-5 text-sm">
          <h2 className="font-semibold">Paths next to this one</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.adjacent.map((a) => <Link key={a} href={`/paths/${a}`} className="chip hover:text-ink">{name(a)}</Link>)}</div>
        </div>
        {top.length > 0 && (
          <div className="card p-5 text-sm">
            <h2 className="font-semibold">Hiring the most right now</h2>
            <ul className="mt-2 space-y-1">{top.map(([c, n]) => <li key={c} className="flex justify-between"><span>{c}</span><span className="text-muted">{n}</span></li>)}</ul>
          </div>
        )}
      </aside>
    </div>
  );
}
