"""Find open time on someone's calendar for an apply or prep block.

Input is the busy times from their calendar (Google free/busy or Microsoft getSchedule return
just start and end times, never what the events are) plus the hours they're willing to work.
Output is the best slot before a deadline: the earliest day that has room, inside their
preferred hours, with a short buffer around classes.

    from planner.slots import find_slot
    find_slot(busy, duration_min=45, not_after=deadline, now=now)
"""
from datetime import datetime, time, timedelta

DEFAULT_HOURS = {  # weekday (0 = Monday): (start, end) in local time
    0: (time(9), time(22)), 1: (time(9), time(22)), 2: (time(9), time(22)), 3: (time(9), time(22)),
    4: (time(9), time(20)), 5: (time(11), time(18)), 6: (time(12), time(21)),
}


def _merge(busy):
    out = []
    for s, e in sorted(busy):
        if out and s <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], e))
        else:
            out.append((s, e))
    return out


def free_windows(busy, start, end, hours=DEFAULT_HOURS, buffer_min=10):
    """Every free stretch between start and end, inside working hours, with buffers around busy times."""
    buf = timedelta(minutes=buffer_min)
    blocked = _merge([(s - buf, e + buf) for s, e in busy])
    day = start.date()
    while day <= end.date():
        h = hours.get(day.weekday())
        if h:
            ws = max(start, datetime.combine(day, h[0], tzinfo=start.tzinfo))
            we = min(end, datetime.combine(day, h[1], tzinfo=start.tzinfo))
            cur = ws
            for bs, be in blocked:
                if be <= cur or bs >= we:
                    continue
                if bs > cur:
                    yield cur, bs
                cur = max(cur, be)
            if cur < we:
                yield cur, we
        day += timedelta(days=1)


def find_slot(busy, duration_min, not_after, now, hours=DEFAULT_HOURS, lead_days=0, prefer_evening=True,
              taken=()):
    """Pick one slot of duration_min that ends before not_after.

    lead_days keeps it that many days before the deadline when possible (apply 2 days early).
    prefer_evening picks the evening slot on a given day over a mid-day gap between classes.
    taken is slots already booked by the planner this run, so blocks don't stack.
    Returns (start, end) or None if there's no room.
    """
    dur = timedelta(minutes=duration_min)
    all_busy = list(busy) + list(taken)
    for lead in (lead_days, 0):
        latest = not_after - timedelta(days=lead)
        if latest <= now:
            continue
        by_day = {}
        for s, e in free_windows(all_busy, now, latest, hours):
            if e - s >= dur:
                by_day.setdefault(s.date(), []).append((s, e))
        for day in sorted(by_day):
            wins = by_day[day]
            if prefer_evening:
                evening = [w for w in wins if w[0].hour >= 17 or w[1].hour >= 19]
                if evening:
                    s, e = evening[0]
                    start = max(s, e - dur) if s.hour < 17 else s  # slide late gaps toward evening
                    start = max(s, min(start, datetime.combine(day, time(19), tzinfo=s.tzinfo)))
                    if start + dur <= e:
                        return start, start + dur
            s, e = wins[0]
            return s, s + dur
    return None
