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

// Lists that can be merged item by item, by their id field
const IDS: Record<string, string> = { "ce.apps": "jobId", "ce.cal": "id", "ce.contacts": "id", "ce.inbox": "id", "ce.searches": "id" };
// Cloud list plus anything only this device has; this device's version wins for the same item
function merge(key: string, remote: unknown, local: unknown) {
  const id = IDS[key];
  if (!id || !Array.isArray(remote) || !Array.isArray(local)) return local;
  const mine = new Map(local.map((x) => [x?.[id], x]));
  return [...remote.map((x) => mine.get(x?.[id]) ?? x), ...local.filter((x) => !remote.some((r) => r?.[id] === x?.[id]))];
}

export default function Sync() {
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    let uid: string | null = null;
    let pulled = false; // nothing is pushed until the cloud copy has been read once, so a fresh page can't overwrite it
    const early = new Set<string>();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const push = async (key: string) => {
      if (!uid) return;
      if (!pulled) { early.add(key); return; }
      const value = readRaw(key);
      const at = new Date().toISOString();
      // Cleared on this device (like removing your resume): remove the account copy too, so it doesn't come back
      const { error } = value == null
        ? await sb.from("user_state").delete().eq("user_id", uid).eq("key", key)
        : await sb.from("user_state").upsert({ user_id: uid, key, value, updated_at: at });
      if (!error) setStamp(key, at);
      window.dispatchEvent(new CustomEvent("sync:status", { detail: error ? "error" : "saved" }));
    };

    const pull = async () => {
      if (!uid) return;
      const { data, error } = await sb.from("user_state").select("key,value,updated_at").eq("user_id", uid);
      if (error) return window.dispatchEvent(new CustomEvent("sync:status", { detail: "error" }));
      const remote = new Map((data ?? []).map((r) => [r.key as string, r]));
      const mine = stamps();
      const firstPull = !pulled;
      pulled = true;
      for (const key of SYNC_KEYS) {
        const r = remote.get(key);
        const local = readRaw(key);
        const changedHere = early.has(key) || (firstPull && !mine[key] && !isEmpty(local));
        if (r && changedHere && IDS[key] && !isEmpty(r.value)) {
          // Changed on this device before the cloud copy arrived: keep both
          writeFromCloud(key, merge(key, r.value, local));
          await push(key);
        } else if (r && (!mine[key] || r.updated_at > mine[key] || isEmpty(local))) {
          writeFromCloud(key, r.value);
          setStamp(key, r.updated_at);
        } else if ((!r && !isEmpty(local)) || early.has(key)) {
          await push(key); // first sign-in on this device, or a change made before the first read
        }
      }
      early.clear();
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
