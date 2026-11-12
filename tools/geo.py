"""Turn messy job locations into real US places with coordinates.

"San Francisco, CA; New York, NY" / "US-CA-San Jose" / "New York City, NY - US" / "Remote - US" /
"Washington, District of Columbia" -> [("San Francisco", "CA", lat, lng), ...]

City list: data/us_cities.csv, from GeoNames via the cities.json package (CC-BY 4.0).
"""
import csv, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATES = {
    "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO",
    "connecticut": "CT", "delaware": "DE", "district of columbia": "DC", "florida": "FL", "georgia": "GA", "hawaii": "HI",
    "idaho": "ID", "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", "kentucky": "KY", "louisiana": "LA",
    "maine": "ME", "maryland": "MD", "massachusetts": "MA", "michigan": "MI", "minnesota": "MN", "mississippi": "MS",
    "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV", "new hampshire": "NH", "new jersey": "NJ",
    "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", "ohio": "OH", "oklahoma": "OK",
    "oregon": "OR", "pennsylvania": "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
    "tennessee": "TN", "texas": "TX", "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA",
    "west virginia": "WV", "wisconsin": "WI", "wyoming": "WY", "puerto rico": "PR",
}
CODES = set(STATES.values())
ALIAS = {  # what postings write -> (city, state)
    "nyc": ("New York City", "NY"), "new york city": ("New York City", "NY"), "manhattan": ("New York City", "NY"),
    "new york": ("New York City", "NY"), "brooklyn": ("Brooklyn", "NY"), "sf": ("San Francisco", "CA"),
    "san francisco bay area": ("San Francisco", "CA"), "bay area": ("San Francisco", "CA"), "silicon valley": ("San Jose", "CA"),
    "washington dc": ("Washington", "DC"), "washington d.c.": ("Washington", "DC"), "dc": ("Washington", "DC"),
    "la": ("Los Angeles", "CA"), "socal": ("Los Angeles", "CA"), "philly": ("Philadelphia", "PA"),
}

# Big cities postings often name without a state
MAJOR = {
    "san francisco": "CA", "los angeles": "CA", "san diego": "CA", "san jose": "CA", "oakland": "CA", "palo alto": "CA",
    "mountain view": "CA", "sunnyvale": "CA", "santa clara": "CA", "menlo park": "CA", "redwood city": "CA", "irvine": "CA",
    "santa monica": "CA", "sacramento": "CA", "seattle": "WA", "bellevue": "WA", "redmond": "WA", "portland": "OR",
    "chicago": "IL", "boston": "MA", "cambridge": "MA", "austin": "TX", "dallas": "TX", "houston": "TX", "san antonio": "TX",
    "denver": "CO", "boulder": "CO", "atlanta": "GA", "miami": "FL", "tampa": "FL", "orlando": "FL", "phoenix": "AZ",
    "scottsdale": "AZ", "salt lake city": "UT", "philadelphia": "PA", "pittsburgh": "PA", "detroit": "MI", "minneapolis": "MN",
    "nashville": "TN", "charlotte": "NC", "raleigh": "NC", "columbus": "OH", "cleveland": "OH", "cincinnati": "OH",
    "st. louis": "MO", "kansas city": "MO", "baltimore": "MD", "las vegas": "NV", "new orleans": "LA", "indianapolis": "IN",
    "milwaukee": "WI", "jersey city": "NJ", "hoboken": "NJ", "stamford": "CT", "greenwich": "CT", "arlington": "VA",
    "mclean": "VA", "reston": "VA", "richmond": "VA", "honolulu": "HI", "anchorage": "AK", "omaha": "NE", "boise": "ID",
}

