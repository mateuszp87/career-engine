"""Pull hard facts out of student job postings. Never writes anything that isn't in the posting.

Each fact must come with the exact sentence it came from, and that sentence must appear
word for word in the posting, or the fact is thrown out. Missing facts stay blank.

Flow (runs nightly, needs ANTHROPIC_API_KEY):
  1. Collect last night's batch if it finished (Message Batches API, about half price).
  2. Cheap rules first: pay ranges and "no sponsorship" lines.
  3. Send roles not yet read to a new batch, collect it next run. Only fact-bearing lines are sent,
     identical postings are read once, and there's one daily budget across all runs.
Output: data/job_facts.csv (key, field, value, source_sentence, extracted_on)
        data/facts_state.json (which roles are done, pending batch id)
"""
import csv, gzip, hashlib, json, os, re, sys, datetime
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
WEB = os.path.join(ROOT, "web", "data")
OUT = os.path.join(DATA, "job_facts.csv")
STATE = os.path.join(DATA, "facts_state.json")
TODAY = datetime.date.today().isoformat()
MODEL = os.environ.get("FACTS_MODEL", "claude-haiku-5-5")
# A daily budget shared by all three refreshes, not a cap per run
PER_DAY = int(os.environ.get("FACTS_PER_DAY", "700"))
# Only the lines that can hold a fact go to the model. Company boilerplate ("our mission", benefits lists)
# is most of a posting and never holds pay, deadlines, or sponsorship.
RELEVANT = re.compile(r"\$|salary|compensation|pay\b|per hour|hourly|stipend|sponsor|visa|work authori|authorized to work|deadline|apply by|"
                      r"applications? (?:close|due|will be accepted)|no later than|class of|graduat|gpa|grade point|remote|hybrid|on-?site|in[- ]office|"
                      r"days (?:a|per) week|start date|starting (?:in|on)|summer 20|full[- ]time offer|return offer|convert|conversion|"
                      r"\bstart(?:s|ing)?\b|beginning|will close|posting (?:will )?(?:close|expire|end)|accepted (?:at least )?until|until (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|"
                      r"in[- ]person|office|work from home|wfh|flexib|workplace|\busd\b|\d{2},\d{3}|\d{2}k\b|per year|annual|base (?:pay|range)|pay range|range", re.I)
MAX_CHARS = 2500
STRONG = re.compile(r"\$|\d{2},\d{3}|salary|compensation|pay range|per hour|hourly|sponsor|visa|deadline|apply by|close|until|class of|graduat|gpa", re.I)


def trimmed(text):
    """The sentences of a posting that could state one of our facts, in order, capped. Empty if none."""
    parts = re.split(r"(?<=[.!?])\s+|\n+", text or "")
    keep = [p.strip() for p in parts if p.strip() and RELEVANT.search(p)]
    # Pay, deadlines, sponsorship and class year first, so the length cap never cuts the facts that matter most
    keep.sort(key=lambda p: not STRONG.search(p))
    out, n = [], 0
    for p in keep:
        if n + len(p) > MAX_CHARS:
            continue
        out.append(p)
        n += len(p) + 1
    return "\n".join(out)
API = "https://api.anthropic.com/v1/messages/batches"
FIELDS = ["pay_min", "pay_max", "pay_period", "sponsorship", "deadline", "class_year",
          "gpa_min", "work_mode", "office_days", "start_date", "converts_full_time"]

PROMPT = """Read this job posting and pull out only facts it states directly.

Return JSON only: {"facts": [{"field": ..., "value": ..., "quote": ...}]}
Fields you may use:
- pay_min, pay_max: numbers only, no $ or commas
- pay_period: hour | year | month
- sponsorship: yes | no   (visa / work authorization sponsorship offered)
- deadline: YYYY-MM-DD   (last day to apply)
- class_year: e.g. 2027   (graduating class they want)
- gpa_min: e.g. 3.5
- work_mode: onsite | hybrid | remote
- office_days: number of days per week in office
- start_date: YYYY-MM or YYYY-MM-DD
- converts_full_time: yes | no

Rules:
- "quote" must be copied exactly, character for character, from the posting: the shortest full sentence that states the fact.
- If the posting does not clearly state a field, leave it out. Never guess, infer, or use outside knowledge.
- Today is {today}; only turn a date into YYYY-MM-DD if the posting gives the month and day.

Posting title: {title}
Company: {company}

{text}"""


def norm(s):
    return re.sub(r"\s+", " ", s or "").strip().lower()


