"""Pilot stats from usage_events: active students, and per student what they opened, applied to and saved.
Students show as the start of their email (before the @) so you can tell who is who without full addresses."""
import collections, json, os, urllib.request
from datetime import datetime, timedelta, timezone

URL, KEY = os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"]
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
days = int(os.environ.get("DAYS") or 7)
since = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")


def get(path):
    return json.load(urllib.request.urlopen(urllib.request.Request(URL + path, headers=H), timeout=60))


rows, off = [], 0
while True:
    page = get(f"/rest/v1/usage_events?select=at,user_id,anon_id,kind,job_key,meta&at=gte.{since}&order=at&limit=1000&offset={off}")
    rows += page
    off += 1000
    if len(page) < 1000:
        break

names = {}
try:
    for u in get("/auth/v1/admin/users?per_page=1000").get("users", []):
        names[u["id"]] = (u.get("email") or u["id"][:8]).split("@")[0]
except Exception:
    pass

who = lambda r: names.get(r["user_id"], r["user_id"][:8]) if r["user_id"] else "guest " + (r["anon_id"] or "?")[:6]
per = collections.defaultdict(collections.Counter)
days_seen = collections.defaultdict(set)
for r in rows:
    w = who(r)
    per[w][r["kind"]] += 1
    days_seen[w].add(r["at"][:10])

signed = [w for w in per if not w.startswith("guest")]
print(f"## Last {days} days\n")
print(f"- {len(per)} people used GradRise ({len(signed)} signed in, {len(per) - len(signed)} guests)")
print(f"- {sum(1 for w in per if len(days_seen[w]) >= 2)} came back on 2+ different days")
tot = collections.Counter()
for c in per.values():
    tot.update(c)
print(f"- {tot['job_open']} jobs opened, {tot['apply_click']} Apply clicks, {tot['applied']} marked applied, {tot['save']} saved, {tot['search']} searches\n")
print("| Student | Days active | Jobs opened | Apply clicks | Applied | Saved | Searches |")
print("|---|---|---|---|---|---|---|")
for w in sorted(per, key=lambda w: (-len(days_seen[w]), -sum(per[w].values()))):
    c = per[w]
    print(f"| {w} | {len(days_seen[w])} | {c['job_open']} | {c['apply_click']} | {c['applied']} | {c['save']} | {c['search']} |")

reports = [r for r in rows if r["kind"] == "report"]
if reports:
    why = collections.Counter((r.get("meta") or {}).get("reason", "?") for r in reports)
    print(f"\n## Flagged roles ({len(reports)})\n")
    print(", ".join(f"{k}: {v}" for k, v in why.most_common()))
    print("\n| Role | Reason |\n|---|---|")
    for r in reports[-40:]:
        print(f"| https://gradrise.app/jobs/{r['job_key']} | {(r.get('meta') or {}).get('reason', '')} |")
