"""Find each company's website so the site can show its logo.

For every company with open roles and no known domain, try the obvious addresses (its job-board name and its
own name, on .com/.io/.ai/.co/.org), load the home page, and keep the address only if the page's own title
or site name matches the company. Misses are remembered so they aren't retried every run.

    python tools/find_domains.py --minutes 20 --limit 1500
"""
import gzip
import argparse, csv, json, os, re, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
FOUND, TRIED = os.path.join(DATA, "domains_found.csv"), os.path.join(DATA, "domains_tried.csv")
UA = {"User-Agent": "GradRiseBot/1.0 (+https://gradrise.app; finds company sites for logos)"}
STOP = r"\b(inc|llc|ltd|corp|corporation|company|co|group|holdings|plc|se|ag|gmbh|the|us|usa)\b"
PARKED = re.compile(r"for sale|domain name|parked|buy this domain|coming soon|godaddy|sedo|hugedomains|squarespace - claim", re.I)
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())


def rows(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def candidates(name, board):
    core = norm(re.sub(STOP, " ", re.sub(r"\(.*?\)", " ", name.lower())))
    labels = []
    for lab in (norm(board), core, norm(name)):
        if 3 <= len(lab) <= 30 and lab not in labels:
            labels.append(lab)
    out = [f"{lab}.com" for lab in labels]
    out += [f"{labels[0]}.{t}" for t in ("io", "ai", "co", "org")] if labels else []
    return out[:7], core


def check(slug, name, board):
    cands, core = candidates(name, board)
    for d in cands:
        try:
            r = requests.get(f"https://{d}", headers=UA, timeout=7, allow_redirects=True, stream=True)
            if r.status_code != 200 or "html" not in r.headers.get("content-type", ""):
                continue
            html = r.raw.read(60000, decode_content=True).decode("utf-8", "ignore")
        except Exception:
            continue
        title = " ".join(re.findall(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)[:1])
        site = " ".join(re.findall(r'property=["\']og:site_name["\'][^>]*content=["\']([^"\']+)', html, re.I)[:1])
        text = norm(title + " " + site)
        if not text or PARKED.search(title):
            continue
        # The page has to call itself by the company's name
        if len(core) >= 4 and core in text or (len(core) >= 3 and text.startswith(core)):
            final = re.sub(r"^www\.", "", requests.utils.urlparse(r.url).netloc.lower())
            return slug, final if norm(final.split(".")[0]) in (core, norm(d.split(".")[0])) else d
    return slug, ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=20)
    ap.add_argument("--limit", type=int, default=1500)
    a = ap.parse_args()
    companies = json.load(open(os.path.join(ROOT, "web", "data", "companies.json"), encoding="utf-8"))
    companies = list(companies.values()) if isinstance(companies, dict) else companies
    jobs = json.load(gzip.open(os.path.join(ROOT, "web", "data", "jobs.json.gz"), "rt", encoding="utf-8"))
    open_roles = Counter(j["companySlug"] for j in jobs)
    boards = {norm(r["company"]): r.get("board", "") for r in rows(os.path.join(DATA, "feeds.csv"))}
    found = {r["slug"]: r["domain"] for r in rows(FOUND)}
    tried = {r["slug"] for r in rows(TRIED)}
    known = {r["slug"] for r in rows(os.path.join(DATA, "domains.csv"))}
    todo = [c for c in companies if not c.get("domain") and c["slug"] not in found and c["slug"] not in tried and c["slug"] not in known
            and c.get("source") not in ("USAJOBS", "NYC") and open_roles[c["slug"]]]
    todo.sort(key=lambda c: -open_roles[c["slug"]])
    todo = todo[: a.limit]
    print(f"{len(todo)} companies to look up")
    stop = time.time() + a.minutes * 60
    new = 0
    with ThreadPoolExecutor(16) as ex:
        futs = [ex.submit(check, c["slug"], c["name"].strip(), boards.get(norm(c["name"]), "")) for c in todo]
        for f in as_completed(futs):
            slug, dom = f.result()
            if dom:
                found[slug] = dom
                new += 1
            else:
                tried.add(slug)
            if time.time() > stop:
                for g in futs:
                    g.cancel()
                break
    for path, header, data in ((FOUND, ["slug", "domain"], sorted(found.items())), (TRIED, ["slug"], [[s] for s in sorted(tried)])):
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            w.writerows(data)
    print(f"found {new} new sites, {len(found)} total, {len(tried)} not found")


if __name__ == "__main__":
    sys.exit(main())
