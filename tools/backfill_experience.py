"""Read years of experience from every saved posting, not just the ones read when first fetched.

fetch.py reads experience from postings that come with their text. Many roles get their text later (Workday,
the detail pages we save for student roles), so they never got a number. This fills those in from
data/descriptions, and when the reader in experience.py improves (bump VERSION), reads everything again.
"""
import csv, glob, gzip, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, ROOT)
from experience import years_required  # noqa: E402

VERSION = "2"
NOT_STUDENT_TITLE = re.compile(r"\b(senior|sr\.?|staff|principal|lead|director|head|vp|vice president|manager|chief|partner|counsel|iii|iv)\b", re.I)


def main():
    path = os.path.join(DATA, "experience.csv")
    vpath = os.path.join(DATA, "experience_version.txt")
    exp = {}
    if os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as f:
            exp = {r["key"]: r for r in csv.DictReader(f)}
    redo = (open(vpath).read().strip() if os.path.exists(vpath) else "") != VERSION
    added = changed = 0
    for p in sorted(glob.glob(os.path.join(DATA, "descriptions", "*.jsonl.gz"))):
        with gzip.open(p, "rt", encoding="utf-8") as fh:
            for line in fh:
                d = json.loads(line)
                k, text = d.get("key"), d.get("description") or ""
                if not k or not text or (k in exp and not redo) or NOT_STUDENT_TITLE.search(d.get("title") or ""):
                    continue
                yr = years_required(re.sub(r"<[^>]+>", " ", text))
                if not yr:
                    continue
                row = {"key": k, "years": yr[0], "sentence": yr[1]}
                if k not in exp:
                    added += 1
                elif str(exp[k]["years"]) != str(yr[0]):
                    changed += 1
                exp[k] = row
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["key", "years", "sentence"])
        w.writeheader()
        w.writerows(exp.values())
    with open(vpath, "w") as f:
        f.write(VERSION + "\n")
    print(f"experience: {added} roles got a number from their saved text, {changed} re-read; {len(exp)} in all")


if __name__ == "__main__":
    main()