def load_state():
    try:
        return json.load(open(STATE))
    except (FileNotFoundError, json.JSONDecodeError):
        return {"done": [], "pending": None}


def load_facts():
    if not os.path.exists(OUT):
        return {}
    facts = {}
    for r in csv.DictReader(open(OUT, encoding="utf-8")):
        facts[(r["key"], r["field"])] = r
    return facts


def save(facts, state):
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, ["key", "field", "value", "source_sentence", "extracted_on"])
        w.writeheader()
        for k in sorted(facts):
            w.writerow(facts[k])
    json.dump(state, open(STATE, "w"), indent=0)


def keep(facts, key, field, value, quote, text):
    """Only store a fact whose quote really is in the posting."""
    if field not in FIELDS or value in (None, "") or not quote:
        return False
    if norm(quote) not in norm(text):
        return False
    facts[(key, field)] = {"key": key, "field": field, "value": str(value).strip(),
                           "source_sentence": re.sub(r"\s+", " ", quote).strip(), "extracted_on": TODAY}
    return True


# ---------- rules (free) ----------
PAY = re.compile(r"\$\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?k?)\s*(?:-|–|—|to)\s*\$?\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?k?)(?:\s*(?:USD|usd))?(\s*(?:per|/|an?)\s*(hour|hr|year|yr|annum|annually))?", re.I)
NO_SPONSOR = re.compile(r"[^.\n]*\b(?:not|unable to|cannot|won't|will not|does not)\b[^.\n]{0,60}\bsponsor[^.\n]*[.\n]?", re.I)


def money(s):
    s = s.lower().replace(",", "")
    return str(int(float(s[:-1]) * 1000)) if s.endswith("k") else str(int(float(s)))


def sentence_of(text, start, end):
    a = max(text.rfind(".", 0, start), text.rfind("\n", 0, start)) + 1
    b = min([i for i in (text.find(".", end), text.find("\n", end)) if i != -1] or [len(text)])
    return text[a:b + 1].strip()


MON = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
MON_N = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
WORDN = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
R = {
    "remote": re.compile(r"\b(fully remote|100% remote|remote[- ]first|this (role|position) is (fully )?remote|work from anywhere)\b", re.I),
    "hybrid": re.compile(r"\bhybrid\b", re.I),
    "onsite": re.compile(r"\b(fully (in[- ]office|on[- ]?site)|(five|5) days (a|per) week in (the|our) office|this (role|position) is (fully )?(in[- ]office|on[- ]?site))\b", re.I),
    "days": re.compile(r"\b(one|two|three|four|five|[1-5])\s+days?\s+(?:a|per|each)\s+week\s+(?:in|at|from)\s+(?:the|our|an?)?\s*(?:office|on[- ]?site|in[- ]person)", re.I),
    "gpa": re.compile(r"(?:minimum|min\.?|at least|cumulative|overall)\s+(?:cumulative\s+)?(?:GPA|grade point average)\s*(?:of|:)?\s*(?:at least\s*)?([23]\.\d{1,2})|\b([23]\.\d{1,2})\s*(?:/\s*4\.0\s*)?(?:cumulative\s+)?(?:GPA|grade point average)\s*(?:or (?:higher|above|better))", re.I),
    "class": re.compile(r"\b(?:class of|graduating (?:class of|in)|graduat(?:e|ion|ing)\s+(?:date\s+)?(?:between|in|by|from)[^.\n]{0,40}?)\s*(?:(?:" + MON + r")\.?\s+)?(20(?:2[6-9]))\b", re.I),
    "deadline": re.compile(r"(?:applications?\s+(?:will\s+)?(?:close|closes|are due|due|deadline)|apply by|deadline to apply|application deadline|accepting applications (?:until|through))[^.\n]{0,30}?\b(" + MON + r")\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)", re.I),
    "start": re.compile(r"(?:start(?:ing)? date|start(?:s|ing)? (?:in|on)|begin(?:s|ning)? (?:in|on)|program begins)[^.\n]{0,30}?\b(" + MON + r")\.?\s+(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?(20\d\d)|\b(summer|fall)\s+(20(?:2[6-9]))\s+(?:start|cohort|class|start date)", re.I),
    "converts": re.compile(r"\b(return offers?|(?:convert|conversion)(?:ed)? to (?:a )?full[- ]time|full[- ]time conversion|potential (?:for a )?full[- ]time offer)\b", re.I),
    "sponsor_yes": re.compile(r"\b(?:we|company)\s+(?:will|can|are able to|is able to)\s+(?:provide\s+)?(?:visa\s+)?sponsor(?:ship)?|\bvisa sponsorship (?:is )?(?:available|provided|offered)\b|\boffers? (?:h-?1b |visa )?sponsorship\b", re.I),
}


