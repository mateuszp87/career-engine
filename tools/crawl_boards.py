"""Find thousands of company job boards from Common Crawl, then confirm each one with its public job API.

Common Crawl is a free, public archive of the web. Its URL index lists every page it saw at
boards.greenhouse.io/<company>, jobs.lever.co/<company>, jobs.ashbyhq.com/<company> and
jobs.smartrecruiters.com/<company>, which gives us the board names companies chose themselves.
We then ask each job system's public API whether the board is live, how many roles it has, and
(for Greenhouse) the company's real name. No scraping of job sites, no logins.

State lives in data/crawl_checked.csv so each run picks up where the last one stopped.
Results: data/crawl_found.csv (company, ats, board, open_roles, us_roles, student_roles).

    python tools/crawl_boards.py --max-check 4000
Run in GitHub Actions (the build box can't reach these hosts).
"""
import argparse, csv, json, os, re, sys, time
import concurrent.futures as cf
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
H = {"User-Agent": "career-engine job board finder (github.com/mateuszp87/career-engine)"}
sys.path.insert(0, ROOT)
from fetch import INTERN, NEWGRAD, ENTRY  # same student rules as the daily fetch  # noqa: E402

PATTERNS = {
    "Greenhouse": ["boards.greenhouse.io/*", "job-boards.greenhouse.io/*"],
    "Lever": ["jobs.lever.co/*"],
    "Ashby": ["jobs.ashbyhq.com/*"],
    "SmartRecruiters": ["jobs.smartrecruiters.com/*"],
    # Most mid-size and big traditional employers (banks, insurers, hospitals, manufacturers, retailers) post here
    "Workday": ["*.myworkdayjobs.com"],
}
WD_RX = re.compile(r"https?://([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com/(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_-]+)")
SKIP = {"embed", "api", "v1", "jobs", "job", "careers", "static", "assets", "favicon.ico", "robots.txt", "sitemap.xml", "search", "privacy"}
US_RX = re.compile(r"united states|\busa?\b|remote|, [A-Z]{2}\b|new york|san francisco|seattle|austin|boston|chicago|los angeles", re.I)


def collections(n=3):
    r = requests.get("https://index.commoncrawl.org/collinfo.json", headers=H, timeout=60)
    return [c["cdx-api"] for c in r.json()[:n]]


def index_get(api, params, timeout=180):
    """The public index throttles fast clients; go slow and back off hard when it pushes back."""
    for wait in (0, 30, 90, 240, 480):
        time.sleep(wait or 4)
        try:
            r = requests.get(api, params=params, headers=H, timeout=timeout)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
    return None


def slugs_from_index(api, pattern, max_pages, start_page=0):
    found = set()
    q = {"url": pattern, "output": "json"}
    if pattern.startswith("*."):
        q = {"url": pattern[2:], "matchType": "domain", "output": "json"}
    r = index_get(api, {**q, "showNumPages": "true"}, 120)
    try:
        pages = r.json().get("pages", 1) if r is not None else 0
    except ValueError:
        pages = 0
    if not pages:
        print(f"  index {pattern}: no answer, will retry next run", flush=True)
        return found, start_page, 0
    end = min(pages, start_page + max_pages)
    for page in range(start_page, end):
        for attempt in range(1):
            r = index_get(api, {**q, "fl": "url", "page": page})
            if r is None:
                print(f"  index {pattern}: stopped at page {page}, will resume there next run", flush=True)
                return found, page, pages
            if True:
                for line in r.text.splitlines():
                    try:
                        u = json.loads(line)["url"]
                    except (ValueError, KeyError):
                        continue
                    w = WD_RX.match(u)
                    if w:  # Workday board = host/tenant/site
                        if w.group(3).lower() not in SKIP | {"wday", "en-us", "login"}:
                            found.add(f"{w.group(1)}.{w.group(2)}.myworkdayjobs.com/{w.group(1)}/{w.group(3)}")
                        continue
                    m = re.match(r"https?://[^/]+/([A-Za-z0-9_.-]+)", u)
                    if m and m.group(1).lower() not in SKIP and not m.group(1).startswith("."):
                        found.add(m.group(1).lower() if "greenhouse" in u or "ashby" in u else m.group(1))
    return found, end, pages


