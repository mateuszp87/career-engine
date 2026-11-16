"use client";
// The posting, organized: the role in a sentence or two, what you'd do, what they want (with what your resume
// already shows), pay and perks, and the company. Every line is the posting's own words.
import { useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/PageHeader";
import { parsePosting, type Kind, type Section } from "@/lib/posting";
import SKILLS from "@/lib/skills.json";
import type { Company, Job, Profile } from "@/lib/types";

const RX = SKILLS as Record<string, string>;
const fmtK = (n: number, per: string) => (per === "hour" ? `$${n % 1 ? n.toFixed(2) : n}/hr` : `$${Math.round(n / 1000)}k`);

function Card({ id, icon, title, right, children }: { id: string; icon: IconName; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-24 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="icon-chip h-10 w-10 !rounded-xl"><Icon name={icon} className="h-5 w-5" /></span>
        <h2 className="flex-1">{title}</h2>
        {right}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Bullets({ items, mark }: { items: string[]; mark?: (b: string) => string | null }) {
  return (
    <ul className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
      {items.map((b, i) => {
        const hit = mark?.(b);
        return (
          <li key={i} className="flex gap-3 text-[16px] leading-relaxed">
            {hit ? <Icon name="check" className="mt-[4px] h-[18px] w-[18px] shrink-0 text-good" /> : <span className="mt-[10px] h-2 w-2 shrink-0 rounded-full bg-accent/60" />}
            <span>{b}{hit && <span className="ml-2 inline-block rounded-md bg-good/10 px-1.5 text-[13px] font-semibold text-good">On your resume: {hit}</span>}</span>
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
      {clamp && text.join(" ").length > 360 && <button className="link mt-2 text-[15px]" onClick={() => setOpen(!open)}>{open ? "Show less" : "Show more"}</button>}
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

  // A requirement counts as shown on your resume when it names a skill your resume also has
  const mark = (b: string) => {
    if (!mine.size) return null;
    for (const [name] of mine) if (RX[name] && new RegExp(RX[name], "i").test(b)) return name;
    return null;
  };
  const shown = [...needItems, ...niceItems].filter((b) => mark(b)).length;

  // Pay on a simple scale, with the company's typical entry salary if we have it
  const lo = Number(job.facts?.pay_min?.[0] ?? 0), hi = Number(job.facts?.pay_max?.[0] ?? 0), per = job.facts?.pay_period?.[0] ?? "year";
  const median = per === "year" ? Number(company?.entrySalary ?? 0) : 0;
  const top = Math.max(hi, median) * 1.15, bottom = Math.min(lo || hi, median || lo || hi) * 0.8;
  const pos = (v: number) => `${((v - bottom) / Math.max(1, top - bottom)) * 100}%`;

  const nav: [string, string, number | string][] = [
    ["overview", "Overview", ""],
    ...(doItems.length ? [["do", "What you'd do", doItems.length] as [string, string, number]] : []),
    ...(needItems.length || niceItems.length ? [["need", "What they want", needItems.length + niceItems.length] as [string, string, number]] : []),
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
          {([[doItems.length, "things you'd do", "#do"], [needItems.length, "requirements", "#need"], [niceItems.length, "nice to haves", "#need"], [p.perks.length, "perks listed", "#pay"]] as [number, string, string][]).map(([n, l, href]) => (
            <a key={l} href={href} className="sunk rounded-xl p-3.5 hover:bg-line/60"><span className="display tabular block text-[26px] font-extrabold leading-none">{n}</span><span className="mt-1.5 block text-[14px] text-muted">{l}</span></a>
          ))}
        </div>
        {p.tools.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 text-[14.5px] font-semibold text-muted">Skills and tools it mentions{mine.size ? ", green ones are on your resume" : ""}</div>
            <div className="flex flex-wrap gap-2">
              {p.tools.map((t) => {
                const on = mine.has(t);
                return <span key={t} className={`chip !px-3 !py-1 !text-[14.5px] ${on ? "!border-good/40 !bg-good/10 font-semibold !text-good" : ""}`}>{on && <Icon name="check" className="h-3.5 w-3.5" />}{t}</span>;
              })}
            </div>
          </div>
        )}
      </Card>

      {doItems.length > 0 && (
        <Card id="do" icon="briefcase" title="What you'd do">
          <Bullets items={doItems} />
        </Card>
      )}

      {(needItems.length > 0 || niceItems.length > 0) && (
        <Card id="need" icon="check" title="What they want"
          right={mine.size ? <span className="rounded-full bg-good/10 px-3 py-1 text-[14.5px] font-semibold text-good">Your resume shows {shown} of {needItems.length + niceItems.length}</span> : undefined}>
          {needItems.length > 0 && (
            <div>
              <h3 className="mb-3 flex items-center gap-2">Required <span className="tabular text-[14px] font-normal text-muted">{needItems.length}</span></h3>
              <Bullets items={needItems} mark={mark} />
            </div>
          )}
          {niceItems.length > 0 && (
            <div className={needItems.length ? "mt-6 border-t border-line pt-5" : ""}>
              <h3 className="mb-3 flex items-center gap-2">Nice to have <span className="tabular text-[14px] font-normal text-muted">{niceItems.length}</span></h3>
              <Bullets items={niceItems} mark={mark} />
            </div>
          )}
          {needItems.length > 0 && <p className="mt-5 text-[14.5px] text-muted">Postings list more than they require. If you meet most of the required list, apply.</p>}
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
            <div className="flex flex-wrap gap-2">{p.perks.map((x) => <span key={x} className="chip !px-3 !py-1.5 !text-[15px] font-medium"><Icon name="check" className="h-4 w-4 text-good" />{x}</span>)}</div>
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
        <a href={job.url} target="_blank" rel="noopener noreferrer" className="link mt-4 inline-block text-[15px]">See it on {job.company}&apos;s site</a>
      </section>
    </div>
  );
}
