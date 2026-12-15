"""Give companies a real industry and the name they actually go by.

Companies added in bulk land with the catch-all "Startups & Venture-Backed Tech" (Bank of America, Trane and
Michelin were all filed there) and with names taken from a job board's web address ("Lazboy", "Gaig", "Hntb").
For those, Claude Haiku reads the company's own words (the "about us" part of one of its postings) and the
titles it has posted, then picks ONE industry from our fixed list and says how the company writes its name.

Nothing is taken on trust:
  - the industry must be one of our labels, or "Staffing or job board" (kept out of industry filters)
  - a name is only kept if it spells the same letters as what we had ("La-Z-Boy" for "Lazboy"), or its
    initials are those letters ("Great American Insurance Group" for "Gaig"), AND it appears in the posting

Asks about at most --limit companies a run, worst-known first, and never asks twice about the same evidence.
A failed call (bad key, rate limit) is not recorded, so the company is asked again next run.

    python tools/label_companies.py --limit 300      # needs ANTHROPIC_API_KEY
"""
import argparse, collections, concurrent.futures as cf, csv, glob, gzip, json, os, re, sys
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, ROOT)
from jobstore import read_jobs  # noqa: E402
from tools.add_found import INDUSTRIES  # noqa: E402

KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
VAGUE = {"", "Startups & Venture-Backed Tech", "Other"}
STAFFING = "Staffing or job board"
TRIED = os.path.join(DATA, "company_labels.csv")  # company, evidence, industry, name (what we asked and got)
EVIDENCE_V = "v2"  # bump to ask everyone again with better evidence


def squash(x):
    return re.sub(r"[^a-z0-9]", "", x.lower().replace("&", "and"))


def initials(x):
    return "".join(w[0] for w in re.findall(r"[A-Za-z][A-Za-z'.-]*", x) if w.lower() not in {"of", "and", "the", "for"}).lower()


def looks_off(name):
    """A name copied from a web address: one lowercase run ("Knitwellgroup") or a short code ("Hntb", "Jci")."""
    n = name.strip()
    return bool(re.fullmatch(r"[A-Z]?[a-z0-9]{7,}", n) or re.fullmatch(r"[A-Z][a-z0-9]{1,3}", n) or n.islower())


def about(text):
    """The part of a posting where the company describes itself."""
    t = re.sub(r"\s+", " ", text or "")
    m = re.search(r"(about (us|the company|[A-Z][\w&.' -]{1,40})\b|who we are|our company|company overview|at [A-Z][\w&.'-]+(?: [A-Z][\w&.'-]+){0,3},? we)", t, re.I)
    start = max(0, m.start() - 40) if m else 0
    return t[start:start + 700]


