"""The weekly pilot report as an email you can read in 30 seconds: the three numbers with a color for
on track / watch / fix, the change from last week, one thing to do, then the funnel, daily activity,
where people came from, feedback and flagged roles. Tables and inline styles only, so it looks the
same in Gmail on a phone as on a laptop."""
from html import escape

NAVY, INK, MUTED, LINE, BG, CARD = "#0F1A33", "#0F1A33", "#5B6478", "#E3E7EF", "#F3F5F9", "#FFFFFF"
MINT, BLUE = "#22C993", "#3A63E0"
STATUS = {  # background, text, label
    "good": ("#E3F7EF", "#11734F", "On track"),
    "watch": ("#FFF4DB", "#8A5A00", "Watch"),
    "fix": ("#FDE8E8", "#A12626", "Fix this"),
    "na": ("#EEF0F4", "#5B6478", "Not enough data"),
}
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def status(rate, target):
    if rate is None:
        return "na"
    return "good" if rate >= target else "watch" if rate >= target / 2 else "fix"


def change(now, before):
    """'+12 pts vs last week' in green or red, or nothing when either week has no data."""
    if now is None or before is None:
        return ""
    d = round((now - before) * 100)
    if d == 0:
        return f'<span style="color:{MUTED}">same as last week</span>'
    color = "#11734F" if d > 0 else "#A12626"
    return f'<span style="color:{color};font-weight:600">{"▲" if d > 0 else "▼"} {abs(d)} pts</span> <span style="color:{MUTED}">vs last week</span>'


def pct(r):
    return "–" if r is None else f"{round(r * 100)}%"


def section(title, body, sub=""):
    s = f'<p style="margin:0 0 4px;font-size:13px;color:{MUTED}">{escape(sub)}</p>' if sub else ""
    return (f'<tr><td style="padding:22px 24px 6px"><h2 style="margin:0 0 6px;font-size:17px;color:{INK}">{escape(title)}</h2>{s}</td></tr>'
            f'<tr><td style="padding:0 24px 6px">{body}</td></tr>')


def metric_card(n, title, rate, target_label, detail, delta, st):
    bg, fg, lab = STATUS[st]
    return f'''<tr><td style="padding:0 0 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CARD};border:1px solid {LINE};border-radius:14px">
<tr><td style="padding:16px 18px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="font-size:13px;color:{MUTED};font-weight:600">{n}. {escape(title)}</td>
    <td align="right"><span style="display:inline-block;background:{bg};color:{fg};font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px">{lab}</span></td>
  </tr></table>
  <div style="font-size:40px;line-height:1.1;font-weight:800;color:{INK};margin:6px 0 2px">{pct(rate)}</div>
  <div style="font-size:14px;color:{INK}">{escape(detail)}</div>
  <div style="font-size:13px;margin-top:6px">{delta}{" &nbsp;·&nbsp; " if delta else ""}<span style="color:{MUTED}">Aim for {escape(target_label)}</span></div>
</td></tr></table></td></tr>'''


def bar_rows(items, top, color=BLUE):
    """Horizontal bars: label, bar sized against `top`, count."""
    rows = []
    for label, n in items:
        w = 0 if not top else max(2 if n else 0, round(100 * n / top))
        rows.append(f'''<tr>
<td style="padding:5px 10px 5px 0;font-size:14px;color:{INK}" width="44%">{escape(label)}</td>
<td style="padding:5px 0" width="44%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  {f'<td width="{w}%" style="background:{color};height:14px;border-radius:7px;font-size:0;line-height:0">&nbsp;</td>' if w else ""}
  <td style="font-size:0;line-height:0">&nbsp;</td></tr></table></td>
<td align="right" style="padding:5px 0 5px 10px;font-size:14px;font-weight:700;color:{INK}" width="12%">{n}</td></tr>''')
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed">{"".join(rows)}</table>'


def day_chart(days):
    """Vertical bars of people active each day for the last 7 days."""
    top = max([n for _, n in days] + [1])
    cols = []
    for label, n in days:
        h = round(70 * n / top) if n else 0
        cols.append(f'''<td align="center" valign="bottom" style="padding:0 3px">
<div style="font-size:12px;font-weight:700;color:{INK};margin-bottom:3px">{n}</div>
<div style="background:{MINT if n else LINE};height:{max(h, 3)}px;width:100%;border-radius:6px 6px 2px 2px;font-size:0;line-height:0">&nbsp;</div>
<div style="font-size:12px;color:{MUTED};margin-top:5px">{escape(label)}</div></td>''')
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="height:110px"><tr>{"".join(cols)}</tr></table>'


def table(head, rows, align=None):
    align = align or ["left"] + ["right"] * (len(head) - 1)
    th = "".join(f'<td align="{a}" style="padding:8px 6px;font-size:12px;color:{MUTED};font-weight:700;border-bottom:1px solid {LINE}">{escape(h)}</td>' for h, a in zip(head, align))
    tr = "".join("<tr>" + "".join(f'<td align="{a}" style="padding:8px 6px;font-size:14px;color:{INK};border-bottom:1px solid {LINE}">{c}</td>' for c, a in zip(r, align)) + "</tr>" for r in rows)
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CARD};border:1px solid {LINE};border-radius:12px;border-collapse:separate">{th and "<tr>" + th + "</tr>"}{tr}</table>'