_city = {}
with open(os.path.join(ROOT, "data", "us_cities.csv"), newline="", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        _city.setdefault((r["city"].lower(), r["state"]), (r["city"], r["state"], float(r["lat"]), float(r["lng"])))
# Common short forms
for alt, real in [("st.", "saint"), ("st", "saint"), ("ft.", "fort"), ("mt.", "mount")]:
    for (c, s), v in list(_city.items()):
        if c.startswith(real + " "):
            _city.setdefault((alt + c[len(real):], s), v)
if ("new york city", "NY") not in _city and ("new york", "NY") in _city:
    _city[("new york city", "NY")] = ("New York City",) + _city[("new york", "NY")][1:]


def state_code(s):
    s = s.strip().replace(".", "").lower()
    if s.upper() in CODES:
        return s.upper()
    return STATES.get(s, "")


def look(city, st):
    c = re.sub(r"\s+", " ", city.strip(" -,.")).lower()
    if not c or not st:
        return None
    if c in ALIAS and ALIAS[c][1] == st:
        c = ALIAS[c][0].lower()
    return _city.get((c, st)) or _city.get((re.sub(r"^(city of|greater|downtown)\s+", "", c), st))


def places(loc):
    """Every US place we can pin down in a location string, in order, no repeats."""
    out, seen = [], set()
    if not loc:
        return out
    parts = re.split(r";|•|·|\||\n|/(?![^()]*\))|\bor\b|\s{2,}|\s+-\s+(?=[A-Z][a-z]+,)", loc)
    for p in parts:
        p = re.sub(r"\((?:hybrid|remote|on-?site|hq|headquarters)\)", "", p, flags=re.I).strip()
        p = re.sub(r"^(hybrid|remote|on-?site|in[- ]office|flexible)\s*[-:–]\s*", "", p, flags=re.I).strip()
        p = re.sub(r",?\s*(united states( of america)?|usa|u\.s\.a?\.?|us)\s*$", "", p, flags=re.I).strip(" ,-")
        hit = None
        m = re.match(r"^US-([A-Z]{2})-(.+)$", p)  # Workday style
        if m:
            hit = look(m.group(2), m.group(1))
        if not hit:
            m = re.match(r"^(.+?),\s*([A-Za-z .]+?)(?:\s+\d{5})?$", p)
            if m and state_code(m.group(2)):
                hit = look(m.group(1), state_code(m.group(2)))
        if not hit:  # "US, CA, Santa Clara" / "US > Arizona > Phoenix" / "USA - NY - New York"
            m = re.match(r"^(?:US|USA|United States)\s*[,>\-–]\s*([A-Za-z .]+?)\s*[,>\-–]\s*(.+)$", p)
            if m and state_code(m.group(1)):
                hit = look(m.group(2), state_code(m.group(1)))
        if not hit and p.lower().strip() in MAJOR:
            hit = look(p, MAJOR[p.lower().strip()])
        if not hit:
            a = ALIAS.get(p.lower().strip())
            if a:
                hit = look(*a)
        if hit and hit[:2] not in seen:
            seen.add(hit[:2])
            out.append(hit)
    return out


def places_from_url(url):
    """Workday hides multi-city roles behind "N Locations"; the posting URL still names one city."""
    m = re.search(r"/job/([A-Za-z0-9.-]+)/", url or "")
    if not m:
        return []
    words = m.group(1).replace("-", " ").split()
    if len(words) >= 2 and state_code(words[-1]):
        h = look(" ".join(words[:-1]), state_code(words[-1]))
        return [h] if h else []
    if len(words) >= 2 and words[0].upper() == "US":
        return places(" ".join(words[1:]))
    return places(" ".join(words))


def states_in(loc):
    """US states named in a location even when no city is (e.g. "Remote - Texas")."""
    found = set()
    for name, code in STATES.items():
        if re.search(rf"\b{re.escape(name)}\b", loc or "", re.I):
            found.add(code)
    for code in re.findall(r"(?:,\s*|\bUS-)([A-Z]{2})\b", loc or ""):
        if code in CODES:
            found.add(code)
    return sorted(found)


# ---------- outside the US: country from a location string ----------
# country: words that name it (the country, its code-ish forms, and the cities postings use)
WORLD = {
    "United Kingdom": "united kingdom|\\buk\\b|england|scotland|wales|northern ireland|london|manchester|edinburgh|glasgow|birmingham|bristol|leeds|cambridge, uk|oxford|belfast|canary wharf|reading, uk",
    "Canada": "canada|toronto|vancouver|montreal|montréal|ottawa|calgary|edmonton|waterloo|ontario|quebec|québec|british columbia|alberta",
    "Ireland": "ireland|dublin|cork|galway|limerick",
    "Germany": "germany|deutschland|berlin|munich|münchen|frankfurt|hamburg|cologne|köln|düsseldorf|dusseldorf|stuttgart",
    "France": "france|paris|lyon|marseille|toulouse|nice, fr",
    "Netherlands": "netherlands|amsterdam|rotterdam|the hague|utrecht|eindhoven",
    "Switzerland": "switzerland|zurich|zürich|geneva|basel|lausanne|zug",
    "Spain": "spain|madrid|barcelona|valencia|málaga|malaga",
    "Italy": "italy|milan|milano|rome|roma|turin",
    "Portugal": "portugal|lisbon|lisboa|porto|braga",
    "Poland": "poland|warsaw|krakow|kraków|wroclaw|wrocław|gdansk|gdańsk|poznan|poznań",
    "Sweden": "sweden|stockholm|gothenburg|malmö",
    "Denmark": "denmark|copenhagen",
    "Norway": "norway|oslo",
    "Finland": "finland|helsinki",
    "Belgium": "belgium|brussels|antwerp",
    "Austria": "austria|vienna|wien|salzburg",
    "Czechia": "czech|prague|brno",
    "Romania": "romania|bucharest|cluj",
    "Greece": "greece|athens|thessaloniki",
    "Israel": "israel|tel aviv|jerusalem|haifa|herzliya",
    "United Arab Emirates": "united arab emirates|\\buae\\b|dubai|abu dhabi",
    "Saudi Arabia": "saudi|riyadh|jeddah",
    "India": "india|bangalore|bengaluru|mumbai|hyderabad|pune|chennai|gurgaon|gurugram|delhi|noida|kolkata|ahmedabad",
    "Singapore": "singapore",
    "Hong Kong": "hong kong",
    "Japan": "japan|tokyo|osaka|kyoto",
    "South Korea": "korea|seoul",
    "China": "china|shanghai|beijing|shenzhen|guangzhou|hangzhou|suzhou|chengdu",
    "Taiwan": "taiwan|taipei|hsinchu",
    "Australia": "australia|sydney|melbourne|brisbane|perth|canberra|adelaide",
    "New Zealand": "new zealand|auckland|wellington",
    "Philippines": "philippines|manila|makati|taguig|cebu",
    "Malaysia": "malaysia|kuala lumpur|penang|petaling jaya",
    "Indonesia": "indonesia|jakarta",
    "Thailand": "thailand|bangkok",
    "Vietnam": "vietnam|ho chi minh|hanoi",
    "Mexico": "mexico|méxico|cdmx|guadalajara|monterrey",
    "Brazil": "brazil|brasil|são paulo|sao paulo|rio de janeiro",
    "Argentina": "argentina|buenos aires",
    "Colombia": "colombia|bogotá|bogota|medellín|medellin",
    "Chile": "chile|santiago",
    "Peru": "peru|lima",
    "Costa Rica": "costa rica",
    "South Africa": "south africa|johannesburg|cape town",
    "Nigeria": "nigeria|lagos",
    "Kenya": "kenya|nairobi",
    "Egypt": "egypt|cairo",
    "Turkey": "turkey|türkiye|istanbul",
    "Ukraine": "ukraine|kyiv",
    "Hungary": "hungary|budapest",
    "Estonia": "estonia|tallinn",
    "Lithuania": "lithuania|vilnius",
    "Serbia": "serbia|belgrade",
    "Bulgaria": "bulgaria|sofia",
    "Pakistan": "pakistan|karachi|lahore",
    "Puerto Rico": "puerto rico|san juan, pr",
}
_WORLD_RX = [(c, re.compile(rf"(?<![a-z])(?:{w})(?![a-z])", re.I)) for c, w in WORLD.items()]


def countries(loc, us_places=None):
    """Every country a location names. US places count as United States."""
    found = []
    if us_places:
        found.append("United States")
    for c, rx in _WORLD_RX:
        if rx.search(loc or "") and c not in found:
            found.append(c)
    if not found and re.search(r"united states|\busa?\b|\bu\.s\.", loc or "", re.I):
        found.append("United States")
    return found
