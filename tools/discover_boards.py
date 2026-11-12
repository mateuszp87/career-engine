"""Check which companies in data/candidates.txt have a public Greenhouse, Lever or Ashby job board.

Guesses board names from the company name, asks each system's public job API, and writes
data/discovered.csv (company, ats, board, open_roles). Honest User-Agent, one request at a time.
Run in GitHub Actions (the build box can't reach these sites):  python tools/discover_boards.py
"""
import csv, os, re, time
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
H = {"User-Agent": "career-engine job feed checker (github.com/mateuszp87/career-engine)", "Accept": "application/json"}


def slugs(name):
    base = re.sub(r"\.(com|ai|io)$", "", name.lower().replace("&", "and"))
    a = re.sub(r"[^a-z0-9]", "", base)
    b = re.sub(r"[^a-z0-9]+", "-", base).strip("-")
    out = [a, b, a + "hq", a + "inc", a + "labs"]
    return list(dict.fromkeys(s for s in out if s))


def count(ats, s):
    try:
        if ats == "Greenhouse":
            r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{s}/jobs", headers=H, timeout=20)
            return len(r.json().get("jobs", [])) if r.status_code == 200 else 0
        if ats == "Lever":
            r = requests.get(f"https://api.lever.co/v0/postings/{s}", params={"mode": "json"}, headers=H, timeout=20)
            return len(r.json()) if r.status_code == 200 and isinstance(r.json(), list) else 0
        if ats == "Ashby":
            r = requests.get(f"https://api.ashbyhq.com/posting-api/job-board/{s}", headers=H, timeout=20)
            return len(r.json().get("jobs", [])) if r.status_code == 200 else 0
    except (requests.RequestException, ValueError):
        return 0
    finally:
        time.sleep(0.25)
    return 0


def norm(x):
    return re.sub(r"[^a-z0-9]", "", x.lower().replace("&", "and"))


def same_company(name, board_name, slug):
    """Only trust a board when it clearly belongs to this company, so a generic slug can't add the wrong one."""
    a = norm(name)
    if board_name:
        b = norm(board_name)
        return a == b or (len(a) >= 5 and (a in b or b in a))
    return len(a) >= 6 and norm(slug) in (a, a + "hq", a + "inc")


def board_name(ats, slug):
    if ats != "Greenhouse":
        return ""
    try:
        r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}", headers=H, timeout=20)
        return r.json().get("name", "") if r.status_code == 200 else ""
    except (requests.RequestException, ValueError):
        return ""


def main():
    """data/candidates.csv (company, industry, paths) -> confirmed boards appended to data/feeds.csv."""
    cpath = os.path.join(ROOT, "data", "candidates.csv")
    feeds_path = os.path.join(ROOT, "data", "feeds.csv")
    feeds = list(csv.DictReader(open(feeds_path, newline="", encoding="utf-8")))
    have = {norm(f["company"]) for f in feeds} | {norm(f["board"]) for f in feeds}
    cands = [r for r in csv.DictReader(open(cpath, newline="", encoding="utf-8")) if norm(r["company"]) not in have]
    added = []
    for c in cands:
        best = None
        for sl in slugs(c["company"]):
            for ats in ("Greenhouse", "Ashby", "Lever"):
                n = count(ats, sl)
                if n and (best is None or n > best[2]):
                    best = (ats, sl, n)
            if best:
                break
        ok = bool(best) and same_company(c["company"], board_name(best[0], best[1]), best[1])
        print(f"{c['company']}: {best if best else 'not found'}{'' if ok or not best else ' (skipped: not clearly theirs)'}", flush=True)
        if ok:
            added.append({"company": c["company"], "size": "", "industry": c["industry"], "path_ids": c["paths"], "ats": best[0], "board": best[1]})
    if added:
        fields = list(feeds[0].keys())
        with open(feeds_path, "a", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
            w.writerows(added)
    print(f"added {len(added)} of {len(cands)} candidates")


def main_old():
    names = [l.strip() for l in open(os.path.join(ROOT, "data", "candidates.txt")) if l.strip()]
    rows = []
    for n in names:
        best = None
        for s in slugs(n):
            for ats in ("Greenhouse", "Ashby", "Lever"):
                c = count(ats, s)
                if c and (best is None or c > best[2]):
                    best = (ats, s, c)
            if best:
                break
        print(f"{n}: {best if best else 'not found'}", flush=True)
        if best:
            rows.append({"company": n, "ats": best[0], "board": best[1], "open_roles": best[2]})
    with open(os.path.join(ROOT, "data", "discovered.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["company", "ats", "board", "open_roles"])
        w.writeheader(); w.writerows(rows)
    print(f"found {len(rows)} of {len(names)}")


if __name__ == "__main__":
    main()
