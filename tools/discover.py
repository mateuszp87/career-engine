"""Find the public job board for each company in a list, and verify it belongs to that company.

    python tools/discover.py employers.csv found.csv [--column employer] [--limit 3000]

For each name it builds a few likely board IDs (ramp, ramp-network, ...) and tries Greenhouse,
Ashby, Lever, SmartRecruiters, Recruitee, and Breezy. A hit only counts when the board can be
tied to the company:
  - Greenhouse, SmartRecruiters, Recruitee, Breezy: the board's own company name matches
  - Ashby, Lever: the company name appears in at least a third of the posting descriptions
Boards with zero open jobs are skipped. Companies already in data/feeds.csv are skipped.
"""
import argparse, csv, os, re, sys, time, concurrent.futures as cf
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = requests.Session()
S.headers["User-Agent"] = "career-engine/0.1 (student project; finds public job boards)"

SUFFIX = re.compile(r"\b(incorporated|inc|llc|l\.?l\.?c|ltd|limited|corp|corporation|co|company|l\.?p|llp|plc|"
                    r"n\.?a|na|us|usa|u\.s\.a?|holdings?|group|the|of america|america|americas|services|"
                    r"technologies|technology|international|global|enterprises|partners|lp|pc|pllc|sa|ag|gmbh)\b\.?",
                    re.I)
COMMON = {"capital", "health", "financial", "systems", "solutions", "consulting", "digital", "data", "labs",
          "software", "bank", "first", "united", "national", "american", "general", "advanced", "new", "global"}


def clean(name):
    n = re.sub(r"\(.*?\)|d/?b/?a.*$|,.*$", "", name, flags=re.I)
    n = n.replace("&", " and ")
    n = SUFFIX.sub(" ", n)
    return re.sub(r"\s+", " ", re.sub(r"[^A-Za-z0-9 ]", " ", n)).strip().lower()


def slugs(name):
    c = clean(name)
    if not c:
        return [], c
    words = c.split()
    out = ["".join(words), "-".join(words)]
    if len(words) > 1 and len(words[0]) >= 5 and words[0] not in COMMON:
        out.append(words[0])
    return [s for s in dict.fromkeys(out) if len(s) >= 3], c


def same(a, b):
    a, b = clean(a or ""), clean(b or "")
    if not a or not b:
        return False
    ja, jb = a.replace(" ", ""), b.replace(" ", "")
    return ja == jb or ja.startswith(jb) or jb.startswith(ja)


def get(url, **kw):
    r = S.get(url, timeout=20, **kw)
    if r.status_code == 429:
        time.sleep(5)
        r = S.get(url, timeout=20, **kw)
    return r


def gh(s, name, cname):
    r = get(f"https://boards-api.greenhouse.io/v1/boards/{s}")
    if r.status_code != 200 or not same(r.json().get("name"), name):
        return None
    n = len(get(f"https://boards-api.greenhouse.io/v1/boards/{s}/jobs").json().get("jobs", []))
    return n and ("Greenhouse", n)


def ashby(s, name, cname):
    r = get(f"https://api.ashbyhq.com/posting-api/job-board/{s}")
    if r.status_code != 200:
        return None
    jobs = r.json().get("jobs", [])
    if not jobs:
        return None
    key = cname.split()[0] if len(cname.split()[0]) >= 4 else cname
    hits = sum(1 for j in jobs[:30] if key in (j.get("descriptionPlain") or "").lower())
    return hits >= max(1, len(jobs[:30]) // 3) and ("Ashby", len(jobs))


def lever(s, name, cname):
    r = get(f"https://api.lever.co/v0/postings/{s}?mode=json")
    if r.status_code != 200 or not isinstance(r.json(), list) or not r.json():
        return None
    jobs = r.json()
    key = cname.split()[0] if len(cname.split()[0]) >= 4 else cname
    hits = sum(1 for j in jobs[:30] if key in (j.get("descriptionPlain") or "").lower())
    return hits >= max(1, len(jobs[:30]) // 3) and ("Lever", len(jobs))


def smartr(s, name, cname):
    r = get(f"https://api.smartrecruiters.com/v1/companies/{s}/postings?limit=1")
    if r.status_code != 200:
        return None
    d = r.json()
    if not d.get("totalFound"):
        return None
    co = (d["content"][0].get("company") or {}).get("name", "")
    return same(co, name) and ("SmartRecruiters", d["totalFound"])


def recruitee(s, name, cname):
    r = get(f"https://{s}.recruitee.com/api/offers/")
    if r.status_code != 200:
        return None
    o = r.json().get("offers", [])
    return o and same(o[0].get("company_name"), name) and ("Recruitee", len(o))


def breezy(s, name, cname):
    r = get(f"https://{s}.breezy.hr/json")
    if r.status_code != 200:
        return None
    try:
        d = r.json()
    except ValueError:
        return None
    return isinstance(d, list) and d and same((d[0].get("company") or {}).get("name"), name) and ("Breezy", len(d))


SYSTEMS = [gh, ashby, lever, smartr, recruitee, breezy]


def probe(name):
    cands, cname = slugs(name)
    for s in cands:
        for fn in SYSTEMS:
            try:
                hit = fn(s, name, cname)
            except Exception:
                hit = None
            if hit:
                return {"name": name, "ats": hit[0], "board": s, "open": hit[1]}
    return {"name": name}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--column", default="employer")
    ap.add_argument("--limit", type=int, default=3000)
    a = ap.parse_args()
    with open(os.path.join(ROOT, "data", "feeds.csv"), newline="", encoding="utf-8") as f:
        feeds = list(csv.DictReader(f))
    have = {clean(f["company"]).replace(" ", "") for f in feeds} | {f["board"].lower() for f in feeds}
    with open(a.src, newline="", encoding="utf-8") as f:
        src = list(csv.DictReader(f))
    todo = []
    for r in src:
        c = clean(r[a.column]).replace(" ", "")
        if c and c not in have:
            todo.append(r)
            have.add(c)
        if len(todo) >= a.limit:
            break
    print(f"checking {len(todo)} companies", flush=True)
    found = []
    with cf.ThreadPoolExecutor(16) as ex:
        for i, res in enumerate(ex.map(probe, [r[a.column] for r in todo])):
            if res.get("ats"):
                found.append({**todo[i], **res})
            if (i + 1) % 250 == 0:
                print(f"  {i + 1} checked, {len(found)} found", flush=True)
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        cols = list(todo[0].keys()) + ["ats", "board", "open"] if todo else ["name"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(found)
    print(f"done: {len(found)} of {len(todo)} have a verified public board")


if __name__ == "__main__":
    main()
