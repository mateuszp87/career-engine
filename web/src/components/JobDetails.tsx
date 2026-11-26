"use client";
// The posting, organized: the role in a sentence or two, what you'd do, what they want (with what your resume
// already shows), pay and perks, and the company. Every line is the posting's own words.
import { useMemo, useState } from "react";
import { parsePosting, type Kind, type Section } from "@/lib/posting";
import { checkReq, dutyOf, highlight, TYPE_LABEL, type Req, type ReqStatus } from "@/lib/reqs";
import type { Company, Job, Profile } from "@/lib/types";

const fmtK = (n: number, per: string) => (per === "hour" ? `$${n % 1 ? n.toFixed(2) : n}/hr` : `$${Math.round(n / 1000)}k`);

function Card({ id, title, right, children }: { id: string; icon?: string; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-24 p-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="flex-1">{title}</h2>
        {right}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const STATUS_COLOR: Record<ReqStatus, string> = { met: "var(--good)", partial: "var(--warn)", missing: "var(--bad)", blocker: "var(--bad)", check: "var(--muted)" };
const SHORT: Record<ReqStatus, string> = { met: "Have it", partial: "Partly", missing: "Missing", blocker: "Rules you out", check: "Check" };

// Skills and tools in a line are bolded, so the asks are easy to spot
function Marked({ text }: { text: string }) {
  return <>{highlight(text).map((p, i) => p.skill ? <b key={i} className="font-semibold">{p.t}</b> : <span key={i}>{p.t}</span>)}</>;
}

function ReqRow({ r, checked }: { r: Req; checked: boolean }) {
  return (
    <li className="flex gap-4 border-b border-line py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="text-[16px] leading-relaxed"><Marked text={r.text} /></div>
        <div className="mt-0.5 text-[14px] text-muted">{TYPE_LABEL[r.type]}{checked && r.why ? `. ${r.why}` : ""}</div>
      </div>
      {checked && <span className="shrink-0 pt-0.5 text-[14px] font-semibold" style={{ color: STATUS_COLOR[r.status] }}>{SHORT[r.status]}</span>}
    </li>
  );
}

function Bullets({ items, mark }: { items: string[]; mark?: (b: string) => string | null }) {
  return (
    <ul className="grid grid-cols-1 gap-x-8 gap-y-3 lg:grid-cols-2">
      {items.map((b, i) => {
        const hit = mark?.(b);
        return (
          <li key={i} className="flex gap-3 text-[16px] leading-relaxed">
            <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
            <span>{b}{hit && <span className="ml-2 text-[14px] text-good">On your resume</span>}</span>
          </li>
        );
      })}
    </ul>
  );
}

const Paras = ({ s, clamp }: { s: Section; clamp?: boolean }) => {
  const [open, setOpen] = useState(!clamp);
  const text = s.paras;
  if (!text.length) return null;
  return (
    <div>
      <div className={`max-w-[72ch] space-y-3 text-[16px] leading-[1.7] ${open ? "" : "line-clamp-4"}`}>{text.map((p, i) => <p key={i}>{p}</p>)}</div>
      {clamp && text.join(" ").length > 360 && <button className="link tap mt-2 text-[15px]" onClick={() => setOpen(!open)}>{open ? "Show less" : "Show more"}</button>}
    </div>
  );
};

export default function JobDetails({ job, company, description, profile, fit }: { job: Job; company: Company | null; description: string; profile: Profile | null; fit?: React.ReactNode }) {
  const p = useMemo(() => parsePosting(description, job.company), [description, job.company]);
  const mine = useMemo(() => new Map((profile?.resume?.skills ?? []).map((s) => [s.name, s.line])), [profile]);
  const of = (k: Kind) => p.sections.filter((s) => s.kind === k);
  const flat = (k: Kind) => of(k).flatMap((s) => [...s.bullets, ...(s.bullets.length ? [] : s.paras)]);
  const doItems = flat("do"), needItems = flat("need"), niceItems = flat("nice");
  const about = of("about"), legal = of("legal");
  const extra = p.sections.filter((s) => ["role", "where", "how", "other"].includes(s.kind)
    && !(s.kind === "role" && p.brief && s.paras.join(" ").includes(p.brief.slice(0, 60)))
    && [...s.paras, ...s.bullets].join(" ").length > 40);
  const perkText = of("perks").flatMap((s) => [...s.bullets, ...s.paras]);
  const payLines = of("pay").flatMap((s) => [...s.paras, ...s.bullets]);

  const needReqs = needItems.map((t) => checkReq(t, profile));
  const niceReqs = niceItems.map((t) => checkReq(t, profile));
  const reqs = [...needReqs, ...niceReqs];
  const checked = !!profile?.resume;
  const tally = { met: 0, partial: 0, missing: 0, blocker: 0, check: 0 } as Record<ReqStatus, number>;
  for (const r of reqs) tally[r.status]++;
  const duties = (() => {
    const tags = doItems.map(dutyOf);
    const count = new Map<string, number>();
    for (const t of tags) if (t) count.set(t, (count.get(t) ?? 0) + 1);
    const mix = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { tags, mix, tagged: mix.reduce((n, [, c]) => n + c, 0) };
  })();

  // Pay on a simple scale, with the company's typical entry salary if we have it
  const lo = Number(job.facts?.pay_min?.[0] ?? 0), hi = Number(job.facts?.pay_max?.[0] ?? 0), per = job.facts?.pay_period?.[0] ?? "year";
  const median = per === "year" ? Number(company?.entrySalary ?? 0) : 0;
  const top = Math.max(hi, median) * 1.15, bottom = Math.min(lo || hi, median || lo || hi) * 0.8;
  const pos = (v: number) => `${((v - bottom) / Math.max(1, top - bottom)) * 100}%`;

  const nav: [string, string, number | string][] = [
    ["overview", "Overview", ""],
    ...(doItems.length ? [["do", "What you'd do", doItems.length] as [string, string, number]] : []),
    ...(needItems.length || niceItems.length ? [["need", "What they want", needItems.length + niceItems.length] as [string, string, number | string]] : []),
    ["fit", "Your resume vs this role", ""],
    ...(lo || perkText.length || payLines.length ? [["pay", "Pay and perks", ""] as [string, string, string]] : []),
    ...(about.length ? [["company", `About ${job.company}`, ""] as [string, string, string]] : []),
    ["full", "Full posting", ""],
  ];

  if (!description) return (
    <div className="space-y-6">
      <section className="panel p-6">
        <h2>The posting</h2>
        <p className="mt-2 text-muted">We don&apos;t have the full text for this one. <a className="link" href={job.url} target="_blank" rel="noopener noreferrer">Read it on {job.company}&apos;s site</a>.</p>
      </section>
      {fit && <Card id="fit" icon="doc" title="Your resume vs this role">{fit}</Card>}
    </div>
  );

  return (
    <div className="space-y-6">
      <nav aria-label="Posting sections" className="sticky top-[60px] z-10 -mx-1 flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-card/95 p-1.5 backdrop-blur lg:top-3">
        {nav.map(([id, label, n]) => (
          <a key={id} href={`#${id}`} className="shrink-0 rounded-xl px-3.5 py-2 text-[15px] font-semibold text-muted hover:bg-sunk hover:text-ink">
            {label}{n !== "" && <span className="tabular ml-1.5 text-[13.5px] font-normal opacity-70">{n}</span>}
          </a>
        ))}
      </nav>

      <Card id="overview" icon="star" title="The role in brief">
        {p.brief && <p className="max-w-[68ch] text-[18px] leading-[1.6]">{p.brief}</p>}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([[doItems.length, "things you'd do", "#do"], [needItems.length, "requirements", "#need"], [niceItems.length, "nice to haves", "#need"], [p.perks.length, "perks listed", "#pay"]] as [number, string, string][]).filter(([n]) => n > 0).map(([n, l, href]) => (
            <a key={l} href={href} className="sunk rounded-xl p-3.5 hover:bg-line/60"><span className="display tabular block text-[26px] font-extrabold leading-none">{n}</span><span className="mt-1.5 block text-[14px] text-muted">{l}</span></a>
          ))}
        </div>
        {p.tools.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 text-[14.5px] text-muted">Skills and tools it mentions{mine.size ? ". Green ones are on your resume" : ""}</div>
            <div className="flex flex-wrap gap-2">
              {p.tools.map((t) => {
                const on = mine.has(t);
                return <span key={t} className={`chip !px-3 !py-1 !text-[14.5px] ${on ? "!border-good/40 font-semibold !text-good" : ""}`}>{t}</span>;
              })}
            </div>
          </div>
        )}
      </Card>

      {doItems.length > 0 && (
        <Card id="do" icon="briefcase" title="What you'd do">
          {duties.mix.length > 0 && <p className="mb-4 text-[15.5px] text-muted">Mostly {duties.mix.slice(0, 2).map(([d]) => d.toLowerCase()).join(" and ")}.</p>}
          <ul className="grid grid-cols-1 gap-x-8 gap-y-3 lg:grid-cols-2">
            {doItems.map((b, i) => (
              <li key={i} className="flex gap-3 text-[16px] leading-relaxed">
                <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
                <span><Marked text={b} /></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(needItems.length > 0 || niceItems.length > 0) && (
        <Card id="need" icon="check" title="What they want">
          {checked && (
            <p className="mb-2 text-[16px]">
              You have <b>{tally.met}</b> of {reqs.length}{tally.partial ? <>, partly {tally.partial}</> : null}{tally.missing ? <>, missing {tally.missing}</> : null}.
              {tally.blocker > 0 && <span className="font-semibold text-bad"> {tally.blocker} rules you out.</span>}
            </p>
          )}
          {needReqs.length > 0 && (
            <div>
              <h3 className="mt-4">Required</h3>
              <ul className="mt-1">{needReqs.map((r, i) => <ReqRow key={i} r={r} checked={checked} />)}</ul>
            </div>
          )}
          {niceReqs.length > 0 && (
            <div className={needReqs.length ? "mt-6" : ""}>
              <h3>Nice to have</h3>
              <ul className="mt-1">{niceReqs.map((r, i) => <ReqRow key={i} r={r} checked={checked} />)}</ul>
            </div>
          )}
          <p className="mt-5 text-[14.5px] text-muted">Postings list more than they require. If you have most of the required list, apply.</p>
        </Card>
      )}

      {fit && (
        <Card id="fit" icon="doc" title="Your resume vs this role" right={<a href="/resume" className="link text-[15px]">Resume grader</a>}>
          {fit}
        </Card>
      )}

      {(lo > 0 || perkText.length > 0 || payLines.length > 0 || p.perks.length > 0) && (
        <Card id="pay" icon="cash" title="Pay and perks">
          {lo > 0 && hi > 0 && (
            <div className="mb-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="display text-[26px] font-extrabold tracking-tight">{lo === hi ? fmtK(lo, per) : `${fmtK(lo, per)} to ${fmtK(hi, per)}`}</span>
                <span className="text-[14.5px] text-muted">{per === "hour" ? "per hour" : "base salary per year"}, from the posting</span>
              </div>
              {median > 0 && <div className="relative mt-4 h-3 rounded-full bg-sunk">
                <div className="absolute inset-y-0 rounded-full bg-accent" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)} + 6px)` }} />
                <div className="absolute -top-1.5 h-6 w-0.5 bg-ink" style={{ left: pos(median) }} title="Typical entry salary here">
                  <span className="absolute left-1/2 top-7 -translate-x-1/2 whitespace-nowrap text-[13px] text-muted">{job.company} typical entry: {fmtK(median, "year")}</span>
                </div>
              </div>}
              {median > 0 && <div className="h-6" />}
            </div>
          )}
          {p.perks.length > 0 && (
            <div className="flex flex-wrap gap-2">{p.perks.map((x) => <span key={x} className="chip !px-3 !py-1.5 !text-[15px]">{x}</span>)}</div>
          )}
          {(perkText.length > 0 || payLines.length > 0) && (
            <details className="mt-4">
              <summary className="cursor-pointer text-[15px] font-semibold text-accent">What the posting says about pay and benefits</summary>
              <ul className="mt-3 space-y-2 text-[15.5px] leading-relaxed text-muted">{[...payLines, ...perkText].map((l, i) => <li key={i}>{l}</li>)}</ul>
            </details>
          )}
        </Card>
      )}

      {about.length > 0 && (
        <Card id="company" icon="building" title={`About ${job.company}`}>
          <div className="space-y-4">{about.map((s, i) => <Paras key={i} s={s} clamp />)}</div>
          {about.some((s) => s.bullets.length) && <div className="mt-4"><Bullets items={about.flatMap((s) => s.bullets)} /></div>}
        </Card>
      )}

      {extra.length > 0 && (
        <section className="panel p-6">
          <h2>More from the posting</h2>
          <div className="mt-4 space-y-6">
            {extra.map((s, i) => (
              <div key={i}>
                {s.title && <h3 className="mb-2">{s.title}</h3>}
                <Paras s={s} clamp />
                {s.bullets.length > 0 && <div className="mt-3"><Bullets items={s.bullets} /></div>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section id="full" className="panel scroll-mt-24 p-6">
        {legal.length > 0 && (
          <details className="mb-4">
            <summary className="cursor-pointer text-[15.5px] font-semibold">Fine print <span className="font-normal text-muted">(equal opportunity, privacy, legal)</span></summary>
            <div className="mt-3 space-y-2 text-[14.5px] leading-relaxed text-muted">{legal.flatMap((s) => [...s.paras, ...s.bullets]).map((l, i) => <p key={i}>{l}</p>)}</div>
          </details>
        )}
        <details>
          <summary className="cursor-pointer text-[15.5px] font-semibold">The full posting, word for word</summary>
          <div className="mt-4 max-w-[72ch] whitespace-pre-line text-[15.5px] leading-[1.7] text-muted">{description}</div>
        </details>
        <a href={job.url} target="_blank" rel="noopener noreferrer" className="link tap mt-4 text-[15px]">See it on {job.company}&apos;s site</a>
      </section>
    </div>
  );
}
