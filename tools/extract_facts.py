"""Pull hard facts out of student job postings. Never writes anything that isn't in the posting.

Each fact must come with the exact sentence it came from, and that sentence must appear
word for word in the posting, or the fact is thrown out. Missing facts stay blank.

Flow (runs nightly, needs ANTHROPIC_API_KEY):
  1. Collect last night's batch if it finished (Message Batches API, about half price).
  2. Cheap rules first: pay ranges and "no sponsorship" lines.
  3. Send roles not yet read to a new batch (capped per night), collect it tomorrow.
Output: data/job_facts.csv (key, field, value, source_sentence, extracted_on)
        data/facts_state.json (which roles are done, pending batch id)
"""
import csv, hashlib, json, os, re, sys, datetime
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
WEB = os.path.join(ROOT, "web", "data")
OUT = os.path.join(DATA, "job_facts.csv")
STATE = os.path.join(DATA, "facts_state.json")
TODAY = datetime.date.today().isoformat()
MODEL = os.environ.get("FACTS_MODEL", "claude-haiku-5-5")
PER_NIGHT = int(os.environ.get("FACTS_PER_NIGHT", "400"))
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


def rules(key, text, facts):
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
        key = state.get("pending_ids", {}).get(item["custom_id"], item["custom_id"])
        state["done"].append(key)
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
    todo = [j for j in jobs if j["id"] not in done and texts.get(j["id"])][:PER_NIGHT]
    if not todo:
        print("nothing new to read")
        return
    reqs = [{
        "custom_id": hashlib.md5(j["id"].encode()).hexdigest(),
        "params": {"model": MODEL, "max_tokens": 700,
                   "messages": [{"role": "user", "content": PROMPT.replace("{today}", TODAY).replace("{title}", j["title"])
                                 .replace("{company}", j["company"]).replace("{text}", texts[j["id"]][:6000])}]},
    } for j in todo]
    state["pending_ids"] = {hashlib.md5(j["id"].encode()).hexdigest(): j["id"] for j in todo}
    r = requests.post(API, headers=headers(api_key), json={"requests": reqs}, timeout=120)
    if r.status_code >= 300:
        sys.exit(f"batch submit failed ({r.status_code}): {r.text[:400]}")
    state["pending"] = r.json()["id"]
    print(f"submitted {len(reqs)} roles as batch {state['pending']} (model {MODEL})")


def main():
    jobs = json.load(open(os.path.join(WEB, "jobs.json"), encoding="utf-8"))
    texts = json.load(open(os.path.join(WEB, "descriptions.json"), encoding="utf-8"))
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
    if api_key and "--rules-only" not in sys.argv:
        collect(api_key, state, facts, texts)
        if not state.get("pending"):
            submit(api_key, state, jobs, texts)
    else:
        print("ANTHROPIC_API_KEY not set, rules only")
    state["done"] = sorted(set(state["done"]))
    save(facts, state)
    print(f"total facts {len(facts)} across {len({k for k, _ in facts})} roles")


if __name__ == "__main__":
    main()
