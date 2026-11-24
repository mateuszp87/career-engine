"""LinkedIn company page addresses for the companies we track, from Wikidata (the public database behind
Wikipedia), never from LinkedIn itself. A match is kept only when the LinkedIn address clearly names the
company and isn't a regional office, so a link that says "Barclays on LinkedIn" really opens Barclays.
Writes data/linkedin_pages.csv (name,li). Run by hand now and then:  python3 tools/linkedin_pages.py"""
import csv, json, os, re, subprocess
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REGION = re.compile(r"(italia|italy|israel|india|uk|france|deutschland|germany|mexico|brasil|brazil|espana|spain|sverige|norge|danmark|suomi|osterreich|schweiz|suisse|\.|philippines|unibank|canada|australia|japan|china|nederland|belgium|polska|singapore|_\d+$|-\d+$)")
STOP = {"the", "and", "of", "group", "company", "corporation", "inc", "co", "capital", "global", "international", "partners", "markets"}


def sparql(q):
    r = subprocess.run(["curl", "-s", "-m", "120", "-G", "https://query.wikidata.org/sparql", "-H", "Accept: application/sparql-results+json",
                        "-H", "User-Agent: GradRise/1.0 (hello@gradrise.app)", "--data-urlencode", "query=" + q], capture_output=True, text=True)
    return json.loads(r.stdout)["results"]["bindings"]


def host(u):
    h = urlparse(u if "//" in u else "//" + u).netloc.lower().split(":")[0]
    return re.sub(r"^www\d?\.", "", h)


def plausible(name, li):
    """The address has to say the company's name: 'goldman-sachs' for Goldman Sachs, 'pwc' for PwC."""
    s = li.lower()
    if not re.fullmatch(r"[a-z0-9&-]+", s) or s.isdigit() or REGION.search(s):
        return False
    flat = re.sub(r"[^a-z0-9]", "", s)
    words = [w for w in re.findall(r"[a-z0-9]+", name.lower().replace("&", " ")) if w not in STOP]
    if not words:
        return False
    initials = "".join(w[0] for w in re.findall(r"[a-z0-9]+", name.lower()))
    return words[0] in flat or flat in re.sub(r"[^a-z0-9]", "", name.lower()) or (len(initials) >= 2 and flat.startswith(initials))


def main():
    comps = json.load(open(os.path.join(ROOT, "web", "data", "companies.json")))
    comps = comps if isinstance(comps, list) else list(comps.values())
    alias = {r["name"]: [a for a in (r.get("aliases") or "").split("|") if a] for r in csv.DictReader(open(os.path.join(ROOT, "data", "known_firms.csv")))}
    found = {}
    # 1) by name, for the widely known firms: Wikidata's main entry (the one with the most Wikipedia pages)
    names = sorted({n for c in comps if c.get("known") for n in [c["name"], *alias.get(c["name"], [])]})
    best = {}
    for i in range(0, len(names), 60):
        vals = " ".join('"%s"@en' % n.replace('"', "") for n in names[i:i + 60])
        for b in sparql("SELECT ?lab ?li ?n WHERE { VALUES ?lab { %s } ?i rdfs:label ?lab ; wdt:P4264 ?li ; wikibase:sitelinks ?n . }" % vals):
            lab, li, n = b["lab"]["value"], b["li"]["value"], int(b["n"]["value"])
            if plausible(lab, li) and (lab not in best or n > best[lab][1]):
                best[lab] = (li, n)
    for c in comps:
        cands = [best[n] for n in [c["name"], *alias.get(c["name"], [])] if n in best]
        if cands:
            found[c["name"]] = max(cands, key=lambda x: x[1])[0]
    # 2) by website, for everyone else
    by_host = {}
    for b in sparql("SELECT ?li ?site WHERE { ?i wdt:P4264 ?li ; wdt:P856 ?site . }"):
        by_host.setdefault(host(b["site"]["value"]), set()).add(b["li"]["value"])
    for c in comps:
        if c["name"] in found or not c.get("domain"):
            continue
        lis = [x for x in by_host.get(host(c["domain"]), set()) if plausible(c["name"], x)]
        if len(lis) == 1:
            found[c["name"]] = lis[0]
    with open(os.path.join(ROOT, "data", "linkedin_pages.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["name", "li"])
        for k in sorted(found):
            w.writerow([k, found[k]])
    print(f"{len(found)} companies with a checked LinkedIn page ({sum(1 for c in comps if c.get('known') and c['name'] in found)} of {sum(1 for c in comps if c.get('known'))} big firms)")


if __name__ == "__main__":
    main()
