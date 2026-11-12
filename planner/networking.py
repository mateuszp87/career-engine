"""When should someone start networking for a company or path?

Two sources, best first:
  1. Posting history: when this company's roles in this path first appeared in past years.
     Needs at least one full cycle of history; until then this returns nothing for most companies.
  2. The path's usual recruiting season (data/seasons.csv): approximate, typical US cycles.

The networking window opens 6 weeks before roles usually appear and closes 2 weeks before.

    python -m planner.networking profiles/mateusz.json
"""
import csv, json, os, sys
from collections import defaultdict
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
MONTH = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}


def load(name):
    with open(os.path.join(DATA, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def history_openings(min_years=1):
    """{(company, path, level): typical (month, day) roles first appeared}, from past years only."""
    tags = {t["key"]: t for t in load("tags.csv")} if os.path.exists(os.path.join(DATA, "tags.csv")) else {}
    tracked = {}
    seen = defaultdict(list)
    for r in __import__("jobstore").read_jobs():
        c = r["company"]
        tracked[c] = min(tracked.get(c, r["first_seen"]), r["first_seen"])
    for r in __import__("jobstore").read_jobs():
        t = tags.get(r["key"])
        if not t or not t["level"] or r["first_seen"] == tracked[r["company"]]:
            continue  # the first day we tracked a company says nothing about when roles open
        for p in [x.strip() for x in t["paths"].split(",") if x.strip()]:
            seen[(r["company"], p, t["level"])].append(r["first_seen"])
    out = {}
    for k, ds in seen.items():
        years = {d[:4] for d in ds}
        if len(years) < min_years:
            continue
        mds = sorted((int(d[5:7]), int(d[8:10])) for d in ds)
        out[k] = mds[len(mds) // 2]
    return out


def season_for(path, level):
    for s in load("seasons.csv"):
        if s["path"] == path and s["level"] in (level, "any"):
            return s
    return None


def next_date(month, day, today):
    d = date(today.year, month, min(day, 28))
    return d if d >= today else date(today.year + 1, month, min(day, 28))


def windows(profile, today=None, history=None):
    """Networking windows for each (company or path) the profile cares about, soonest first."""
    today = today or date.today()
    history = history if history is not None else history_openings()
    levels = profile.get("levels", ["intern", "new_grad"])
    out = []
    for p in profile.get("paths", []):
        for lvl in levels:
            # Company-specific timing from history wins
            for (c, hp, hl), (m, d) in history.items():
                if hp == p and hl == lvl and c in profile.get("companies", []):
                    opens = next_date(m, d, today)
                    out.append({"who": c, "path": p, "level": lvl, "opens": opens.isoformat(),
                                "network_from": (opens - timedelta(weeks=6)).isoformat(),
                                "network_until": (opens - timedelta(weeks=2)).isoformat(),
                                "source": "posting history"})
            s = season_for(p, lvl)
            if s and s["opens_month"] != "year-round":
                om, cm = MONTH[s["opens_month"][:3].lower()], MONTH[s["closes_month"][:3].lower()]
                cy = int(profile.get("class_year") or 0)
                if cy:
                    # The cycle that hires THIS class: new grad roles recruit in the fall before graduation
                    # (or that spring for early-year seasons); internships for the summer before senior
                    # year recruit about two calendar years before graduation.
                    year = (cy - 1 if om >= 7 else cy) if lvl != "intern" else cy - 2
                    opens = date(year, om, 1)
                else:
                    opens = next_date(om, 1, today)
                closes = date(opens.year + (1 if cm < om else 0), cm, 28)
                status = ("passed" if today > closes else "open now" if today >= opens
                          else "network now" if today >= opens - timedelta(weeks=6) else "upcoming")
                out.append({"who": f"{p} roles", "path": p, "level": lvl, "opens": opens.isoformat(),
                            "closes": closes.isoformat(), "status": status,
                            "network_from": (opens - timedelta(weeks=6)).isoformat(),
                            "network_until": (opens - timedelta(weeks=2)).isoformat(),
                            "source": "usual season (approximate)", "note": s["note"]})
    for w in out:  # a window that already started says "start now", not a date in the past
        w.setdefault("status", "network now" if w["network_from"] <= today.isoformat() < w["opens"] else
                     "open now" if w["opens"] <= today.isoformat() else "upcoming")
        if w["network_from"] < today.isoformat():
            w["network_from"] = today.isoformat()
            w["starts_now"] = True
    seen, uniq = set(), []
    for w in sorted(out, key=lambda w: (w["network_from"], w["source"] != "posting history")):
        k = (w["who"], w["level"])
        if k not in seen:
            seen.add(k)
            uniq.append(w)
    return uniq


if __name__ == "__main__":
    prof = json.load(open(sys.argv[1]))
    for w in windows(prof):
        if w["status"] == "passed":
            print(f"PASSED     {w['who']} ({w['level']}): main cycle ran {w['opens']} to {w.get('closes')}. "
                  f"Look for off-cycle and year-round roles.")
        elif w["status"] == "open now":
            print(f"OPEN NOW   {w['who']} ({w['level']}): opened {w['opens']}, usually closes by {w.get('closes', '?')}. "
                  f"Apply and network at the same time.")
        else:
            print(f"{w['status'].upper():10} {w['who']} ({w['level']}): network {w['network_from']} to "
                  f"{w['network_until']}, roles usually open {w['opens']}  [{w['source']}]")
