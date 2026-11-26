"use client";
// "Something off with this role?" One tap sends what's wrong to our own table, so the pilot shows
// which results to fix first. No free text, so nothing personal ends up in it.
import { useState } from "react";
import { track } from "@/lib/track";

const REASONS: [string, string][] = [
  ["closed", "It's closed or filled"],
  ["level", "Not for students at my level"],
  ["field", "Wrong career path"],
  ["place", "Wrong location"],
  ["duplicate", "Shows up twice"],
  ["company", "Company name is wrong"],
];

export default function ReportRole({ jobId }: { jobId: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState("");
  if (sent) return <p className="text-sm text-muted">Thanks, flagged as &ldquo;{REASONS.find((r) => r[0] === sent)?.[1].toLowerCase()}&rdquo;. It helps us fix results.</p>;
  if (!open) return <button className="link tap text-sm" onClick={() => setOpen(true)}>Something off with this role?</button>;
  return (
    <div>
      <p className="text-sm font-semibold">What&apos;s wrong?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {REASONS.map(([k, label]) => (
          <button key={k} className="chip" onClick={() => { track("report", jobId, { reason: k }); setSent(k); }}>{label}</button>
        ))}
      </div>
    </div>
  );
}
