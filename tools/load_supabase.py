"""Load tonight's student roles into Supabase.

Reads the files tools/export_web.py writes (web/data/*.json) and upserts:
paths, companies, jobs (with descriptions), job_tags.
Roles that were open yesterday but are gone today get closed_on = today.

Needs SUPABASE_URL and SUPABASE_SERVICE_KEY. Run with --dry-run to check payloads offline.
"""
import time
import json, os, sys, datetime
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web", "data")
TODAY = datetime.date.today().isoformat()
BATCH = 500


def load(name):
    if name == "descriptions":
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from descshards import read_descriptions
        return read_descriptions(WEB)
    gz = os.path.join(WEB, f"{name}.json.gz")
    if os.path.exists(gz):
        import gzip
        with gzip.open(gz, "rt", encoding="utf-8") as f:
            return json.load(f)
    with open(os.path.join(WEB, f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def d(v):  # empty string -> null for date / number columns
    return v or None


def num(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def load_facts(keys):
    p = os.path.join(ROOT, "data", "job_facts.csv")
    if not os.path.exists(p):
        return []
    import csv
    return [r for r in csv.DictReader(open(p, encoding="utf-8")) if r["key"] in keys]


def build():
    paths = [
        {"id": p["id"], "name": p["name"], "family": p.get("family", ""), "adjacent": p.get("adjacent", []),
         "search_terms": p.get("searchTerms", []), "resume_signals": p.get("resumeSignals", [])}
        for p in load("paths")
    ]
    comp = load("companies")
    companies = [
        {"slug": c["slug"], "name": c["name"], "size": c.get("size", ""), "industry": c.get("industry", ""),
         "path_ids": c.get("paths", []), "entry_salary": num(c.get("entrySalary")), "visa_filings": num(c.get("visaFilings"))}
        for c in comp.values()
    ]
    slugs = {c["slug"] for c in companies}
    desc = load("descriptions")
    jobs, tags = [], []
    for j in load("jobs"):
        jobs.append({
            "key": j["id"], "company_slug": j["companySlug"] if j["companySlug"] in slugs else None,
            "company": j["company"], "title": j["title"], "location": j.get("location", ""),
            "department": j.get("department", ""), "url": j["url"], "first_seen": j["firstSeen"],
            "last_seen": TODAY, "closed_on": None, "closes": d(j.get("closes")),
            "reopened": j.get("reopened", 0) or 0, "description": desc.get(j["id"]) or None,
        })
        tags.append({"key": j["id"], "paths": j.get("paths", []), "region": j.get("region", ""), "level": j.get("level", ""),
                     "degree": j.get("degree", ""), "term": j.get("term", ""), "class_year": j.get("classYear", "")})
    return paths, companies, jobs, tags


class DB:
    def __init__(self, url, key):
        self.base = url.rstrip("/") + "/rest/v1/"
        self.h = {"apikey": key, "Content-Type": "application/json"}
        if not key.startswith("sb_"):  # old JWT-style service_role keys also need the bearer header
            self.h["Authorization"] = f"Bearer {key}"

    def upsert(self, table, rows, on):
        h = {**self.h, "Prefer": "resolution=merge-duplicates,return=minimal"}
        # A slow batch (database timeout) is retried in halves instead of failing the whole run
        todo = [rows[i:i + BATCH] for i in range(0, len(rows), BATCH)]
        while todo:
            chunk = todo.pop(0)
            try:
                r = requests.post(f"{self.base}{table}?on_conflict={on}", headers=h, json=chunk, timeout=120)
                ok, why = r.status_code < 300, f"{r.status_code}: {r.text[:300]}"
            except requests.RequestException as e:
                ok, why = False, str(e)[:300]
            if ok:
                continue
            if len(chunk) <= 25:
                sys.exit(f"{table} upsert failed ({why})")
            time.sleep(3)
            half = len(chunk) // 2
            todo[:0] = [chunk[:half], chunk[half:]]

    def open_keys(self):
        keys, start = [], 0
        while True:
            h = {**self.h, "Range": f"{start}-{start + 999}"}
            r = requests.get(f"{self.base}jobs?select=key&closed_on=is.null", headers=h, timeout=60)
            r.raise_for_status()
            page = [x["key"] for x in r.json()]
            keys += page
            if len(page) < 1000:
                return keys
            start += 1000

    def close(self, keys):
        for i in range(0, len(keys), 100):
            chunk = ",".join('"' + k.replace('"', '') + '"' for k in keys[i:i + 100])
            r = requests.patch(f"{self.base}jobs?key=in.({chunk})", headers={**self.h, "Prefer": "return=minimal"},
                               json={"closed_on": TODAY}, timeout=60)
            r.raise_for_status()

    def count(self, table, flt=""):
        r = requests.head(f"{self.base}{table}?select=*{flt}", headers={**self.h, "Prefer": "count=exact"}, timeout=60)
        return r.headers.get("content-range", "?").split("/")[-1]


def main():
    paths, companies, jobs, tags = build()
    print(f"paths {len(paths)}  companies {len(companies)}  jobs {len(jobs)}  "
          f"with descriptions {sum(1 for j in jobs if j['description'])}")
    if "--dry-run" in sys.argv:
        return
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not key:
        print("SUPABASE_URL / SUPABASE_SERVICE_KEY not set, skipping load")
        return
    db = DB(url, key)
    db.upsert("paths", paths, "id")
    db.upsert("companies", companies, "slug")
    db.upsert("jobs", jobs, "key")
    db.upsert("job_tags", tags, "key")
    facts = load_facts({j["key"] for j in jobs})
    db.upsert("job_facts", facts, "key,field")
    print(f"facts {len(facts)}")
    # Close what disappeared, but never on a bad night (tiny export = broken fetch, not a hiring freeze)
    gone = sorted(set(db.open_keys()) - {j["key"] for j in jobs})
    if len(jobs) > 1000:
        db.close(gone)
        print(f"closed {len(gone)}")
    print(f"in Supabase: jobs open {db.count('jobs', '&closed_on=is.null')}, companies {db.count('companies')}, "
          f"paths {db.count('paths')}")


if __name__ == "__main__":
    main()
