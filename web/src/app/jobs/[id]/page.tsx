import Link from "next/link";
import { notFound } from "next/navigation";
import { companies, description, jobById, paths, seasons } from "@/lib/data";
import JobView from "./JobView";

// Each job page is built the first time someone (or a search crawler) opens it, then served as a saved copy
// for six hours. Every data update is a new deploy, which starts the copies fresh, so nothing goes stale.
export const revalidate = 21600;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const j = jobById(id);
  return { title: j ? `${j.title} at ${j.company} · GradRise` : "Role not found" };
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
    />
  );
}
