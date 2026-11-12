"""Build a list of US employers that hire for business roles, from the Department of Labor's
public LCA disclosure data (visa filings).

Every certified filing names the employer, the job, its occupation code, worksite, wage, and
wage level. Level I is the entry level, so employers with many Level I filings in business
occupations are the ones that hire new grads into these paths, and they sponsor visas.

    python tools/dol_employers.py LCA_Disclosure_Data_FY2026_Q3.xlsx data/dol_employers.csv

Download the file from https://www.dol.gov/agencies/eta/foreign-labor/performance (public data).
"""
import csv, re, sys
from collections import defaultdict

from python_calamine import CalamineWorkbook

# Occupation codes (SOC) for the business-side paths, mapped to Career Path Map IDs
SOC_PATHS = {
    "13-2011": "corp_accounting, audit, tax", "13-2051": "fpa, ib, equity_research", "13-2052": "wealth_mgmt",
    "13-2041": "commercial_banking", "13-2099": "fpa, risk_compliance", "13-2054": "treasury",
    "13-1111": "mgmt_consulting, bizops", "13-1161": "marketing_analytics", "13-1199": "bizops, ops_supply_chain",
    "13-1081": "ops_supply_chain", "13-1082": "program_mgmt", "13-1071": "people_hr", "13-1141": "people_analytics",
    "13-1151": "people_hr", "13-1023": "ops_supply_chain", "13-1020": "ops_supply_chain", "13-1041": "risk_compliance",
    "15-2051": "data_science", "15-2041": "data_analytics", "15-2031": "data_analytics, bizops",
    "11-2021": "brand_marketing, product_marketing", "11-2022": "account_exec", "11-3031": "fpa, treasury",
    "11-2011": "advertising", "11-2032": "social_content", "11-1021": "bizops",
    "41-3091": "account_exec, sales_dev", "41-3031": "sales_trading, wealth_mgmt", "41-4011": "account_exec",
    "27-3031": "social_content", "27-1024": "product_design", "15-1255": "product_design",
    "19-3011": "econ_research, econ_consulting", "23-2011": "legal",
}


def norm(h):
    return re.sub(r"[^A-Z0-9_]", "", str(h).upper().replace(" ", "_"))


def main(src, out):
    wb = CalamineWorkbook.from_path(src)
    sheet = wb.get_sheet_by_index(0)
    rows = iter(sheet.iter_rows())
    head = [norm(h) for h in next(rows)]
    ix = {h: i for i, h in enumerate(head)}
    need = ["CASE_STATUS", "EMPLOYER_NAME", "SOC_CODE", "JOB_TITLE", "WORKSITE_STATE", "PW_WAGE_LEVEL",
            "WAGE_RATE_OF_PAY_FROM", "WAGE_UNIT_OF_PAY", "WORKSITE_CITY"]
    missing = [n for n in need if n not in ix]
    if missing:
        sys.exit(f"columns not found: {missing}; have {head[:40]}")

    emp = defaultdict(lambda: {"filings": 0, "entry": 0, "paths": defaultdict(int), "titles": defaultdict(int),
                               "wages": [], "states": defaultdict(int), "cities": defaultdict(int)})
    n = 0
    for r in rows:
        n += 1
        if not str(r[ix["CASE_STATUS"]]).lower().startswith("certified"):
            continue
        soc = str(r[ix["SOC_CODE"]])[:7]
        if soc not in SOC_PATHS:
            continue
        name = re.sub(r"\s+", " ", str(r[ix["EMPLOYER_NAME"]]).strip())
        if not name:
            continue
        e = emp[name.upper()]
        e["name"] = name
        e["filings"] += 1
        lvl = str(r[ix["PW_WAGE_LEVEL"]]).strip().upper()
        if lvl in ("I", "1"):
            e["entry"] += 1
            try:
                w = float(r[ix["WAGE_RATE_OF_PAY_FROM"]])
                if str(r[ix["WAGE_UNIT_OF_PAY"]]).lower().startswith("year") and 30000 < w < 400000:
                    e["wages"].append(w)
            except (TypeError, ValueError):
                pass
        for p in SOC_PATHS[soc].split(", "):
            e["paths"][p] += 1
        e["titles"][str(r[ix["JOB_TITLE"]]).strip().title()] += 1
        e["states"][str(r[ix["WORKSITE_STATE"]]).strip().upper()] += 1
        e["cities"][str(r[ix["WORKSITE_CITY"]]).strip().title()] += 1

    out_rows = []
    for e in emp.values():
        if e["filings"] < 3:
            continue
        w = sorted(e["wages"])
        out_rows.append({
            "employer": e["name"], "business_filings": e["filings"], "entry_level_filings": e["entry"],
            "median_entry_salary": int(w[len(w) // 2]) if w else "",
            "top_paths": ", ".join(k for k, _ in sorted(e["paths"].items(), key=lambda kv: -kv[1])[:3]),
            "top_titles": "; ".join(k for k, _ in sorted(e["titles"].items(), key=lambda kv: -kv[1])[:3]),
            "top_cities": "; ".join(k for k, _ in sorted(e["cities"].items(), key=lambda kv: -kv[1])[:3]),
            "top_states": ", ".join(k for k, _ in sorted(e["states"].items(), key=lambda kv: -kv[1])[:3]),
        })
    out_rows.sort(key=lambda r: (-r["entry_level_filings"], -r["business_filings"]))
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out_rows[0].keys()))
        w.writeheader()
        w.writerows(out_rows)
    print(f"{n} filings read, {len(emp)} employers with business filings, {len(out_rows)} with 3 or more")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
