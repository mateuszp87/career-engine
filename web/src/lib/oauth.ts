"use client";
import { supabase } from "./supabase";

// Connect Google or Microsoft. If you're already signed in, the account is linked to you, so connecting a
// school Outlook doesn't create a second GradRise account with an empty tracker.
export async function oauth(provider: "google" | "azure", scopes: string, redirectTo: string, queryParams?: Record<string, string>) {
  const sb = supabase();
  if (!sb) throw new Error("Accounts aren't switched on for this site yet.");
  const options = { scopes, redirectTo, ...(queryParams ? { queryParams } : {}) };
  const { data } = await sb.auth.getSession();
  const linked = data.session?.user.identities?.some((i) => i.provider === provider);
  if (data.session && !linked) {
    const { error } = await sb.auth.linkIdentity({ provider, options });
    if (!error) return;
    if (!/manual linking|already/i.test(error.message)) throw new Error(error.message);
  }
  const { error } = await sb.auth.signInWithOAuth({ provider, options });
  if (error) throw new Error(/provider is not enabled|Unsupported provider/i.test(error.message) ? `${provider === "google" ? "Google" : "Outlook"} sign-in isn't set up yet.` : error.message);
}

// Right after connecting (?google=1 / ?microsoft=1) the session carries this provider's tokens: keep the access
// token for this browser session, and save the long-lived refresh token so the connection keeps working.
// Later, a fresh access token comes from /api/oauth/token, so nobody has to reconnect every hour.
type Kind = "google" | "microsoft";
const cacheKey = (k: Kind) => `ce.tok.${k}`;
const remember = (k: Kind, t: string, secs = 3300) => { try { sessionStorage.setItem(cacheKey(k), JSON.stringify({ t, exp: Date.now() + secs * 1000 })); } catch { /* ignore */ } };

export async function providerToken(kind: Kind): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  const s = data.session;
  if (typeof window !== "undefined" && new URLSearchParams(location.search).get(kind) === "1" && s?.provider_token) {
    remember(kind, s.provider_token);
    if (s.provider_refresh_token) {
      await sb.from("oauth_links").upsert({ user_id: s.user.id, provider: kind, refresh_token: s.provider_refresh_token, updated_at: new Date().toISOString() });
    }
    return s.provider_token;
  }
  try {
    const c = JSON.parse(sessionStorage.getItem(cacheKey(kind)) || "null");
    if (c && c.exp > Date.now()) return c.t;
  } catch { /* ignore */ }
  if (!s) return null;
  const r = await fetch("/api/oauth/token", { method: "POST", headers: { Authorization: `Bearer ${s.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ provider: kind }) }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json()) as { access_token: string; expires_in: number };
  remember(kind, j.access_token, Math.max(60, j.expires_in - 300));
  return j.access_token;
}

export function forgetToken(kind: Kind) {
  try { sessionStorage.removeItem(cacheKey(kind)); } catch { /* ignore */ }
}

// Disconnect: drop the saved connection and the cached token
export async function disconnect(kind: Kind) {
  forgetToken(kind);
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  if (sb && data.session) await sb.from("oauth_links").delete().eq("user_id", data.session.user.id).eq("provider", kind);
}