def ask(name, titles, blurb):
    prompt = (f"Company as listed on a job board: {name}\nRoles it has posted: {titles[:900]}\n"
              f"From one of its job postings: \"{blurb}\"\n\n"
              "1. What does this company sell or do? Pick the ONE label below that fits best. If it's a staffing agency, "
              f"recruiter or job board posting for other companies, answer '{STAFFING}'. Only answer 'Startups & Venture-Backed Tech' "
              "if it really is a young venture-backed company and none of the other labels fit.\n"
              "2. How does the company write its own name in the posting? Copy it exactly, without Inc/LLC. If unsure, repeat the listed name.\n\n"
              "Reply with exactly two lines:\nINDUSTRY: <label>\nNAME: <name>\n\nLabels:\n" + "\n".join(INDUSTRIES + [STAFFING]))
    r = requests.post("https://api.anthropic.com/v1/messages", timeout=60, headers={
        "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={"model": "claude-haiku-5-5", "max_tokens": 60, "messages": [{"role": "user", "content": prompt}]})
    r.raise_for_status()  # a failure isn't recorded, so it's asked again next run
    text = r.json()["content"][0]["text"]
    ind = (re.search(r"INDUSTRY:\s*(.+)", text) or [None, ""])[1].strip()
    nm = (re.search(r"NAME:\s*(.+)", text) or [None, ""])[1].strip().strip('"')
    ind = ind if ind in INDUSTRIES + [STAFFING] else next((i for i in INDUSTRIES if i.lower() in ind.lower()), "")
    return ind, nm


def checked_name(listed, answer, text):
    """Keep a name only if it's the same company spelled properly, and the posting itself writes it that way."""
    a = re.sub(r",?\s+(Inc|LLC|Ltd|Corp|Corporation|Co)\.?$", "", (answer or "").strip())
    if not a or a == listed or len(a) > 60:
        return ""
    same = squash(a) == squash(listed) or initials(a) == squash(listed)
    return a if same and a.lower() in (text or "").lower() else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=300)
    args = ap.parse_args()
    if not KEY:
        print("ANTHROPIC_API_KEY not set; skipping company labels")
        return
    path = os.path.join(DATA, "feeds.csv")
    with open(path, newline="", encoding="utf-8") as f:
        rd = csv.DictReader(f)
        fields, feeds = rd.fieldnames, list(rd)

    titles, count = collections.defaultdict(list), collections.Counter()
    for r in read_jobs():
        count[r["company"]] += 1
        if len(titles[r["company"]]) < 25 and r["title"] not in titles[r["company"]]:
            titles[r["company"]].append(r["title"])
    tried = {}
    if os.path.exists(TRIED):
        with open(TRIED, newline="", encoding="utf-8") as f:
            tried = {r["company"]: r for r in csv.DictReader(f)}

    def evidence(c):
        return f"{EVIDENCE_V}:{len(titles.get(c, []))}"
    todo = [f for f in feeds if f["ats"] != "USAJOBS" and ((f.get("industry") or "") in VAGUE or looks_off(f["company"]))
            and tried.get(f["company"], {}).get("evidence") != evidence(f["company"]) and titles.get(f["company"])]
    todo.sort(key=lambda f: -count[f["company"]])  # the companies students see most first
    todo = todo[:args.limit]
    want = {f["company"] for f in todo}
    print(f"{len(todo)} companies to label this run", flush=True)

    # One posting per company, for its own words about itself
    texts = {}
    for p in sorted(glob.glob(os.path.join(DATA, "descriptions", "*.jsonl.gz")), reverse=True):
        with gzip.open(p, "rt", encoding="utf-8") as fh:
            for line in fh:
                d = json.loads(line)
                if d.get("company") in want and d["company"] not in texts and len(d.get("description") or "") > 300:
                    texts[d["company"]] = d["description"]
        if len(texts) >= len(want):
            break

    def one(f):
        c = f["company"]
        try:
            ind, nm = ask(c, " | ".join(titles[c]), about(texts.get(c, "")))
        except Exception as e:  # noqa: BLE001
            return c, None, str(e)[:120]
        return c, (ind, checked_name(c, nm, texts.get(c, ""))), ""
    with cf.ThreadPoolExecutor(6) as ex:
        results = list(ex.map(one, todo))

    errors = [e for _, r, e in results if r is None]
    if errors:
        print(f"{len(errors)} calls failed (asked again next run), e.g. {errors[0]}")
    changed = named = 0
    by = {f["company"]: f for f in feeds}
    for c, r, _ in results:
        if r is None:
            continue
        ind, nm = r
        tried[c] = {"company": c, "evidence": evidence(c), "industry": ind, "name": nm}
        if ind and (by[c].get("industry") or "") in VAGUE:
            by[c]["industry"] = "" if ind == STAFFING else ind
            changed += 1
        named += bool(nm)
    with open(TRIED, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["company", "evidence", "industry", "name"])
        w.writeheader()
        w.writerows(sorted(tried.values(), key=lambda r: r["company"]))
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        w.writerows(feeds)
    print(f"labeled {changed} industries, found {named} proper names; "
          f"still vague: {sum((f.get('industry') or '') in VAGUE for f in feeds)} of {len(feeds)}")
    if errors and len(errors) == len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