def build(s):
    """s: the numbers from pilot_stats.py (see the dict built there)."""
    m = s["metrics"]
    cards = "".join(metric_card(i + 1, x["title"], x["rate"], x["target_label"], x["detail"], change(x["rate"], x["prev"]), status(x["rate"], x["target"]))
                    for i, x in enumerate(m))
    todo = f'''<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{NAVY};border-radius:14px">
<tr><td style="padding:16px 18px"><div style="font-size:13px;font-weight:700;color:{MINT}">Do this week</div>
<div style="font-size:16px;line-height:1.45;color:#FFFFFF;margin-top:4px">{escape(s["todo"])}</div></td></tr></table>'''

    f = s["funnel"]
    funnel = bar_rows(f, f[0][1] if f else 0)
    extras = bar_rows(s["extras"], max([n for _, n in s["extras"]] + [f[0][1] if f else 0, 1]), color=MINT)

    body = [section("The three numbers", f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{cards}</table>'),
            f'<tr><td style="padding:4px 24px 6px">{todo}</td></tr>',
            section("Who did what this week", funnel, f"Out of {f[0][1] if f else 0} people. Each bar is how many got that far."),
            section("Other things people did", extras),
            section("People each day", day_chart(s["daily"]), f'{s["people"]} people this week: {s["new"]} new, {s["returning"]} came back, {s["signed"]} signed in')]
    if s["refs"]:
        body.append(section("Where new people came from", table(["Link", "New", "Saved first visit", "Signed in"], [[escape(r[0]), r[1], r[2], r[3]] for r in s["refs"]]),
                            "From links like gradrise.app/?ref=ocg"))
    if s["feedback"]:
        votes = " &nbsp; ".join(f'<b>{escape(k)}</b> {v}' for k, v in s["votes"])
        quotes = "".join(f'''<tr><td style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CARD};border:1px solid {LINE};border-left:4px solid {MINT};border-radius:10px"><tr><td style="padding:12px 14px">
<div style="font-size:12px;color:{MUTED}">{escape(q["who"])}, {escape(q["when"])} &nbsp;·&nbsp; would use again: <b style="color:{INK}">{escape(q["again"] or "no answer")}</b></div>
{f'<div style="font-size:14px;color:{INK};margin-top:6px"><b>Problem:</b> {escape(q["issue"])}</div>' if q["issue"] else ""}
{f'<div style="font-size:14px;color:{INK};margin-top:4px"><b>Liked:</b> {escape(q["liked"])}</div>' if q["liked"] else ""}
</td></tr></table></td></tr>''' for q in s["feedback"])
        body.append(section(f'Feedback ({len(s["feedback"])})', f'<p style="margin:0 0 10px;font-size:14px;color:{INK}">Would use again: {votes}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">{quotes}</table>'))
    if s.get("timing"):
        t = s["timing"]; judged = t["right"] + t["early"] + t["late"]
        score = f'{round(100 * t["right"] / judged)}% about right' if judged else "no verdicts yet"
        miss = table(["Item", "It was"], [[escape(w[:70]), "earlier than we said" if a == "early" else "later than we said"] for w, a in t["misses"]], ["left", "left"]) if t["misses"] else ""
        body.append(section(f'Were our dates right? ({t["total"]} answers)', f'<p style="margin:0 0 10px;font-size:14px;color:{INK}"><b>{score}</b> &nbsp; Right {t["right"]} &nbsp; Earlier {t["early"]} &nbsp; Later {t["late"]} &nbsp; Not sure {t["unsure"]}</p>{miss}',
                            "Students checking dates GradRise put on their calendar. Fix the misses in data/playbooks.json."))
    if s["people_rows"]:
        body.append(section("Most active people", table(["Person", "Days", "Searches", "Jobs opened", "Saved", "Applied"], s["people_rows"][:10]),
                            "Signed-in students show by the start of their email; others are guests."))
    if s["flags"]:
        body.append(section(f'Roles people flagged ({len(s["flags"])})', table(["Role", "Why"], [[f'<a href="https://gradrise.app/jobs/{escape(j)}" style="color:{BLUE}">{escape(t[:70])}</a>', escape(w)] for j, t, w in s["flags"][:15]], ["left", "left"])))

    return f'''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>GradRise pilot</title></head>
<body style="margin:0;padding:0;background:{BG};font-family:{FONT}">
<div style="display:none;max-height:0;overflow:hidden">{escape(s["preheader"])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{BG}"><tr><td align="center" style="padding:18px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:{BG}">
<tr><td style="background:{NAVY};border-radius:16px;padding:22px 24px">
  <div style="font-size:20px;font-weight:800;color:#FFFFFF">Grad<span style="color:{MINT}">Rise</span> pilot report</div>
  <div style="font-size:14px;color:#C9D2E6;margin-top:4px">{escape(s["range"])}</div>
</td></tr>
{"".join(body)}
<tr><td style="padding:22px 24px 30px;font-size:12px;color:{MUTED};line-height:1.5">
"New" means first time on GradRise this week. A phone or laptop counts as one person until they sign in, then joins their account. Bots, crawlers and site checks aren't counted.<br>
Full numbers: GitHub, Actions, Pilot stats.
</td></tr>
</table></td></tr></table></body></html>'''
