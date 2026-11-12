"""Rank open student roles for one person.

    python match.py profiles/mateusz.json            # print the top matches
    python match.py profiles/mateusz.json --json out.json

A profile says what the person wants (paths, cities, level, companies, industries) and can
include resume text. Each open role from data/student_jobs.csv is scored on:

  path fit      a path they picked (strongest), a path next to one they picked, or a path
                their resume points to
  company       a company they follow, or one in an industry they like
  place         one of their cities, or anywhere in the US / remote
  timing        posted in the last few days, and class year or term that fits them

Roles land in one of three groups:
  Strong match   a path they picked, at a place they'd work
  Worth a look   a path next to theirs, or one their resume points to
  Your companies anything at a company they follow that didn't make the first two

No AI calls: this is the cheap first pass. AI fit scoring runs only on the top of this list.
"""
import argparse, csv, json, os, re
from datetime import date, datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")

CITY_ALIASES = {
    "sf bay area": r"san francisco|\bsf\b|bay area|palo alto|menlo park|mountain view|san jose|sunnyvale|redwood city|"
                   r"san mateo|oakland|berkeley|santa clara|cupertino|south san francisco|foster city|san bruno|"
                   r"burlingame|fremont|milpitas|los gatos|saratoga|san carlos|emeryville|hayward|pleasanton",
    "new york": r"new york|\bnyc\b|manhattan|brooklyn|jersey city|hoboken",
    "seattle": r"seattle|bellevue|redmond|kirkland",
    "los angeles": r"los angeles|santa monica|culver city|irvine|el segundo|hawthorne|long beach|pasadena|burbank",
    "chicago": r"chicago",
    "boston": r"boston|cambridge, ma",
    "austin": r"austin",
    "washington dc": r"washington,? d\.?c|arlington|mclean|reston|bethesda|tysons|alexandria",
    "denver": r"denver|boulder",
    "miami": r"miami",
    "portland": r"portland",
}


