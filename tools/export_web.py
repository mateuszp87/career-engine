"""Export the engine's data into the JSON files the website reads (web/data/).

    python tools/export_web.py

This is the bridge until the data moves to Supabase: the site reads these files at build and
request time. Only student roles are exported (intern, new grad, entry), with their tags,
plus the path map, company facts, and DOL salary and sponsorship data.
"""
import csv
import csv, datetime, glob, gzip, json, os, re, sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from jobstore import read_jobs  # noqa: E402
import openings  # noqa: E402
from descshards import write_desc_shards  # noqa: E402
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "web", "data")


def load(name):
    with open(os.path.join(DATA, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def split(s):
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def clean_name(n):
    n = re.sub(r"\b(inc|llc|l\.?l\.?c|ltd|corp|corporation|co|company|l\.?p|llp|n\.?a|holdings?|group|services|"
               r"the|us|usa|u\.s\.)\b\.?", " ", n.lower().replace("&", "and"))
    return re.sub(r"[^a-z0-9]", "", n)


SUFFIX = re.compile(r"\s*(?:[-|–]\s*)?(?:careers?(?:'s)?(?: page| site)?|campus recruiting|recruiting|-?jobs)\s*$", re.I)


def squash(x):
    return re.sub(r"[^a-z0-9]", "", x.lower().replace("&", "and"))


def pretty_names(names, texts, known_rows):
    """Readable company names. Many boards only give a slug ("Cvshealth", "Fifththird"), some add "Careers page"
    or stray spaces. A widely known firm takes its hand-kept name; otherwise the way the company writes its own
    name in its postings ("CVS Health") wins when it squashes to the same letters."""
    known = {}
    for r in known_rows:
        for n in [r["name"], *[a for a in (r.get("aliases") or "").split("|") if a]]:
            known.setdefault(squash(n), r["name"])
    hand = {r["name"]: r["display"] for r in load("company_names.csv")} if os.path.exists(os.path.join(DATA, "company_names.csv")) else {}
    out = {}
    for name in names:
        if name.strip() in hand:  # hand fixes in data/company_names.csv win
            out[name] = hand[name.strip()]
            continue
        n = SUFFIX.sub("", re.sub(r"\s+", " ", name).strip()).strip(" -|") or name.strip()
        if squash(n) in known:
            out[name] = known[squash(n)]
            continue
        looks_slug = bool(re.fullmatch(r"[A-Z]?[a-z0-9]{6,}", n)) or n.islower()
        if looks_slug and texts.get(name):
            target = {squash(n), squash(re.sub(r"(hr|inc|corp|careers|group|usa)$", "", n.lower()))}
            seen = Counter()
            for m in re.finditer(r"\b[A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z&][A-Za-z0-9&.'-]*){0,3}", texts[name]):
                words = m.group(0).split()
                for k in range(1, len(words) + 1):  # "At CVS Health we" -> try "CVS", "CVS Health"
                    cand = " ".join(words[:k])
                    if squash(cand) in target:
                        seen[cand] += 1
            if seen:
                best = seen.most_common(1)[0][0]
                if best.lower() != best:
                    n = best
        out[name] = n
    return out


def tidy_location(loc):
    """Drop map coordinates and pipe clutter, and cap very long lists of places."""
    loc = re.sub(r"\|\s*-?\d{1,3}\.\d{3,}", "", loc or "")
    loc = re.sub(r"\s*\|\s*", " | ", re.sub(r"\s+", " ", loc)).strip(" |;,")
    if len(loc) > 70:
        parts = [x.strip() for x in re.split(r"\s*[;|]\s*", loc) if x.strip()]
        if len(parts) > 1:
            loc = f"{parts[0]} + {len(parts) - 1} more"
        else:
            loc = loc[:67].rsplit(" ", 1)[0] + "..."
    return loc


def main():
    os.makedirs(OUT, exist_ok=True)
    jobs = {r["key"]: r for r in read_jobs() if not r["closed_on"]}
    tags = {t["key"]: t for t in load("tags.csv")}
    feeds = load("feeds.csv")
    meta = {f["company"]: f for f in feeds}
    # Size by how many roles a company has open across its whole board. Hand labels were mostly blank or
    # "Growth", so almost nothing showed as mid-size. Open roles is a fair, always-current stand-in.
    health = {h["company"]: int(h["open"] or 0) for h in load("feed_health.csv")} if os.path.exists(os.path.join(DATA, "feed_health.csv")) else {}
    # Big employers often post fewer roles than their size suggests, so a hand "Large" label or a big
    # visa-filing history (public Labor Dept data) wins over the open-role count.
    filings = {}
    if os.path.exists(os.path.join(DATA, "dol_employers.csv")):
        for r in load("dol_employers.csv"):
            k = clean_name(r["employer"])
            filings[k] = max(filings.get(k, 0), int(r["business_filings"] or 0))
    def size_of(company):
        hand = meta.get(company, {}).get("size", "")
        if hand == "Large" or filings.get(clean_name(company), 0) >= 300:
            return "Large"
        n = health.get(company)
        if n is None:
            return hand
        return "Startup" if n < 15 else "Growth" if n < 80 else "Mid" if n < 500 else "Large"
    for f in feeds:
        f["size"] = size_of(f["company"]) or f["size"]

    # Descriptions saved for student roles (newest file wins)
    desc = {}
    for p in sorted(glob.glob(os.path.join(DATA, "descriptions", "*.jsonl.gz"))):
        with gzip.open(p, "rt", encoding="utf-8") as f:
            for line in f:
                d = json.loads(line)
                if d.get("description"):
                    desc[d["key"]] = d["description"][:8000]

    # Tracking start per company, so "new" means new since we started watching it
    tracked = {}
    history = read_jobs()
    for r in history:
        c = r["company"]
        if r["first_seen"] and (c not in tracked or r["first_seen"] < tracked[c]):
            tracked[c] = r["first_seen"]
    data_day = max((r["first_seen"] for r in history if r["first_seen"]), default="")

    # Same company + same title under a different posting ID = the company took it down and put it back up.
    # Copies posted the same day (one per city) are not reposts; only earlier copies count.
    def title_key(t):
        t = re.sub(r"\((?:req|job|id)[^)]*\)|\b(?:req|r|jr)[-#]?\d{3,}\b|\b(?!20\d\d\b)\d{4,}\b", " ", (t or "").lower())
        return re.sub(r"[^a-z0-9]+", " ", t).strip()
    first_by_title = {}
    for r in history:
        g = (r["company"], title_key(r["title"]))
        d = r["first_seen"] or "9999"
        if g not in first_by_title or d < first_by_title[g][0]:
            first_by_title[g] = (d, r["key"])
    copies = Counter((r["company"], title_key(r["title"]), r["first_seen"]) for r in history)
    earlier = Counter()
    for (c, tk, d), n in copies.items():
        earlier[(c, tk)] += 1

    def days(a, b):
        try:
            return (datetime.date.fromisoformat(a[:10]) - datetime.date.fromisoformat(b[:10])).days
        except ValueError:
            return 0

    def freshness(j):
        """new = first time this role exists; repost = it was up before under another ID or came back after closing;
        old = the company lists it as posted weeks before we first saw it."""
        g = (j["company"], title_key(j["title"]))
        first_day, first_key = first_by_title.get(g, (j["first_seen"], j["key"]))
        reposted = int(j["reopened"] or 0) >= 1 or (first_day < j["first_seen"] and first_key != j["key"])
        posted = (j.get("posted") or "")[:10]
        first_posted = min(x for x in (posted, first_day, j["first_seen"]) if x and x != "9999") if (posted or first_day) else j["first_seen"]
        if reposted:
            return "repost", first_posted, max(earlier[g] - 1, int(j["reopened"] or 0), 1)
        if posted and j["first_seen"] and days(j["first_seen"], posted) > 21:
            return "old", first_posted, 0
        if j["first_seen"] > tracked.get(j["company"], "9999") and days(data_day, j["first_seen"]) <= 7:
            return "new", first_posted, 0
        return "", first_posted, 0

    exp = {e["key"]: e for e in load("experience.csv")} if os.path.exists(os.path.join(DATA, "experience.csv")) else {}
    facts = {}
    if os.path.exists(os.path.join(DATA, "job_facts.csv")):
        for f in load("job_facts.csv"):
            facts.setdefault(f["key"], {})[f["field"]] = [f["value"], f["source_sentence"]]
    US = ("US", "US + Non-US", "Remote")
    from tools.close_dates import CloseModel
    closer = CloseModel(history, {k: t["level"] for k, t in tags.items()}, load("seasons.csv"), data_day)

    out_jobs, descs = [], {}
    for k, t in tags.items():
        j = jobs.get(k)
        reach = t.get("reach", "student" if t["level"] else "")
        if not j or not reach:
            continue
        if not t["level"]:
            # Roles without a student label come in when we know the field, they're in the US, and they're gettable
            if not split(t["paths"]) or t["region"] not in US:
                continue
        jid = re.sub(r"[^A-Za-z0-9]+", "-", k).strip("-")[-80:]
        out_jobs.append({
            "id": jid, "company": j["company"], "companySlug": slug(j["company"]), "title": j["title"],
            "level": t["level"], "degree": t["degree"], "paths": split(t["paths"]), "region": t["region"],
            "term": t["term"], "classYear": t["class_year"], "location": j["location"],
            "department": j["department"], "firstSeen": j["first_seen"], "posted": j["posted"],
            "closes": j.get("closes", ""), "url": j["url"], "reopened": int(j["reopened"] or 0),
            **dict(zip(("freshness", "firstPosted", "reposts"), freshness(j))),
            "industry": meta.get(j["company"], {}).get("industry", "Federal Government" if j["ats"] == "USAJOBS" else ""),
            "size": size_of(j["company"]),
            "source": j["ats"],
            "reach": reach, "years": t.get("years", ""),
            "yearsQuote": exp.get(k, {}).get("sentence", ""),
            "facts": {fk: fv for fk, fv in facts.get(jid, {}).items()},
        })
        out_jobs[-1]["isNew"] = out_jobs[-1]["freshness"] == "new"
        out_jobs[-1]["closeEst"] = closer.estimate(out_jobs[-1], out_jobs[-1]["facts"], desc.get(k, ""))
        if k in desc:
            descs[jid] = desc[k]

    paths = []
    for p in load("paths.csv"):
        paths.append({"id": p["id"], "name": p["name"], "family": p["family"], "adjacent": split(p["adjacent"]),
                      "searchTerms": split(p["search_terms"]), "resumeSignals": split(p["resume_signals"])})
    seasons = load("seasons.csv")

    dol = {}
    for e in load("dol_employers.csv"):
        dol[clean_name(e["employer"])] = e
    companies = {}
    for f in feeds:
        c = f["company"]
        d = dol.get(clean_name(c), {})
        companies[slug(c)] = {
            "name": c, "slug": slug(c), "size": f["size"], "industry": f["industry"], "paths": split(f["path_ids"]),
            "source": f["ats"], "entrySalary": d.get("median_entry_salary", ""),
            "visaFilings": d.get("business_filings", ""), "entryFilings": d.get("entry_level_filings", ""),
        }
    # Hiring timeline: when each company posted student roles, month by month, across everything we've tracked
    # (open and closed). Uses the company's own posted date when it gives one, so it reaches back before we started.
    timeline = {}
    for r in history:
        t = tags.get(r["key"])
        if not t or not t.get("level"):
            continue
        m = ((r.get("posted") or "")[:7] or r["first_seen"][:7])
        if len(m) == 7 and m >= "2024-01":
            timeline.setdefault(slug(r["company"]), Counter())[(m, t["level"])] += 1
    for sl, cnt in timeline.items():
        if sl in companies:
            months = sorted({m for m, _ in cnt})
            companies[sl]["timeline"] = [[m, cnt[(m, "intern")], cnt[(m, "new_grad")], cnt[(m, "entry")]] for m in months]
    # Widely known firms students apply to (data/known_firms.csv, hand-kept): they make up the Big firms tab
    squash = lambda x: re.sub(r"[^a-z0-9]", "", x.lower().replace("&", "and"))
    known_by = {}
    for r in load("known_firms.csv"):
        for n in [r["name"], *[a for a in (r.get("aliases") or "").split("|") if a]]:
            known_by.setdefault(squash(n), r["group"])
    matched = 0
    for c in companies.values():
        g = known_by.get(squash(c["name"])) or known_by.get(squash(c["slug"]))
        if g:
            c["known"] = g
            matched += 1
    print(f"{matched} companies matched the known-firms list")
    # When each company usually opens its intern and new-grad roles, from past seasons
    opens = openings.build(history, {k: t["level"] for k, t in tags.items()}, slug, DATA,
                           datetime.date.fromisoformat(data_day) if data_day else datetime.date.today())
    for sl, o in opens.items():
        if sl in companies:
            companies[sl]["openings"] = o
    for j in out_jobs:  # agencies from USAJOBS get a company page too
        companies.setdefault(j["companySlug"], {"name": j["company"], "slug": j["companySlug"], "size": "Large",
                                                "industry": j["industry"], "paths": [], "source": j["source"],
                                                "entrySalary": "", "visaFilings": "", "entryFilings": ""})

    # Company website, for logos: a curated list first, then a domain the postings themselves mention
    known = {}
    for name in ("domains_found.csv", "domains.csv"):  # found by tools/find_domains.py, then the hand-checked list wins
        if os.path.exists(os.path.join(DATA, name)):
            known.update({r["slug"]: r["domain"] for r in load(name)})
    dom_rx = re.compile(r"\b(?:https?://)?(?:www\.|careers\.|jobs\.)?([a-z0-9-]{2,40}\.(?:com|io|ai|co|org|xyz|net|finance|tech|app|dev))\b", re.I)
    norm = lambda x: re.sub(r"[^a-z0-9]", "", x.lower())
    seen_dom = {}
    for j in out_jobs:
        for d in dom_rx.findall(descs.get(j["id"], "")):
            seen_dom.setdefault(j["companySlug"], Counter())[d.lower()] += 1
    for sl, c in companies.items():
        dom = known.get(sl, "")
        if not dom and sl in seen_dom:
            n = norm(c["name"])
            for d, _ in seen_dom[sl].most_common(8):
                lab = norm(d.split(".")[0])
                if len(lab) >= 3 and (lab == n or (n.startswith(lab) and len(lab) >= 5) or (lab.startswith(n) and len(n) >= 4)):
                    dom = d
                    break
        c["domain"] = dom
    for j in out_jobs:
        j["domain"] = companies.get(j["companySlug"], {}).get("domain", "")
    # Real places with coordinates, so students can search any US city or state with a radius
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import geo
    city_count = Counter()
    for j in out_jobs:
        pl = geo.places(j["location"]) or geo.places_from_url(j["url"])
        j["geo"] = [[p[2], p[3]] for p in pl[:8]]
        j["places"] = [f"{p[0]}, {p[1]}" for p in pl[:8]]
        j["states"] = sorted({p[1] for p in pl} | set(geo.states_in(j["location"])))
        j["countries"] = geo.countries(j["location"], pl) or (["United States"] if j["region"] in ("US", "Remote") else [])
        for p in pl:
            city_count[(p[0], p[1])] += 1
    with open(os.path.join(ROOT, "web", "src", "lib", "countries.json"), "w", encoding="utf-8") as fh:
        json.dump({c: w for c, w in geo.WORLD.items()}, fh, ensure_ascii=False)
    cities = []
    with open(os.path.join(DATA, "us_cities.csv"), newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            cities.append([r["city"], r["state"], float(r["lat"]), float(r["lng"]), city_count.get((r["city"], r["state"]), 0)])
    cities.sort(key=lambda c: (-c[4], c[0]))
    pub = os.path.join(ROOT, "web", "public")
    with open(os.path.join(pub, "us-cities.json"), "w", encoding="utf-8") as fh:
        json.dump(cities, fh, separators=(",", ":"))

    # Skills the posting asks for, from the shared list the resume reader uses too
    with open(os.path.join(DATA, "skills.json"), encoding="utf-8") as fh:
        skills = {k: re.compile(v, re.I) for k, v in json.load(fh).items()}
    for j in out_jobs:
        t = descs.get(j["id"], "")
        j["skills"] = [k for k, rx in skills.items() if rx.search(t)] if t else []

    # Class year the posting states in its text, when the title didn't say. The quote decides over the value:
    # "Penultimate year student (Class of 2028)" is 2028, and "graduate in fall 2027 or spring 2028" is the
    # spring class, 2028, since that's when most students who qualify finish.
    for j in out_jobs:
        cy, quote = (j["facts"].get("class_year") or ["", ""])[:2] if j["facts"].get("class_year") else ("", "")
        q = quote or ""
        named = re.search(r"class of (20\d\d)", q, re.I)
        years = sorted(set(re.findall(r"\b(20[2-3]\d)\b", q))) if re.search(r"graduat|class|degree|complet", q, re.I) else []
        if named:
            cy = named.group(1)
        elif len(years) >= 2 and int(years[-1]) - int(years[0]) == 1:
            cy = years[-1]
        if not j["classYear"] and re.fullmatch(r"20\d\d", cy or ""):
            j["classYear"] = cy

    # Widely known firms filed under the catch-all industry get the one their group says
    GROUP_INDUSTRY = {"Investment banking": "Investment Banking & Capital Markets", "Consulting": "Professional Services (Big 4 & Advisory)",
                      "Consulting (MBB)": "Professional Services (Big 4 & Advisory)", "Big 4": "Professional Services (Big 4 & Advisory)",
                      "Asset management": "Investment Management", "Private equity": "Investment Management", "Venture capital": "Investment Management",
                      "Trading and hedge funds": "Investment Management", "Payments and fintech": "Fintech & Payments",
                      "Crypto": "Crypto & Web3", "Insurance": "Insurance", "Exchanges and data": "Investment Banking & Capital Markets",
                      "Healthcare": "Healthcare & Life Sciences", "Industrial and auto": "Industrials & Manufacturing",
                      "Consumer and retail": "Retail & E-commerce", "Media and entertainment": "Media & Entertainment",
                      "Telecom": "Telecom", "AI": "AI", "Tech": "Enterprise Software", "Big Tech": "Big Tech"}
    fixed_ind = {}
    for c in companies.values():
        want = GROUP_INDUSTRY.get(c.get("known") or "")
        if want and c.get("industry") in ("", None, "Startups & Venture-Backed Tech", "Other"):
            # use the closest label we already use, so filters and pages stay consistent
            fixed_ind[c["name"]] = c["industry"] = want
    for j in out_jobs:
        if j["company"] in fixed_ind:
            j["industry"] = fixed_ind[j["company"]]
    print(f"gave {len(fixed_ind)} well-known firms their real industry")

    # Hand-checked industries for the companies students see most (data/industry_fixes.csv). Wins over everything
    # above. A blank industry means a job board or staffing agency, kept out of industry filters.
    fix_path = os.path.join(DATA, "industry_fixes.csv")
    if os.path.exists(fix_path):
        with open(fix_path, encoding="utf-8") as f:
            hand = {r["company"]: r["industry"] for r in csv.DictReader(f)}
        for c in companies.values():
            if c["name"] in hand:
                c["industry"] = hand[c["name"]]
        for j in out_jobs:
            if j["company"] in hand:
                j["industry"] = hand[j["company"]]
        print(f"applied {len(hand)} hand-checked industries")

    # Readable company names (slug stays the same, so links don't break)
    texts = {}
    for j in out_jobs:
        if len(texts.get(j["company"], "")) < 20000 and j["id"] in descs:
            texts[j["company"]] = texts.get(j["company"], "") + " " + descs[j["id"]][:4000]
    names = pretty_names({j["company"] for j in out_jobs} | {c["name"] for c in companies.values()}, texts, load("known_firms.csv"))
    renamed = sum(1 for a, b in names.items() if a != b)
    for j in out_jobs:
        j["company"] = names.get(j["company"], j["company"])
        j["location"] = tidy_location(j["location"])
    for c in companies.values():
        c["name"] = names.get(c["name"], c["name"])
    # Checked LinkedIn page addresses (tools/linkedin_pages.py, from Wikidata): lets job pages open the company's
    # real page and its current employees, instead of a keyword search
    if os.path.exists(os.path.join(DATA, "linkedin_pages.csv")):
        li = {r["name"]: r["li"] for r in load("linkedin_pages.csv")}
        for c in companies.values():
            if c["name"] in li:
                c["li"] = li[c["name"]]

    # The same role listed twice (same company, title and place) shows once: the earliest copy stays
    out_jobs.sort(key=lambda j: (j["firstSeen"] or "9999", j["id"]))
    seen, kept = set(), []
    for j in out_jobs:
        k = (j["companySlug"], title_key(j["title"]), j["location"].lower())
        if k in seen:
            descs.pop(j["id"], None)
            continue
        seen.add(k)
        kept.append(j)
    print(f"renamed {renamed} companies, dropped {len(out_jobs) - len(kept)} duplicate listings")
    out_jobs = kept

    runs = load("runs.csv")
    stats = {"asOf": runs[-1]["date"], "openRoles": int(runs[-1]["open"]), "studentRoles": len(out_jobs),
             "companies": len({f["company"] for f in feeds})}

    write_desc_shards(descs, OUT, {j["id"]: j["companySlug"] for j in out_jobs})
    old_single = os.path.join(OUT, "descriptions.json.gz")
    if os.path.exists(old_single):
        os.remove(old_single)
    # Recruiting playbooks are written by hand (data/playbooks.json) and shipped as they are
    with open(os.path.join(DATA, "playbooks.json"), encoding="utf-8") as f:
        playbooks = json.load(f)
    for name, obj in [("jobs", out_jobs), ("paths", paths), ("seasons", seasons), ("companies", companies), ("stats", stats), ("playbooks", playbooks)]:
        # The two big files ship gzipped: GitHub refuses any file over 100 MB
        if name in ("descriptions", "jobs"):
            with gzip.open(os.path.join(OUT, f"{name}.json.gz"), "wt", encoding="utf-8", compresslevel=6) as f:
                json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
            old = os.path.join(OUT, f"{name}.json")
            if os.path.exists(old):
                os.remove(old)
            continue
        with open(os.path.join(OUT, f"{name}.json"), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(out_jobs)} roles ({sum(1 for j in out_jobs if j['reach'] in ('open', 'stretch') and not j['level'])} without a student label), {len(descs)} with descriptions, {len(companies)} companies, "
          f"{len(paths)} paths")


if __name__ == "__main__":
    main()
