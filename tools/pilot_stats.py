"""Weekly pilot report from usage_events, emailed to ALERT_EMAIL (and shown in the Actions run).

The three numbers that say whether the pilot is working:
  1. First-visit saves: of new people, how many saved a role on their first day
  2. Signed in, email on: of new people, how many made an account, and how many turned on the morning email
  3. Came back in 7 days: of people who first showed up 7-14 days ago, how many came back within a week
Then the funnel, each student's activity, and flagged roles.
A device counts as one person; once it signs in, its guest history joins that account.
Students show as the start of their email (before the @)."""
import collections, json, os, urllib.request
from datetime import datetime, timedelta, timezone

URL, KEY = os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"]
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
days = int(os.environ.get("DAYS") or 7)
now = datetime.now(timezone.utc)
day = lambda d: d.strftime("%Y-%m-%d")
start = day(now - timedelta(days=days))
# Visits from the site checks and from testing don't count
SKIP_ANON = set(filter(None, os.environ.get("SKIP_ANON", "").split(",")))


def get(path):
    return json.load(urllib.request.urlopen(urllib.request.Request(URL + path, headers=H), timeout=60))


rows, off = [], 0
while True:  # all of it: we need each person's first day, and the pilot is small
    page = get(f"/rest/v1/usage_events?select=at,user_id,anon_id,kind,job_key,meta&order=at&limit=1000&offset={off}")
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
email_on = set()
try:
    for r in get("/rest/v1/user_state?select=user_id,value&key=eq.ce.digest"):
        if (r.get("value") or {}).get("freq") in ("daily", "weekly"):
            email_on.add(r["user_id"])
except Exception:
    pass

# One person per device, joined to their account once they sign in on it
acct = {}
for r in rows:
    if r["user_id"] and r["anon_id"]:
        acct.setdefault(r["anon_id"], r["user_id"])
pid = lambda r: r["user_id"] or acct.get(r["anon_id"]) or "g:" + (r["anon_id"] or "?")
label = lambda p: "guest " + p[2:8] if p.startswith("g:") else names.get(p, p[:8])

rows = [r for r in rows if r["anon_id"] not in SKIP_ANON]
# Search crawlers (Google runs page code like a browser) used to count as people: one job page, gone in seconds,
# hundreds at once. A device whose whole history is under 10 seconds of only loading pages is left out.
_span = {}
for r in rows:
    k = r["anon_id"] or "?"
    t = datetime.fromisoformat(r["at"].replace("Z", "+00:00"))
    a, b, acted = _span.get(k, (t, t, False))
    _span[k] = (min(a, t), max(b, t), acted or r["kind"] not in ("visit", "page", "job_open") or bool(r["user_id"]))
_crawl = {k for k, (a, b, acted) in _span.items() if not acted and (b - a).total_seconds() < 10}
rows = [r for r in rows if (r["anon_id"] or "?") not in _crawl]
CRAWLER_VISITS = len(_crawl)
first, active, kinds, saved_day1 = {}, collections.defaultdict(set), collections.defaultdict(collections.Counter), set()
for r in rows:
    p, d = pid(r), r["at"][:10]
    first.setdefault(p, d)
    active[p].add(d)
    if d >= start:
        kinds[p][r["kind"]] += 1
    if r["kind"] in ("save", "applied") and d == first[p]:
        saved_day1.add(p)

pct = lambda a, b: f"{round(100 * a / b)}%" if b else "n/a"
new = [p for p, d in first.items() if d >= start]
new_saved = [p for p in new if p in saved_day1]
new_signed = [p for p in new if not p.startswith("g:")]
new_email = [p for p in new_signed if p in email_on]
# 7-day return: people who first came 7-14 days ago, so everyone had a full week to come back
lo, hi = day(now - timedelta(days=14)), day(now - timedelta(days=7))
cohort = [p for p, d in first.items() if lo <= d < hi]
came_back = [p for p in cohort if any(first[p] < d <= day(datetime.fromisoformat(first[p]) + timedelta(days=7)) for d in active[p])]

