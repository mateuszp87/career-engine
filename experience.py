"""How many years of experience a posting asks for, and the sentence that says it.

Keeps the lowest number asked for anywhere (a "preferred" 5 years doesn't hide a "required" 1). Reads:
  "3+ years of experience", "1-2 years of relevant work experience", "two years of experience"
  "a minimum of 2 years in B2B sales", "at least 1 year working in", "2+ years in a customer-facing role"
  "Experience: 3+ years", "0-2 years", "no experience required", "recent graduates encouraged"
"""
import re

WORDNUM = {"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
NUM = r"(\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten)"
RANGE = NUM + r"\s*\+?\s*(?:\(\d{1,2}\)\s*)?(?:(?:-|–|—|to)\s*" + NUM + r"\s*\+?\s*)?"
YRS = r"(?:years?|yrs?)(?:['’]s?)?"

PATTERNS = [
    # "3+ years of (relevant/professional/...) experience", within a short stretch
    re.compile(RANGE + YRS + r"\s*(?:of\s+)?[a-z/&,()\- ]{0,50}?experience", re.I),
    # "minimum of 2 years in sales", "at least 1 year working in", "2+ years in a B2B sales role"
    re.compile(r"(?:minimum of|at least|min\.?|requires?|required:?)\s*" + RANGE + YRS + r"\s+(?:of\s+)?(?:\w+\s+){0,2}(?:in|working|with|as|of|selling|doing|managing|leading)\b", re.I),
    re.compile(RANGE + YRS + r"\s+(?:in|working in|working with|as an?|selling|of work|of professional|of relevant|of full[- ]time|of post[- ]grad\w*)\b", re.I),
    # "Experience: 3+ years", "Years of experience: 2"
    re.compile(r"(?:experience|years of experience)\s*(?:required|level)?\s*[:\-–]\s*" + RANGE + r"(?:" + YRS + r")?", re.I),
]
ZERO = re.compile(r"\b(no (prior |previous |professional |work )?experience (is )?(required|necessary|needed)|"
                  r"(recent|new) (college )?grad(uate)?s? (are )?(encouraged|welcome)|0\s*(-|–|to)\s*\d\s*(years|yrs))\b", re.I)
NOT_EXPERIENCE = re.compile(r"\b(years? old|years? of age|year (contract|program|commitment|degree)|years? of (study|school|college|law school|university|coursework|undergrad\w*|credit)|"
                            r"(founded|in business|serving|for over|more than) \d+ years|\d+ years? (in business|of history|ago|warranty))", re.I)


def _n(x):
    return int(x) if x and x.isdigit() else WORDNUM.get((x or "").lower())


def _sentence(text, a, b):
    s = max(text.rfind(".", 0, a), text.rfind("\n", 0, a)) + 1
    ends = [i for i in (text.find(".", b), text.find("\n", b)) if i != -1]
    return re.sub(r"\s+", " ", text[s:(min(ends) + 1 if ends else len(text))]).strip()[:220]


def years_required(text):
    """(lowest years asked for, the sentence) or None."""
    if not text:
        return None
    best = None
    for rx in PATTERNS:
        for m in rx.finditer(text):
            y = _n(m.group(1))
            if y is None or y > 15:
                continue
            # A part of a bigger ask ("5+ years, including at least 1 year of outbound") or not about hiring
            # ("eligible for equity after one year") isn't the bar
            if re.search(r"\b(including|of which|of those|with at least|within|after|eligible|for at least)\W+(\w+\W+){0,2}$", text[max(0, m.start() - 30):m.start()], re.I):
                continue
            sent = _sentence(text, m.start(), m.end())
            if NOT_EXPERIENCE.search(sent):
                continue
            if best is None or y < best[0]:
                best = (y, sent)
    z = ZERO.search(text)
    if z and (best is None or best[0] > 0):
        best = (0, _sentence(text, z.start(), z.end()))
    return best
