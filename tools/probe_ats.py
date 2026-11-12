"""Find the public job feeds behind big employers' career sites.

Tries the documented/public JSON endpoints their own career pages use: Workday (tenant + site guesses),
Eightfold, Oracle Recruiting Cloud, SuccessFactors, and a few companies' own APIs. Honest User-Agent,
one request at a time, no logins or tricks. Prints what answers with real jobs. Run in GitHub Actions.

    python tools/probe_ats.py > probe.txt
"""
import json, re, sys, time
import requests

H = {"User-Agent": "career-engine job feed checker (github.com/mateuszp87/career-engine)", "Accept": "application/json"}
WD_SITES = ["External", "Careers", "careers", "External_Careers", "ExternalCareers", "{T}", "{T}Careers", "{T}_Careers", "{T}External",
            "Students", "University", "Campus", "Early_Careers", "EarlyCareers", "job", "jobs", "Global", "en-US"]

# company: workday tenant guesses (lowercase), eightfold domains, oracle hosts
TARGETS = {
    "Goldman Sachs": {"wd": ["goldmansachs", "gs"]},
    "JPMorgan Chase": {"oracle": ["jpmc.fa.oraclecloud.com"], "wd": ["jpmc", "jpmorganchase"]},
    "Bank of America": {"wd": ["bankofamerica", "bofa", "ghr"]},
    "Wells Fargo": {"wd": ["wf", "wellsfargo"]},
    "Citigroup": {"wd": ["citi"]},
    "Evercore": {"wd": ["evercore"]},
    "Lazard": {"wd": ["lazard"]},
    "Centerview Partners": {"wd": ["centerview"]},
    "PJT Partners": {"wd": ["pjtpartners", "pjt"]},
    "Guggenheim": {"wd": ["guggenheim", "guggenheimpartners"]},
    "Jefferies": {"wd": ["jefferies"]},
    "UBS": {"wd": ["ubs"]},
    "BNY": {"wd": ["bnymellon", "bny"]},
    "State Street": {"wd": ["statestreet"]},
    "Charles Schwab": {"wd": ["schwab"]},
    "American Express": {"oracle": ["egug.fa.us2.oraclecloud.com"], "wd": ["aexp", "americanexpress"], "eightfold": ["aexp.com"]},
    "Visa": {"wd": ["visa"]},
    "Mastercard": {"wd": ["mastercard"]},
    "Citadel": {"wd": ["citadel"]},
    "Two Sigma": {"wd": ["twosigma"]},
    "D. E. Shaw": {"wd": ["deshaw"]},
    "KKR": {"wd": ["kkr"]},
    "Carlyle": {"wd": ["carlyle"]},
    "Apollo Global": {"wd": ["athene", "apollo"]},
    "Bain Capital": {"wd": ["baincapital"]},
    "McKinsey & Company": {"wd": ["mckinsey"]},
    "Boston Consulting Group": {"wd": ["bcg"]},
    "Bain & Company": {"wd": ["bain"]},
    "Deloitte": {"wd": ["deloitte", "deloitteus"]},
    "EY": {"wd": ["ey"]},
    "KPMG": {"wd": ["kpmg", "kpmgus"]},
    "Oliver Wyman": {"wd": ["mmc", "oliverwyman"]},
    "L.E.K. Consulting": {"wd": ["lek"]},
    "Kearney": {"wd": ["kearney"]},
    "ZS Associates": {"wd": ["zs"]},
    "Google": {},
    "Microsoft": {"eightfold": ["microsoft.com"]},
    "Amazon": {"amazon": True},
    "Apple": {},
    "Meta": {},
    "Netflix": {"eightfold": ["netflix.com"], "wd": ["netflix"]},
    "Tesla": {},
    "Uber": {},
    "LinkedIn": {},
    "Salesforce": {"wd": ["salesforce"]},
    "Adobe": {"wd": ["adobe"]},
    "Intuit": {"wd": ["intuit"]},
    "Cisco": {"wd": ["cisco"]},
    "Oracle": {"oracle": ["eeho.fa.us2.oraclecloud.com"]},
    "IBM": {},
    "Dell": {"wd": ["dell"]},
    "PayPal": {"wd": ["paypal"]},
    "eBay": {"wd": ["ebay"]},
    "Walmart": {"wd": ["walmart"]},
    "Target": {"wd": ["target"]},
    "Nike": {"wd": ["nike"]},
    "Disney": {"wd": ["disney"]},
    "Warner Bros. Discovery": {"wd": ["warnerbros"]},
    "Comcast / NBCUniversal": {"wd": ["comcast"]},
    "PepsiCo": {"wd": ["pepsico"]},
    "Coca-Cola": {"wd": ["coke", "cocacola"]},
    "Johnson & Johnson": {"wd": ["jj"]},
    "Pfizer": {"wd": ["pfizer"]},
    "Accenture": {"wd": ["accenture"]},
    "Capital One": {"wd": ["capitalone"]},
    "Fidelity": {"wd": ["fmr"]},
    "BlackRock": {"wd": ["blackrock"]},
    "Vanguard": {"wd": ["vanguard"]},
    "Morgan Stanley": {"eightfold": ["morganstanley.com"]},
    "Qualcomm": {"eightfold": ["qualcomm.com"]},
    "Starbucks": {"wd": ["starbucks"]},
    "Boeing": {"wd": ["boeing"]},
    "Lockheed Martin": {"wd": ["lmco"]},
}