out = [f"# GradRise pilot, last {days} days\n", f"Left out {CRAWLER_VISITS} one-page visits under 10 seconds with no taps (search crawlers).\n" if CRAWLER_VISITS else "", "## The three numbers\n",
       f"1. **Saved a role on their first visit: {pct(len(new_saved), len(new))}** ({len(new_saved)} of {len(new)} new people). Aim for 40%+.",
       f"2. **Signed in: {pct(len(new_signed), len(new))}** ({len(new_signed)} of {len(new)}), **morning email on: {pct(len(new_email), len(new_signed))}** of those. Aim for 25%+ signed in.",
       f"3. **Came back within 7 days: {pct(len(came_back), len(cohort))}** ({len(came_back)} of {len(cohort)} who first came {lo} to {hi}). 25-30% is solid, under 10% means fix retention before pushing sign-ups.\n"]

week = [p for p in kinds]
tot = collections.Counter()
for c in kinds.values():
    tot.update(c)
hit = lambda *ks: sum(1 for p in week if any(kinds[p][k] for k in ks))
out += ["## Funnel this week\n",
        f"- {len(week)} people used GradRise ({len(new)} new, {len(week) - len(new)} returning; {sum(1 for p in week if not p.startswith('g:'))} signed in)",
        f"- {hit('search')} searched, {hit('job_open')} opened a job, {hit('save', 'applied')} saved one, {hit('apply_click')} clicked Apply, {hit('applied')} marked applied",
        f"- {hit('resume_graded')} graded a resume, {hit('share')} shared a role ({tot['share']} total), {hit('install')} installed the app",
        f"- Home screen card: shown {tot['install_ask']}, tapped add {tot['install_ask_yes']}",
        f"- Sign-in card after a first save: shown {tot['signin_ask']}, tapped Sign in {tot['signin_ask_yes']}\n",
        "## Each person\n", "| Person | First seen | Days active | Searches | Jobs opened | Saved | Apply clicks | Applied | Shared |", "|---|---|---|---|---|---|---|---|---|"]
for p in sorted(week, key=lambda p: (-len(active[p]), -sum(kinds[p].values())))[:60]:
    c = kinds[p]
    out.append(f"| {label(p)} | {first[p]} | {len(active[p])} | {c['search']} | {c['job_open']} | {c['save']} | {c['apply_click']} | {c['applied']} | {c['share']} |")

# Where new people came from (gradrise.app/?ref=ocg), and how each group did
ref_of = {}
for r in rows:
    if r["kind"] == "visit" and (r.get("meta") or {}).get("ref"):
        ref_of.setdefault(pid(r), r["meta"]["ref"])
if any(p in ref_of for p in new):
    out += ["\n## Where new people came from\n", "| Link | New people | Saved first visit | Signed in |", "|---|---|---|---|"]
    by = collections.defaultdict(list)
    for p in new:
        by[ref_of.get(p, "(no ref link)")].append(p)
    for k, ps in sorted(by.items(), key=lambda kv: -len(kv[1])):
        out.append(f"| {k} | {len(ps)} | {pct(sum(p in saved_day1 for p in ps), len(ps))} | {pct(sum(not p.startswith('g:') for p in ps), len(ps))} |")

fb = [r for r in rows if r["kind"] == "feedback" and r["at"][:10] >= start]
if fb:
    votes = collections.Counter((r.get("meta") or {}).get("again") or "no answer" for r in fb)
    out += [f"\n## Feedback ({len(fb)})\n", "Would use again: " + ", ".join(f"{k} {v}" for k, v in votes.most_common()) + "\n"]
    for r in fb:
        m = r.get("meta") or {}
        bits = [f"**{m.get('again') or '-'}**"] + [f"{k}: {m[k]}" for k in ("issue", "liked") if m.get(k)]
        out.append(f"- {label(pid(r))}, {r['at'][:10]}: " + " | ".join(bits).replace("\n", " "))

reports = [r for r in rows if r["kind"] == "report" and r["at"][:10] >= start]
tc = [r for r in rows if r["kind"] == "timing_check" and r["at"][:10] >= start]
if tc:
    # Students telling us whether a date we put on their calendar was right: our real accuracy score
    ans = collections.Counter((r.get("meta") or {}).get("answer", "?") for r in tc)
    timing_stats = dict(total=len(tc), right=ans.get("right", 0), early=ans.get("early", 0), late=ans.get("late", 0), unsure=ans.get("unsure", 0),
                           misses=[((r.get("meta") or {}).get("what", r.get("job_key", "")), (r.get("meta") or {}).get("answer", "")) for r in tc if (r.get("meta") or {}).get("answer") in ("early", "late")][-8:])
