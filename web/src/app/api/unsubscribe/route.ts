// One click from the email footer (GET), or the mail app's built-in unsubscribe button (POST), turns emails off.
async function off(token: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token || !/^[0-9a-f-]{36}$/i.test(token) || !url || !key) return false;
  const r = await fetch(`${url}/rest/v1/rpc/digest_unsubscribe`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ feed_token: token }), cache: "no-store",
  });
  return r.ok && (await r.json()) === true;
}

const page = (ok: boolean) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GradRise emails</title>
<body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:15vh auto;padding:0 16px;color:#14213d;line-height:1.5">
<h1 style="font-size:22px">${ok ? "You're unsubscribed." : "That link didn't work."}</h1>
<p>${ok ? "No more GradRise update emails. Your tracker and saved roles are untouched." : "It may be old. Sign in and turn emails off on your account page."}</p>
<p><a href="https://gradrise.app/account" style="color:#2f5bea">${ok ? "Changed your mind? Turn them back on" : "Go to your account"}</a></p></body>`,
  { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(req: Request) {
  return page(await off(new URL(req.url).searchParams.get("t")));
}
export async function POST(req: Request) {
  const ok = await off(new URL(req.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "bad link", { status: ok ? 200 : 400 });
}
