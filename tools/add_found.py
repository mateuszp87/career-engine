"""Add boards found by crawl_boards.py (and discover_boards.py) to data/feeds.csv.

Keeps boards with at least one US or remote role and either a student role or 10+ roles.
Industry: Claude Haiku picks one label from our fixed list using the company name and its open
job titles (no free text kept). Paths: our own title rules on those titles. Size is set later
from open roles by export_web.py.

    python tools/add_found.py --limit 1500
"""
import argparse, collections, csv, json, os, re, sys
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, ROOT)
from tag import paths_of  # noqa: E402

INDUSTRIES = ["AI", "Big Tech", "Enterprise Software", "Cybersecurity", "Consumer Tech", "Fintech & Payments", "Crypto & Web3",
              "Investment Banking & Capital Markets", "Investment Management", "Commercial & Retail Banking", "Insurance",
              "Professional Services (Big 4 & Advisory)", "Healthcare & Life Sciences", "Automotive & Mobility",
              "Industrials & Manufacturing", "Defense & Intelligence", "Energy & Climate", "Consumer Goods (CPG)",
              "Retail & E-commerce", "Hospitality & Food Service", "Media & Entertainment", "Gaming", "Sports",
              "Education", "Nonprofit & Education", "Legal", "Construction & Real Estate", "Real Estate",
              "Transportation & Logistics", "Agriculture & Food", "Architecture & Design", "Advertising & Marketing Services",
              "Telecom", "Government Contractors", "Startups & Venture-Backed Tech"]
KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()


def industry(name, titles):
    if not KEY:
        return "Startups & Venture-Backed Tech"
    prompt = (f"Company: {name}\nSome open job titles: {titles[:900]}\n\nWhich ONE industry fits this company best? "
              f"Answer with exactly one label from this list and nothing else:\n" + "\n".join(INDUSTRIES))
    try:
        r = requests.post("https://api.anthropic.com/v1/messages", timeout=60, headers={
            "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": "claude-haiku-5-5", "max_tokens": 20, "messages": [{"role": "user", "content": prompt}]})
        text = r.json()["content"][0]["text"].strip()
    except Exception:
        return "Startups & Venture-Backed Tech"
    return text if text in INDUSTRIES else next((i for i in INDUSTRIES if i.lower() in text.lower()), "Startups & Venture-Backed Tech")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=1500)
    a = ap.parse_args()
    feeds_path = os.path.join(DATA, "feeds.csv")
    with open(feeds_path, newline="", encoding="utf-8") as f:
        feeds = list(csv.DictReader(f))
    names = {re.sub(r"[^a-z0-9]", "", r["company"].lower()) for r in feeds}
    boards = {(r["ats"], r["board"].lower()) for r in feeds}
    found = []
    p = os.path.join(DATA, "crawl_found.csv")
    if os.path.exists(p):
        with open(p, newline="", encoding="utf-8") as f:
            found = list(csv.DictReader(f))
    keep = [r for r in found if int(r["us_roles"]) >= 1 and (int(r["student_roles"]) >= 1 or int(r["open_roles"]) >= 10)]
    keep.sort(key=lambda r: (-int(r["student_roles"]), -int(r["open_roles"])))
    added = []
    for r in keep:
        if len(added) >= a.limit:
            break
        n = re.sub(r"[^a-z0-9]", "", r["company"].lower())
        if not n or n in names or (r["ats"], r["board"].lower()) in boards:
            continue
        titles = r.get("titles", "")
        cnt = collections.Counter(pid for t in titles.split(" | ") for pid in paths_of(t, "", "")[:1])
        paths = ", ".join(pid for pid, _ in cnt.most_common(4))
        added.append({"company": r["company"], "size": "", "industry": industry(r["company"], titles),
                      "path_ids": paths, "ats": r["ats"], "board": r["board"]})
        names.add(n)
    with open(feeds_path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["company", "size", "industry", "path_ids", "ats", "board"])
        w.writerows(added)
    print(f"added {len(added)} companies; industries: {collections.Counter(x['industry'] for x in added).most_common(12)}")


if __name__ == "__main__":
    main()