if reports:
    why = collections.Counter((r.get("meta") or {}).get("reason", "?") for r in reports)
    out += [f"\n## Flagged roles ({len(reports)})\n", ", ".join(f"{k}: {v}" for k, v in why.most_common()), "\n| Role | Reason |\n|---|---|"]
    out += [f"| https://gradrise.app/jobs/{r['job_key']} | {(r.get('meta') or {}).get('reason', '')} |" for r in reports[-40:]]

text = "\n".join(out)
# The full report (names, feedback) goes only to the email. Actions logs can be public, so they get counts only.
print(f"Pilot report built: {len(text.splitlines())} lines. It goes by email only, so no student details land in this log.")

# ---- The same numbers, shaped for the email ----
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pilot_email
from html import escape as html_escape

rate = lambda a, b: (a / b) if b else None


def window(lo_d, hi_d):
    """The three numbers for people who first came in [lo_d, hi_d), and the week before for return."""
    nw = [p for p, d in first.items() if lo_d <= d < hi_d]
    sv = sum(p in saved_day1 for p in nw)
    sg = [p for p in nw if not p.startswith("g:")]
    c_lo = day(datetime.fromisoformat(lo_d) - timedelta(days=7))
    co = [p for p, d in first.items() if c_lo <= d < lo_d]
    cb = sum(any(first[p] < d <= day(datetime.fromisoformat(first[p]) + timedelta(days=7)) for d in active[p]) for p in co)
    return dict(new=len(nw), saved=sv, signed=len(sg), email=sum(p in email_on for p in sg), cohort=len(co), back=cb)


tomorrow = day(now + timedelta(days=1))
cur = window(start, tomorrow)
cur["cohort"], cur["back"] = len(cohort), len(came_back)  # return uses people who first came 7-14 days ago
prev_start = day(now - timedelta(days=2 * days))
prv = window(prev_start, start)
prv_lo, prv_hi = day(now - timedelta(days=21)), day(now - timedelta(days=14))
prv_co = [p for p, d in first.items() if prv_lo <= d < prv_hi]
prv["cohort"] = len(prv_co)
prv["back"] = sum(any(first[p] < d <= day(datetime.fromisoformat(first[p]) + timedelta(days=7)) for d in active[p]) for p in prv_co)

r_save, r_sign, r_back = rate(cur["saved"], cur["new"]), rate(cur["signed"], cur["new"]), rate(cur["back"], cur["cohort"])
metrics = [
    dict(title="Saved a role on their first visit", rate=r_save, prev=rate(prv["saved"], prv["new"]), target=0.4, target_label="40%+",
         detail=f'{cur["saved"]} of {cur["new"]} new people'),
    dict(title="Signed in", rate=r_sign, prev=rate(prv["signed"], prv["new"]), target=0.25, target_label="25%+",
         detail=f'{cur["signed"]} of {cur["new"]} new people, {cur["email"]} turned on the morning email'),
    dict(title="Came back within a week", rate=r_back, prev=rate(prv["back"], prv["cohort"]), target=0.25, target_label="25-30%",
         detail=f'{cur["back"]} of {cur["cohort"]} people who first came {datetime.fromisoformat(lo):%b %-d} to {datetime.fromisoformat(hi) - timedelta(days=1):%b %-d}' if cur["cohort"] else "Needs people from at least a week ago. Fills in next week."),
]

if not cur["new"]:
    todo = "Nobody new came this week. Send the link to a group, like gradrise.app/?ref=ocg, and DM 5 people directly."
elif r_save is not None and r_save < 0.2:
    todo = f'{cur["new"] - cur["saved"]} of {cur["new"]} new people left without saving a role. Watch one person use it and see where they stop; the first screen or job page isn\'t giving them a reason to save.'
elif r_sign is not None and r_sign < 0.12:
    todo = "People save roles but don't sign in. Ask a couple of them why; they may not know their list only lives on that device."
elif r_back is not None and r_back < 0.1:
    todo = "People try it once and don't come back. Get the morning email and notifications in front of them, and ask two of them what would bring them back."
else:
    todo = "The numbers look healthy. Bring in the next group with its own link and see if it holds."

