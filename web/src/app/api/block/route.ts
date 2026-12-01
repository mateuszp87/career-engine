// "I did it" from a work block invite: one click marks the block done. The link's token is the only key.
async function done(token: string | null): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token || !/^[0-9a-f]{8,32}$/i.test(token) || !url || !key) return null;
  const r = await fetch(`${url}/rest/v1/rpc/block_done`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ tok: token }), cache: "no-store",
  });
  return r.ok ? ((await r.json()) as string | null) : null;
}
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: Request) {
  const title = await done(new URL(req.url).searchParams.get("t"));
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GradRise</title>
<body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:15vh auto;padding:0 16px;color:#14213d;line-height:1.5">
<h1 style="font-size:22px">${title ? "Nice. Marked done." : "That link didn't work."}</h1>
<p>${title ? escape(title) : "It may be old or already removed. You can mark blocks done on your calendar page."}</p>
<p><a href="https://gradrise.app/calendar?tab=settings#work-blocks" style="color:#2f5bea">See this week's blocks</a></p></body>`,
    { status: title ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