def extra_rules(key, text, facts):
    """More free patterns. Each fact keeps the sentence it came from; nothing is inferred."""
    def put(field, value, m):
        if (key, field) not in facts:
            keep(facts, key, field, value, sentence_of(text, m.start(), m.end()), text)
    if m := R["onsite"].search(text):
        put("work_mode", "onsite", m)
    elif m := R["remote"].search(text):
        put("work_mode", "remote", m)
    elif m := R["hybrid"].search(text):
        put("work_mode", "hybrid", m)
    if m := R["days"].search(text):
        d = m.group(1).lower()
        put("office_days", str(WORDN.get(d, d)), m)
        if (key, "work_mode") not in facts:
            put("work_mode", "onsite" if str(WORDN.get(d, d)) == "5" else "hybrid", m)
    if m := R["gpa"].search(text):
        put("gpa_min", m.group(1) or m.group(2), m)
    if m := R["class"].search(text):
        sent = sentence_of(text, m.start(), m.end())
        years = re.findall(r"\b20(?:2[6-9])\b", sent) if re.search(r"between|through|\band\b|-|–", sent) else []
        put("class_year", max(years) if years else m.group(1), m)
    if m := R["deadline"].search(text):
        try:
            d = datetime.date(int(m.group(3)), MON_N[m.group(1)[:3].lower()], int(m.group(2)))
            put("deadline", d.isoformat(), m)
        except ValueError:
            pass
    if m := R["start"].search(text):
        if m.group(1):
            put("start_date", f"{m.group(2)}-{MON_N[m.group(1)[:3].lower()]:02d}", m)
        else:
            put("start_date", f"{m.group(4)}-{'06' if m.group(3).lower() == 'summer' else '08'}", m)
    if m := R["converts"].search(text):
        put("converts_full_time", "yes", m)
    if (key, "sponsorship") not in facts and (m := R["sponsor_yes"].search(text)):
        put("sponsorship", "yes", m)


def rules(key, text, facts):
    extra_rules(key, text, facts)
    m = PAY.search(text)
    if m:
        q = sentence_of(text, m.start(), m.end())
        if re.search(r"\b(CAD|GBP|EUR|AUD|SGD|INR|C\$|A\$)\b|£|€", q):
            return  # only USD pay, so filters compare like with like
        lo, hi = money(m.group(1)), money(m.group(2))
        per = (m.group(4) or "").lower()
        period = "hour" if per in ("hour", "hr") or int(hi) < 500 else "year"
        if int(lo) <= int(hi):
            keep(facts, key, "pay_min", lo, q, text)
            keep(facts, key, "pay_max", hi, q, text)
            keep(facts, key, "pay_period", period, q, text)
    m = NO_SPONSOR.search(text)
    if m:
        keep(facts, key, "sponsorship", "no", m.group(0).strip(), text)


# ---------- batch API ----------
def headers(key):
    return {"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"}


def collect(api_key, state, facts, texts):
    bid = state.get("pending")
    if not bid:
        return
    r = requests.get(f"{API}/{bid}", headers=headers(api_key), timeout=60)
    if r.status_code == 404:
        # The batch isn't visible to this key (new key in another workspace, or it expired): drop it so its
        # postings get sent again instead of the run asking for it forever
        print(f"batch {bid} not found with this key; those postings will be read again")
        state["pending"], state["pending_ids"] = None, {}
        return
    r.raise_for_status()
    b = r.json()
    if b["processing_status"] != "ended":
        print(f"batch {bid} still {b['processing_status']}, will collect next run")
        return
    got = kept = dropped = 0
    res = requests.get(b["results_url"], headers=headers(api_key), timeout=300)
    res.raise_for_status()
    for line in res.text.splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        keys = state.get("pending_ids", {}).get(item["custom_id"], item["custom_id"])
        keys = keys if isinstance(keys, list) else [keys]
        state["done"].extend(keys)
        if item["result"]["type"] != "succeeded":
            continue
        raw = "".join(c.get("text", "") for c in item["result"]["message"]["content"])
        m = re.search(r"\{.*\}", raw, re.S)
        try:
            out = json.loads(m.group(0)) if m else {}
        except json.JSONDecodeError:
            continue
        for f in out.get("facts", []):
            got += 1
            for key in keys:
                if (key, f.get("field")) in facts:
                    continue  # rules already have it
                if keep(facts, key, f.get("field"), f.get("value"), f.get("quote"), texts.get(key, "")):
                    kept += 1
                else:
                    dropped += 1
    print(f"collected batch {bid}: {got} facts, kept {kept}, dropped {dropped} without a matching quote")
    state["pending"] = None
    state["pending_ids"] = {}