def get(url, **kw):
    try:
        r = requests.get(url, headers=H, timeout=25, **kw)
        time.sleep(0.4)
        return r
    except requests.RequestException:
        return None


def post(url, body):
    try:
        r = requests.post(url, headers={**H, "Content-Type": "application/json"}, json=body, timeout=25)
        time.sleep(0.4)
        return r
    except requests.RequestException:
        return None


def workday(tenant, name):
    """Find the Workday host first (its career-site root redirects to the site name), then confirm with the jobs API."""
    for n in list(range(1, 13)) + [101, 102, 103, 108]:
        host = f"{tenant}.wd{n}.myworkdayjobs.com"
        try:
            r = requests.get(f"https://{host}/", headers={**H, "Accept": "text/html"}, timeout=15, allow_redirects=True)
            time.sleep(0.3)
        except requests.RequestException:
            continue
        if r.status_code >= 400 and r.status_code != 406:  # wd hosts answer 406 to a bare GET, so still try sites
            continue
        sites = []
        m = re.search(r"myworkdayjobs\.com/(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_-]+)", r.url)
        if m and m.group(1) not in ("wday",):
            sites.append(m.group(1))
        sites += [s.replace("{T}", tenant.capitalize()) for s in WD_SITES]
        for site in dict.fromkeys(sites):
            p = post(f"https://{host}/wday/cxs/{tenant}/{site}/jobs", {"appliedFacets": {}, "limit": 1, "offset": 0, "searchText": ""})
            if p is not None and p.status_code == 200:
                try:
                    total = p.json().get("total", 0)
                except ValueError:
                    continue
                if total:
                    return f"Workday {host}/{tenant}/{site} total={total}"
        continue  # wd1 answers 406 for any name, so keep trying the other hosts
    return None


def eightfold(domain):
    sub = domain.split(".")[0]
    for host in (f"{sub}.eightfold.ai", f"explore.jobs.{domain}", f"jobs.{domain}", f"careers.{domain}", f"apply.careers.{domain}"):
        r = get(f"https://{host}/api/apply/v2/jobs", params={"domain": domain, "start": 0, "num": 1})
        if r is not None and r.status_code == 200:
            try:
                c = r.json().get("count", 0)
            except ValueError:
                continue
            if c:
                return f"Eightfold {host} domain={domain} count={c}"
        r = get(f"https://{host}/api/pcsx/search", params={"domain": domain, "start": 0, "num": 1, "query": ""})
        if r is not None and r.status_code == 200 and '"positions"' in r.text:
            return f"Eightfold-PCSX {host} domain={domain}"
    return None


def oracle(host):
    for site in ("CX_1001", "CX", "CX_1", "CX_2"):
        r = get(f"https://{host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions",
                params={"onlyData": "true", "expand": "requisitionList", "finder": f"findReqs;siteNumber={site},limit=1"})
        if r is not None and r.status_code == 200:
            try:
                items = r.json().get("items", [])
                total = items[0].get("TotalJobsCount", 0) if items else 0
            except ValueError:
                continue
            if total:
                return f"Oracle {host} site={site} total={total}"
    return None


def amazon():
    r = get("https://www.amazon.jobs/en/search.json", params={"result_limit": 1, "offset": 0})
    if r is not None and r.status_code == 200:
        try:
            return f"Amazon amazon.jobs hits={r.json().get('hits')}"
        except ValueError:
            return None
    return None


def main():
    only = set(a.lower() for a in sys.argv[1:])
    for name, t in TARGETS.items():
        if only and name.lower() not in only:
            continue
        found = []
        if t.get("amazon"):
            found.append(amazon())
        for h in t.get("oracle", []):
            found.append(oracle(h))
        for d in t.get("eightfold", []):
            found.append(eightfold(d))
        if not any(found):
            for ten in t.get("wd", []):
                f = workday(ten, name)
                found.append(f)
                if f:
                    break
        hits = [f for f in found if f]
        print(f"{name}: {' | '.join(hits) if hits else 'not found'}", flush=True)


if __name__ == "__main__":
    main()
