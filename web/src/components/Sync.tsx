"use client";
// Keeps a signed-in student's setup, tracker, calendar, and contacts the same on every device.
// The browser copy is used instantly; the cloud copy is pulled on sign-in and on focus, and every change is pushed.
import { useEffect } from "react";
import { endSession, enforceSession, startSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { SYNC_KEYS, readRaw, writeFromCloud } from "@/lib/store";

const STAMP = "ce.synced"; // key -> last updated_at we have locally

function stamps(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(STAMP) || "{}"); } catch { return {}; }
}
function setStamp(key: string, at: string) {
  try { localStorage.setItem(STAMP, JSON.stringify({ ...stamps(), [key]: at })); } catch { /* ignore */ }
}
const isEmpty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

export default function Sync() {
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    let uid: string | null = null;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const push = async (key: string) => {
      if (!uid) return;
      const value = readRaw(key);
      if (value == null) return;
      const at = new Date().toISOString();
      const { error } = await sb.from("user_state").upsert({ user_id: uid, key, value, updated_at: at });
      if (!error) setStamp(key, at);
      window.dispatchEvent(new CustomEvent("sync:status", { detail: error ? "error" : "saved" }));
    };

    const pull = async () => {
      if (!uid) return;
      const { data, error } = await sb.from("user_state").select("key,value,updated_at").eq("user_id", uid);
      if (error) return window.dispatchEvent(new CustomEvent("sync:status", { detail: "error" }));
      const remote = new Map((data ?? []).map((r) => [r.key as string, r]));
      const mine = stamps();
      for (const key of SYNC_KEYS) {
        const r = remote.get(key);
        const local = readRaw(key);
        if (r && (!mine[key] || r.updated_at > mine[key] || isEmpty(local))) {
          writeFromCloud(key, r.value);
          setStamp(key, r.updated_at);
        } else if (!r && !isEmpty(local)) {
          await push(key); // first sign-in on this device: upload what's here
        }
      }
      window.dispatchEvent(new CustomEvent("sync:status", { detail: "saved" }));
    };

    const onChange = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (!uid || !(SYNC_KEYS as readonly string[]).includes(key)) return;
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(() => push(key), 700));
    };
    const onFocus = () => { enforceSession(); pull(); };

    sb.auth.getSession().then(({ data }) => {
      uid = data.session?.user.id ?? null;
      if (uid) pull();
    });
    enforceSession();
    const { data: sub } = sb.auth.onAuthStateChange((evt, session) => {
      if (evt === "SIGNED_IN" && session) startSession();
      if (evt === "SIGNED_OUT") endSession();
      const next = session?.user.id ?? null;
      if (next && next !== uid) { uid = next; pull(); }
      if (!next) uid = null;
    });
    window.addEventListener("store:changed", onChange);
    window.addEventListener("focus", onFocus);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("store:changed", onChange);
      window.removeEventListener("focus", onFocus);
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);
  return null;
}
