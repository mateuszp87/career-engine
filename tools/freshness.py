"""Daily health check of the job data. Emails ALERT_EMAIL only when something is off:
the site's data is more than a day old, the last fetch failed, or too many feeds failed.
Run by .github/workflows/freshness.yml. Prints the result either way."""
import csv, json, os, sys, urllib.request
from datetime import date, datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
problems, notes = [], []

stats = json.load(open(os.path.join(ROOT, "web", "data", "stats.json")))
as_of = date.fromisoformat(stats["asOf"])
today = datetime.now(timezone.utc).date()
age = (today - as_of).days
notes.append(f"Site data dated {as_of} ({age} day{'s' if age != 1 else ''} old), {stats['studentRoles']:,} student roles, {stats['companies']:,} companies.")
if age > 1:
    problems.append(f"The site's job data is {age} days old (dated {as_of}). Fetches have stopped saving.")

runs = list(csv.DictReader(open(os.path.join(ROOT, "data", "runs.csv"))))
if runs:
    last = runs[-1]
    feeds, failed = int(last["feeds"]), int(last["feeds_failed"])
    notes.append(f"Last fetch {last['date']}: {failed:,} of {feeds:,} feeds failed, {int(last['new']):,} new, {int(last['closed']):,} closed.")
    if feeds and failed / feeds > 0.25:
        problems.append(f"{failed:,} of {feeds:,} feeds failed in the last fetch ({failed / feeds:.0%}).")
    week = [r for r in runs if r["date"] >= (today - timedelta(days=7)).isoformat()]
    if len(week) >= 2 and int(week[0]["open_student"]) and int(last["open_student"]) < int(week[0]["open_student"]) * 0.7:
        problems.append(f"Open student roles fell from {int(week[0]['open_student']):,} to {int(last['open_student']):,} this week.")

# Side steps of the morning run (job facts, Supabase) that broke without stopping the fetch
side = os.path.join(ROOT, "data", "side_issues.txt")
if os.path.exists(side):
    line = open(side).read().strip()
    if line and line[:10] >= (today - timedelta(days=1)).isoformat():
        problems.append(f"A side step of the morning fetch broke (fresh roles were still saved): {line}")

# The fetch workflow's own recent runs (GITHUB_TOKEN is provided by Actions)
token, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
if token and repo:
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/actions/workflows/daily-fetch.yml/runs?per_page=6",
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    try:
        recent = json.load(urllib.request.urlopen(req, timeout=30))["workflow_runs"]
        done = [r for r in recent if r["status"] == "completed"]
        bad = [r for r in done[:3] if r["conclusion"] != "success"]
        if done and len(bad) == len(done[:3]):
            problems.append(f"The last {len(bad)} fetch runs all failed: {done[0]['html_url']}")
        elif bad:
            notes.append(f"{len(bad)} of the last 3 fetch runs failed.")
    except Exception as e:
        notes.append(f"Couldn't read the fetch runs: {e}")

print("\n".join(notes))
if not problems:
    print("All good, no email sent.")
    sys.exit(0)
print("PROBLEMS:\n" + "\n".join(problems))

to, key = os.environ.get("ALERT_EMAIL"), os.environ.get("RESEND_API_KEY")
if not (to and key):
    print("ALERT_EMAIL or RESEND_API_KEY not set, so no email went out.")
    sys.exit(1)
text = "GradRise job data needs a look:\n\n" + "\n".join("- " + p for p in problems) + "\n\n" + "\n".join(notes) \
    + f"\n\nRuns: https://github.com/{repo}/actions/workflows/daily-fetch.yml"
body = json.dumps({"from": "GradRise <updates@gradrise.app>", "to": [to],
                   "subject": f"GradRise data problem: {problems[0][:70]}", "text": text}).encode()
req = urllib.request.Request("https://api.resend.com/emails", data=body, method="POST",
                             headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "gradrise-alerts/1.0"})
urllib.request.urlopen(req, timeout=30)
print("Alert email sent.")
sys.exit(1)
