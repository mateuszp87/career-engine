import { NextResponse } from "next/server";
import { companies, description, jobById } from "@/lib/data";

// One role with its company and full posting text, for the side panel
export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  const job = jobById(id);
  if (!job) return NextResponse.json({ error: "This role isn't open anymore." }, { status: 404 });
  // Same for everyone, so the CDN can keep it for six hours instead of running this each time
  return NextResponse.json({ job, company: companies()[job.companySlug] ?? null, description: description(id, job.companySlug) },
    { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } });
}
