"""Give every company in data/feeds.csv a real industry.

Companies added in bulk often land with no industry, or the catch-all "Startups & Venture-Backed Tech".
For those, Claude Haiku picks ONE label from our fixed list, using only the company name and the titles
of roles it has posted (from our own job history). No free text is kept: anything off the list is dropped.

    python tools/label_industry.py            # needs ANTHROPIC_API_KEY
"""
import collections, concurrent.futures as cf, csv, os, sys
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, ROOT)
from jobstore import read_jobs  # noqa: E402
from tools.add_found import INDUSTRIES  # noqa: E402

KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
VAGUE = {"", "Startups & Venture-Backed Tech", "Other"}
SPECIFIC = [i for i in INDUSTRIES if i != "Startups & Venture-Backed Tech"]


def ask(name, titles):
    prompt = (f"Company: {name}\nRoles it has posted: {titles[:1200]}\n\n"
              "What does this company sell or do? Pick the ONE industry label below that fits best. "
              "Only answer 'Startups & Venture-Backed Tech' if none of the others fit at all. "
              "Reply with the label exactly and nothing else.\n\n" + "\n".join(INDUSTRIES))
    try:
        r = requests.post("https://api.anthropic.com/v1/messages", timeout=60, headers={
            "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": "claude-haiku-5-5", "max_tokens": 20, "messages": [{"role": "user", "content": prompt}]})
        text = r.json()["content"][0]["text"].strip()
    except Exception:
        return ""
    return text if text in INDUSTRIES else next((i for i in SPECIFIC if i.lower() in text.lower()), "")


def main():
    if not KEY:
        print("ANTHROPIC_API_KEY not set; skipping industry labels")
        return
    path = os.path.join(DATA, "feeds.csv")
    with open(path, newline="", encoding="utf-8") as f:
        rd = csv.DictReader(f)
        fields, feeds = rd.fieldnames, list(rd)
    titles = collections.defaultdict(list)
    for r in read_jobs():
        if len(titles[r["company"]]) < 30 and r["title"] not in titles[r["company"]]:
            titles[r["company"]].append(r["title"])
    # Only ask again about a company when we've seen new titles from it since last time; asking twice about
    # the same evidence gets the same answer and costs money
    tried_path = os.path.join(DATA, "industry_tried.csv")
    tried = {}
    if os.path.exists(tried_path):
        with open(tried_path, newline="", encoding="utf-8") as f:
            tried = {r["company"]: int(r["titles"]) for r in csv.DictReader(f)}
    vague = [f for f in feeds if (f.get("industry") or "") in VAGUE and f["ats"] != "USAJOBS"]
    todo = [f for f in vague if len(titles.get(f["company"], [])) > tried.get(f["company"], -1)]
    print(f"{len(vague)} companies without a real industry, {len(todo)} with new evidence to label", flush=True)
    with cf.ThreadPoolExecutor(6) as ex:
        labels = list(ex.map(lambda f: ask(f["company"], " | ".join(titles.get(f["company"], []))), todo))
    changed = 0
    for f, lab in zip(todo, labels):
        if lab and lab != f.get("industry"):
            f["industry"] = lab
            changed += 1
    for f in todo:
        tried[f["company"]] = len(titles.get(f["company"], []))
    with open(tried_path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["company", "titles"])
        w.writerows(sorted(tried.items()))
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        w.writerows(feeds)
    print(f"labeled {changed}; now: {collections.Counter(f['industry'] for f in feeds).most_common(15)}")


if __name__ == "__main__":
    main()
