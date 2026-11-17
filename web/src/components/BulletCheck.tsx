"use client";
// Every bullet on the resume, checked on its own against What / How / Outcome, with a number for proof. Open one for a fill-in shape made from your own words and questions that find the missing parts.
import { useState } from "react";
import { PART_LABEL, type BulletCheck, type Part, type Strength } from "@/lib/bullets";

const COLOR: Record<Strength, string> = { strong: "var(--good)", good: "var(--warn)", weak: "var(--bad)" };
const WORD: Record<Strength, string> = { strong: "Strong", good: "Almost", weak: "Needs work" };
const PARTS: Part[] = ["action", "how", "result", "number"];

// Blanks in the shape stand out so it's clear what to fill in
const Shape = ({ s }: { s: string }) => <>{s.split(/(\[[^\]]+\])/).map((p, i) => p.startsWith("[") ? <span key={i} className="rounded bg-accent-soft px-1 text-accent">{p}</span> : <span key={i}>{p}</span>)}</>;

export default function BulletCheckList({ checks }: { checks: BulletCheck[] }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const work = checks.filter((c) => c.strength !== "strong").length;
  const shown = checks.map((c, i) => [c, i] as const).filter(([c]) => all || c.strength !== "strong");

  return (
    <section className="panel overflow-hidden" id="bullets">
      <div className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2>Bullet by bullet</h2>
          <div className="flex gap-4 text-[15px]">
            <button className={all ? "text-muted hover:text-ink" : "font-semibold text-ink"} onClick={() => setAll(false)}>Needs work ({work})</button>
            <button className={all ? "font-semibold text-ink" : "text-muted hover:text-ink"} onClick={() => setAll(true)}>All ({checks.length})</button>
          </div>
        </div>
        <p className="mt-1 max-w-2xl text-[15px] text-muted">Each bullet is checked for the three parts of a strong one: <b className="font-semibold text-ink">what</b> you did, <b className="font-semibold text-ink">how</b> you did it, and the <b className="font-semibold text-ink">outcome</b>, with a number to prove it where you can.</p>
      </div>
      {!shown.length && <p className="px-5 py-6 text-muted">Every bullet has what, how and outcome.</p>}
      <ul>
        {shown.map(([c, i], k) => {
          const head = c.role && c.role !== shown[k - 1]?.[0].role ? c.role : "";
          const isOpen = open === i;
          return (
            <li key={i} className="border-b border-line last:border-0">
              {head && <div className="bg-sunk/60 px-5 py-2 text-[14px] font-semibold text-muted">{head}</div>}
              <button className="flex w-full gap-4 px-5 py-3.5 text-left hover:bg-sunk/40" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                <div className="min-w-0 flex-1">
                  <div className="text-[16px] leading-relaxed">{c.text}</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[14px]">
                    {PARTS.map((p) => <span key={p} className={c.has[p] ? "font-semibold text-good" : "text-faint line-through decoration-1"}>{PART_LABEL[p]}</span>)}
                  </div>
                </div>
                <span className="shrink-0 pt-0.5 text-[14px] font-semibold" style={{ color: COLOR[c.strength] }}>{WORD[c.strength]}</span>
              </button>
              {isOpen && c.strength !== "strong" && (
                <div className="space-y-3 px-5 pb-5">
                  <p className="text-[15.5px]">{c.note}{c.tense ? ` ${c.tense}` : ""}</p>
                  <div>
                    <div className="mb-1 text-[14px] text-muted">Fill in this shape, in your own words</div>
                    <div className="rounded-xl bg-sunk px-4 py-3 text-[16px] leading-relaxed"><Shape s={c.shape} /></div>
                  </div>
                  {c.ask.length > 0 && (
                    <div>
                      <div className="mb-1 text-[14px] text-muted">Ask yourself</div>
                      <ul className="list-disc space-y-0.5 pl-5 text-[15.5px]">{c.ask.map((q) => <li key={q}>{q}</li>)}</ul>
                    </div>
                  )}
                  <p className="text-[14px] text-muted">No number to give? Use scale (how many people, accounts or hours), frequency (weekly, for 12 weeks) or a before and after.</p>
                </div>
              )}
              {isOpen && c.strength === "strong" && <p className="px-5 pb-4 text-[15px] text-muted">{c.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