def submit(api_key, state, jobs, texts):
    done = set(state["done"])
    sent = state.setdefault("sent", {})
    for d in [d for d in sent if d < TODAY]:
        del sent[d]
    budget = PER_DAY - sent.get(TODAY, 0)
    if budget <= 0:
        print(f"today's budget of {PER_DAY} postings is used up")
        return
    # Same posting text (the same role listed in 12 cities) is read once and the facts copied to every listing
    groups, skipped = {}, 0
    for j in jobs:
        if j["id"] in done or not texts.get(j["id"]):
            continue
        t = trimmed(texts[j["id"]])
        if not t:
            state["done"].append(j["id"])  # nothing in it that could be a fact: no need to ask
            skipped += 1
            continue
        h = hashlib.md5(f"{j['company']}|{norm(j['title'])}|{t}".encode()).hexdigest()
        if h not in groups:
            if len(groups) >= budget:
                continue
            groups[h] = {"job": j, "text": t, "ids": []}
        groups[h]["ids"].append(j["id"])
    if not groups:
        print(f"nothing new to read ({skipped} postings had no fact-bearing lines)")
        return
    reqs = [{
        "custom_id": h,
        "params": {"model": MODEL, "max_tokens": 400,
                   "messages": [{"role": "user", "content": PROMPT.replace("{today}", TODAY).replace("{title}", g["job"]["title"])
                                 .replace("{company}", g["job"]["company"]).replace("{text}", g["text"])}]},
    } for h, g in groups.items()]
    state["pending_ids"] = {h: g["ids"] for h, g in groups.items()}
    r = requests.post(API, headers=headers(api_key), json={"requests": reqs}, timeout=120)
    if r.status_code >= 300:
        sys.exit(f"batch submit failed ({r.status_code}): {r.text[:400]}")
    state["pending"] = r.json()["id"]
    sent[TODAY] = sent.get(TODAY, 0) + len(reqs)
    n = sum(len(g["ids"]) for g in groups.values())
    print(f"submitted {len(reqs)} postings covering {n} listings as batch {state['pending']} (model {MODEL}); "
          f"skipped {skipped} with nothing to find; {PER_DAY - sent[TODAY]} left in today's budget")


def main():
    jobs = json.load(gzip.open(os.path.join(WEB, "jobs.json.gz"), "rt", encoding="utf-8"))
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from descshards import read_descriptions
    texts = read_descriptions(WEB)
    # Newest US roles first, since that's what students see
    jobs.sort(key=lambda j: (j.get("region") not in ("US", "Remote", "US + Non-US"), j.get("firstSeen", "")), reverse=False)
    jobs.sort(key=lambda j: j.get("firstSeen", ""), reverse=True)
    jobs.sort(key=lambda j: j.get("region") not in ("US", "Remote", "US + Non-US"))
    state, facts = load_state(), load_facts()

    before = len(facts)
    for j in jobs:
        if texts.get(j["id"]):
            rules(j["id"], texts[j["id"]], facts)
    print(f"rules: {len(facts) - before} new facts")

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    ai_ok = True
    if api_key and "--rules-only" not in sys.argv:
        # The AI half is extra. If the key is rejected or the API is down, keep the rule facts, save, and say so,
        # so the day's fetch still goes live (a bad key used to kill the whole morning save)
        try:
            collect(api_key, state, facts, texts)
            if not state.get("pending"):
                submit(api_key, state, jobs, texts)
        except (requests.RequestException, SystemExit) as e:
            ai_ok = False
            code = getattr(getattr(e, "response", None), "status_code", None)
            why = "the Anthropic API key was rejected (401): make a new key and update the ANTHROPIC_API_KEY secret" \
                if code in (401, 403) else f"the Anthropic API call failed: {str(e)[:200]}"
            print(f"::warning::Job facts: {why}. Rule facts were still saved.")
    else:
        print("ANTHROPIC_API_KEY not set, rules only")
    state["done"] = sorted(set(state["done"]))
    save(facts, state)
    print(f"total facts {len(facts)} across {len({k for k, _ in facts})} roles")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"ai_ok={'1' if ai_ok else '0'}\n")


if __name__ == "__main__":
    main()