def load_csv(name):
    with open(os.path.join(DATA, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def split(s):
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def resume_paths(text, paths):
    """Paths the resume points to, by counting each path's resume signals in the text."""
    if not text:
        return {}
    t = text.lower()
    hits = {}
    for p in paths:
        n = sum(1 for sig in split(p["resume_signals"]) if re.search(r"(?<![a-z])" + re.escape(sig) + r"(?![a-z])", t))
        if n >= 2:
            hits[p["id"]] = n
    top = sorted(hits.items(), key=lambda kv: -kv[1])[:8]
    return dict(top)


def city_rx(cities):
    parts = []
    for c in cities:
        parts.append(CITY_ALIASES.get(c.lower().strip(), re.escape(c.lower().strip())))
    return re.compile("|".join(parts), re.I) if parts else None


def days_since(d, today):
    try:
        return (today - datetime.strptime(d, "%Y-%m-%d").date()).days
    except (TypeError, ValueError):
        return 999


def score(job, ctx):
    jp = split(job["paths"])
    picked = [p for p in jp if p in ctx["picked"]]
    near = [p for p in jp if p in ctx["adjacent"]]
    fromres = [p for p in jp if p in ctx["resume"]]
    company = job["company"] in ctx["companies"]
    industry = ctx["industry_of"].get(job["company"], "") in ctx["industries"]
    reasons = []
    s = 0.0

    if picked:
        s += 3.0
        reasons.append(f"{ctx['names'][picked[0]]} is one of your paths")
    elif near:
        s += 1.6
        src = ctx["adjacent"][near[0]]
        reasons.append(f"{ctx['names'][near[0]]} sits next to {ctx['names'][src]}")
    elif fromres:
        s += 1.3
        reasons.append(f"your resume points to {ctx['names'][fromres[0]]}")
    if company:
        s += 1.5
        reasons.append(f"you follow {job['company']}")
    elif industry:
        s += 0.6
        reasons.append(f"{ctx['industry_of'][job['company']]} is an industry you picked")

    loc = job["location"] + " " + job["url"].replace("-", " ")
    if ctx["city"] is not None and ctx["city"].search(loc):
        s += 1.0
        reasons.append("in a city you picked")
    elif job["region"] in ("US", "US + Non-US", "Remote"):
        s += 0.2

    age = days_since(job["first_seen"], ctx["today"])
    if age <= 7 and job["first_seen"] > ctx["tracked_since"].get(job["company"], "9999"):
        s += 0.4
        reasons.append("posted this week")

    cy = job["class_year"]
    if cy and ctx["class_year"] and cy != ctx["class_year"]:
        s -= 2.5  # wrong graduating class: almost never a fit
    if cy and cy == ctx["class_year"]:
        s += 0.5
        reasons.append(f"hiring the class of {cy}")

    if not jp:
        s -= 0.5  # untagged: we don't know what it is yet

    fit, parts = fit_score(job, ctx, picked, near, fromres, company, industry, "in a city you picked" in reasons)

    if picked and (ctx["city"] is None or "in a city you picked" in reasons or job["region"] == "Remote"):
        group = "Strong match"
    elif picked:
        group = "Your paths, other cities"
    elif near or fromres:
        group = "Worth a look"
    elif company:
        group = "Your companies"
    else:
        group = ""
    return s, group, reasons, fit, parts


def fit_score(job, ctx, picked, near, fromres, company, industry, in_city):
    """The 0-100% fit score shown on every job, with its breakdown. Fixed rules, no AI:
    the same job and profile always get the same number. Weights match the website spec."""
    parts = {}
    # Path: 40
    parts["path"] = 40 if picked else 24 if near else 20 if fromres else 0
    # Search and filters: 15, the share of the search words found in the job
    terms = ctx["query_terms"]
    if terms:
        pnames = " ".join(ctx["names"].get(x, "") + " " + ctx["terms_of"].get(x, "") for x in split(job["paths"]))
        hay = " ".join([job["title"], job["company"], job["paths"], pnames, job["location"],
                        ctx["industry_of"].get(job["company"], ""), job["level"].replace("_", " ")]).lower()
        hay = hay.replace("fintech & payments", "fintech payments")
        parts["search"] = round(15 * sum(1 for t in terms if t in hay) / len(terms), 1)
    else:
        parts["search"] = 15
    # Location: 15
    if in_city or (job["region"] == "Remote" and ctx["remote_ok"]):
        parts["location"] = 15
    elif job["region"] in ("US", "US + Non-US", "Remote"):
        parts["location"] = 6
    else:
        parts["location"] = 0
    # Level and timing: 15
    cy, mine = job["class_year"], ctx["class_year"]
    if job["level"] not in ctx["levels"] or (cy and mine and cy != mine):
        parts["level"] = 0
    elif cy and cy == mine:
        parts["level"] = 15
    else:
        parts["level"] = 10.5
    # Eligibility: 15. Unknown until AI fact extraction reads the posting's requirements.
    parts["eligibility"] = {"ok": 15, "blocker": 0}.get(job.get("eligibility", ""), 10.5)
    # Company bonus: up to 5
    parts["company"] = 5 if company else 2 if industry else 0
    total = min(100, round(sum(parts.values())))
    return total, parts


def run(profile_path, query=""):
    prof = json.load(open(profile_path))
    paths = load_csv("paths.csv")
    names = {p["id"]: p["name"] for p in paths}
    terms_of = {p["id"]: p.get("search_terms", "") for p in paths}
    adj_of = {p["id"]: split(p["adjacent"]) for p in paths}
    feeds = load_csv("feeds.csv")
    tracked_since = {}
    for r in __import__("jobstore").read_jobs():
        c = r["company"]
        if r["first_seen"] and (c not in tracked_since or r["first_seen"] < tracked_since[c]):
            tracked_since[c] = r["first_seen"]
    industry_of = {f["company"]: f["industry"] for f in feeds}

    picked = set(prof.get("paths", []))
    adjacent = {}
    if prof.get("show_adjacent", True):
        for p in prof.get("paths", []):
            for a in adj_of.get(p, []):
                if a not in picked:
                    adjacent.setdefault(a, p)
    res = resume_paths(prof.get("resume_text", ""), paths)
    ctx = {
        "picked": picked, "adjacent": adjacent, "resume": {k for k in res if k not in picked},
        "companies": set(prof.get("companies", [])), "industries": set(prof.get("industries", [])),
        "industry_of": industry_of, "names": names, "terms_of": terms_of, "city": city_rx(prof.get("cities", [])),
        "class_year": str(prof.get("class_year", "")), "today": date.today(), "tracked_since": tracked_since,
        "levels": set(prof.get("levels", ["intern", "new_grad", "entry"])), "remote_ok": prof.get("remote_ok", True),
        "query_terms": [t for t in re.split(r"\W+", (query or prof.get("query", "")).lower()) if len(t) > 1],
    }
    levels = set(prof.get("levels", ["intern", "new_grad", "entry"]))
    us_only = prof.get("us_only", True)
    skip_paths = set(prof.get("exclude_paths", ["eng_other", "software_eng"]))
    skip_companies = set(prof.get("exclude_companies", []))

    out = []
    for j in load_csv("student_jobs.csv"):
        if j["level"] not in levels or j["degree"]:
            continue
        if us_only and j["region"] not in ("US", "US + Non-US", "Remote"):
            continue
        jp = set(split(j["paths"]))
        if jp and jp <= skip_paths:
            continue
        if j["company"] in skip_companies:
            continue
        s, group, why, fit, parts = score(j, ctx)
        if not group:
            continue
        out.append({**j, "score": round(s, 2), "fit": fit, "fit_parts": parts, "group": group, "why": why})

    # One posting per company + title, so 12 cities of the same SDR role show once
    seen, deduped = set(), []
    for r in sorted(out, key=lambda r: (-r["fit"], -r["score"])):
        k = (r["company"], re.sub(r"[\s\-–—|,(]+.*$", "", r["title"]).lower()[:60])
        if k in seen:
            continue
        seen.add(k)
        deduped.append(r)
    return prof, res, mix(deduped)


def mix(rows):
    """Within each group, take roles round-robin across paths so one path (often SDR) can't fill the list."""
    out = []
    for g in GROUPS:
        buckets = {}
        for r in sorted([r for r in rows if r["group"] == g], key=lambda r: -r["fit"]):
            key = r["company"] if g == "Your companies" else (split(r["paths"]) or ["?"])[0]
            buckets.setdefault(key, []).append(r)
        while buckets:
            for k in list(buckets):
                out.append(buckets[k].pop(0))
                if not buckets[k]:
                    del buckets[k]
    return out


GROUPS = ("Strong match", "Your paths, other cities", "Worth a look", "Your companies")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("profile")
    ap.add_argument("--json", default="")
    ap.add_argument("--top", type=int, default=15)
    ap.add_argument("--query", default="", help='search words, like "bizops fintech"')
    a = ap.parse_args()
    prof, res, rows = run(a.profile, a.query)
    if a.json:
        json.dump({"profile": prof.get("name", ""), "resume_paths": res, "matches": rows}, open(a.json, "w"), indent=1)
    if res:
        print("Resume points to:", ", ".join(f"{k} ({v})" for k, v in res.items()))
    for g in GROUPS:
        grp = [r for r in rows if r["group"] == g]
        print(f"\n== {g} ({len(grp)}) ==")
        for r in grp[: a.top]:
            fp = r["fit_parts"]
            br = f"path {fp['path']:g} loc {fp['location']:g} level {fp['level']:g} elig {fp['eligibility']:g} co {fp['company']:g}"
            print(f"{r['fit']:3d}%  {r['company'][:18]:18} {r['title'][:60]:60} | {br}")


if __name__ == "__main__":
    main()
