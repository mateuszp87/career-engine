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

// The provider token arrives once, right after the redirect back (?google=1 or ?microsoft=1). Keep it for this
// browser session under that provider's name; it lasts about an hour.
export async function providerToken(kind: "google" | "microsoft"): Promise<string | null> {
  const key = `ce.tok.${kind}`;
  if (typeof window !== "undefined" && new URLSearchParams(location.search).get(kind) === "1") {
    const { data } = (await supabase()?.auth.getSession()) ?? { data: { session: null } };
    const t = data.session?.provider_token;
    if (t) {
      try { sessionStorage.setItem(key, JSON.stringify({ t, exp: Date.now() + 55 * 60000 })); } catch { /* ignore */ }
      return t;
    }
  }
  try {
    const s = JSON.parse(sessionStorage.getItem(key) || "null");
    if (s && s.exp > Date.now()) return s.t;
  } catch { /* ignore */ }
  return null;
}
export function forgetToken(kind: "google" | "microsoft") {
  try { sessionStorage.removeItem(`ce.tok.${kind}`); } catch { /* ignore */ }
}
