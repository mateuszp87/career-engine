import { companies } from "@/lib/data";

// Company name (lowercase) -> website, for logos on pages that only know a company's name
export const dynamic = "force-static";
export function GET() {
  const out: Record<string, string> = {};
  for (const c of Object.values(companies())) if (c.domain) out[c.name.trim().toLowerCase()] = c.domain;
  return Response.json(out, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
