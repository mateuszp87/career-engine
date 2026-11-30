import { fetchBusy } from "@/lib/busy";

// The browser sends its own calendar link and gets back only busy times (no titles), for the next few weeks.
// Nothing is stored here.
export async function POST(req: Request) {
  let body: { link?: string; days?: number };
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  const from = Date.now() - 3600000, to = Date.now() + Math.min(35, Math.max(1, body.days ?? 21)) * 86400000;
  try {
    const busy = await fetchBusy(String(body.link ?? ""), from, to);
    return Response.json({ busy }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
