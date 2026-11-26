"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import EmailUpdates from "@/components/EmailUpdates";
import InstallApp from "@/components/InstallApp";
import PageHeader from "@/components/PageHeader";
import { useUser } from "@/lib/auth";
import { chooseStay, signedInUntil, type Stay } from "@/lib/session";
import { supabase } from "@/lib/supabase";

type Provider = "google" | "azure" | "apple";
const PROVIDERS: { id: Provider; label: string; icon: React.ReactNode }[] = [
  { id: "google", label: "Continue with Google", icon: <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z" /><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" /></svg> },
  { id: "azure", label: "Continue with Microsoft or school email", icon: <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path fill="#F25022" d="M1 1h10.5v10.5H1z" /><path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" /><path fill="#00A4EF" d="M1 12.5h10.5V23H1z" /><path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" /></svg> },
  { id: "apple", label: "Continue with Apple", icon: <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9a4.8 4.8 0 0 0-3.8-2c-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.3-.9a5 5 0 0 0-4.2 2.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.6-1-2.6-4.1zM13.9 5c.7-.9 1.2-2 1-3.2-1 .1-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.2-.6 2.9-1.4z" /></svg> },
];

// Which sign-in options are switched on, straight from the auth server, so we never show a dead button
function useEnabledProviders() {
  const [on, setOn] = useState<Provider[] | null>(null);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => r.json())
      .then((s: { external?: Record<string, boolean> }) => setOn(PROVIDERS.map((p) => p.id).filter((id) => s.external?.[id])))
      .catch(() => setOn([]));
  }, []);
  return on;
}

export default function Account() {
  const { user, ready, enabled } = useUser();
  const providers = useEnabledProviders();
  const [email, setEmail] = useState("");
  const [stay, setStay] = useState<Stay>("month");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [sync, setSync] = useState("");

  useEffect(() => {
    const on = (e: Event) => setSync((e as CustomEvent<string>).detail);
    window.addEventListener("sync:status", on);
    return () => window.removeEventListener("sync:status", on);
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = supabase();
    if (!sb || !email) return;
    chooseStay(stay);
    setState("sending");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/account` } });
    if (error) {
      setState("error");
      setMsg(/rate|limit/i.test(error.message) ? "Too many sign-in emails in the last hour. Try again in a bit, or use Google or Microsoft above." : "We couldn't send the email just now. Use Google or Microsoft above, or try again in a few minutes.");
    } else setState("sent");
  };

  const social = async (p: Provider) => {
    const sb = supabase();
    if (!sb) return;
    chooseStay(stay);
    const { error } = await sb.auth.signInWithOAuth({ provider: p, options: { redirectTo: `${location.origin}/account`, ...(p === "azure" ? { scopes: "openid email profile" } : {}) } });
    if (error) { setState("error"); setMsg(error.message); }
  };

  if (!ready) return null;
  const until = signedInUntil();
  const shown = PROVIDERS.filter((p) => providers?.includes(p.id));
  return (
    <div>
      <PageHeader title={user ? "Your account" : "Sign in to GradRise"} sub={user ? "Sync, morning email, and the phone app." : "Keep your setup, tracker and calendar the same on your phone and laptop."} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
      <div className="space-y-5">
      {!enabled && <div className="panel p-5 text-sm text-muted">Accounts aren&apos;t switched on for this copy of the site yet. Everything you do is saved on this device.</div>}

      {enabled && user && (
        <div className="panel space-y-3 p-5">
          <p>Signed in as <b>{user.email}</b>{user.identities?.length ? <span className="text-muted"> with {user.identities.map((i) => ({ google: "Google", azure: "Microsoft", apple: "Apple", email: "email" })[i.provider] ?? i.provider).join(", ")}</span> : null}.</p>
          <p className="text-sm text-muted">Your setup, tracker, calendar, and contacts sync to every device you sign in on. {sync === "saved" && "All changes saved."}{sync === "error" && <span className="text-bad"> Last save didn&apos;t go through. It&apos;ll retry on your next change.</span>}</p>
          {until > 0 && <p className="text-sm text-muted">You&apos;ll stay signed in on this device until {new Date(until).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}.</p>}
          <div className="flex gap-2">
            <Link href="/feed" className="btn btn-primary">Go to your feed</Link>
            <button className="btn" onClick={() => supabase()?.auth.signOut({ scope: "local" })}>Sign out</button>
          </div>
        </div>
      )}
      {enabled && user && <EmailUpdates />}
      <InstallApp />

      {enabled && !user && (
        <div className="panel space-y-4 p-5">
          <p className="text-[15.5px] text-muted">Sign in to keep your setup and tracker the same on your phone and laptop. Anything you already saved on this device comes with you.</p>
          {shown.length > 0 && (
            <div className="space-y-2">
              {shown.map((p) => (
                <button key={p.id} className="btn flex w-full items-center justify-center gap-2.5 !py-2.5" onClick={() => social(p.id)}>{p.icon}{p.label}</button>
              ))}
            </div>
          )}
          {shown.length > 0 && <div className="flex items-center gap-3 text-xs text-faint"><span className="h-px flex-1 bg-line" />or get a link by email<span className="h-px flex-1 bg-line" /></div>}
          <form onSubmit={send} className="space-y-3">
            <label className="block space-y-1"><span className="label">Email</span>
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" /></label>
            <button className="btn btn-primary w-full !py-2.5" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email me a sign-in link"}</button>
          </form>
          <fieldset className="space-y-1.5 text-sm">
            <legend className="label mb-1">Stay signed in</legend>
            <label className="flex items-center gap-2"><input type="radio" name="stay" checked={stay === "month"} onChange={() => setStay("month")} /> For 30 days on this device</label>
            <label className="flex items-center gap-2"><input type="radio" name="stay" checked={stay === "day"} onChange={() => setStay("day")} /> Just today (shared or library computer)</label>
          </fieldset>
          {state === "sent" && <p className="text-sm text-good">Check your inbox for a link from GradRise. Open it on this device.</p>}
          {state === "error" && <p className="text-sm text-bad">{msg}</p>}
        </div>
      )}
      </div>
      {!user && (
        <aside className="match rounded-[20px] p-7">
          <h2 className="!text-[24px]">What an account adds</h2>
          <ul className="mt-5 space-y-4">
            {[["Same search everywhere", "Your matches, tracker and calendar on your phone and your laptop."],
              ["Calendar invites that keep you moving", "Short work blocks for applying and following up, sent as invites you can accept or decline."],
              ["A morning email worth opening", "New matches, what closes this week, and who to follow up with."],
              ["Applications tracked for you", "Forward a confirmation email and the role updates itself."]].map(([t, d]) => (
              <li key={t} className="flex gap-3"><span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-pop text-pop-ink"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
                <div><div className="text-[16.5px] font-bold">{t}</div><p className="text-[15px] opacity-80">{d}</p></div></li>
            ))}
          </ul>
          <p className="mt-6 border-t border-current/15 pt-4 text-[14.5px] opacity-75">Free. No password to remember. GradRise works without an account too: everything is saved on this device.</p>
        </aside>
      )}
      </div>
    </div>
  );
}