week_days = [now - timedelta(days=i) for i in range(days - 1, -1, -1)]
# Bars by UTC day (how activity is stored), labeled with the Pacific weekday most of that day falls on
daily = [((d - timedelta(hours=8)).strftime("%a"), sum(1 for p in active if day(d) in active[p] and p in kinds)) for d in week_days]
signed_n = sum(1 for p in week if not p.startswith("g:"))
stats = dict(
    metrics=metrics, todo=todo, daily=daily,
    range=f'{(now - timedelta(days=days - 1, hours=8)):%b %-d} to {(now - timedelta(hours=8)):%b %-d, %Y}',
    preheader=f'{pct(cur["saved"], cur["new"])} saved on first visit, {pct(cur["signed"], cur["new"])} signed in, {pct(cur["back"], cur["cohort"])} came back. {todo}',
    people=len(week), new=len(new), returning=len(week) - len(new), signed=signed_n,
    funnel=[("Used GradRise", len(week)), ("Searched", hit("search")), ("Opened a job", hit("job_open")), ("Saved a role", hit("save", "applied")),
            ("Clicked Apply", hit("apply_click")), ("Said they applied", hit("applied"))],
    extras=[("Graded a resume", hit("resume_graded")), ("Shared a role", hit("share")), ("Signed in from the save card", tot["signin_ask_yes"]),
            ("Added to home screen", hit("install")), ("Sent feedback", hit("feedback"))],
    refs=[], feedback=[], votes=[], flags=[],
    people_rows=[[html_escape(label(p)), len(active[p]), kinds[p]["search"], kinds[p]["job_open"], kinds[p]["save"], kinds[p]["applied"]]
                 for p in sorted(week, key=lambda p: (-len(active[p]), -sum(kinds[p].values())))],
)
if tc:
    stats["timing"] = timing_stats
if any(p in ref_of for p in new):
    by = collections.defaultdict(list)
    for p in new:
        by[ref_of.get(p, "no link")].append(p)
    stats["refs"] = [(k, len(ps), pct(sum(p in saved_day1 for p in ps), len(ps)), pct(sum(not p.startswith("g:") for p in ps), len(ps)))
                     for k, ps in sorted(by.items(), key=lambda kv: -len(kv[1]))]
if fb:
    stats["votes"] = collections.Counter((r.get("meta") or {}).get("again") or "no answer" for r in fb).most_common()
    stats["feedback"] = [dict(who=label(pid(r)), when=f'{datetime.fromisoformat(r["at"][:10]):%b %-d}', again=(r.get("meta") or {}).get("again", ""),
                              issue=(r.get("meta") or {}).get("issue", ""), liked=(r.get("meta") or {}).get("liked", "")) for r in fb[-12:]]
if reports:
    # Show the role's title and company, from the job data in this checkout
    titles = {}
    try:
        import gzip
        jd = json.load(gzip.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "data", "jobs.json.gz")))
        titles = {j["id"]: f'{j["title"]}, {j["company"]}' for j in (jd if isinstance(jd, list) else jd.get("jobs", []))}
    except Exception:
        pass
    stats["flags"] = [(r["job_key"] or "", titles.get(r["job_key"] or "", "A role that's no longer listed"), (r.get("meta") or {}).get("reason", "")) for r in reports[-15:]]
html = pilot_email.build(stats)
if os.environ.get("HTML_OUT"):
    open(os.environ["HTML_OUT"], "w").write(html)

to, key = os.environ.get("ALERT_EMAIL"), os.environ.get("RESEND_API_KEY")
if to and key and os.environ.get("SEND", "1") == "1":
    body = json.dumps({"from": "GradRise <updates@gradrise.app>", "to": [to],
                       "subject": f"GradRise pilot: {pct(len(new_saved), len(new))} saved, {pct(len(new_signed), len(new))} signed in, {pct(len(came_back), len(cohort))} came back",
                       "html": html, "text": text}).encode()
    urllib.request.urlopen(urllib.request.Request("https://api.resend.com/emails", data=body, method="POST",
                                                  headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "gradrise-alerts/1.0"}), timeout=30)
    print("\nReport emailed.")
elif not (to and key):
    print("\nALERT_EMAIL or RESEND_API_KEY not set, so the report wasn't emailed.")
