"use client";
import { useEffect } from "react";
import { report } from "@/lib/report";

export default function ErrorReporter() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => report(e.message, e.error?.stack ?? "");
    const onRej = (e: PromiseRejectionEvent) => report(String(e.reason?.message ?? e.reason), e.reason?.stack ?? "");
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}
