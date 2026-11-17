"""Daily job fetcher.

Reads data/feeds.csv, pulls every open posting from each company's public job board,
and keeps a running history in data/:

  jobs.csv          every posting ever seen: first_seen, closed_on, reopened count
  student_jobs.csv  the open intern / new grad / entry-level subset, for quick reading
  descriptions/     full text of new student postings, one gzipped file per day
  runs.csv          one line per run: totals, new, closed, failed feeds
  feed_health.csv   per-feed status from the latest run

A posting is only marked closed when its feed was fetched successfully and the posting
is gone. A feed that errors leaves its postings untouched, so an outage never looks
like a wave of closings.

Usage:  python fetch.py [--date YYYY-MM-DD] [--only "Company A,Company B"]
"""
import argparse, collections, glob, csv, gzip, html, json, os, re, sys, time, threading
import concurrent.futures as cf
from datetime import datetime, timedelta, timezone

import requests

from jobstore import read_jobs, write_jobs

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
JOB_FIELDS = ["key", "company", "ats", "job_id", "title", "location", "department", "level",
              "url", "posted", "first_seen", "closed_on", "reopened", "closes"]

S = requests.Session()
# The whole fetch gets a fixed amount of time. A Workday board not reached in time keeps yesterday's roles
# (it counts as failed for this run) instead of the run being killed and nothing being saved.
START = time.time()
BUDGET = float(os.environ.get("FETCH_BUDGET_MIN", "50")) * 60
def over_budget(spare=0):
    return time.time() - START > BUDGET - spare
S.headers["User-Agent"] = "career-engine/0.1 (student project; reads public job boards once a day)"
_workable_lock = threading.Lock()

INTERN = re.compile(r"\b(intern(ship)?s?|co-?op|summer (analyst|associate)|apprentice(ship)?|fellow(ship)?)\b", re.I)
NEWGRAD = re.compile(r"\b(new ?grad(uate)?s?|university grad(uate)?|campus|early[- ]career|entry[- ]level|"
                     r"graduate program|rotational|analyst program|class of 20\d\d|recent grad(uate)?s?)\b", re.I)
ENTRY = re.compile(r"\b(sdr|bdr|(sales|business|account) development rep(resentative)?|"
                   r"associate account executive|junior|analyst,? (i|1)|associate,? (i|1))\b", re.I)
SENIOR = re.compile(r"\b(senior|sr\.?|staff|principal|lead|manager|director|head of|vp|vice president|chief)\b", re.I)


def level_of(title):
    if SENIOR.search(title):
        return ""
    if INTERN.search(title):
        return "intern"
    if NEWGRAD.search(title):
        return "new_grad"
    if ENTRY.search(title):
        return "entry"
    return ""


def fed_level(dept):
    """USAJOBS jobs rarely say 'intern' in the title; the hiring path and grade say it instead."""
    d = (dept or "").lower()
    if "level: student" in d:  # NYC Jobs
        return "intern"
    if "level: entry-level" in d:
        return "entry"
    if "hiring:" not in d:
        return ""
    if "student" in d:
        return "intern"
    if "graduates" in d:
        return "new_grad"
    m = re.search(r"\bgs-0?(\d+)", d)
    if m and int(m.group(1)) <= 7:
        return "entry"
    return ""


