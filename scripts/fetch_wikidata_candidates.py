#!/usr/bin/env python3
"""
Fetch verified historical Jewish figures from Wikidata SPARQL for JCWC expansion
(batch_13+), strictly filtering for documented Jewish origin/community properties
and authoritative external encyclopedia/archive identifiers, and deduplicating
against data/registry.json (exact + fuzzy transliteration check).

Usage:
    python scripts/fetch_wikidata_candidates.py --limit 600 --out data/candidates_wikidata.json
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_PATH = ROOT / "data" / "registry.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "JCWC-Research-Harvester/1.0 (https://github.com/TsurevD/jewish-history-quest)"

# Permanently excluded disputed/non-Jewish figures (must match methodology)
EXCLUDED_NORM = {
    "христофор колумб", "christopher columbus", "мигель де сервантес", "нострадамус",
    "готтлиб даймлер", "ирена сендлер", "дэвид бейкер", "david baker", "кэролин бертоцци",
    "элизабет блэкберн", "франсуаза барре синусси", "каталин карико", "георг кантор",
    "отто лилиенталь", "анри муассан", "сахль ат табари", "дахия аль кахина",
    "айзек меррит зингер", "шарль штейнмец", "эрне рубик", "чарли чаплин",
    "элвис пресли", "джек лондон", "роальд даль", "акира куросава", "мария монтессори",
    "авраам де муавр", "хелен брук тауссиг", "эльдар рязанов", "леонид гайдай",
    "софья ковалевская", "николай дамасский", "джеймс эллисон", "карл джун",
    "йозеф шумпетер", "януш каминский", "роджер дикинс", "стивен содерберг",
    "лотта райнигер", "марина абрамович", "ольга токарчук", "зэди смит",
    "дэвид вайнленд", "david wineland", "роберт шиллер", "robert shiller",
}

# Fast indexed SPARQL slices (each runs in 2–6s on Wikidata without global sort timeout)
SPARQL_SLICES = [
    ("brit_eth", "?item wdt:P172 wd:Q7325 ; wdt:P1417 ?authId . BIND(\"britannica\" AS ?authKind)"),
    ("brit_rel", "?item wdt:P140 wd:Q9268 ; wdt:P1417 ?authId . BIND(\"britannica\" AS ?authKind)"),
    ("nobel_eth", "?item wdt:P172 wd:Q7325 ; wdt:P8024 ?authId . BIND(\"nobel\" AS ?authKind)"),
    ("jwa_all", "?item wdt:P6909 ?authId . BIND(\"jwa\" AS ?authKind)"),
    ("yivo_all", "?item wdt:P10202 ?authId . BIND(\"yivo\" AS ?authKind)"),
    ("gnd_eth", "?item wdt:P172 wd:Q7325 ; wdt:P227 ?authId . BIND(\"gnd\" AS ?authKind)"),
    ("gnd_rel", "?item wdt:P140 wd:Q9268 ; wdt:P227 ?authId . BIND(\"gnd\" AS ?authKind)"),
    ("bnf_eth", "?item wdt:P172 wd:Q7325 ; wdt:P268 ?authId . BIND(\"bnf\" AS ?authKind)"),
]

SPARQL_TEMPLATE = """
SELECT DISTINCT
  ?item ?itemLabel ?itemLabelEn ?itemDescription
  ?genderLabel ?birthDate ?deathDate
  ?birthPlaceLabel ?countryLabel ?occLabel
  ?image ?authKind ?authId ?sitelinks
