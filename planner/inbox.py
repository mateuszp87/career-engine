"""Read job emails and turn them into tracker updates and calendar items.

Only emails matching SEARCH are ever fetched: the filter runs on Google's or Microsoft's side,
so the rest of the inbox is never downloaded. Each matching email is classified by fixed rules
(job systems send templated emails, so rules cover nearly all of them) and the facts are kept:
type, company, deadline, link, and the sentence the deadline came from. The email itself is
not stored.

    from planner.inbox import classify
    classify(sender="no-reply@hirevue.com", subject="Ramp: complete your interview", body="...")
"""
import re
from datetime import date, datetime, timedelta

# Senders that only send recruiting email
ATS_DOMAINS = [
    "greenhouse.io", "greenhouse-mail.io", "lever.co", "hire.lever.co", "ashbyhq.com", "myworkday.com",
    "myworkdayjobs.com", "workday.com", "smartrecruiters.com", "icims.com", "taleo.net", "oraclecloud.com",
    "successfactors.com", "jobvite.com", "eightfold.ai", "phenom.com", "avature.net", "rippling.com",
    "workablemail.com", "workable.com", "breezy.hr", "recruitee.com", "bamboohr.com", "paylocity.com",
    "hirevue.com", "codesignal.com", "hackerrank.com", "hackerrankforwork.com", "pymetrics.ai", "harver.com",
    "modernhire.com", "sparkhire.com", "spark-hire.com", "vidcruiter.com", "willo.video", "karat.com",
    "codility.com", "testgorilla.com", "criteriacorp.com", "shl.com", "goodtime.io", "calendly.com",
    "yello.co", "joinhandshake.com", "gem.com", "beamery.com", "paradox.ai",
]
SUBJECT_WORDS = ["application", "applying", "interview", "assessment", "hirevue", "next steps", "offer",
                 "candidacy", "your candidacy", "position", "role", "opportunity", "coding challenge",
                 "online assessment", "superday", "phone screen"]


def gmail_query(newer_than_days=30):
    """Search string for Gmail's API (users.messages.list q=...)."""
    froms = " OR ".join(f"from:{d}" for d in ATS_DOMAINS)
    subj = " OR ".join(f'subject:"{w}"' if " " in w else f"subject:{w}" for w in SUBJECT_WORDS)
    return f"newer_than:{newer_than_days}d ({froms} OR {subj}) -category:promotions -category:social"


def graph_search():
    """Search string for Microsoft Graph (GET /me/messages?$search="...")."""
    return " OR ".join([f"from:{d}" for d in ATS_DOMAINS[:20]] + [f"subject:{w}" for w in SUBJECT_WORDS[:8]])


# ---- classification ----
RULES = [  # (type, pattern), checked in this order on subject + body
    ("offer", r"\b(pleased|excited|delighted|happy) to (extend|offer)|offer (letter|of employment)|"
              r"we('d| would) like to offer you"),
    ("rejection", r"\bunfortunately\b|not (be )?(moving|move) forward|decided to (pursue|move forward with) other|"
                  r"other candidates|will not be (proceeding|moving)|no longer (being )?considered|"
                  r"position has been filled|not selected"),
    ("assessment", r"hirevue|codesignal|hackerrank|codility|pymetrics|harver|modern ?hire|spark ?hire|vidcruiter|"
                   r"karat|testgorilla|\bshl\b|online assessment|video (interview|assessment)|on-?demand interview|"
                   r"one-way interview|coding (challenge|assessment)|skills assessment|game-?based assessment"),
    ("interview", r"\binterview\b|superday|phone screen|schedule (a|your) (call|time|chat|conversation)|"
                  r"availability|calendly\.com|goodtime\.io|speak with (you|our)|meet with (you|the team)"),
    ("applied", r"thank(s| you) for (your )?(applying|application|interest)|(we|we've|we have) received your application|"
                r"application (has been )?(received|submitted)|successfully (applied|submitted)"),
]
COMPILED = [(t, re.compile(p, re.I)) for t, p in RULES]

MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
DATE_RX = re.compile(r"(?:(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\s+)?"
                     r"(?P<m>" + MONTHS + r")\.?\s+(?P<d>\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(?P<y>20\d\d))?"
                     r"|(?P<mm>\d{1,2})/(?P<dd>\d{1,2})(?:/(?P<yy>\d{2,4}))?", re.I)
