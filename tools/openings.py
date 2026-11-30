"""When each company opens its intern and new-grad roles, from past seasons.

A recruiting season runs July to June (summer 2027 internships open from about July 2026). For each company and
level we find the earliest student posting in each season, from two sources:
  - the posted dates on roles we've tracked (open or since closed), from the season tracking began, and
  - data/history_summary.csv, rebuilt from archived career pages (tools/wayback.py), which reaches back to 2023.
The earliest date we saw is an upper bound: a company may have opened a few days before anything was saved.

Output per company slug, per level:
  {"seasons": {"2025": "2025-08-04", ...}, "next": "2026-08-03", "n": 3, "allYear": false, "now": "2026-08-01"}
  next   the predicted first day of the next season that hasn't opened yet (typical offset into the season)
  now    when this season's roles first appeared, if they already have
  allYear  posts in 9+ months of a season, so there is no real opening date to predict
"""
import csv, os, re, statistics
from collections import defaultdict
from datetime import date, timedelta

LEVELS = ("intern", "new_grad")


def season_of(d):
    return d.year if d.month >= 7 else d.year - 1


def _date(s):
    try:
        return date.fromisoformat((s or "")[:10])
    except ValueError:
        return None


def build(history, levels, slug, data_dir, today):
    """history: job rows (company, posted, first_seen, key); levels: key -> level; slug: name -> slug."""
    first = defaultdict(dict)          # (slug, level) -> season -> earliest date
    months = defaultdict(set)          # (slug, level, season) -> months with postings

    def add(sl, lvl, d):
        s = season_of(d)
        cur = first[(sl, lvl)].get(s)
        if cur is None or d < cur:
            first[(sl, lvl)][s] = d
        months[(sl, lvl, s)].add(d.month)

    # Tracked roles only count from the season we started tracking in. For older seasons we only see the roles
    # that happened to still be open when tracking began, which makes those seasons look like they opened late.
    started = min((_date(r["first_seen"]) for r in history if r.get("first_seen")), default=today)
    for r in history:
        lvl = levels.get(r["key"])
        d = _date(r.get("posted")) or _date(r.get("first_seen"))
        if lvl in LEVELS and d and season_of(d) >= season_of(started) and d <= today:
            add(slug(r["company"]), lvl, d)

    path = os.path.join(data_dir, "history_summary.csv")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                d = _date(r.get("first_seen_by"))
                if r.get("level") in LEVELS and d and d <= today:
                    add(slug(re.sub(r"\s*-\s*(internships?|careers?|jobs)$", "", r["company"], flags=re.I)), r["level"], d)

    this = season_of(today)
    out = defaultdict(dict)
    for (sl, lvl), seasons in first.items():
        all_year = any(len(months[(sl, lvl, s)]) >= 9 for s in seasons)
        past = {s: d for s, d in seasons.items() if s < this}
        entry = {"seasons": {str(s): d.isoformat() for s, d in sorted(seasons.items())}, "n": len(past), "allYear": all_year}
        if this in seasons:
            entry["now"] = seasons[this].isoformat()
        if past and not all_year:
            # Earliest day into the season (days after July 1) across past seasons. Every date we have is an upper
            # bound (archived pages are saved late), so the earliest is the best guess: backtested on past
            # seasons it was off by about 38 days at the median, against about 103 for the typical (median) day.
            offset = min((d - date(s, 7, 1)).days for s, d in past.items())
            target = this if this not in seasons else this + 1
            nxt = date(target, 7, 1) + timedelta(days=offset)
            if nxt < today:  # this season's date passed with nothing seen yet: look at next season
                nxt = date(target + 1, 7, 1) + timedelta(days=offset)
            entry["next"] = nxt.isoformat()
        out[sl][lvl] = entry
    return out