def text_of(raw):
    """HTML (possibly escaped) to plain text."""
    if not raw:
        return ""
    t = html.unescape(raw)
    t = re.sub(r"<(br|/p|/li|/h\d|/div)[^>]*>", "\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = html.unescape(t)
    return re.sub(r"[ \t]+", " ", re.sub(r"\n\s*\n+", "\n", t)).strip()


def get(url, **kw):
    for attempt in range(3):
        r = S.get(url, timeout=45, **kw)
        if r.status_code in (429, 500, 502, 503, 504) and attempt < 2:
            time.sleep(3 * (attempt + 1))
            continue
        r.raise_for_status()
        return r
    return r


# Years of experience a posting asks for. Keeps the lowest number and the sentence it came from.
YEARS = re.compile(r"(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs?)(?:['’]s?)?\s*(?:of\s+)?[a-z/&,()\- ]{0,50}?experience", re.I)
NOT_STUDENT_TITLE = re.compile(r"\b(senior|sr\.?|staff|principal|lead|director|head|vp|vice president|manager|chief|partner|counsel|iii|iv)\b", re.I)


def years_required(text):
    best = None
    for m in YEARS.finditer(text or ""):
        y = int(m.group(1))
        if y > 15:
            continue
        if best is None or y < best[0]:
            a = max(text.rfind(".", 0, m.start()), text.rfind("\n", 0, m.start())) + 1
            b = [i for i in (text.find(".", m.end()), text.find("\n", m.end())) if i != -1]
            best = (y, re.sub(r"\s+", " ", text[a:(min(b) + 1 if b else len(text))]).strip()[:220])
    return best


def job(jid, title, loc="", url="", posted="", dept="", desc=""):
    return {"job_id": str(jid), "title": (title or "").strip(), "location": (loc or "").strip(),
            "url": url or "", "posted": (posted or "")[:10], "department": (dept or "").strip(), "desc": desc or ""}


# ---- one function per job board system; each returns a list of job() dicts ----

def greenhouse(b):
    out = []
    for j in get(f"https://boards-api.greenhouse.io/v1/boards/{b}/jobs?content=true").json().get("jobs", []):
        dept = ", ".join(d.get("name", "") for d in j.get("departments") or [])
        out.append(job(j["id"], j.get("title"), (j.get("location") or {}).get("name"), j.get("absolute_url"),
                       j.get("first_published") or j.get("updated_at"), dept, j.get("content")))
    return out


def lever(b):
    out = []
    for j in get(f"https://api.lever.co/v0/postings/{b}?mode=json").json():
        c = j.get("categories") or {}
        posted = ""
        if j.get("createdAt"):
            posted = datetime.fromtimestamp(j["createdAt"] / 1000, timezone.utc).strftime("%Y-%m-%d")
        out.append(job(j["id"], j.get("text"), c.get("location"), j.get("hostedUrl"), posted, c.get("team"),
                       j.get("descriptionPlain")))
    return out


def ashby(b):
    out = []
    for j in get(f"https://api.ashbyhq.com/posting-api/job-board/{b}?includeCompensation=true").json().get("jobs", []):
        desc = j.get("descriptionPlain") or ""
        comp = (j.get("compensation") or {}).get("compensationTierSummary")
        if comp:
            desc = f"Compensation: {comp}\n{desc}"
        out.append(job(j["id"], j.get("title"), j.get("location"), j.get("jobUrl"), j.get("publishedAt"),
                       j.get("department"), desc))
    return out


def smartrecruiters(b):
    out, off = [], 0
    while True:
        d = get(f"https://api.smartrecruiters.com/v1/companies/{b}/postings?limit=100&offset={off}").json()
        for j in d.get("content", []):
            loc = j.get("location") or {}
            where = ", ".join(x for x in [loc.get("city"), loc.get("region"), loc.get("country")] if x)
            out.append(job(j["id"], j.get("name"), where, f"https://jobs.smartrecruiters.com/{b}/{j['id']}",
                           j.get("releasedDate"), (j.get("department") or {}).get("label")))
            out[-1]["detail"] = f"https://api.smartrecruiters.com/v1/companies/{b}/postings/{j['id']}"
        off += 100
        if off >= d.get("totalFound", 0) or off >= 5000:
            return out


def rippling(b):
    seen, out = set(), []
    for j in get(f"https://ats.rippling.com/api/v2/board/{b}/jobs").json().get("items", []):
        if j["id"] in seen:  # one row per location in this feed
            continue
        seen.add(j["id"])
        loc = "; ".join(l.get("name", "") for l in j.get("locations") or [])
        out.append(job(j["id"], j.get("name"), loc, j.get("url"), "", (j.get("department") or {}).get("name")))
    return out


def recruitee(b):
    return [job(j["id"], j.get("title"), j.get("location"), j.get("careers_url"), j.get("published_at"),
                j.get("department"), j.get("description"))
            for j in get(f"https://{b}.recruitee.com/api/offers/").json().get("offers", [])]


def breezy(b):
    return [job(j["id"], j.get("name"), (j.get("location") or {}).get("name"), j.get("url"),
                j.get("published_date"), j.get("department"))
            for j in get(f"https://{b}.breezy.hr/json").json()]


def workable(b):
    with _workable_lock:
        time.sleep(1.5)
        d = get(f"https://apply.workable.com/api/v1/widget/accounts/{b}").json()
    return [job(j.get("shortcode"), j.get("title"), ", ".join(x for x in [j.get("city"), j.get("country")] if x),
                j.get("url"), j.get("published_on"), j.get("department")) for j in d.get("jobs", [])]


def bamboohr(b):
    d = get(f"https://{b}.bamboohr.com/careers/list", allow_redirects=False).json()
    return [job(j["id"], j.get("jobOpeningName"), (j.get("location") or {}).get("city"),
                f"https://{b}.bamboohr.com/careers/{j['id']}", "", j.get("departmentLabel"))
            for j in d.get("result", [])]


class JobList(list):
    """A list of jobs that can be marked partial (the board showed only some of its postings)."""
    partial = False


WD_CAP = 2000  # Workday never lists more than this many results for one search
_wd_headers = {"Content-Type": "application/json", "Accept": "application/json"}


def _wd_posted(text, today=None):
    """'Posted 3 Days Ago' -> a date string. Returns '' when the board only says '30+ Days Ago'."""
    today = today or datetime.now(timezone.utc).date()
    t = (text or "").lower()
    if "today" in t:
        return today.isoformat()
    if "yesterday" in t:
        return (today - timedelta(days=1)).isoformat()
    m = re.search(r"(\d+)(\+?) days? ago", t)
    if m and not m.group(2):
        return (today - timedelta(days=int(m.group(1)))).isoformat()
    return ""


def _wd_urls(board):
    host, tenant, site = board.split("/")
    api = f"https://{host}/wday/cxs/{tenant}/{site}"
    if host.endswith("myworkdaysite.com"):
        page = f"https://{host}/recruiting/{tenant}/{site}"
    else:
        page = f"https://{host}/en-US/{site}"
    return api, page


# Workday hosts hundreds of companies on a handful of shared clusters (wd1, wd3, wd5...), and each cluster limits
# how fast one visitor may ask. Asking for 24 companies at once gets most of them refused (429), so:
# a few companies per cluster at a time, a short pause between requests, and a real wait when told to slow down.
_wd_slots = __import__("collections").defaultdict(lambda: threading.BoundedSemaphore(3))
_wd_next = {}          # cluster -> earliest time the next request may go out
_wd_gap = {}           # cluster -> seconds between requests (grows when the cluster pushes back)
_wd_lock = threading.Lock()


def _wd_cluster(b):
    m = re.search(r"\.(wd\d+)\.", b)
    return m.group(1) if m else b.split("/")[0]


def _wd_pace(cluster):
    with _wd_lock:
        gap = _wd_gap.get(cluster, 0.15)
        now = time.time()
        at = max(now, _wd_next.get(cluster, 0))
        _wd_next[cluster] = at + gap
    if at > now:
        time.sleep(at - now)


def _wd_slow_down(cluster, r, attempt):
    try:
        wait = float(r.headers.get("Retry-After", ""))
    except ValueError:
        wait = (5, 15, 30, 60)[attempt]
    wait = min(max(wait, 3), 20)
    with _wd_lock:
        _wd_gap[cluster] = min(_wd_gap.get(cluster, 0.15) * 1.25, 0.5)
        _wd_next[cluster] = max(_wd_next.get(cluster, 0), time.time() + wait)


def workday(b):
    """Workday career sites load postings 20 at a time from the same feed the public page uses."""
    api, page = _wd_urls(b)
    cluster = _wd_cluster(b)
    with _wd_slots[cluster]:
        return _workday(api, page, cluster, b)


# Workday lists the newest postings first. Most runs only read until they reach postings we already have
# (usually one request per board), so the rate limit goes much further. Every few days, and for boards we
# have never read, the whole board is read so that roles that came down get marked closed.
WD_KNOWN = {}      # board -> job ids we have open from it
WD_FULL_DUE = set()  # boards due a full read this run


def _wd_post(api, cluster, body):
    for attempt in range(5):
        _wd_pace(cluster)
        r = S.post(f"{api}/jobs", headers=_wd_headers, timeout=45, data=json.dumps(body))
        if r.status_code in (429, 500, 502, 503, 504) and attempt < 4:
            _wd_slow_down(cluster, r, attempt)
            continue
        break
    r.raise_for_status()
    return r.json()


def _workday(api, page, cluster, board=""):
    if over_budget():
        raise TimeoutError("out of time this run; keeping its roles from last time")
    first = _wd_post(api, cluster, {"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": ""})
    have = WD_KNOWN.get(board, set())
    total = first.get("total") or 0
    if total <= WD_SMALL and (not have or board in WD_FULL_DUE):
        return _workday_all(api, page, cluster, first)
    if not have or board in WD_FULL_DUE:
        # A big board in full would be up to 100 requests. Search it for the student words instead: about a dozen
        # requests, and every student role is in there, so those can still be marked closed when they come down.
        return _workday_student(api, page, cluster, first)
    out, off, d = JobList(), 0, first
    while True:
        posts = d.get("jobPostings", [])
        fresh = 0
        for p in posts:
            path = p.get("externalPath") or ""
            jid = path.rstrip("/").split("/")[-1]
            if not jid:
                continue
            fresh += jid not in have
            j = job(jid, p.get("title"), p.get("locationsText"), page + path, _wd_posted(p.get("postedOn")))
            j["detail"] = api + path
            out.append(j)
        off += 20
        if not posts or not fresh or off >= min(d.get("total") or 0, WD_CAP) or over_budget(-300):
            break
        d = _wd_post(api, cluster, {"appliedFacets": {}, "limit": 20, "offset": off, "searchText": ""})
    out.partial = True  # only the newest postings, so nothing gets marked closed from this read
    return out


WD_SMALL = 200  # boards up to this size are read whole (10 requests at most)
WD_SWEEP = ["intern", "internship", "analyst", "graduate", "new grad", "entry level", "early career", "campus",
            "rotational", "trainee", "apprentice", "co-op"]


def _workday_student(api, page, cluster, first):
    out, seen, done = JobList(), set(), []

    def take(d):
        for p in d.get("jobPostings", []):
            path = p.get("externalPath") or ""
            jid = path.rstrip("/").split("/")[-1]
            if jid and jid not in seen:
                seen.add(jid)
                j = job(jid, p.get("title"), p.get("locationsText"), page + path, _wd_posted(p.get("postedOn")))
                j["detail"] = api + path
                out.append(j)

    take(first)  # the newest 20, whatever they are
    for word in WD_SWEEP:
        off, complete = 0, False
        while off < 100:
            if over_budget(-300):
                raise TimeoutError("ran out of time mid-board; keeping its roles from last time")
            d = _wd_post(api, cluster, {"appliedFacets": {}, "limit": 20, "offset": off, "searchText": word})
            take(d)
            off += 20
            if not d.get("jobPostings") or off >= (d.get("total") or 0):
                complete = True
                break
        if complete:
            done.append(word)
    out.partial = True
    # Roles whose title has a word we read every result for, and that didn't come back, have closed
    out.closes = re.compile(r"\b(" + "|".join(re.escape(w) for w in done) + r")\b", re.I) if done else None
    out.sweep = True
    return out


def _workday_all(api, page, cluster, first):
    out, seen, off, total = JobList(), set(), 0, None
    while off < WD_CAP:
        if over_budget(-300):
            raise TimeoutError("ran out of time mid-board; keeping its roles from last time")
        d = first if off == 0 else _wd_post(api, cluster, {"appliedFacets": {}, "limit": 20, "offset": off, "searchText": ""})
        if total is None:
            total = d.get("total", 0)
        posts = d.get("jobPostings", [])
        if not posts:
            break
        for p in posts:
            path = p.get("externalPath") or ""
            jid = path.rstrip("/").split("/")[-1]
            if not jid or jid in seen:
                continue
            seen.add(jid)
            j = job(jid, p.get("title"), p.get("locationsText"), page + path, _wd_posted(p.get("postedOn")))
            j["detail"] = api + path
            out.append(j)
        off += 20
        if total and off >= total:
            break
    out.partial = bool(total and total >= WD_CAP)
    return out


def workday_description(detail_url):
    """Posting text for boards whose job lists leave it out (Workday, SmartRecruiters)."""
    if time.time() > START + BUDGET + 11 * 60:
        return ""  # out of time: the text gets caught up next run
    try:
        if "myworkdayjobs.com" in detail_url:
            _wd_pace(_wd_cluster(detail_url))
        d = get(detail_url, headers={"Accept": "application/json"}).json()
        if "smartrecruiters.com" in detail_url:
            sec = (d.get("jobAd") or {}).get("sections") or {}
            return "\n\n".join((sec.get(k) or {}).get("text", "") for k in
                                 ("jobDescription", "qualifications", "additionalInformation", "companyDescription"))
        if "recruitingCEJobRequisitionDetails" in detail_url:
            it = (d.get("items") or [{}])[0]
            return "\n\n".join(it.get(k) or "" for k in ("ExternalDescriptionStr", "ExternalResponsibilitiesStr", "ExternalQualificationsStr"))
        return d.get("jobPostingInfo", {}).get("jobDescription", "")
    except Exception:
        return ""


def jibe(b):
    """Career sites built on Jibe (the iCIMS front end at careers.<company>.com: SIG, PepsiCo, ICE, AMD, ZS,
    State Farm, Aon, Costco...). Its own public /api/jobs feed, with the posting text. Board: the site's host.
    Big sites (over 1,500 roles) are searched by student words instead, and marked partial."""
    def page(n, word=""):
        params = {"page": n, "limit": 100, "sortBy": "posted_date", "descending": "true"}
        if word:
            params["keywords"] = word
        return get(f"https://{b}/api/jobs", params=params, headers={"Accept": "application/json"}).json()

    def add(d, out, seen):
        for x in d.get("jobs") or []:
            j = x.get("data") or x
            jid = str(j.get("req_id") or j.get("slug") or "")
            if not jid or jid in seen:
                continue
            seen.add(jid)
            cats = j.get("category") or j.get("categories") or ""
            dept = ", ".join(c.get("name", "") for c in cats) if isinstance(cats, list) and cats and isinstance(cats[0], dict) else re.sub(r"[\[\]']", "", str(cats)).strip()
            out.append(job(jid, j.get("title"), j.get("full_location") or j.get("location_name"),
                           f"https://{b}/jobs/{j.get('slug') or jid}", j.get("posted_date") or j.get("create_date"),
                           dept, (j.get("description") or "") + "\n\n" + (j.get("qualifications") or "")))

    out, seen = JobList(), set()
    first = page(1)
    total = first.get("totalCount") or 0
    if total <= 1500:
        add(first, out, seen)
        for n in range(2, (total + 99) // 100 + 1):
            add(page(n), out, seen)
        return out
    for word in STUDENT_WORDS:
        for n in range(1, 4):
            d = page(n, word)
            add(d, out, seen)
            if n * 100 >= (d.get("totalCount") or 0):
                break
    out.partial = True
    return out


# ---- Sitemaps: one reader for custom career sites ----
# Many big employers run their own career site instead of a shared job system (Meta, Intuit, Moody's and the
# many "jobs.<company>.com" sites built on Radancy). Most publish a sitemap listing every open job's page, and
# each page carries the standard JobPosting data that Google for Jobs reads. So: read the sitemap every run
# (one request: it is the full list of what's open, so anything missing from it has closed), and open the
# page only for jobs we haven't seen before, a few hundred a run, politely. Only pages robots.txt allows.
# Board: the sitemap URL, then "|" and a pattern that job links match (optional).
SITEMAP_KNOWN = {}     # board -> {job_id: known row} for jobs already saved
SITEMAP_NEW_CAP = 300  # new job pages opened per board per run; the rest are picked up next run
US_STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split())
_robots = {}


def _allowed(url):
    from urllib import robotparser
    from urllib.parse import urlparse
    u = urlparse(url)
    root = f"{u.scheme}://{u.netloc}"
    if root not in _robots:
        rp = robotparser.RobotFileParser()
        try:
            r = S.get(root + "/robots.txt", timeout=20)
            rp.parse(r.text.splitlines() if r.status_code == 200 else [])
        except Exception:
            rp.parse([])
        _robots[root] = rp
    return _robots[root].can_fetch(S.headers["User-Agent"], url)


def _sitemap_urls(url, depth=0):
    """Every <loc> in a sitemap, following sitemap indexes (and .gz files) one level down."""
    r = get(url)
    body = gzip.decompress(r.content).decode("utf-8", "replace") if url.endswith(".gz") else r.text
    locs = [html.unescape(x.strip()) for x in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
    if "<sitemapindex" in body[:2000] and depth == 0:
        out = []
        for sub in locs[:40]:
            out += _sitemap_urls(sub, 1)
        return out
    return locs


def _job_id(u):
    parts = [p for p in re.split(r"[/?=&#]", u.rstrip("/")) if p]
    for p in reversed(parts):
        if re.search(r"\d{3,}", p):
            return p[-60:]
    return parts[-1][-60:] if parts else u[-60:]


def _posting(u):
    """Title, location, date and text from a job page's JobPosting data (or its page title as a fallback)."""
    t = get(u, headers={"Accept": "text/html"}).text
    for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', t, re.S | re.I):
        try:
            d = json.loads(block.strip())
        except ValueError:
            continue
        items = d if isinstance(d, list) else d.get("@graph", [d]) if isinstance(d, dict) else []
        for x in items:
            if isinstance(x, dict) and "JobPosting" in str(x.get("@type")):
                locs = x.get("jobLocation") or []
                locs = locs if isinstance(locs, list) else [locs]
                where = "; ".join(", ".join(v for v in [(l.get("address") or {}).get("addressLocality"), (l.get("address") or {}).get("addressRegion"),
                                                         (l.get("address") or {}).get("addressCountry") if isinstance((l.get("address") or {}).get("addressCountry"), str) else ""] if v)
                                  or l.get("name", "") for l in locs if isinstance(l, dict))
                if not where and "TELECOMMUTE" in str(x.get("jobLocationType")):
                    where = "Remote"
                return html.unescape(str(x.get("title") or "")), where, str(x.get("datePosted") or "")[:10], html.unescape(str(x.get("description") or ""))
    m = re.search(r'<meta[^>]+property="og:title"[^>]+content="([^"]+)"', t) or re.search(r"<title>([^<]+)</title>", t)
    return (html.unescape(m.group(1)).split(" | ")[0].strip() if m else ""), "", "", ""


def sitemap(b):
    src, _, pat = b.partition("|")
    rx = re.compile(pat or r"/jobs?/|job_details|jobdetail|/positions?/|/opening|/requisition", re.I)
    urls = list(dict.fromkeys(u for u in _sitemap_urls(src) if rx.search(u)))
    if not urls:
        raise ValueError("the sitemap lists no job pages")
    have = SITEMAP_KNOWN.get(b, {})
    out = JobList()
    out.alive = set()
    new = []
    for u in urls:
        jid = _job_id(u)
        out.alive.add(jid)
        row = have.get(jid)
        if row:
            out.append(job(jid, row["title"], row["location"], row["url"] or u, row["posted"], row["department"]))
        else:
            new.append((jid, u))
    # Student-sounding links first, so a big site's internships don't wait behind its store jobs
    new.sort(key=lambda x: (0 if re.search(r"intern|graduate|analyst|associate|campus|early|entry|student|program", x[1], re.I) else 1,
                            0 if re.search(r"united-states|/us/|-usa|\b[A-Z]{2}-\d{5}", x[1], re.I) else 1))
    opened = 0
    for jid, u in new:
        if opened >= SITEMAP_NEW_CAP or over_budget(-120):
            break
        if not _allowed(u):
            continue
        try:
            title, where, posted, desc = _posting(u)
        except Exception:
            continue
        opened += 1
        if not where:  # SuccessFactors-style links carry the place: .../job/New-York-...-NY-10001-8604/123/
            m = re.search(r"-([A-Z]{2})-\d{5}(?:-\d+)?/", u)
            where = f"{m.group(1)}, United States" if m and m.group(1) in US_STATES else ""
        if title:
            out.append(job(jid, title, where, u, posted, "", desc))
        time.sleep(0.3)
    return out


# Big boards are searched by student words instead of pulled whole (JPMorgan alone lists 7,000+ roles)
STUDENT_WORDS = ["intern", "internship", "analyst", "graduate", "university", "campus", "early career", "entry level", "rotational", "associate program"]


def oracle(b):
    """Oracle Recruiting Cloud, the public feed behind '/hcmUI/CandidateExperience' career sites. Board: host/site."""
    host, site = b.split("/")
    api = f"https://{host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions"
    out, seen = JobList(), set()
    for word in STUDENT_WORDS:
        off = 0
        while off < 500:
            r = S.get(api, timeout=45, headers={"Accept": "application/json"}, params={
                "onlyData": "true", "expand": "requisitionList",
                "finder": f'findReqs;siteNumber={site},keyword="{word}",limit=25,offset={off},sortBy=POSTING_DATES_DESC'})
            r.raise_for_status()
            items = r.json().get("items") or [{}]
            reqs = items[0].get("requisitionList") or []
            for q in reqs:
                jid = str(q.get("Id") or "")
                if not jid or jid in seen:
                    continue
                seen.add(jid)
                j = job(jid, q.get("Title"), q.get("PrimaryLocation"),
                        f"https://{host}/hcmUI/CandidateExperience/en/sites/{site}/job/{jid}", q.get("PostedDate") or "")
                j["detail"] = (f"https://{host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails"
                               f'?expand=all&onlyData=true&finder=ById;Id="{jid}",siteNumber={site}')
                out.append(j)
            if len(reqs) < 25:
                break
            off += 25
            time.sleep(0.3)
    return out


def eightfold(b):
    """Eightfold career sites (Netflix and others). Board: host/domain."""
    host, domain = b.split("/")
    out, seen, start = JobList(), set(), 0
    while start < 3000:
        r = S.get(f"https://{host}/api/apply/v2/jobs", timeout=45, headers={"Accept": "application/json"},
                  params={"domain": domain, "start": start, "num": 10})
        r.raise_for_status()
        d = r.json()
        pos = d.get("positions") or []
        for p in pos:
            jid = str(p.get("id") or "")
            if not jid or jid in seen:
                continue
            seen.add(jid)
            t = p.get("t_create")
            posted = datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d") if isinstance(t, (int, float)) else ""
            out.append(job(jid, p.get("name"), p.get("location"),
                           p.get("canonicalPositionUrl") or f"https://{host}/careers?pid={jid}&domain={domain}",
                           posted, p.get("department"), text_of(p.get("job_description") or "")))
        start += 10
        if not pos or start >= (d.get("count") or 0):
            break
        time.sleep(0.25)
    return out


def amazon(b):
    """amazon.jobs public search, US only, by student words. Board: words separated by |."""
    out, seen = JobList(), set()
    for word in b.split("|"):
        off = 0
        while off < 1000:
            r = S.get("https://www.amazon.jobs/en/search.json", timeout=45, params={
                "base_query": word, "result_limit": 100, "offset": off, "sort": "recent",
                "normalized_country_code[]": "USA"})
            r.raise_for_status()
            rows = r.json().get("jobs") or []
            for p in rows:
                jid = str(p.get("id_icims") or p.get("id") or "")
                if not jid or jid in seen:
                    continue
                seen.add(jid)
                try:
                    posted = datetime.strptime(p.get("posted_date", ""), "%B %d, %Y").strftime("%Y-%m-%d")
                except ValueError:
                    posted = ""
                desc = "\n\n".join(text_of(p.get(k) or "") for k in ("description", "basic_qualifications", "preferred_qualifications"))
                out.append(job(jid, p.get("title"), p.get("normalized_location") or p.get("location"),
                               "https://www.amazon.jobs" + (p.get("job_path") or f"/en/jobs/{jid}"), posted,
                               p.get("job_category"), desc))
            if len(rows) < 100:
                break
            off += 100
            time.sleep(0.4)
    return out


def nyc_jobs(b):
    """New York City government jobs from NYC Open Data (dataset id as board). Student and entry-level only."""
    r = S.get(f"https://data.cityofnewyork.us/resource/{b}.json", timeout=60, params={
        "$where": "career_level in('Student','Entry-Level')", "$limit": 5000, "$order": "posting_date DESC"})
    r.raise_for_status()
    out, seen = JobList(), set()
    for p in r.json():
        jid = str(p.get("job_id") or "")
        if not jid or jid in seen:
            continue
        seen.add(jid)
        pay = ""
        if p.get("salary_range_from"):
            pay = f"Salary: ${float(p['salary_range_from']):,.0f} - ${float(p.get('salary_range_to') or p['salary_range_from']):,.0f} {p.get('salary_frequency', '')}."
        desc = "\n\n".join(x for x in (p.get("job_description"), p.get("minimum_qual_requirements"),
                                       p.get("preferred_skills"), pay) if x)
        title = p.get("business_title") or p.get("civil_service_title")
        if p.get("career_level") == "Student" and not INTERN.search(title or ""):
            title = f"{title} (Student)"
        out.append(job(jid, title, (p.get("work_location") or "New York") + ", New York, NY",
                       f"https://cityjobs.nyc.gov/job/{jid}", (p.get("posting_date") or "")[:10],
                       f"{p.get('agency') or 'NYC'} | level: {p.get('career_level', '')}", desc))
    return out


BACKFILL = int(os.environ.get("DESC_BACKFILL", "2500"))  # older student roles to fetch missing text for, per run


USAJOBS_KEY = os.environ.get("USAJOBS_API_KEY", "").strip()
USAJOBS_EMAIL = os.environ.get("USAJOBS_EMAIL", "").strip()
# Each board is one USAJOBS search. "student" and "graduates" are the hiring paths for current
# students and recent grads (Pathways); "gs5-9" is every open-to-the-public GS-5 to GS-9 job.
USAJOBS_SEARCHES = {
    "student": {"HiringPath": "student"},
    "graduates": {"HiringPath": "graduates"},
    "gs5-9": {"HiringPath": "public", "PayGradeLow": "05", "PayGradeHigh": "09"},
}


def usajobs(b):
    """Federal jobs from the official USAJOBS search API (needs a free key from developer.usajobs.gov)."""
    params = dict(USAJOBS_SEARCHES[b], ResultsPerPage=500)
    headers = {"Host": "data.usajobs.gov", "User-Agent": USAJOBS_EMAIL, "Authorization-Key": USAJOBS_KEY}
    out, page = [], 1
    while page <= 40:
        d = get("https://data.usajobs.gov/api/search", params=dict(params, Page=page), headers=headers).json()
        res = d.get("SearchResult", {})
        items = res.get("SearchResultItems", [])
        for it in items:
            m = it.get("MatchedObjectDescriptor", {})
            ua = (m.get("UserArea") or {}).get("Details") or {}
            paths = ua.get("HiringPath") or []
            grade = ""
            if m.get("JobGrade"):
                g = m["JobGrade"][0].get("Code", "")
                lo, hi = ua.get("LowGrade", ""), ua.get("HighGrade", "")
                grade = f"{g}-{lo}" + (f"/{hi}" if hi and hi != lo else "")
            agency = m.get("OrganizationName") or m.get("DepartmentName") or "Federal government"
            dept = " · ".join(x for x in [m.get("DepartmentName", ""), "hiring: " + ",".join(paths) if paths else "",
                                          grade] if x)
            pay = ""
            rem = (m.get("PositionRemuneration") or [{}])[0]
            if rem.get("MinimumRange"):
                pay = f"Pay: ${float(rem['MinimumRange']):,.0f} to ${float(rem.get('MaximumRange') or 0):,.0f} {rem.get('RateIntervalCode', '')}\n"
            j = job(it.get("MatchedObjectId") or m.get("PositionID"), m.get("PositionTitle"),
                    m.get("PositionLocationDisplay"), m.get("PositionURI"),
                    m.get("PublicationStartDate"), dept, pay + (ua.get("JobSummary") or m.get("QualificationSummary") or ""))
            j["company"] = agency
            j["closes"] = (m.get("ApplicationCloseDate") or "")[:10]
            out.append(j)
        total_pages = int(res.get("UserArea", {}).get("NumberOfPages") or 1)
        if page >= total_pages or not items:
            break
        page += 1
    return out


FETCHERS = {"Greenhouse": greenhouse, "Lever": lever, "Ashby": ashby, "SmartRecruiters": smartrecruiters,
            "Rippling ATS": rippling, "Recruitee": recruitee, "Breezy": breezy, "Workable": workable,
            "BambooHR": bamboohr, "Workday": workday, "USAJOBS": usajobs,
            "Oracle": oracle, "Eightfold": eightfold, "Amazon": amazon,
            "NYC Jobs": nyc_jobs, "Jibe": jibe, "Sitemap": sitemap}


def pull(feed):
    try:
        return feed, FETCHERS[feed["ats"]](feed["board"]), ""
    except Exception as e:  # network, bad JSON, board removed
        return feed, None, f"{type(e).__name__}: {str(e)[:120]}"


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write_csv(path, fields, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    today = a.date

    feeds = read_csv(os.path.join(DATA, "feeds.csv"))
    if a.only:
        want = {x.strip().lower() for x in a.only.split(",")}
        feeds = [f for f in feeds if f["company"].lower() in want]

    if not (USAJOBS_KEY and USAJOBS_EMAIL):
        skipped = [f for f in feeds if f["ats"] == "USAJOBS"]
        if skipped:
            print(f"Skipping {len(skipped)} USAJOBS searches: set USAJOBS_API_KEY and USAJOBS_EMAIL to turn them on.")
        feeds = [f for f in feeds if f["ats"] != "USAJOBS"]

    known = {r["key"]: r for r in read_jobs()}
    # Each feed's keys, found once. Scanning all 700k keys once per feed took about 10 minutes a run.
    by_feed = collections.defaultdict(list)  # "ats:board:" -> keys
    for k, r in known.items():
        by_feed[k[: len(k) - len(r["job_id"])] if r.get("job_id") and k.endswith(r["job_id"]) else k.rsplit(":", 1)[0] + ":"].append(k)
    # Workday boards wait their turn per cluster. They get their own workers so they can never hold up
    # the thousands of Greenhouse, Ashby and Lever boards, which finish in about 20 minutes on their own.
    # Nothing is allowed to hold up the save: whatever hasn't answered by the deadline counts as failed this run
    # (its roles stay as they were) and the rest is saved.
    results = [None] * len(feeds)
    seen_path = os.path.join(DATA, "workday_checked.json")
    try:
        checked = json.load(open(seen_path, encoding="utf-8"))
    except (OSError, ValueError):
        checked = {}
    checked = {k: v for k, v in checked.items() if isinstance(v, dict)}
    wd = sorted((i for i, f in enumerate(feeds) if f["ats"] == "Workday"), key=lambda i: checked.get(feeds[i]["board"], {}).get("c", ""))
    full_before = (datetime.now(timezone.utc) - timedelta(days=4)).strftime("%Y-%m-%dT%H:%M")
    for f in feeds:
        if f["ats"] == "Sitemap":
            SITEMAP_KNOWN[f["board"]] = {known[k]["job_id"]: known[k] for k in by_feed.get(f"Sitemap:{f['board']}:", ()) if not known[k]["closed_on"]}
    for i in wd:
        b = feeds[i]["board"]
        prefix = f"Workday:{b}:"
        WD_KNOWN[b] = {known[k]["job_id"] for k in by_feed.get(prefix, ()) if not known[k]["closed_on"]}
        if b not in checked:  # first time: spread the full reads over the next three days instead of all at once
            first_full = datetime.now(timezone.utc) - timedelta(hours=sum(map(ord, b)) % 96)
            checked[b] = {"f": first_full.strftime("%Y-%m-%dT%H:%M")}
        if checked[b].get("f", "") < full_before:
            WD_FULL_DUE.add(b)
    rest = [i for i, f in enumerate(feeds) if f["ats"] != "Workday"]
    # One small pool per Workday cluster. With one shared pool, every worker ended up waiting on the busiest
    # cluster (wd1) while boards on quiet clusters (wd3, wd12, wd108...) never got a turn.
    fast = cf.ThreadPoolExecutor(24)
    by_cluster = collections.defaultdict(list)
    for i in wd:
        by_cluster[_wd_cluster(feeds[i]["board"])].append(i)
    pools = [fast] + [cf.ThreadPoolExecutor(3) for _ in by_cluster]
    futs = {fast.submit(pull, feeds[i]): i for i in rest}
    for pool, idx in zip(pools[1:], by_cluster.values()):
        futs.update({pool.submit(pull, feeds[i]): i for i in idx})
    print(f"Workday: {len(wd)} boards on {len(by_cluster)} clusters: "
          + ", ".join(f"{c} {len(v)}" for c, v in sorted(by_cluster.items(), key=lambda x: -len(x[1]))[:8]), flush=True)
    deadline = START + BUDGET + 8 * 60
    last = time.time()
    pending = set(futs)
    while pending and time.time() < deadline:
        done, pending = cf.wait(pending, timeout=min(60, max(1, deadline - time.time())), return_when=cf.FIRST_COMPLETED)
        for fu in done:
            results[futs[fu]] = fu.result()
        if time.time() - last > 120:
            left = collections.Counter(feeds[futs[f]]["ats"] for f in pending)
            print(f"  {round((time.time() - START) / 60)} min: {len(futs) - len(pending)} of {len(futs)} feeds done; waiting on {dict(left.most_common(4))}", flush=True)
            last = time.time()
    if pending:
        print(f"  out of time: {len(pending)} feeds didn't answer and keep their roles from last time: "
              + ", ".join(sorted({feeds[futs[f]]['company'] for f in pending})[:15]), flush=True)
        for f in pending:
            results[futs[f]] = (feeds[futs[f]], None, "out of time this run")
    for pool in pools:
        pool.shutdown(wait=False, cancel_futures=True)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M")
    for i in wd:
        if results[i] and results[i][1] is not None:
            c = checked.setdefault(feeds[i]["board"], {})
            c["c"] = stamp
            if not getattr(results[i][1], "partial", False) or getattr(results[i][1], "sweep", False):
                c["f"] = stamp
    with open(seen_path, "w", encoding="utf-8") as fh:
        json.dump(checked, fh, separators=(",", ":"), sort_keys=True)
    ok_wd = sum(1 for i in wd if results[i] and results[i][1] is not None)
    full_wd = sum(1 for i in wd if results[i] and results[i][1] is not None and (not getattr(results[i][1], "partial", False) or getattr(results[i][1], "sweep", False)))
    print(f"Workday: {ok_wd} of {len(wd)} boards checked this run ({full_wd} read in full); the rest go first next run", flush=True)
    print(f"fetched {len(feeds)} feeds in {round((time.time() - START) / 60)} min", flush=True)
    # Second chance for anything that failed (mostly sites that said "slow down"): wait, then go gently
    again = [i for i, (_, jobs, _) in enumerate(results) if jobs is None]
    if again and len(again) < len(feeds) * 0.5 and not over_budget(600):
        print(f"{len(again)} feeds failed on the first pass; retrying them slowly")
        time.sleep(20)
        with cf.ThreadPoolExecutor(4) as ex:
            for i, res in zip(again, ex.map(pull, [feeds[i] for i in again])):
                if res[1] is not None:
                    results[i] = res
        print(f"  {sum(1 for i in again if results[i][1] is not None)} of {len(again)} recovered")

    # Keys whose text we already saved, so roles that turn out to be gettable get their text saved once
    saved = set()
    for pth in glob.glob(os.path.join(DATA, "descriptions", "*.jsonl.gz")):
        with gzip.open(pth, "rt", encoding="utf-8") as f:
            for line in f:
                d = json.loads(line)
                if d.get("description"):  # saved without text doesn't count: catch it up
                    saved.add(d.get("key"))
    exp_path = os.path.join(DATA, "experience.csv")
    exp = {r["key"]: r for r in read_csv(exp_path)} if os.path.exists(exp_path) else {}
    new, closed, reopened, health, new_student = 0, 0, 0, [], []
    backfilled = 0
    for feed, jobs, err in results:
        co = feed["company"]
        prefix = f"{feed['ats']}:{feed['board']}:"
        was_open = sum(1 for k in by_feed.get(prefix, ()) if not known[k]["closed_on"])
        if jobs is None:
            health.append({"company": co, "ats": feed["ats"], "board": feed["board"], "status": "FAILED",
                           "open": was_open, "note": err})
            continue
        live = set()
        for j in jobs:
            key = f"{feed['ats']}:{feed['board']}:{j['job_id']}"
            live.add(key)
            lvl = level_of(j["title"]) or fed_level(j["department"])
            row = known.get(key)
            if j["desc"] and not NOT_STUDENT_TITLE.search(j["title"]):
                yr = years_required(text_of(j["desc"]))
                if yr:
                    exp[key] = {"key": key, "years": yr[0], "sentence": yr[1]}
                    # No student label but asks 0-3 years: save its text like a student role
                    if yr[0] <= 3 and not lvl and key not in saved and len(new_student) < 4000:
                        saved.add(key)
                        new_student.append({"key": key, "company": j.get("company") or co, "title": j["title"],
                                            "location": j["location"], "url": j["url"], "level": "",
                                            "path_ids": feed["path_ids"], "description": text_of(j["desc"])[:12000],
                                            "detail": ""})
            jco = j.get("company") or co
            # Catch up on student roles we saw before but never saved the text for
            if row is not None and lvl and key not in saved and backfilled < BACKFILL and (j["desc"] or j.get("detail")):
                saved.add(key)
                backfilled += 1
                new_student.append({"key": key, "company": jco, "title": j["title"], "location": j["location"],
                                    "url": j["url"], "level": lvl, "path_ids": feed["path_ids"],
                                    "description": text_of(j["desc"])[:12000] if j["desc"] else "",
                                    "detail": "" if j["desc"] else j.get("detail", "")})
            if row is None:
                known[key] = {"key": key, "company": jco, "ats": feed["ats"], "job_id": j["job_id"],
                              "title": j["title"], "location": j["location"], "department": j["department"],
                              "level": lvl, "url": j["url"], "posted": j["posted"], "first_seen": today,
                              "closed_on": "", "reopened": "0", "closes": j.get("closes", "")}
                new += 1
                if lvl:
                    saved.add(key)
                    new_student.append({"key": key, "company": jco, "title": j["title"], "location": j["location"],
                                        "url": j["url"], "level": lvl, "path_ids": feed["path_ids"],
                                        "description": text_of(j["desc"])[:12000],
                                        "detail": j.get("detail", "")})
            else:
                if row["closed_on"]:  # came back after disappearing
                    row["closed_on"] = ""
                    row["reopened"] = str(int(row["reopened"] or 0) + 1)
                    reopened += 1
                row.update(title=j["title"], location=j["location"], department=j["department"],
                           level=lvl, url=j["url"], closes=j.get("closes", row.get("closes") or ""))
        partial = getattr(jobs, "partial", False)
        closes = getattr(jobs, "closes", None)
        if partial and closes:  # a student-word sweep: close only the student roles it would have found
            for key in by_feed.get(prefix, ()):
                row = known[key]
                if not row["closed_on"] and key not in live and closes.search(row["title"] or ""):
                    row["closed_on"] = today
                    closed += 1
        if not partial:  # a board that only shows some postings can't tell us what closed
            alive = getattr(jobs, "alive", None)  # sitemaps: still listed, just not opened yet this run
            for key in by_feed.get(prefix, ()):
                row = known[key]
                if not row["closed_on"] and key not in live and not (alive and row["job_id"] in alive):
                    row["closed_on"] = today
                    closed += 1
        note = ""
        if was_open >= 5 and not jobs:
            note = f"dropped from {was_open} open to 0: check the board"
        elif partial:
            note = f"shows only the first {WD_CAP} postings, so closings are not tracked here"
        health.append({"company": co, "ats": feed["ats"], "board": feed["board"],
                       "status": "WARN" if note.startswith("dropped") else "ok", "open": len(live),
                       "note": note})

    rows = sorted(known.values(), key=lambda r: (r["company"].lower(), r["key"]))
    write_jobs(rows)
    open_rows = [r for r in rows if not r["closed_on"]]
    student = sorted((r for r in open_rows if r["level"]), key=lambda r: (r["first_seen"], r["company"]), reverse=True)
    write_csv(os.path.join(DATA, "student_jobs.csv"),
              ["company", "title", "level", "location", "department", "first_seen", "posted", "url"], student)
    open_keys = {r["key"] for r in open_rows}
    write_csv(exp_path, ["key", "years", "sentence"], sorted((v for k, v in exp.items() if k in open_keys), key=lambda r: r["key"]))
    write_csv(os.path.join(DATA, "feed_health.csv"), ["company", "ats", "board", "status", "open", "note"],
              sorted(health, key=lambda h: (h["status"] == "ok", h["company"].lower())))

    # Workday lists don't include the posting text, so fetch it for new student roles (capped per run).
    # Its own time box (see workday_description): the Workday crawl always runs to its deadline, so this
    # step can't wait for spare time or it would never run. Whatever doesn't get text is caught up next run.
    need = [d for d in new_student if d["detail"] and not d["description"]][:1500]
    if need:
        t0 = time.time()
        with cf.ThreadPoolExecutor(6) as ex:
            for d, raw in zip(need, ex.map(workday_description, [d["detail"] for d in need])):
                d["description"] = text_of(raw)[:12000]
        print(f"posting text: got {sum(1 for d in need if d['description'])} of {len(need)} in {round((time.time() - t0) / 60)} min", flush=True)
    for d in new_student:
        d.pop("detail", None)

    if new_student:
        os.makedirs(os.path.join(DATA, "descriptions"), exist_ok=True)
        with gzip.open(os.path.join(DATA, "descriptions", f"{today}.jsonl.gz"), "at", encoding="utf-8") as f:
            for d in new_student:
                f.write(json.dumps(d, ensure_ascii=False) + "\n")

    failed = [h for h in health if h["status"] == "FAILED"]
    run = {"date": today, "feeds": len(feeds), "feeds_failed": len(failed), "open": len(open_rows),
           "open_student": len(student), "new": new, "closed": closed, "reopened": reopened}
    runs_path = os.path.join(DATA, "runs.csv")
    runs = read_csv(runs_path) + [run]
    write_csv(runs_path, list(run.keys()), runs)

    print(json.dumps(run))
    for h in failed:
        print(f"  FAILED {h['company']} ({h['ats']}:{h['board']}): {h['note']}")
    for h in health:
        if h["status"] == "WARN":
            print(f"  WARN {h['company']}: {h['note']}")
    # Fail the run only if most feeds broke, so one dead board doesn't block the daily save.
    if feeds and len(failed) > len(feeds) * 0.5:
        return 1
    return 0


if __name__ == "__main__":
    try:
        code = main() or 0
    except Exception:
        import traceback
        traceback.print_exc()
        code = 1
    # Threads still waiting on a slow site must not keep the job alive after everything is saved
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)
