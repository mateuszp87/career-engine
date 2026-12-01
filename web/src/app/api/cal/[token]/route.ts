import { companies, paths, playbooks, seasons } from "@/lib/data";
import { calendarItems, firmTimings, toICS } from "@/lib/calitems";

// The live calendar feed: calendar apps fetch this every few hours. The token is the student's private link.
export async function GET(_req: Request, ctx: RouteContext<"/api/cal/[token]">) {
  const { token } = await ctx.params;
  const t = token.replace(/\.ics$/, "");
  if (!/^[0-9a-f-]{36}$/i.test(t)) return new Response("Not found", { status: 404 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response("Calendar feeds aren't set up", { status: 503 });
  const r = await fetch(`${url}/rest/v1/rpc/calendar_feed`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ feed_token: t }), cache: "no-store",
  });
  if (!r.ok) return new Response("Couldn't load this calendar", { status: 502 });
  const data = (await r.json()) as Record<string, unknown>;
  if (!data || !Object.keys(data).length) return new Response("Not found", { status: 404 });
  const names = Object.fromEntries(paths().map((p) => [p.id, p.name]));
  const items = calendarItems((data["ce.cal"] as never) ?? [], (data["ce.profile"] as never) ?? null, (data["ce.contacts"] as never) ?? [], seasons(), names, undefined, false, firmTimings(companies()), playbooks().playbooks, (data["ce.timing"] as never) ?? {});
  return new Response(toICS(items, "GradRise", ((data["ce.timing"] as { alert?: "none" | "morning" | "daybefore" } | undefined)?.alert) ?? "none"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=1800", "Content-Disposition": 'inline; filename="career-engine.ics"' },
  });
}
