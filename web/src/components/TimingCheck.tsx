"use client";
// "Did this open when we said?" One tap on opening dates that just passed. Every answer tells us how accurate the
// calendar really is, and which fields or companies to fix. Asked once per item, at most 2 at a time.
import { useState } from "react";
import { track } from "@/lib/track";
import { sureOf, SURE } from "@/lib/calitems";
import { addDays, today, useTimingChecks, type CalItem } from "@/lib/store";

const OPENING = (i: CalItem) => /^(pb|co|open):/.test(i.id) && !i.id.endsWith(":ready") && !i.id.endsWith(":prep") && (i.kind === "season" || i.kind === "deadline");
const ANSWERS = [["right", "About right"], ["early", "It opened earlier"], ["late", "It opened later"], ["unsure", "Not sure"]] as const;

export default function TimingCheck({ items }: { items: CalItem[] }) {
  const [asked, setAsked] = useTimingChecks();
  const [thanks, setThanks] = useState(false);
  const t = today();
  const due = items.filter((i) => OPENING(i) && i.date < t && i.date >= addDays(t, -45) && !asked[i.id]).slice(0, 2);
  if (!due.length && !thanks) return null;
  const answer = (i: CalItem, a: string) => {
    track("timing_check", i.id, { answer: a, what: i.title.slice(0, 90), sure: sureOf(i) ?? "", date: i.date });
    setAsked({ ...asked, [i.id]: a });
    setThanks(true);
  };
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="!text-[17px]">Did these happen when we said?</h2>
      <p className="mt-0.5 text-[14px] text-muted">One tap each. Your answers fix the dates for every student in your field.</p>
      {due.length ? (
        <ul className="mt-3 space-y-3">
          {due.map((i) => (
            <li key={i.id}>
              <div className="text-[14.5px] font-semibold">{i.title}</div>
              <div className="text-[13px] text-muted">We said {new Date(`${i.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}{sureOf(i) ? `, as a ${SURE[sureOf(i)!].label.toLowerCase()}` : ""}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ANSWERS.map(([k, label]) => <button key={k} className="chip !px-3 !py-1 !text-[13.5px]" onClick={() => answer(i, k)}>{label}</button>)}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[14px]">Thanks. That goes straight into next season&apos;s dates.</p>}
    </section>
  );
}
