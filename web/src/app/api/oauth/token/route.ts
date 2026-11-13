// Swap a student's saved Google or Microsoft connection for a fresh access token (they last about an hour),
// so a connection made once keeps working. Runs as the signed-in student: their own token, nobody else's.
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const MS_SCOPES = "openid email offline_access User.Read Mail.Read Calendars.ReadWrite";

const PROVIDERS = {
  google: { url: "https://oauth2.googleapis.com/token", id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, extra: {} as Record<string, string> },
  microsoft: { url: "https://login.microsoftonline.com/common/oauth2/v2.0/token", id: process.env.MICROSOFT_CLIENT_ID, secret: process.env.MICROSOFT_CLIENT_SECRET, extra: { scope: MS_SCOPES } as Record<string, string> },
};

export async function POST(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const { provider } = (await req.json().catch(() => ({}))) as { provider?: keyof typeof PROVIDERS };
  const p = provider && PROVIDERS[provider];
  if (!jwt || !p) return Response.json({ error: "bad request" }, { status: 400 });
  if (!p.id || !p.secret) return Response.json({ error: "not set up" }, { status: 501 });
  const as = { apikey: PUB, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };

  const t = await fetch(`${SB}/rest/v1/rpc/my_refresh_token`, { method: "POST", headers: as, body: JSON.stringify({ p: provider }), cache: "no-store" });
  const refresh = t.ok ? ((await t.json()) as string | null) : null;
  if (!refresh) return Response.json({ error: "not connected" }, { status: 404 });

  const r = await fetch(p.url, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: p.id, client_secret: p.secret, refresh_token: refresh, grant_type: "refresh_token", ...p.extra }),
    cache: "no-store",
  });
  const out = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string };
  if (!r.ok || !out.access_token) {
    // Revoked or expired: forget it so the app asks the student to connect again
    if (out.error === "invalid_grant") await fetch(`${SB}/rest/v1/oauth_links?provider=eq.${provider}`, { method: "DELETE", headers: as });
    return Response.json({ error: out.error ?? "refresh failed" }, { status: 401 });
  }
  // Microsoft hands back a new refresh token each time; keep the newest
  if (out.refresh_token && out.refresh_token !== refresh) {
    await fetch(`${SB}/rest/v1/oauth_links?provider=eq.${provider}`, {
      method: "PATCH", headers: { ...as, Prefer: "return=minimal" }, body: JSON.stringify({ refresh_token: out.refresh_token, updated_at: new Date().toISOString() }),
    });
  }
  return Response.json({ access_token: out.access_token, expires_in: out.expires_in ?? 3600 }, { headers: { "Cache-Control": "no-store" } });
}