def check(ats, slug):
    """Live board? Return (name, open, us, student) or None."""
    try:
        if ats == "Greenhouse":
            r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", headers=H, timeout=25)
            if r.status_code != 200:
                return None
            jobs = [(j.get("title", ""), (j.get("location") or {}).get("name", "")) for j in r.json().get("jobs", [])]
            meta = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}", headers=H, timeout=25)
            name = meta.json().get("name") if meta.status_code == 200 else slug
        elif ats == "Lever":
            r = requests.get(f"https://api.lever.co/v0/postings/{slug}", params={"mode": "json"}, headers=H, timeout=25)
            if r.status_code != 200 or not isinstance(r.json(), list):
                return None
            jobs = [(j.get("text", ""), (j.get("categories") or {}).get("location", "")) for j in r.json()]
            name = None
        elif ats == "Ashby":
            r = requests.get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}", headers=H, timeout=25)
            if r.status_code != 200:
                return None
            jobs = [(j.get("title", ""), j.get("location", "")) for j in r.json().get("jobs", [])]
            name = None
        elif ats == "Workday":
            host, tenant, site = slug.split("/")
            api_url = f"https://{host}/wday/cxs/{tenant}/{site}/jobs"
            r = requests.post(api_url, headers={**H, "Content-Type": "application/json"}, timeout=25,
                              json={"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": ""})
            if r.status_code != 200:
                return None
            d = r.json()
            total = d.get("total", 0)
            if not total:
                return None
            # A student-words search gives the student count without paging through thousands of roles
            s2 = requests.post(api_url, headers={**H, "Content-Type": "application/json"}, timeout=25,
                               json={"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": "intern"})
            interns = s2.json().get("total", 0) if s2.status_code == 200 else 0
            jobs = [(j.get("title", ""), j.get("locationsText", "")) for j in d.get("jobPostings", [])]
            jobs += [(j.get("title", ""), j.get("locationsText", "")) for j in (s2.json().get("jobPostings", []) if s2.status_code == 200 else [])]
            us = sum(1 for _, loc in jobs if US_RX.search(loc or "") or loc.endswith(" Locations"))
            student = max(interns, sum(1 for t, _ in jobs if INTERN.search(t) or NEWGRAD.search(t) or ENTRY.search(t)))
            titles = " | ".join(t for t, _ in jobs[:25])[:1500]
            return pretty(tenant), total, us, student, titles
        else:  # SmartRecruiters
            r = requests.get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings", params={"limit": 100}, headers=H, timeout=25)
            if r.status_code != 200:
                return None
            d = r.json()
            jobs = [(j.get("name", ""), ", ".join(filter(None, [(j.get("location") or {}).get("city"), (j.get("location") or {}).get("country")]))) for j in d.get("content", [])]
            name = (d.get("content") or [{}])[0].get("company", {}).get("name") if d.get("content") else None
    except (requests.RequestException, ValueError):
        return None
    if not jobs:
        return None
    us = sum(1 for _, loc in jobs if US_RX.search(loc or ""))
    student = sum(1 for t, _ in jobs if INTERN.search(t) or NEWGRAD.search(t) or ENTRY.search(t))
    titles = " | ".join(t for t, _ in jobs[:25])[:1500]
    return name or pretty(slug), len(jobs), us, student, titles


def pretty(slug):
    s = re.sub(r"(hq|inc|careers|jobs)$", "", slug, flags=re.I)
    s = re.sub(r"[-_.]+", " ", s).strip()
    return s.title() if s.islower() else s


def read(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-check", type=int, default=4000)
    ap.add_argument("--index-pages", type=int, default=8)
    ap.add_argument("--minutes", type=float, default=150, help="stop and save after this long, so later steps always run")
    a = ap.parse_args()
    t0 = time.time()
    out_of_time = lambda share: time.time() - t0 > a.minutes * 60 * share

    have = {(r["ats"], r["board"].lower()) for r in read(os.path.join(DATA, "feeds.csv"))}
    checked_path = os.path.join(DATA, "crawl_checked.csv")
    checked = {(r["ats"], r["board"]) for r in read(checked_path)}

    # Where each index read stopped last time, so every run reads new pages instead of starting over
    prog_path = os.path.join(DATA, "crawl_progress.csv")
    prog = {(r["index"], r["pattern"]): (int(r["next_page"]), int(r["pages"])) for r in read(prog_path)}
    cands = set()
    for api in collections():
        name = api.split("/")[-1]
        for ats, pats in PATTERNS.items():
            for p in pats:
                if out_of_time(0.5):
                    break  # leave the rest of the index for tomorrow; checking boards needs time too
                nxt, total = prog.get((name, p), (0, -1))
                if total >= 0 and nxt >= total:
                    continue  # read all of it already
                got, nxt, total = slugs_from_index(api, p, a.index_pages, nxt)
                if total:
                    prog[(name, p)] = (nxt, total)
                print(f"{name} {p}: {len(got)} boards (pages {nxt}/{total})", flush=True)
                cands |= {(ats, s) for s in got}
    with open(prog_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["index", "pattern", "next_page", "pages"])
        w.writeheader()
        w.writerows({"index": i, "pattern": p, "next_page": n, "pages": t} for (i, p), (n, t) in sorted(prog.items()))
    todo = sorted(c for c in cands if (c[0], c[1].lower()) not in have and c not in checked)[: a.max_check]
    print(f"{len(cands)} boards in the index, {len(todo)} new to check", flush=True)

    found_path = os.path.join(DATA, "crawl_found.csv")
    found = {(r["ats"], r["board"]): r for r in read(found_path)}

    def save():
        with open(found_path, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["company", "ats", "board", "open_roles", "us_roles", "student_roles", "titles"])
            w.writeheader()
            w.writerows(sorted(found.values(), key=lambda r: -int(r["open_roles"])))
        with open(checked_path, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["ats", "board"])
            w.writeheader()
            w.writerows({"ats": x, "board": y} for x, y in sorted(checked))

    # Check in chunks and save after each one, so a slow day still keeps what it found
    with cf.ThreadPoolExecutor(6) as ex:
        for i in range(0, len(todo), 300):
            if out_of_time(1):
                print(f"time budget reached after checking {i} boards; the rest wait for the next run", flush=True)
                break
            chunk = todo[i:i + 300]
            for (ats, slug), res in zip(chunk, ex.map(lambda c: check(*c), chunk)):
                checked.add((ats, slug))
                if res:
                    name, n, us, student, titles = res
                    found[(ats, slug)] = {"company": name, "ats": ats, "board": slug, "open_roles": n, "us_roles": us,
                                          "student_roles": student, "titles": titles}
            save()
    save()
    print(f"live boards found so far: {len(found)}", flush=True)


if __name__ == "__main__":
    main()
