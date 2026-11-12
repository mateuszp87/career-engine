"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function Account() {
  const { user, ready, enabled } = useUser();
  const [email, setEmail] = useState("");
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
    setState("sending");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/account` } });
    if (error) {
      setState("error");
      setMsg(/rate|limit/i.test(error.message) ? "Too many sign-in emails in the last hour. Try again in a bit." : error.message);
    } else setState("sent");
  };

  if (!ready) return null;
  return (
    <div className="mx-auto max-w-md space-y-5 pt-4">
      <h1>{user ? "Your account" : "Sign in"}</h1>
      {!enabled && <div className="panel p-5 text-sm text-muted">Accounts aren&apos;t switched on for this copy of the site yet. Everything you do is saved on this device.</div>}

      {enabled && user && (
        <div className="panel space-y-3 p-5">
          <p>Signed in as <b>{user.email}</b>.</p>
          <p className="text-sm text-muted">Your setup, tracker, calendar, and contacts sync to every device you sign in on. {sync === "saved" && "All changes saved."}{sync === "error" && <span className="text-bad"> Last save didn&apos;t go through. It&apos;ll retry on your next change.</span>}</p>
          <div className="flex gap-2">
            <Link href="/feed" className="btn btn-primary">Go to your feed</Link>
            <button className="btn" onClick={() => supabase()?.auth.signOut()}>Sign out</button>
          </div>
        </div>
      )}

      {enabled && !user && (
        <form onSubmit={send} className="panel space-y-3 p-5">
          <p className="text-[14.5px] text-muted">We&apos;ll email you a sign-in link. No password. Signing in keeps your setup and tracker the same on your phone and laptop.</p>
          <label className="block space-y-1"><span className="label">Email</span>
            <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" /></label>
          <button className="btn btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email me a sign-in link"}</button>
          {state === "sent" && <p className="text-sm text-good">Check your inbox for a link from Supabase. Open it on this device.</p>}
          {state === "error" && <p className="text-sm text-bad">{msg}</p>}
          <p className="text-xs text-faint">Anything you already saved on this device comes with you when you sign in.</p>
        </form>
      )}
    </div>
  );
}
