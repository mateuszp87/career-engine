"use client";
// Three quick questions. Saved with the rest of the pilot activity and listed in the Monday report.
import Link from "next/link";
import { useState } from "react";
import { track } from "@/lib/track";

const AGAIN = ["Yes", "Maybe", "No"] as const;
const MAX = 380; // both answers together stay under the 1,000-character limit on saved activity

export default function FeedbackForm() {
  const [again, setAgain] = useState<string>("");
  const [issue, setIssue] = useState("");
  const [liked, setLiked] = useState("");
  const [sent, setSent] = useState(false);

  if (sent) return (
    <div className="card mt-6 p-5">
      <p className="display text-[20px] font-bold">Got it, thank you.</p>
      <p className="mt-1 text-muted">If you said something&apos;s broken, I&apos;ll look at it this week.</p>
      <Link href="/" className="btn btn-primary mt-4">Back to GradRise</Link>
    </div>
  );

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!again && !issue.trim() && !liked.trim()) return;
    track("feedback", undefined, { again, issue: issue.trim().slice(0, MAX), liked: liked.trim().slice(0, MAX) });
    setSent(true);
  };
  const box = "mt-2 w-full rounded-xl border border-line bg-card p-3 text-[16px] outline-none focus:border-accent";
  return (
    <form onSubmit={send} className="mt-6 space-y-6">
      <fieldset>
        <legend className="font-semibold">Would you use GradRise again?</legend>
        <div className="mt-2 flex gap-2">
          {AGAIN.map((a) => (
            <button key={a} type="button" aria-pressed={again === a} onClick={() => setAgain(a)}
              className={`btn flex-1 ${again === a ? "!border-accent !bg-accent !text-white" : ""}`}>{a}</button>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="font-semibold">What was confusing, broken or missing?</span>
        <textarea rows={4} maxLength={MAX} value={issue} onChange={(e) => setIssue(e.target.value)} className={box} placeholder="A role that was closed, a search that missed, something you couldn't find..." />
      </label>
      <label className="block">
        <span className="font-semibold">What did you actually like? <span className="font-normal text-muted">(optional)</span></span>
        <textarea rows={3} maxLength={MAX} value={liked} onChange={(e) => setLiked(e.target.value)} className={box} />
      </label>
      <button className="btn btn-primary w-full" disabled={!again && !issue.trim() && !liked.trim()}>Send feedback</button>
      <p className="text-[13.5px] text-muted">Don&apos;t include anything private. Signed in, this is tied to your account; otherwise it&apos;s anonymous. You can also email <a className="link" href="mailto:hello@gradrise.app">hello@gradrise.app</a>.</p>
    </form>
  );
}