DEADLINE_CUE = re.compile(r"(complete|submit|finish|due|deadline|expire|no later than|by|before|within)", re.I)
WITHIN_RX = re.compile(r"within (?P<n>\d+|one|two|three|four|five|seven) (?P<u>days?|hours?|business days?)", re.I)
WORDNUM = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "seven": 7}
LINK_RX = re.compile(r"https?://[^\s<>\")']+", re.I)


def _sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text or "") if s.strip()]


def _to_date(m, received):
    if m.group("m"):
        mon = datetime.strptime(m.group("m")[:3].title(), "%b").month
        y = int(m.group("y")) if m.group("y") else received.year
        d = date(y, mon, int(m.group("d")))
    else:
        yy = m.group("yy")
        y = (2000 + int(yy) if yy and len(yy) == 2 else int(yy)) if yy else received.year
        d = date(y, int(m.group("mm")), int(m.group("dd")))
    if not m.group("y") and not m.group("yy") and d < received - timedelta(days=7):
        d = d.replace(year=d.year + 1)  # "Jan 5" written in December means next year
    return d


def find_deadline(text, received):
    """Return (deadline, the sentence it came from) or (None, '')."""
    for s in _sentences(text):
        if not DEADLINE_CUE.search(s):
            continue
        w = WITHIN_RX.search(s)
        if w:
            n = w.group("n")
            n = int(n) if n.isdigit() else WORDNUM[n.lower()]
            days = n if w.group("u").lower().startswith("day") else max(1, n // 24)
            if "business" in w.group("u").lower():
                days = int(days * 7 / 5 + 0.5)
            return received + timedelta(days=days), s
        for m in DATE_RX.finditer(s):
            try:
                return _to_date(m, received), s
            except ValueError:
                continue
    return None, ""


def company_from(sender_name, sender_addr, subject, known_companies=()):
    """Best guess at the company: a known company named in the subject or sender, else the sender's name."""
    hay = f"{sender_name} {subject}".lower()
    for c in sorted(known_companies, key=len, reverse=True):
        if len(c) >= 3 and re.search(r"(?<![a-z])" + re.escape(c.lower()) + r"(?![a-z])", hay):
            return c
    name = re.sub(r"\b(recruiting|careers|talent( acquisition)?|hiring team|university recruiting|no-?reply|jobs)\b",
                  "", sender_name or "", flags=re.I).strip(" -|@,")
    if name and not any(d.split(".")[0] in name.lower() for d in ATS_DOMAINS):
        return name
    dom = (sender_addr or "").split("@")[-1].lower()
    if dom and not any(dom.endswith(d) for d in ATS_DOMAINS) and dom not in ("gmail.com", "outlook.com"):
        return dom.split(".")[-2].title()
    return ""


def is_recruiting(sender_addr, subject):
    dom = (sender_addr or "").split("@")[-1].lower()
    return any(dom.endswith(d) for d in ATS_DOMAINS) or any(w in (subject or "").lower() for w in SUBJECT_WORDS)


def classify(sender="", subject="", body="", sender_name="", received=None, known_companies=()):
    """Turn one email into a tracker/calendar event. Returns None for anything not job-related."""
    received = received or date.today()
    if not is_recruiting(sender, subject):
        return None
    text = f"{subject}\n{body}"
    kind = next((t for t, rx in COMPILED if rx.search(text)), None)
    if kind is None:
        return None
    deadline, evidence = (None, "")
    if kind in ("assessment", "interview", "offer"):
        deadline, evidence = find_deadline(body, received)
    links = [u for u in LINK_RX.findall(body or "") if not re.search(r"unsubscribe|privacy|facebook|linkedin\.com/company|twitter|instagram", u, re.I)]
    action = {"applied": "Mark as applied", "assessment": "Complete the assessment",
              "interview": "Schedule or prepare for the interview", "rejection": "Mark as closed",
              "offer": "Review the offer"}[kind]
    return {"type": kind, "company": company_from(sender_name, sender, subject, known_companies),
            "deadline": deadline.isoformat() if deadline else "", "evidence": evidence,
            "link": links[0] if links else "", "action": action, "subject": subject,
            "tracker_status": {"applied": "Applied", "assessment": "Online assessment", "interview": "Interviewing",
                               "rejection": "Closed", "offer": "Offer"}[kind]}
