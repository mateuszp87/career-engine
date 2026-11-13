"use client";
// Where the Chrome extension (or any "save this job" link) lands: adds the role to your tracker and calendar.
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calForSaved, today, useApps, useCal, type Application } from "@/lib/store";

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

function Save() {
  const q = useSearchParams();
  const [apps, setApps, ready] = useApps();
  const [cal, setCal] = useCal();
  const [state, setState] = useState<"working" | "saved" | "already" | "bad">("working");
  const title = (q.get("title") ?? "").trim().slice(0, 160);
  const company = (q.get("company") ?? "").trim().slice(0, 80);
  const url = q.get("url") ?? "";
  const closes = /^\d{4}-\d{2}-\d{2}$/.test(q.get("closes") ?? "") ? q.get("closes")! : "";

  useEffect(() => {
    if (!ready || state !== "working") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time save on landing
    if (!title || !/^https?:\/\//.test(url)) { setState("bad"); return; }
    const jobId = `ext-${hash(url)}`;
    if (apps.some((a) => a.jobId === jobId || a.url === url)) { setState("already"); return; }
    const a: Application = { jobId, company: company || "Unknown company", title, url, closes, stage: "Saved", savedOn: today() };
    setApps((cur) => (cur.some((x) => x.jobId === jobId) ? cur : [...cur, a]));
    setCal((cur) => [...cur, ...calForSaved(a).filter((i) => !cur.some((c) => c.id === i.id))]);
    setState("saved");
  }, [ready, state, apps, cal, setApps, setCal, title, company, url, closes]);

  return (
    <div className="panel mx-auto mt-10 max-w-md space-y-3 p-6">
      {state === "working" && <p className="text-muted">Saving…</p>}
      {state === "bad" && <><h1 className="!text-xl">That link was missing the job</h1><p className="text-muted">Try the extension again on the job&apos;s own page.</p></>}
      {(state === "saved" || state === "already") && (
        <>
          <h1 className="!text-xl">{state === "saved" ? "Saved to your tracker" : "Already in your tracker"}</h1>
          <p><b>{title}</b>{company && <span className="text-muted">, {company}</span>}</p>
          <p className="text-sm text-muted">{closes ? `Deadline ${closes} is on your calendar, with an apply day 5 days before.` : "No deadline on the page, so your apply day is set for 3 days from now."}</p>
          <div className="flex gap-2"><Link href="/tracker" className="btn btn-primary">Open tracker</Link><button className="btn" onClick={() => window.close()}>Close tab</button></div>
        </>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={null}><Save /></Suspense>;
}
