"""Stops a bad fetch from reaching the site. Run after export_web.py, before the data is saved.

Fails when the new data looks broken next to what is live now: no student roles, a sharp drop,
or a date that did not move. A failed check leaves the site on yesterday's data, which is the safe side.
"""
import gzip, json, os, subprocess, sys, datetime

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "data")


def main():
    new = json.load(open(os.path.join(WEB, "stats.json"), encoding="utf-8"))
    problems = []
    try:
        old = json.loads(subprocess.run(["git", "show", "HEAD:web/data/stats.json"], capture_output=True, text=True, check=True).stdout)
    except Exception:
        old = None
    jobs = json.load(gzip.open(os.path.join(WEB, "jobs.json.gz"), "rt", encoding="utf-8"))
    if len(jobs) != new["studentRoles"]:
        problems.append(f"stats say {new['studentRoles']} student roles but the file has {len(jobs)}")
    if len(jobs) < 5000:
        problems.append(f"only {len(jobs)} student roles")
    if old and new["studentRoles"] < 0.7 * old["studentRoles"]:
        problems.append(f"student roles fell from {old['studentRoles']} to {new['studentRoles']}")
    if old and new["companies"] < 0.8 * old["companies"]:
        problems.append(f"companies fell from {old['companies']} to {new['companies']}")
    today = datetime.datetime.now(datetime.timezone.utc).date()
    age = (today - datetime.date.fromisoformat(new["asOf"])).days
    if age > 1:
        problems.append(f"data is dated {new['asOf']}, {age} days old")
    newest = max((j.get("firstSeen", "") for j in jobs), default="")
    if newest and (today - datetime.date.fromisoformat(newest[:10])).days > 2:
        problems.append(f"newest role was first seen {newest[:10]}")
    missing = [k for k in ("id", "title", "company", "url") if any(not j.get(k) for j in jobs[:2000])]
    if missing:
        problems.append(f"roles missing {', '.join(missing)}")
    if problems:
        sys.exit("DATA CHECK FAILED, not publishing:\n  " + "\n  ".join(problems))
    print(f"data check ok: {len(jobs)} student roles, {new['companies']} companies, dated {new['asOf']}")


if __name__ == "__main__":
    main()
