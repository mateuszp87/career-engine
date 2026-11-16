"use client";
// The posting, organized: the role in a sentence or two, what you'd do, what they want (with what your resume
// already shows), pay and perks, and the company. Every line is the posting's own words.
import { useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/PageHeader";
import { parsePosting, type Kind, type Section } from "@/lib/posting";
import { checkReq, dutyOf, highlight, STATUS_LABEL, TYPE_LABEL, type Req, type ReqStatus, type ReqType } from "@/lib/reqs";
import type { Company, Job, Profile } from "@/lib/types";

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

const TYPE_COLOR: Record<ReqType, string> = {
  education: "var(--sky)", experience: "var(--warn)", skill: "var(--accent)", authorization: "var(--bad)",
  logistics: "var(--muted)", credential: "#8b5cf6", soft: "var(--good)", other: "var(--faint)",
};
const STATUS_COLOR: Record<ReqStatus, string> = { met: "var(--good)", partial: "var(--warn)", missing: "var(--bad)", blocker: "var(--bad)", check: "var(--muted)" };
const STATUS_ICON: Record<ReqStatus, string> = { met: "✓", partial: "~", missing: "✕", blocker: "!", check: "?" };

// The posting's words, with each skill or tool it names marked (green when it's on your resume)
function Marked({ text, have }: { text: string; have: Map<string, string> }) {
  return <>{highlight(text).map((p, i) => p.skill
    ? <span key={i} className={`rounded px-1 font-semibold ${have.has(p.skill) ? "bg-good/12 text-good" : "bg-accent-soft text-accent"}`}>{p.t}</span>
    : <span key={i}>{p.t}</span>)}</>;
}

function ReqRow({ r, have }: { r: Req; have: Map<string, string> }) {
  const c = STATUS_COLOR[r.status];
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1 border-b border-line py-3.5 last:border-0 sm:grid-cols-[auto_1fr_auto]">
      <span className="mt-[3px] grid h-6 w-6 place-items-center rounded-full text-[13px] font-extrabold" style={{ color: c, background: `color-mix(in srgb, ${c} 14%, transparent)` }} aria-hidden>{STATUS_ICON[r.status]}</span>
      <div className="min-w-0">
        <span className="mb-1 mr-2 inline-block rounded-md px-1.5 py-px align-middle text-[12.5px] font-semibold" style={{ color: TYPE_COLOR[r.type], background: `color-mix(in srgb, ${TYPE_COLOR[r.type]} 12%, transparent)` }}>{TYPE_LABEL[r.type]}</span>
        <span className="text-[16px] leading-relaxed"><Marked text={r.text} have={have} /></span>
        {r.why && <div className="mt-1 text-[14px] text-muted">{r.why}</div>}
      </div>
      <span className="col-start-2 w-fit rounded-full px-2.5 py-1 text-[13px] font-bold sm:col-start-3 sm:row-start-1 sm:self-start" style={{ color: c, background: `color-mix(in srgb, ${c} 12%, transparent)` }}>{STATUS_LABEL[r.status]}</span>
    </li>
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

  const needReqs = needItems.map((t) => checkReq(t, profile));
  const niceReqs = niceItems.map((t) => checkReq(t, profile));
  const reqs = [...needReqs, ...niceReqs];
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
    ...(needItems.length || niceItems.length ? [["need", "What they want", profile ? `${tally.met}/${needItems.length + niceItems.length}` : needItems.length + niceItems.length] as [string, string, number | string]] : []),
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
          {duties.mix.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 text-[14.5px] font-semibold text-muted">The work, by type</div>
              <div className="flex h-3 overflow-hidden rounded-full bg-sunk">
                {duties.mix.map(([d, n], i) => <div key={d} title={`${d}: ${n}`} style={{ width: `${(n / duties.tagged) * 100}%`, background: `color-mix(in srgb, var(--accent) ${100 - i * 14}%, var(--card))` }} />)}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                {duties.mix.map(([d, n], i) => <span key={d} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: `color-mix(in srgb, var(--accent) ${100 - i * 14}%, var(--card))` }} />{d} <span className="tabular text-muted">{n}</span></span>)}
              </div>
            </div>
          )}
          <ul className="grid gap-x-8 gap-y-3.5 lg:grid-cols-2">
            {doItems.map((b, i) => (
              <li key={i} className="flex gap-3 text-[16px] leading-relaxed">
                <span className="mt-[10px] h-2 w-2 shrink-0 rounded-full bg-accent/60" />
                <span>{duties.tags[i] && <span className="mr-2 inline-block rounded-md bg-sunk px-1.5 py-px align-middle text-[12.5px] font-semibold text-muted">{duties.tags[i]}</span>}<Marked text={b} have={mine} /></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(needItems.length > 0 || niceItems.length > 0) && (
        <Card id="need" icon="check" title="What they want">
          {profile && (
            <div className="mb-5 rounded-xl bg-sunk p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[16.5px] font-bold">{tally.met} of {reqs.length} you clearly have{tally.blocker ? <span className="text-bad">, {tally.blocker} rules you out</span> : ""}</span>
                <span className="text-[14px] text-muted">From your profile and resume</span>
              </div>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-card">
                {(["met", "partial", "check", "missing", "blocker"] as ReqStatus[]).map((st) => tally[st] ? <div key={st} style={{ width: `${(tally[st] / reqs.length) * 100}%`, background: STATUS_COLOR[st] }} /> : null)}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                {(["met", "partial", "check", "missing", "blocker"] as ReqStatus[]).filter((st) => tally[st]).map((st) => (
                  <span key={st} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[st] }} />{STATUS_LABEL[st]} <span className="tabular text-muted">{tally[st]}</span></span>
                ))}
              </div>
            </div>
          )}
          {needReqs.length > 0 && (
            <div>
              <h3 className="flex items-center gap-2">Required <span className="tabular text-[14px] font-normal text-muted">{needReqs.length}</span></h3>
              <ul className="mt-1">{needReqs.map((r, i) => <ReqRow key={i} r={r} have={mine} />)}</ul>
            </div>
          )}
          {niceReqs.length > 0 && (
            <div className={needReqs.length ? "mt-6 border-t border-line pt-5" : ""}>
              <h3 className="flex items-center gap-2">Nice to have <span className="tabular text-[14px] font-normal text-muted">{niceReqs.length}</span></h3>
              <ul className="mt-1">{niceReqs.map((r, i) => <ReqRow key={i} r={r} have={mine} />)}</ul>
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
