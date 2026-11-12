"""Backfill past hiring timing from the Internet Archive (Wayback Machine).

For each company's public job board, look at roughly monthly saved copies going back a few
years and record which student-level titles were listed on each date. A title first showing up
in a snapshot means it was posted *by* that date (the archive doesn't catch the exact day).

Runs in GitHub Actions (needs open internet). Uses the archive's official CDX API, one request
at a time with a pause, and an honest User-Agent.

Output: data/history_archive.csv  (company, ats, board, snapshot, title, level, paths)
        data/history_summary.csv  (company, path, level, year, first_seen_by)
"""
import csv, html, json, os, re, sys, time
from collections import defaultdict
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from tag import level_of, paths_of  # noqa: E402

DATA = os.path.join(ROOT, "data")
H = {"User-Agent": "career-engine hiring-season research (github.com/mateuszp87/career-engine)"}
SINCE = os.environ.get("WAYBACK_SINCE", "2023")
LIMIT = int(os.environ.get("WAYBACK_COMPANIES", "50"))
PAUSE = 1.5

BOARD_URLS = {
    "Greenhouse": ["boards.greenhouse.io/{b}", "job-boards.greenhouse.io/{b}"],
    "Lever": ["jobs.lever.co/{b}"],
    "Ashby": ["jobs.ashbyhq.com/{b}"],
}
TITLE_RX = {
    "Greenhouse": [re.compile(r'<div class="opening"[^>]*>\s*<a[^>]*>([^<]+)</a>', re.I),
                   re.compile(r'class="body body--medium"[^>]*>([^<]+)<', re.I)],
    "Lever": [re.compile(r'data-qa="posting-name"[^>]*>([^<]+)<', re.I)],
    "Ashby": [re.compile(r'"title"\s*:\s*"([^"]{4,120})"')],
}


def get(endpoint, params=None):
    for attempt in range(4):
        try:
            r = requests.get(endpoint, params=params, headers=H, timeout=60)
            if r.status_code in (429, 502, 503, 504):
                time.sleep(10 * (attempt + 1))
                continue
            return r
        except requests.RequestException:
            time.sleep(5 * (attempt + 1))
    return None


def snapshots(url):
    r = get("https://web.archive.org/cdx/search/cdx", {"url": url, "output": "json", "from": SINCE,
            "filter": "statuscode:200", "collapse": "timestamp:6", "fl": "timestamp,original"})
    time.sleep(PAUSE)
    if not r or r.status_code != 200 or not r.text.strip():
        return []
    rows = r.json()
    return rows[1:] if rows and rows[0][0] == "timestamp" else rows


def titles(ats, page):
    out = set()
    for rx in TITLE_RX[ats]:
        for t in rx.findall(page):
            t = re.sub(r"\s+", " ", html.unescape(t)).strip()
            if 3 < len(t) < 140:
                out.add(t)
    return out


def pick_companies():
    feeds = {(f["ats"], f["board"]): f for f in csv.DictReader(open(os.path.join(DATA, "feeds.csv"), encoding="utf-8"))}
    tags = {t["key"]: t for t in csv.DictReader(open(os.path.join(DATA, "tags.csv"), encoding="utf-8"))}
    score = defaultdict(int)
    for k, t in tags.items():
        ats, board = k.split(":")[0], k.split(":")[1]
        if ats in BOARD_URLS and t["level"] and t["paths"] and "eng" not in t["paths"]:
            score[(ats, board)] += 1
    want = os.environ.get("WAYBACK_ONLY", "")
    if want:
        names = {w.strip().lower() for w in want.split(",")}
        return [f for f in feeds.values() if f["company"].lower() in names and f["ats"] in BOARD_URLS]
    top = sorted(score, key=score.get, reverse=True)[:LIMIT]
    return [feeds[k] for k in top if k in feeds]


def main():
    comps = pick_companies()
    print(f"checking {len(comps)} companies since {SINCE}")
    out, done = [], set()
    path = os.path.join(DATA, "history_archive.csv")
    if os.path.exists(path):
        out = list(csv.DictReader(open(path, encoding="utf-8")))
        done = {(r["ats"], r["board"], r["snapshot"]) for r in out}
    found_any = 0
    for f in comps:
        n_snap = n_titles = 0
        for pattern in BOARD_URLS[f["ats"]]:
            for ts, original in snapshots(pattern.format(b=f["board"])):
                day = f"{ts[:4]}-{ts[4:6]}-{ts[6:8]}"
                if (f["ats"], f["board"], day) in done:
                    continue
                r = get(f"https://web.archive.org/web/{ts}id_/{original}")
                time.sleep(PAUSE)
                if not r or r.status_code != 200:
                    continue
                n_snap += 1
                for t in titles(f["ats"], r.text):
                    lvl = level_of(t)
                    if not lvl:
                        continue
                    n_titles += 1
                    out.append({"company": f["company"], "ats": f["ats"], "board": f["board"], "snapshot": day,
                                "title": t, "level": lvl, "paths": ", ".join(paths_of(t, "", f["path_ids"]))})
                done.add((f["ats"], f["board"], day))
        found_any += n_titles > 0
        print(f"  {f['company']}: {n_snap} snapshots, {n_titles} student titles")
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, ["company", "ats", "board", "snapshot", "title", "level", "paths"])
        w.writeheader()
        w.writerows(sorted(out, key=lambda r: (r["company"], r["snapshot"], r["title"])))

    # Earliest snapshot each year where a path + level showed up = "posted by" date
    first = {}
    for r in out:
        for p in [x.strip() for x in r["paths"].split(",") if x.strip()] or ["(untagged)"]:
            k = (r["company"], p, r["level"], r["snapshot"][:4])
            if k not in first or r["snapshot"] < first[k]:
                first[k] = r["snapshot"]
    with open(os.path.join(DATA, "history_summary.csv"), "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["company", "path", "level", "year", "first_seen_by"])
        for (c, p, l, y), d in sorted(first.items()):
            w.writerow([c, p, l, y, d])
    print(f"done: {found_any} of {len(comps)} companies had student titles in the archive; "
          f"{len(out)} title sightings, {len(first)} company/path/level/year firsts")


if __name__ == "__main__":
    main()
