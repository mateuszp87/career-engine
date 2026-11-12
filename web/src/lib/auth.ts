"use client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export function useUser() {
  const [state, setState] = useState<{ user: User | null; ready: boolean }>({ user: null, ready: false });
  useEffect(() => {
    const sb = supabase();
    if (!sb) {
      queueMicrotask(() => setState({ user: null, ready: true }));
      return;
    }
    sb.auth.getSession().then(({ data }) => setState({ user: data.session?.user ?? null, ready: true }));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setState({ user: s?.user ?? null, ready: true }));
    return () => data.subscription.unsubscribe();
  }, []);
  return { ...state, enabled: !!supabase() };
}
