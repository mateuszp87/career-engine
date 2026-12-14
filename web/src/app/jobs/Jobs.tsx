"use client";
// One Jobs page. The search box and filters sit on top; with nothing typed or filtered you see the roles picked
// for you, and the moment you search or filter you see every match, still ranked by fit to you. Big firms,
// Saved and Applied are tabs on the same page. Everything that shapes the list lives in the address, and opening
// a role remembers where you were, so Back puts you on the same list at the same spot.
import PageHeader, { Icon } from "@/components/PageHeader";
import Logo from "@/components/Logo";
import { CloseChip, daysLeft } from "@/components/JobCard";
import { noteApply, useMarkApplied } from "@/components/ApplyPrompt";
import { useDomains } from "@/lib/useDomains";
import EmailUpdates from "@/components/EmailUpdates";
import FinishSetup from "@/components/FinishSetup";
import PushOptIn from "@/components/PushOptIn";
import SplitList from "@/components/SplitList";
import { FilterBar, Understood, packFilters, unpackFilters, type Facets, type P } from "@/components/JobFilters";
import { useRestoreSpot, useSearch } from "@/components/useSearch";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { today, useApps, usePrevSeen, useProfile, useSearches, useSeen, useUnsave, type Application, type SavedSearch } from "@/lib/store";
import { track } from "@/lib/track";
import { EMPTY_FILTERS, REACH, type Filters, type Profile, type Reach } from "@/lib/types";

const GROUP_HELP: Record<string, string> = {
  "Strong match": "Your paths, in your cities.",
  "Your paths, other cities": "The right kind of role, somewhere you didn't pick.",
  "Worth a look": "Paths right next to yours. People move between these all the time.",
  "Your companies": "Companies you follow, outside your paths.",
};
const EXAMPLES = ["sdr new grad", "bizops new grad sf", "consulting analyst", "marketing internship near chicago", "finance roles in texas"];
const REACH_COLOR: Record<Reach, string> = { student: "var(--good)", open: "var(--sky)", stretch: "var(--warn)", reach: "var(--bad)" };
type View = "rec" | "big" | "saved" | "applied";

function SavedChip({ s, profile, onOpen, onDelete }: { s: SavedSearch; profile: Profile | null; onOpen: () => void; onDelete: () => void }) {
  const { res } = useSearch({ profile, q: s.q, filters: s.filters, sort: "fit", page: 0, mode: "search", since: s.lastOpened });
  const fresh = res?.fresh ?? 0;
  return (
    <span className="chip !gap-1.5 !py-1">
      <button onClick={onOpen} className="font-semibold">{s.name}</button>
      {fresh > 0 && <span className="rounded-full bg-accent px-1.5 text-[12px] text-white" title="New since you last opened it">{fresh} new</span>}
      <button onClick={onDelete} aria-label={`Delete saved search ${s.name}`} className="text-faint hover:text-ink">✕</button>
    </span>
  );
}

