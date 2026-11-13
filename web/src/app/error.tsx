"use client";
// Any page that crashes lands here instead of a blank screen, and we get told about it.
import Link from "next/link";
import { useEffect } from "react";
import { report } from "@/lib/report";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { report(`Page crashed: ${error.message}`, error.stack ?? ""); }, [error]);
  return (
    <div className="panel mx-auto mt-10 max-w-lg space-y-3 p-8 text-center">
      <h1 className="!text-2xl">This page hit a snag</h1>
      <p className="text-muted">We&apos;ve been told about it. Your saved roles and tracker are fine.</p>
      <div className="flex justify-center gap-2"><button className="btn btn-primary" onClick={reset}>Try again</button><Link href="/feed" className="btn">Go to your feed</Link></div>
    </div>
  );
}
