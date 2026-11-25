"""Posting text lives in web/data/desc as 16 gzipped JSON files, split by a hash of the company slug.
A job page unzips only the file its company is in (web/src/lib/data.ts uses the same hash); the Python
tools read them all with read_descriptions(). One company's postings stay together because they repeat
the same boilerplate, which is what lets them compress well."""
import glob, gzip, json, os, zlib

DESC_SHARDS = 16


def read_descriptions(web_dir):
    """Every role's posting text, from the shards in web/data/desc (or the old single file)."""
    out = {}
    for p in sorted(glob.glob(os.path.join(web_dir, "desc", "*.json.gz"))):
        with gzip.open(p, "rt", encoding="utf-8") as f:
            out.update(json.load(f))
    single = os.path.join(web_dir, "descriptions.json.gz")
    if not out and os.path.exists(single):
        with gzip.open(single, "rt", encoding="utf-8") as f:
            out = json.load(f)
    return out


def write_desc_shards(descs, web_dir, company_of):
    """company_of: role id -> company slug. This is the only copy of the text."""
    shards = [{} for _ in range(DESC_SHARDS)]
    for k, v in descs.items():
        shards[(zlib.crc32(company_of.get(k, "").encode("utf-8")) & 0xFFFFFFFF) % DESC_SHARDS][k] = v
    d = os.path.join(web_dir, "desc")
    os.makedirs(d, exist_ok=True)
    for old in glob.glob(os.path.join(d, "*.json.gz")):
        os.remove(old)
    for i, sh in enumerate(shards):
        # One company's postings side by side: they share boilerplate, so they compress far better
        with gzip.open(os.path.join(d, f"{i:02d}.json.gz"), "wt", encoding="utf-8", compresslevel=9) as f:
            json.dump(dict(sorted(sh.items(), key=lambda kv: (company_of.get(kv[0], ""), kv[0]))), f, ensure_ascii=False, separators=(",", ":"))


