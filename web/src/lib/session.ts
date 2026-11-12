"use client";
// How long you stay signed in on this device. You pick it when you sign in: 30 days on your own laptop,
// or just today on a shared or library computer. After that we sign you out here; your data stays synced.
import { supabase } from "./supabase";

export const STAY = { day: 86400000, month: 30 * 86400000 } as const;
export type Stay = keyof typeof STAY;
const CHOICE = "ce.stay"; // what you picked on the sign-in page, read once you land back signed in
const UNTIL = "ce.signedInUntil";

export function chooseStay(s: Stay) {
  try { localStorage.setItem(CHOICE, s); } catch { /* ignore */ }
}

// Call when a session starts: stamp its end once, from the choice made before the redirect
export function startSession() {
  try {
    if (localStorage.getItem(UNTIL)) return;
    const s = (localStorage.getItem(CHOICE) as Stay) || "month";
    localStorage.setItem(UNTIL, String(Date.now() + STAY[s]));
  } catch { /* ignore */ }
}

export function endSession() {
  try { localStorage.removeItem(UNTIL); } catch { /* ignore */ }
}

// Sign out on this device if the time is up. Returns true if it did.
export async function enforceSession(): Promise<boolean> {
  let until = 0;
  try { until = Number(localStorage.getItem(UNTIL) || 0); } catch { /* ignore */ }
  if (!until || Date.now() < until) return false;
  endSession();
  await supabase()?.auth.signOut({ scope: "local" });
  return true;
}

export function signedInUntil(): number {
  try { return Number(localStorage.getItem(UNTIL) || 0); } catch { return 0; }
}