export default function Jobs({ paths, industries, companyNames, asOf }: { paths: P[]; industries: string[]; companyNames: string[]; asOf: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [profile, , ready] = useProfile();
  const name = useMemo(() => Object.fromEntries(paths.map((p) => [p.id, p.name])), [paths]);

  // ---- everything that shapes the list comes from the address ----
  const q = sp.get("q") ?? "";
  const f: Filters = useMemo(() => ({ ...EMPTY_FILTERS, ...unpackFilters(sp.get("f")), ...(sp.get("path") ? { paths: [sp.get("path")!], includeAdjacent: false } : {}) }), [sp]);
  const sort = (sp.get("sort") as "fit" | "newest" | "closing") ?? "fit";
  const page = Math.max(0, Number(sp.get("p") ?? 0) || 0);
  const tab = (["big", "saved", "applied"].includes(sp.get("tab") ?? "") ? sp.get("tab") : "rec") as View;
  const company = sp.get("company") ?? "";
  const group = sp.get("g") ?? "";
  const update = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v == null || v === "") p.delete(k); else p.set(k, v); }
    if (p.has("path")) { // fold a one-off ?path= into the filters the first time anything changes
      const ff = { ...f }; p.delete("path"); const packed = packFilters(ff); if (packed && !("f" in patch)) p.set("f", packed);
    }
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const setF = (next: Filters) => update({ f: packFilters(next) || null, p: null, tab: null });
  const set = (patch: Partial<Filters>) => setF({ ...f, ...patch });

  const [input, setInput] = useState(q);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the box in step when the address changes (back, a link)
  useEffect(() => setInput(q), [q]);
  const go = (text: string) => { update({ q: text.trim() || null, p: null, tab: null }); if (text.trim()) track("search", undefined, { q: text.trim().slice(0, 80) }); };

  // Searching = anything typed or filtered beyond how realistic roles are. Without a profile there's nothing to
  // recommend from, so it's always a search over everything.
  const searching = !!q || !!packFilters(f, ["reach"]) || !!company || !profile;

  // ---- data ----
  const feed = useSearch({ profile, mode: "feed", filters: { levels: profile?.levels ?? [], reach: f.reach, hideNoSponsor: false } }, ready && !!profile && tab === "rec" && !searching);
  const search = useSearch({ profile, q, filters: f, sort, page, mode: "search", company: company || undefined, facets: true }, ready && tab === "rec" && searching);
  const big = useSearch(
    { profile, mode: "search", bigFirms: true, days: 7, filters: { levels: profile?.levels ?? [], reach: ["student", "open", "stretch"], hideNoSponsor: !!profile?.needsSponsorship, usOnly: profile?.usOnly ?? true } },
    ready && !!profile,
  );
  const fc = search.res?.facets as Facets | null | undefined;

  const [apps] = useApps();
  const domains = useDomains();
  const markApplied = useMarkApplied();
  const { remove, undo } = useUnsave();
  const [removed, setRemoved] = useState<{ title: string; g: ReturnType<typeof remove> } | null>(null);
  useEffect(() => { if (!removed) return; const t = setTimeout(() => setRemoved(null), 7000); return () => clearTimeout(t); }, [removed]);
  const drop = (a: Application) => setRemoved({ title: `${a.title} at ${a.company}`, g: remove(a.jobId) });
  const [savedSearches, setSavedSearches] = useSearches();
  const [seen, setSeen] = useSeen();
  const [since, setSince] = usePrevSeen();
  useEffect(() => { const t = today(); if (ready && seen !== t) { setSince(seen); setSeen(t); } }, [ready, seen, setSeen, setSince]);

  const groups = feed.res?.groups?.filter((g) => g.rows.length) ?? [];
  const gi = Math.max(0, groups.findIndex((x) => x.name === group));
  const g = groups[gi];
  const fresh = since ? groups.flatMap((x) => x.rows).filter((j) => j.firstSeen > since).length : 0;
  const recTotal = (feed.res?.groups ?? []).reduce((n, x) => n + x.count, 0);
  const saved = apps.filter((a) => a.stage === "Saved").sort((a, b) => (a.closes || "9").localeCompare(b.closes || "9") || b.savedOn.localeCompare(a.savedOn));
  const applied = apps.filter((a) => a.stage !== "Saved").sort((a, b) => (b.appliedOn || b.savedOn).localeCompare(a.appliedOn || a.savedOn));
  const soon = saved.filter((a) => a.closes && a.closes >= today()).slice(0, 4);

  // Back from a role: same list, same spot
  const drawn = tab === "rec" ? (searching ? !!search.res : !!feed.res) : tab === "big" ? !!big.res : true;
  useRestoreSpot(drawn);

  const saveSearch = () => {
    const label = q.trim() || [f.near?.label, ...f.states, ...f.paths.map((x) => name[x])].filter(Boolean).slice(0, 2).join(", ") || "My search";
    setSavedSearches([{ id: crypto.randomUUID(), name: label.slice(0, 40), q, filters: f, sort, lastOpened: today() }, ...savedSearches].slice(0, 12));
  };
  const openSaved = (s: SavedSearch) => {
    update({ q: s.q || null, f: packFilters({ ...EMPTY_FILTERS, ...s.filters }) || null, sort: s.sort === "fit" ? null : s.sort, p: null, tab: null });
    setSavedSearches(savedSearches.map((x) => (x.id === s.id ? { ...x, lastOpened: today() } : x)));
  };
  const isSaved = savedSearches.some((s) => s.q === q && JSON.stringify({ ...EMPTY_FILTERS, ...s.filters }) === JSON.stringify(f));
  const clearSearch = () => router.replace(pathname, { scroll: false });

  const reachChips = (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="How realistic">
      {(Object.keys(REACH) as Reach[]).map((r) => {
        const on = f.reach.includes(r);
        const n = searching ? fc?.reach?.[r] : undefined;
        return (
          <button key={r} title={REACH[r].help} aria-pressed={on} onClick={() => setF({ ...f, reach: on ? f.reach.filter((x) => x !== r) : [...f.reach, r] })}
            className={`chip !text-[14px] ${on ? "!border-ink/25 !text-ink" : "opacity-60"}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: REACH_COLOR[r] }} />{REACH[r].label}{n ? <span className="tabular text-faint">{n.toLocaleString()}</span> : null}
          </button>
        );
      })}
    </div>
  );
  const TABS: [View, string, number, "star" | "bookmark" | "send" | "building"][] = [
    ["rec", searching && profile ? "Results" : profile ? "For you" : "All roles", searching ? search.res?.total ?? 0 : recTotal, "star"],
    ["big", "Big firms", big.res?.total ?? 0, "building"], ["saved", "Saved", saved.length, "bookmark"], ["applied", "Applied", applied.length, "send"],
  ];
  const asOfDay = /^\d{4}-/.test(asOf) ? new Date(`${asOf.slice(0, 10)}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : asOf;

  return (
    <div>
      <PageHeader title="Jobs" sub={<>Internships, new grad and entry-level roles, ranked by fit to you. Updated {asOfDay}.{fresh > 0 && !searching && <b className="ml-1 font-semibold text-ink">{fresh} new since you last looked.</b>}</>}>
        <form onSubmit={(e) => { e.preventDefault(); go(input); }} className="flex max-w-3xl gap-2 text-ink" role="search">
          <div className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
            <input className="input !py-3 !pl-11 !pr-9 !text-[16px]" aria-label="Search roles" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Job title, company, city, or just describe it" />
            {input && <button type="button" aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink" onClick={() => { setInput(""); go(""); }}>✕</button>}
          </div>
          <button className="btn btn-primary !px-7 !text-[16px]">Search</button>
        </form>
      </PageHeader>

      <FinishSetup />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="tabbar max-w-full overflow-x-auto" role="tablist" aria-label="Jobs">
          {TABS.map(([v, label, n, icon]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => update({ tab: v === "rec" ? null : v })}>
              <Icon name={icon} className="hidden h-[18px] w-[18px] sm:block" />{label}{n > 0 && <span className="tabular text-[13.5px] font-semibold opacity-70">{n.toLocaleString()}</span>}
            </button>
          ))}
        </div>
        {tab === "rec" && reachChips}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {tab === "rec" && (
            <>
              <FilterBar f={f} set={set} reset={() => setF({ ...EMPTY_FILTERS, reach: f.reach })} fc={fc} paths={paths} industries={industries} companyNames={companyNames} />
              {savedSearches.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted">Saved searches</span>
                  {savedSearches.map((s) => <SavedChip key={s.id} s={s} profile={profile} onOpen={() => openSaved(s)} onDelete={() => setSavedSearches(savedSearches.filter((x) => x.id !== s.id))} />)}
                </div>
              )}

              {searching ? (
                <>
                  <Understood u={search.res?.understood} name={name} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] text-muted">
                      {search.loading && !search.res ? "Searching…" : search.res ? <><b className="tabular font-semibold text-ink">{search.res.total.toLocaleString()}</b> roles{q && <> for &ldquo;{q}&rdquo;</>}</> : ""}
                      {profile && <button className="ml-3 font-semibold text-accent" onClick={clearSearch}>Back to your picks</button>}
                    </span>
                    <div className="flex items-center gap-2">
                      <button className="btn !py-1 text-sm" onClick={saveSearch} disabled={isSaved}>{isSaved ? "Search saved" : "Save this search"}</button>
                      <label className="flex items-center gap-1.5 text-sm text-muted">Sort
                        <select className="input !w-auto !py-1" value={sort} onChange={(e) => update({ sort: e.target.value === "fit" ? null : e.target.value, p: null })}>
                          <option value="fit">Best fit</option><option value="newest">Newest</option><option value="closing">Closing soonest</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  {!q && !profile && (
                    <p className="text-[14px] text-muted">Try {EXAMPLES.map((e, i) => <span key={e}>{i > 0 && ", "}<button className="text-accent hover:underline" onClick={() => go(e)}>{e}</button></span>)}.
                      {" "}<Link href="/onboarding" className="link">Set up your profile</Link> and this page ranks roles by fit to you.</p>
                  )}
                  {search.error && <div className="card p-4 text-bad">{search.error}</div>}
                  {search.loading && !search.res && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
                  {search.res && search.res.rows.length > 0 && <SplitList rows={search.res.rows} />}
                  {search.res && search.res.total === 0 && (
                    <div className="card p-6 text-center text-muted">No roles match.{" "}
                      {!f.reach.includes("stretch") ? <button className="link" onClick={() => setF({ ...f, reach: [...f.reach, "stretch"] })}>Include roles that ask for 2 to 3 years</button> : f.minPay > 0 ? "Pay filters only keep roles that post pay, so try without it." : "Loosen a filter or try a broader word."}
                    </div>
                  )}
                  {search.res && !f.reach.includes("stretch") && (fc?.reach?.stretch ?? 0) > 0 && search.res.total > 0 && (
                    <p className="text-[14px] text-muted">{fc!.reach.stretch.toLocaleString()} more ask for 2 to 3 years. <button className="link" onClick={() => setF({ ...f, reach: [...f.reach, "stretch"] })}>Show them too</button></p>
                  )}
                  {search.res && search.res.total > 30 && (
                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button className="btn" disabled={page === 0} onClick={() => { update({ p: page - 1 ? String(page - 1) : null }); window.scrollTo({ top: 0 }); }}>Back</button>
                      <span className="text-sm text-muted">Page {page + 1} of {Math.ceil(search.res.total / 30)}</span>
                      <button className="btn" disabled={(page + 1) * 30 >= search.res.total} onClick={() => { update({ p: String(page + 1) }); window.scrollTo({ top: 0 }); }}>Next</button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {feed.error && <div className="card p-4 text-bad">{feed.error}</div>}
                  {feed.loading && !feed.res && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
                  {groups.length > 0 && (
                    <>
                      <nav className="flex gap-2 overflow-x-auto" aria-label="Match groups">
                        {groups.map((x, i) => (
                          <button key={x.name} onClick={() => update({ g: i ? x.name : null })} aria-pressed={i === gi} className={`chip shrink-0 !px-3.5 !py-1.5 !text-[14.5px] !font-semibold ${i === gi ? "chip-on" : ""}`}>
                            {x.name} <span className="tabular font-normal opacity-70">{x.count.toLocaleString()}</span>
                          </button>
                        ))}
                      </nav>
                      {g && (
                        <>
                          <p className="text-[15px] text-muted">{g.name === "Strong match" && !profile?.cities?.length ? "Your paths, anywhere in the US. Add cities to narrow it." : GROUP_HELP[g.name]}
                            {g.count > g.rows.length && <> Showing the top {g.rows.length}. Search or filter above to see all {g.count.toLocaleString()}.</>}</p>
                          <SplitList key={g.name} rows={g.rows} />
                        </>
                      )}
                    </>
                  )}
                  {feed.res && !groups.length && (
                    <div className="panel p-8 text-center text-muted">Nothing matches yet. Add a path or a city in <Link className="link" href="/onboarding">your preferences</Link>, or turn on Stretch above.</div>
                  )}
                </>
              )}
            </>
          )}

          {tab === "big" && (
            <>
              <p className="text-[15px] text-muted">Student roles posted in the last week at well-known firms and the companies you follow, in your paths, newest first.</p>
              <PushOptIn />
              {big.error && <div className="card p-4 text-bad">{big.error}</div>}
              {big.loading && !big.res && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
              {!profile && <div className="panel p-8 text-center text-muted"><Link className="link" href="/onboarding">Set up your profile</Link> to see new roles at big firms in your fields.</div>}
              {big.res && (big.res.rows.length
                ? <SplitList key="big" rows={big.res.rows} />
                : <div className="panel p-8 text-center text-muted">No new student roles at big firms this week that fit your levels. Follow more companies in <Link className="link" href="/onboarding">your preferences</Link>.</div>)}
              {big.res && big.res.total > big.res.rows.length && <p className="text-[15px] text-muted">Showing the newest {big.res.rows.length} of {big.res.total}. <button className="link" onClick={() => update({ tab: null, sort: "newest", f: packFilters({ ...f, postedWithin: 7 }) })}>See them all, newest first</button></p>}
            </>
          )}

          {removed && (tab === "saved" || tab === "applied") && (
            <div role="status" className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-[14.5px] text-white">
              <span className="min-w-0 flex-1 truncate">Removed {removed.title}, and its reminders.</span>
              <button className="font-semibold underline" onClick={() => { undo(removed.g); setRemoved(null); }}>Undo</button>
            </div>
          )}
          {tab === "saved" && (saved.length ? saved.map((a) => <AppCard key={a.jobId} a={a} domain={domains[a.company.toLowerCase()]} onApplied={() => markApplied(a.jobId)} onRemove={() => drop(a)} />) : (
            <Empty icon="bookmark" title="Nothing saved yet" text="Save a role and it lands here with its deadline on your calendar. Opening a posting to apply saves it too." action={<button className="btn btn-primary" onClick={() => update({ tab: null })}>See roles for you</button>} />
          ))}
          {tab === "applied" && (applied.length ? applied.map((a) => <AppCard key={a.jobId} a={a} domain={domains[a.company.toLowerCase()]} onRemove={() => drop(a)} />) : (
            <Empty icon="send" title="No applications yet" text="When you come back from a company's site, we ask if you applied. Say yes and the role moves here." action={<button className="btn btn-primary" onClick={() => update({ tab: saved.length ? "saved" : null })}>{saved.length ? "Go to saved roles" : "See roles for you"}</button>} />
          ))}
        </div>

        <aside className="hidden space-y-5 xl:block">
          <section className="panel p-5">
            <h3 className="flex items-center gap-2.5"><span className="icon-chip h-9 w-9"><Icon name="clock" className="h-[18px] w-[18px]" /></span>Closing soon</h3>
            {soon.length ? (
              <ul className="mt-3 space-y-3">
                {soon.map((a) => (
                  <li key={a.jobId} className="flex items-center gap-3">
                    <Logo name={a.company} domain={domains[a.company.toLowerCase()]} size={40} />
                    <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-semibold">{a.title}</div><div className="truncate text-[14px] text-muted">{a.company}</div></div>
                    <span className="tabular shrink-0 text-[14px] font-bold text-bad">{Math.max(0, daysLeft(a.closes) ?? 0)}d</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[15px] text-muted">Saved roles with a deadline show up here, soonest first.</p>}
            {saved.length > 0 && <button className="link mt-3 text-[15px]" onClick={() => update({ tab: "saved" })}>All {saved.length} saved</button>}
          </section>
          <EmailUpdates compact />
        </aside>
      </div>
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: "bookmark" | "send"; title: string; text: string; action: React.ReactNode }) {
  return (
    <div className="panel grid place-items-center gap-3 px-6 py-14 text-center">
      <span className="icon-chip h-14 w-14 !rounded-2xl"><Icon name={icon} className="h-7 w-7" /></span>
      <h2>{title}</h2>
      <p className="max-w-md text-muted">{text}</p>
      {action}
    </div>
  );
}

const STAGE_COLOR: Record<string, string> = { Saved: "var(--muted)", Applied: "var(--accent)", "Online assessment": "var(--sky)", Interviewing: "var(--warn)", Offer: "var(--good)", Closed: "var(--faint)" };
const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// A saved or applied role. We only kept the basics when it was saved, so this card is lighter than a recommended one.
function AppCard({ a, domain, onApplied, onRemove }: { a: Application; domain?: string; onApplied?: () => void; onRemove: () => void }) {
  const ours = !a.jobId.startsWith("ext-") && !a.jobId.startsWith("mail-");
  const title = <span className="display text-[20px] font-extrabold leading-tight tracking-tight">{a.title}</span>;
  return (
    <article className="card lift flex flex-wrap items-center gap-x-4 gap-y-3 !rounded-[18px] p-5">
      <Logo name={a.company} domain={domain} size={56} />
      <div className="min-w-0 flex-1 basis-60">
        {ours ? <Link href={`/jobs/${a.jobId}`} className="hover:text-accent">{title}</Link> : title}
        <div className="mt-0.5 text-[16px] font-semibold">{a.company}</div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="chip font-semibold" style={{ color: STAGE_COLOR[a.stage], background: `color-mix(in srgb, ${STAGE_COLOR[a.stage]} 10%, var(--card))` }}>{a.stage}</span>
          <span className="text-[14px] text-muted">{a.appliedOn ? `Applied ${short(a.appliedOn)}` : `Saved ${short(a.savedOn)}`}</span>
          {a.stage === "Saved" && <CloseChip deadline={a.closes} est={a.est} />}
        </div>
      </div>
      <div className="flex gap-2">
        {a.stage === "Saved" ? (
          <>
            <button className="btn" onClick={onApplied}><Icon name="check" className="h-4 w-4" />I applied</button>
            {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={() => noteApply({ id: a.jobId, company: a.company, title: a.title, url: a.url, closes: a.closes, domain })} className="btn btn-primary !px-5">Apply<Icon name="out" className="h-4 w-4" /></a>}
          </>
        ) : <Link href="/tracker" className="btn">Update in tracker</Link>}
        <button className="btn !px-3" onClick={onRemove} aria-label={`Remove ${a.title} at ${a.company}`} title={a.stage === "Saved" ? "Remove from saved" : "Remove from your applications"}><Icon name="x" className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Remove</span></button>
      </div>
    </article>
  );
}