WHERE {{
  {slice_clause}
  ?item wdt:P31 wd:Q5 ;
        wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= {min_sitelinks})

  OPTIONAL {{ ?item wdt:P21 ?gender . }}
  OPTIONAL {{ ?item wdt:P569 ?birthDate . }}
  OPTIONAL {{ ?item wdt:P570 ?deathDate . }}
  OPTIONAL {{ ?item wdt:P19 ?birthPlace . }}
  OPTIONAL {{ ?item wdt:P27 ?country . }}
  OPTIONAL {{ ?item wdt:P106 ?occ . }}
  OPTIONAL {{ ?item wdt:P18 ?image . }}

  SERVICE wikibase:label {{
    bd:serviceParam wikibase:language "ru,en" .
    ?item rdfs:label ?itemLabel .
    ?item schema:description ?itemDescription .
    ?gender rdfs:label ?genderLabel .
    ?birthPlace rdfs:label ?birthPlaceLabel .
    ?country rdfs:label ?countryLabel .
    ?occ rdfs:label ?occLabel .
  }}
  OPTIONAL {{
    ?item rdfs:label ?itemLabelEn .
    FILTER(LANG(?itemLabelEn) = "en")
  }}
}}
LIMIT {limit}
"""


def norm(s: str) -> str:
    s = re.sub(r"\([^)]*\)", "", s or "").lower().replace("ё", "е").replace("’", "'")
    return re.sub(r"[^a-zа-я0-9 ]", " ", s).strip()


def load_registry_index() -> list[tuple[str, str, list[str]]]:
    reg = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    indexed = []
    for e in reg["entries"]:
        forms = [e["full_name"]] + (e.get("alternative_names") or [])
        nforms = [re.sub(r"\s+", " ", norm(f)) for f in forms if norm(f)]
        indexed.append((e["id"], e["full_name"], nforms))
    return indexed


def is_duplicate(name_ru: str, name_en: str, reg_index: list[tuple[str, str, list[str]]], seen_norms: set[str]) -> bool:
    for cand in (name_ru, name_en):
        cn = re.sub(r"\s+", " ", norm(cand))
        if not cn:
            continue
        if cn in EXCLUDED_NORM or cn in seen_norms:
            return True
        ctoks = [t for t in cn.split() if len(t) >= 4]
        for _, _, rforms in reg_index:
            for rf in rforms:
                if cn == rf:
                    return True
                if len(cn) >= 6 and (cn in rf or rf in cn):
                    return True
                if difflib.SequenceMatcher(None, cn, rf).ratio() >= 0.78:
                    return True
                rtoks = [t for t in rf.split() if len(t) >= 4]
                if len(set(ctoks) & set(rtoks)) >= 2:
                    return True
    return False


def parse_year(iso_str: str | None) -> int | None:
    if not iso_str:
        return None
    m = re.match(r"^(-?\d{1,4})-", iso_str)
    return int(m.group(1)) if m else None


def infer_era(birth_y: int | None, death_y: int | None) -> str:
    ref = death_y if death_y is not None else (birth_y + 35 if birth_y is not None else 1950)
    if ref < 500:
        return "Древний мир"
    if ref < 1500:
        return "Средние века"
    if ref < 1800:
        return "Раннее Новое время"
    if ref < 1901:
        return "XIX век"
    if ref < 2001:
        return "XX век"
    return "XXI век"


def query_sparql(query: str) -> list[dict]:
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data["results"]["bindings"]


def main() -> int:
    parser = argparse.ArgumentParser(description="Harvest verified Jewish historical candidates from Wikidata")
    parser.add_argument("--target", type=int, default=500, help="Number of deduplicated candidates to collect")
    parser.add_argument("--min-sitelinks", type=int, default=15, help="Minimum Wikipedia sitelinks notability floor")
    parser.add_argument("--out", type=str, default=str(ROOT / "data" / "candidates_wikidata.json"))
    args = parser.parse_args()

    reg_index = load_registry_index()
    print(f"[harvester] Loaded {len(reg_index)} existing entries from registry.json")

    by_qid: dict[str, dict] = {}
    seen_norms: set[str] = set()

    for slice_name, slice_clause in SPARQL_SLICES:
        if len(by_qid) >= args.target:
            break
        q = SPARQL_TEMPLATE.format(
            slice_clause=slice_clause,
            min_sitelinks=args.min_sitelinks,
            limit=max(500, args.target * 2),
        )
        print(f"[harvester] Querying slice={slice_name} (collected={len(by_qid)}/{args.target})...")
        try:
            rows = query_sparql(q)
        except Exception as exc:
            print(f"[harvester] SPARQL error on {slice_name}: {exc}")
            continue
        print(f"[harvester]   -> got {len(rows)} rows")

        for row in rows:
            qid = row["item"]["value"].rsplit("/", 1)[-1]
            name_ru = row.get("itemLabel", {}).get("value", "").strip()
            name_en = row.get("itemLabelEn", {}).get("value", "").strip()
            if not name_ru or (name_ru.startswith("Q") and name_ru[1:].isdigit()):
                continue

            if qid not in by_qid:
                if is_duplicate(name_ru, name_en, reg_index, seen_norms):
                    continue
                birth_y = parse_year(row.get("birthDate", {}).get("value"))
                death_y = parse_year(row.get("deathDate", {}).get("value"))
                if birth_y is None and death_y is None:
                    continue
                if death_y is None and birth_y is not None and birth_y < 1915:
                    continue
                rec = {
                    "qid": qid,
                    "name_ru": name_ru,
                    "name_en": name_en or name_ru,
                    "description": row.get("itemDescription", {}).get("value", ""),
                    "gender": row.get("genderLabel", {}).get("value", ""),
                    "birth_year": birth_y,
                    "death_year": death_y,
                    "era_hint": infer_era(birth_y, death_y),
                    "birth_place": row.get("birthPlaceLabel", {}).get("value", ""),
                    "countries": set(),
                    "occupations": set(),
                    "external_ids": {},
                    "image_url": "",
                    "sitelinks": int(row.get("sitelinks", {}).get("value", 0)),
                }
                by_qid[qid] = rec
                seen_norms.add(re.sub(r"\s+", " ", norm(name_ru)))
                if name_en:
                    seen_norms.add(re.sub(r"\s+", " ", norm(name_en)))

            rec = by_qid[qid]
            if row.get("image", {}).get("value") and not rec["image_url"]:
                rec["image_url"] = row["image"]["value"]
            if row.get("countryLabel", {}).get("value"):
                rec["countries"].add(row["countryLabel"]["value"])
            if row.get("occLabel", {}).get("value"):
                rec["occupations"].add(row["occLabel"]["value"])
            ak = row.get("authKind", {}).get("value")
            av = row.get("authId", {}).get("value")
            if ak and av:
                rec["external_ids"][ak] = av

            if len(by_qid) >= args.target:
                break

        time.sleep(0.8)

    output = []
    for rec in by_qid.values():
        rec["countries"] = sorted(rec["countries"])[:5]
        rec["occupations"] = sorted(rec["occupations"])[:5]
        output.append(rec)

    output.sort(key=lambda x: (-len(x["external_ids"]), -x["sitelinks"]))
    out_path = Path(args.out)
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[harvester] Saved {len(output)} deduplicated Wikidata candidates to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
