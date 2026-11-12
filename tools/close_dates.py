"""When will a role probably stop taking applications?

Best evidence first, and the label always says which one we used:
  high    The posting (or the job board) states a closing date.
  medium  Learned from our own history: how long this company's (or this kind of) student roles stayed up
          before they came down. Turns on by itself once we've watched enough roles open and close.
  low     A rule of thumb from how long the posting has been up, capped by the field's usual season.
We never present a guess as a fact: low and medium are shown as "likely", with the reason next to them.
"""
import datetime
import re
import statistics
from collections import defaultdict

MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
# How long early-career postings tend to stay up before the learned numbers take over. Deliberately on the
# short side: telling a student to apply early costs nothing, telling them too late costs the job.
BASE_DAYS = {"intern": 35, "new_grad": 40, "entry": 30, "": 30}
ROLLING = re.compile(r"rolling basis|on a rolling|reviewed? (?:applications? )?(?:as they|continuously)|positions? (?:may|will) (?:be )?fill(?:ed)? (?:quickly|before)|close (?:once|when) (?:we|the role|positions?)", re.I)
MIN_TRACKED_DAYS = 21  # don't learn until we've watched long enough to see roles come down
MIN_COMPANY, MIN_LEVEL = 8, 25


def _d(s):
    try:
        return datetime.date.fromisoformat((s or "")[:10])
    except ValueError:
        return None


def _month_end(y, m):
    nxt = datetime.date(y + (m == 12), m % 12 + 1, 1)
    return nxt - datetime.timedelta(days=1)


class CloseModel:
    def __init__(self, history, level_of, seasons, today):
        """history: every role we've ever tracked; level_of: key -> level; seasons: rows of seasons.csv"""
        self.today = _d(today) or datetime.date.today()
        start = min((_d(r["first_seen"]) for r in history if _d(r["first_seen"])), default=self.today)
        self.learning = (self.today - start).days >= MIN_TRACKED_DAYS
        by_co, by_lv = defaultdict(list), defaultdict(list)
        if self.learning:
            for r in history:
                end, begin = _d(r["closed_on"]), _d(r["posted"]) or _d(r["first_seen"])
                # Only roles we saw go up (or that carry a posted date): otherwise we'd undercount their life
                if not end or not begin or (not r["posted"] and _d(r["first_seen"]) == start):
                    continue
                n = (end - begin).days
                if 0 < n < 365:
                    by_co[r["company"]].append(n)
                    by_lv[level_of.get(r["key"], "")].append(n)
        self.co = {c: (statistics.median(v), len(v)) for c, v in by_co.items() if len(v) >= MIN_COMPANY}
        self.lv = {lv: (statistics.median(v), len(v)) for lv, v in by_lv.items() if len(v) >= MIN_LEVEL}
        self.season = {(s["path"], s["level"]): s["closes_month"] for s in seasons if s.get("closes_month")}

    def season_cap(self, paths, level, begin):
        caps = []
        for p in paths:
            m = self.season.get((p, level))
            if m and m[:3].lower() in MONTHS:
                mi = MONTHS.index(m[:3].lower()) + 1
                y = begin.year + (mi < begin.month)
                caps.append(_month_end(y, mi))
        return min(caps) if caps else None

    def estimate(self, job, facts, text=""):
        """job: the exported role dict (needs closes, posted, firstPosted, firstSeen, company, level, paths)."""
        rolling = bool(ROLLING.search(text or "")) or any(ROLLING.search(q or "") for _, q in facts.values())
        stated = job.get("closes") or (facts.get("deadline") or [""])[0]
        if _d(stated):
            src = "the job board" if job.get("closes") else "the posting"
            return {"d": stated[:10], "c": "high", "why": f"Closing date stated in {src}.", **({"rolling": True} if rolling else {})}

        begin = _d(job.get("firstPosted")) or _d(job.get("posted")) or _d(job.get("firstSeen")) or self.today
        level = job.get("level", "")
        if job["company"] in self.co:
            days, n = self.co[job["company"]]
            conf, why = "medium", f"{job['company']}'s student roles have stayed up about {round(days)} days (from {n} we tracked)."
        elif level in self.lv:
            days, n = self.lv[level]
            conf, why = "medium", f"Roles like this have stayed up about {round(days)} days (from {n} we tracked)."
        else:
            days = BASE_DAYS.get(level, 30)
            conf, why = "low", f"Rough estimate from when it was posted ({begin.strftime('%b %-d')})."
        est = begin + datetime.timedelta(days=round(days))
        cap = self.season_cap(job.get("paths", []), level, begin)
        if cap and cap < est:
            est, why = cap, why + f" Hiring for this field usually wraps up by the end of {cap.strftime('%B')}."
        if (self.today - begin).days > 90:
            # Up for months: usually an always-open pipeline role. No date beats a made-up one.
            out = {"d": "", "c": "low", "why": f"Up since {begin.strftime('%b %-d')}. Long-running postings like this tend to stay open, but can come down without notice."}
            if rolling:
                out["rolling"] = True
            return out
        if est <= self.today:
            # Already past its typical life and still open: say so plainly instead of inventing a date
            est = self.today + datetime.timedelta(days=7)
            conf, why = "low", f"Up since {begin.strftime('%b %-d')}, longer than most roles like it. It could close any day."
        if rolling:
            why += " Reviews applications on a rolling basis, so earlier is better."
        out = {"d": est.isoformat(), "c": conf, "why": why}
        if rolling:
            out["rolling"] = True
        return out
