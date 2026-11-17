"use client";
// "Notify me about new roles at big firms." Turns on phone/browser notifications for this device.
// A notification goes out at most once a day (after the afternoon fetch), only when there are new student roles that fit your levels
// at large companies or companies you follow (web/scripts/push.ts). Needs an account so it knows what fits you.
// iPhone only allows this from the installed app (Add to Home Screen), so there it explains that first.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useInstall } from "./InstallApp";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
type State = "loading" | "unsupported" | "needs-install" | "needs-signin" | "off" | "on" | "blocked" | "error";

const b64 = (s: string) => {
  const p = (s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};

async function currentSub() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export default function PushOptIn() {
  const { user, ready } = useUser();
  const { installed, ios } = useInstall();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    const set = (s: State) => { if (live) setState(s); };
    if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      set(ios && !installed ? "needs-install" : "unsupported");
    } else if (!user) set("needs-signin");
    else if (Notification.permission === "denied") set("blocked");
    else currentSub().then((s) => set(s ? "on" : "off")).catch(() => set("off"));
    return () => { live = false; };
  }, [ready, user, ios, installed]);

  const turnOn = async () => {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("blocked"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(KEY) }));
      const j = sub.toJSON();
      const { error } = await supabase()!.from("push_subs").upsert({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth });
      setState(error ? "error" : "on");
    } catch { setState("error"); } finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      const sub = await currentSub();
      if (sub) { await supabase()?.from("push_subs").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
      setState("off");
    } finally { setBusy(false); }
  };

  if (state === "loading" || state === "unsupported") return null;
  return (
    <section className="panel flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
      <div className="min-w-0 flex-1 basis-64">
        <h3>{state === "on" ? "Notifications are on" : "Get a notification when big firms post"}</h3>
        <p className="mt-1 text-[15px] text-muted">
          {state === "on" && "We'll ping this device when new student roles that fit you go up at well-known firms or ones you follow. Once a day at most, late afternoon."}
          {state === "off" && "New student roles at well-known firms and ones you follow. Once a day at most, late afternoon."}
          {state === "needs-signin" && "Sign in so we know which roles fit you."}
          {state === "needs-install" && "On iPhone, notifications only work from the installed app: tap Share, then Add to Home Screen, and open GradRise from there."}
          {state === "blocked" && "Notifications are blocked for GradRise in this browser. Turn them on in your browser or phone settings, then come back."}
          {state === "error" && "That didn't work. Try again in a minute."}
        </p>
      </div>
      {state === "off" && <button className="btn btn-primary" disabled={busy} onClick={turnOn}>Turn on</button>}
      {state === "error" && <button className="btn" disabled={busy} onClick={turnOn}>Try again</button>}
      {state === "on" && <button className="btn" disabled={busy} onClick={turnOff}>Turn off</button>}
      {state === "needs-signin" && <Link href="/account" className="btn btn-primary">Sign in</Link>}
      {state === "needs-install" && <Link href="/app" className="btn">How to install</Link>}
    </section>
  );
}
