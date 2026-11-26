import { REACH } from "@/lib/types";
import Link from "next/link";
import { notFound } from "next/navigation";
import { companies, description, jobById, jobs, paths, seasons } from "@/lib/data";
import type { Job } from "@/lib/types";
import JobView from "./JobView";

// Each job page is built the first time someone (or a search crawler) opens it, then served as a saved copy
// for six hours. Every data update is a new deploy, which starts the copies fresh, so nothing goes stale.
export const revalidate = 21600;
export async function generateStaticParams() {
  return [];
}

// "More roles like this": same field and level, other companies, open recently, realistic for students first
const REACH_RANK: Record<string, number> = { student: 0, open: 1, stretch: 2, reach: 3 };
// Words that say what the job is, not its level or season
const FILLER = new Set("intern interns internship internships summer winter spring fall new grad graduate junior senior associate analyst program programs the and for with year round coop full time entry level early career careers talent experience role roles team based remote hybrid usa united states 2025 2026 2027 2028 2029 class".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9& ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !FILLER.has(w)));
function similar(job: Job): Job[] {
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const mine = words(job.title);
  const used = new Set([job.companySlug]);
  const shared = (j: Job) => { let n = 0; for (const w of words(j.title)) if (mine.has(w)) n++; return n; };
  return jobs()
    .filter((j) => j.id !== job.id && j.level === job.level && (j.posted || j.firstSeen) >= since && !!job.paths[0] && j.paths.includes(job.paths[0])
      && (job.region === "US" || job.region === "Remote" ? ["US", "Remote", "US + Non-US"].includes(j.region) : true))
    .map((j) => ({ j, n: shared(j) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || REACH_RANK[a.j.reach] - REACH_RANK[b.j.reach] || (b.j.posted || b.j.firstSeen).localeCompare(a.j.posted || a.j.firstSeen))
    .map((x) => x.j)
    .filter((j) => !used.has(j.companySlug) && !!used.add(j.companySlug))
    .slice(0, 6);
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const j = jobById(id);
  if (!j) return { title: "Role not found" };
  // What shows under the preview card in a group chat: where, how realistic, and that it's straight from the source
  const place = j.location.split(/[;|]/)[0].trim() || (j.region === "Remote" ? "Remote" : "");
  const description = [place, REACH[j.reach]?.label].filter(Boolean).join(", ") + `. Apply on ${j.company}'s own site; found on GradRise.`;
  const title = `${j.title} at ${j.company}`;
  return { title: `${title} · GradRise`, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary_large_image", title, description } };
}

export default async function Page({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const job = jobById(id);
  if (!job)
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-bold">This role isn&apos;t open anymore</h1>
        <p className="mt-2 text-muted">It closed or was taken down. Roles disappear from here the night they come down on the company&apos;s site.</p>
        <Link href="/feed" className="btn btn-primary mt-4">Back to your feed</Link>
      </div>
    );
  if (!job.id) notFound();
  const company = companies()[job.companySlug] ?? null;
  return (
    <JobView
      job={job}
      company={company}
      description={description(id, job.companySlug)}
      paths={paths()}
      seasons={seasons()}
      similar={similar(job)}
    />
  );
}
