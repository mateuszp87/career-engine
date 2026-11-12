"""Every posting ever seen, split across data/jobs/part-N.csv so no single file nears GitHub's 100 MB limit.

read_jobs() also reads the old single data/jobs.csv if it is still there; write_jobs() writes the parts
and removes the old file.
"""
import csv, glob, hashlib, os

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
PARTS = 16
FIELDS = ["key", "company", "ats", "job_id", "title", "location", "department", "level",
          "url", "posted", "first_seen", "closed_on", "reopened", "closes"]


def _part(key):
    return int(hashlib.md5(key.encode()).hexdigest(), 16) % PARTS


def read_jobs():
    paths = sorted(glob.glob(os.path.join(DATA, "jobs", "part-*.csv")))
    old = os.path.join(DATA, "jobs.csv")
    if not paths and os.path.exists(old):
        paths = [old]
    rows = []
    for p in paths:
        with open(p, newline="", encoding="utf-8") as f:
            rows.extend(csv.DictReader(f))
    return rows


def write_jobs(rows):
    os.makedirs(os.path.join(DATA, "jobs"), exist_ok=True)
    buckets = [[] for _ in range(PARTS)]
    for r in rows:
        buckets[_part(r["key"])].append(r)
    for i, b in enumerate(buckets):
        b.sort(key=lambda r: r["key"])
        with open(os.path.join(DATA, "jobs", f"part-{i:02d}.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
            w.writeheader()
            w.writerows(b)
    old = os.path.join(DATA, "jobs.csv")
    if os.path.exists(old):
        os.remove(old)
