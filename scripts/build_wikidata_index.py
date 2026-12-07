#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Wikidata Routing & Geo-Index Builder.

Builds:
  - data/wikidata_index.json (validated against schema/wikidata_index.schema.json)
  - data/map_pins_batch01.geojson (ready-to-render GeoJSON pins for interactive maps)

Keeps data/batch_01.json and schema/person.schema.json completely untouched.
Uses batched Wikipedia + Wikidata wbgetentities calls (50 items/req) with Q5 (human)
and birth/death year cross-verification to prevent homonym collisions.
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
from collections import Counter
from pathlib import Path
from typing import Any

import requests
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
BATCH_PATH = ROOT / "data" / "batch_01.json"
VISUALS_PATH = ROOT / "data" / "visual_assets.json"
SCHEMA_PATH = ROOT / "schema" / "wikidata_index.schema.json"
OUT_INDEX = ROOT / "data" / "wikidata_index.json"
OUT_GEOJSON = ROOT / "data" / "map_pins_batch01.geojson"

HEADERS = {
    "User-Agent": "JewishHistoryQuestVisualStudio/1.0 (educational historical game; https://jcwc-database.org)"
}

# Direct verified Wikidata Q-ID overrides (prevents disambiguation / spelling misses)
QID_OVERRIDES = {
    "JCWC-0018": "Q97626488",  # Dulcea of Worms (דולצא מגרמייזא)
    "JCWC-0038": "Q1176501",   # David Sassoon (1792–1864, treasurer of Baghdad)
    "JCWC-0070": "Q7557127",   # Sulayman Hayyim (1887–1970, Iranian lexicographer)
    "JCWC-0093": "Q464950",    # Nadira (1932–2006, Indian actress)
}

# Explicit Wikipedia overrides to guarantee zero homonym collisions
EN_TITLE_OVERRIDES = {
    "JCWC-0005": "Berenice (daughter of Herod Agrippa)",
    "JCWC-0029": "Moses Cohen Henriques",
    "JCWC-0069": "Morris Cohen (adventurer)",
    "JCWC-0082": "Ruby Myers",
    "JCWC-0093": "Nadira (actress)",
    "JCWC-0038": "David Sassoon",
    "JCWC-0041": "Ernestine Rose",
    "JCWC-0068": "Ida Rosenthal",
    "JCWC-0070": "Sulayman Haim",
    "JCWC-0084": "Yan Chernyak",
    "JCWC-0018": "Dulce of Worms",
}

EXTRA_PILOT_HEROES = [
    {
        "id": "PENDING-B2-01",
        "full_name": "Вера Аткинс",
        "alternative_names": ["Vera Atkins"],
        "birth_year": 1908,
        "death_year": 2000,
        "era": "XX век",
        "primary_category": "История и политика",
        "portrait_asset_id": "JQV-PRT-0017",
        "card_asset_id": "JQV-CRD-0021",
        "quest": "QUEST-15",
    },
    {
        "id": "PENDING-B2-02",
        "full_name": "Борис Евсеевич Черток",
        "alternative_names": ["Boris Chertok"],
        "birth_year": 1912,
        "death_year": 2011,
        "era": "XX век",
        "primary_category": "Наука",
        "portrait_asset_id": "JQV-PRT-0018",
        "card_asset_id": "JQV-CRD-0022",
        "quest": "QUEST-16",
    },
    {
        "id": "PENDING-B2-03",
        "full_name": "Дов Моран",
        "alternative_names": ["Dov Moran"],
        "birth_year": 1955,
        "death_year": "н.в.",
        "era": "XXI век",
        "primary_category": "Экономика и бизнес",
        "portrait_asset_id": "JQV-PRT-0022",
        "card_asset_id": "JQV-CRD-0026",
        "quest": "QUEST-20",
    },
]

# Verified external archive / museum authority properties on Wikidata
ARCHIVE_PROPS = [
    ("nli", "P8189", lambda v: f"https://www.nli.org.il/en/authorities/{urllib.parse.quote(v)}"),
    ("loc", "P244", lambda v: f"https://id.loc.gov/authorities/names/{urllib.parse.quote(v)}"),
    ("bnf", "P268", lambda v: f"https://catalogue.bnf.fr/ark:/12148/cb{urllib.parse.quote(v)}"),
    ("gnd", "P227", lambda v: f"https://d-nb.info/gnd/{urllib.parse.quote(v)}"),
    ("viaf", "P214", lambda v: f"https://viaf.org/viaf/{urllib.parse.quote(v)}"),
    ("isni", "P213", lambda v: f"https://isni.org/isni/{urllib.parse.quote(v.replace(' ', ''))}"),
    ("europeana", "P7704", lambda v: f"https://data.europeana.eu/{v.lstrip('/')}"),
    ("npg_london", "P1816", lambda v: f"https://www.npg.org.uk/collections/search/person/{urllib.parse.quote(v)}"),
    ("getty_ulan", "P245", lambda v: f"https://www.getty.edu/vow/ULANFullDisplay?find=&role=&nation=&subjectid={urllib.parse.quote(v)}"),
    ("snac", "P3430", lambda v: f"https://snaccooperative.org/ark:/99166/{urllib.parse.quote(v)}"),
    ("nobel", "P8024", lambda v: f"https://www.nobelprize.org/laureate/{urllib.parse.quote(v)}"),
    ("britannica", "P1417", lambda v: f"https://www.britannica.com/{v.lstrip('/')}"),
    ("orcid", "P496", lambda v: f"https://orcid.org/{urllib.parse.quote(v)}"),
]


def chunked(seq: list[str], n: int) -> list[list[str]]:
    return [seq[i : i + n] for i in range(0, len(seq), n)]


def batch_wiki_qids(lang: str, titles: list[str]) -> dict[str, str]:
    """Resolve Wikipedia titles to Wikidata Q-IDs in batches of 40."""
    mapping: dict[str, str] = {}
    unique = list(dict.fromkeys(t.strip() for t in titles if t and t.strip()))
    for batch in chunked(unique, 40):
        r = requests.get(
            f"https://{lang}.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "titles": "|".join(batch),
                "redirects": 1,
                "prop": "pageprops",
                "ppprop": "wikibase_item",
                "format": "json",
            },
            headers=HEADERS,
            timeout=25,
        )
        r.raise_for_status()
        q = r.json().get("query", {})
        norm_map = {n["from"]: n["to"] for n in q.get("normalized", [])}
        redir_map = {rd["from"]: rd["to"] for rd in q.get("redirects", [])}
        page_qids: dict[str, str] = {}
        for p in q.get("pages", {}).values():
            if "missing" in p:
                continue
            qid = p.get("pageprops", {}).get("wikibase_item")
            if qid:
                page_qids[p["title"]] = qid
        for orig in batch:
            cur = norm_map.get(orig, orig)
            seen = set()
            while cur in redir_map and cur not in seen:
                seen.add(cur)
                cur = redir_map[cur]
            if cur in page_qids:
                mapping[orig] = page_qids[cur]
        time.sleep(0.1)
    return mapping


def wb_search_human(query: str) -> str | None:
    try:
        r = requests.get(
            "https://www.wikidata.org/w/api.php",
            params={
                "action": "wbsearchentities",
                "search": query,
                "language": "en",
                "limit": 3,
                "format": "json",
            },
            headers=HEADERS,
            timeout=15,
        )
        r.raise_for_status()
        for hit in r.json().get("search", []):
            qid = hit.get("id")
            if qid:
                return qid
    except Exception:
        pass
    return None


def batch_wbgetentities(qids: list[str], props: str = "labels|claims") -> dict[str, Any]:
    entities: dict[str, Any] = {}
    unique = list(dict.fromkeys(q for q in qids if q))
    for batch in chunked(unique, 45):
        r = requests.get(
            "https://www.wikidata.org/w/api.php",
            params={
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": props,
                "languages": "en|ru|he",
                "format": "json",
            },
            headers=HEADERS,
            timeout=30,
        )
        r.raise_for_status()
        entities.update(r.json().get("entities", {}))
        time.sleep(0.1)
    return entities


def best_claim_value(claims: dict[str, Any], prop: str) -> Any:
    items = claims.get(prop) or []
    if not items:
        return None
    # Prefer preferred rank over normal, ignore deprecated
    ranked = [c for c in items if c.get("rank") == "preferred"] or [c for c in items if c.get("rank") != "deprecated"]
    for c in ranked:
        ms = c.get("mainsnak", {})
        if ms.get("snaktype") == "value":
            return ms.get("datavalue", {}).get("value")
    return None


def all_item_ids(claims: dict[str, Any], prop: str) -> list[str]:
    out = []
    for c in claims.get(prop) or []:
        if c.get("rank") == "deprecated":
            continue
        val = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(val, dict) and val.get("id"):
            out.append(val["id"])
    return out


def parse_wd_year(claims: dict[str, Any], prop: str) -> int | None:
    val = best_claim_value(claims, prop)
    if not isinstance(val, dict) or "time" not in val:
        return None
    t = val["time"]  # e.g. '+1879-03-14T00:00:00Z' or '-0160-00-00T00:00:00Z'
    m = re.match(r"^([+-])(\d+)-", t)
    if not m:
        return None
    yr = int(m.group(2))
    return -yr if m.group(1) == "-" else yr


def parse_db_year(raw: Any) -> int | None:
    if isinstance(raw, int):
        return raw
    s = str(raw or "").strip().lower()
    if not s or any(tok in s for tok in ("н.в", "жив", "present", "вв.", "век")):
        return None
    m = re.search(r"(\d{1,4})", s)
    if not m:
        return None
    yr = int(m.group(1))
    if "до н. э" in s or "bce" in s or "bc" in s:
        yr = -yr
    return yr


def check_years(db_b: Any, db_d: Any, wd_b: int | None, wd_d: int | None) -> str:
    pb, pd = parse_db_year(db_b), parse_db_year(db_d)
    diffs = []
    if pb is not None and wd_b is not None:
        diffs.append(abs(pb - wd_b))
    if pd is not None and wd_d is not None:
        diffs.append(abs(pd - wd_d))
    if not diffs:
        return "missing"
    mx = max(diffs)
    if mx <= 1:
        return "match"
    if mx <= 25:
        return "approx"
    return "mismatch"


def main() -> int:
    batch = json.loads(BATCH_PATH.read_text(encoding="utf-8"))
    visuals = json.loads(VISUALS_PATH.read_text(encoding="utf-8"))

    # Build lookup person_id -> linked visual asset IDs, primary portrait & card paths
    vis_by_pid: dict[str, list[str]] = {}
    prt_by_pid: dict[str, dict[str, Any]] = {}
    crd_by_pid: dict[str, dict[str, Any]] = {}
    quests_by_pid: dict[str, set[str]] = {}
    vis_by_id = {v["asset_id"]: v for v in visuals}

    for v in visuals:
        for pid in v.get("linked_person_ids", []):
            vis_by_pid.setdefault(pid, []).append(v["asset_id"])
            if v["visual_category"] == "Historical portraits":
                prt_by_pid[pid] = v
            elif v["visual_category"] == "Character cards":
                crd_by_pid[pid] = v
            for q in v.get("linked_quests", []):
                if q.startswith("QUEST-"):
                    quests_by_pid.setdefault(pid, set()).add(q)

    all_people = list(batch) + EXTRA_PILOT_HEROES

    # Step 1: Collect candidate EN and RU titles
    en_candidates: dict[str, list[str]] = {}
    ru_candidates: dict[str, list[str]] = {}
    all_en: list[str] = []
    all_ru: list[str] = []

    for p in all_people:
        pid = p["id"]
        alts = p.get("alternative_names", [])
        ens = []
        if pid in EN_TITLE_OVERRIDES:
            ens.append(EN_TITLE_OVERRIDES[pid])
        ens.extend(a for a in alts if any("a" <= c.lower() <= "z" for c in a))
        rus = [p["full_name"]] + [a for a in alts if any("а" <= c.lower() <= "я" for c in a)]
        en_candidates[pid] = ens[:3]
        ru_candidates[pid] = rus[:2]
        all_en.extend(en_candidates[pid])
        all_ru.extend(ru_candidates[pid])

    en_qids = batch_wiki_qids("en", all_en)
    ru_qids = batch_wiki_qids("ru", all_ru)

    resolved_qid: dict[str, str | None] = {}
    for p in all_people:
        pid = p["id"]
        if pid in QID_OVERRIDES:
            resolved_qid[pid] = QID_OVERRIDES[pid]
            continue
        qid = None
        for t in en_candidates[pid]:
            if t in en_qids:
                qid = en_qids[t]
                break
        if not qid:
            for t in ru_candidates[pid]:
                if t in ru_qids:
                    qid = ru_qids[t]
                    break
        if not qid and en_candidates[pid]:
            qid = wb_search_human(en_candidates[pid][0])
        resolved_qid[pid] = qid

    print(f"Resolved Q-IDs: {sum(1 for v in resolved_qid.values() if v)}/{len(all_people)}")

    # Step 2: Fetch full Wikidata entities in batches
    entities = batch_wbgetentities([q for q in resolved_qid.values() if q], props="labels|claims")

    # Gather all unique birth/death place Q-IDs to resolve geo-coordinates in one batch!
    place_qids: set[str] = set()
    for ent in entities.values():
        cl = ent.get("claims", {})
        for prop in ("P19", "P20"):
            v = best_claim_value(cl, prop)
            if isinstance(v, dict) and v.get("id"):
                place_qids.add(v["id"])

    place_entities = batch_wbgetentities(sorted(place_qids), props="labels|claims")
    print(f"Resolved {len(place_entities)} unique birth/death place entities.")

    def build_place_geo(pqid: str | None) -> dict[str, Any] | None:
        if not pqid or pqid not in place_entities:
            return None
        pent = place_entities[pqid]
        lbls = pent.get("labels", {})
        coord = best_claim_value(pent.get("claims", {}), "P625")
        lat = round(float(coord["latitude"]), 5) if isinstance(coord, dict) and "latitude" in coord else None
        lon = round(float(coord["longitude"]), 5) if isinstance(coord, dict) and "longitude" in coord else None
        return {
            "qid": pqid,
            "label_en": lbls.get("en", {}).get("value"),
            "label_ru": lbls.get("ru", {}).get("value"),
            "lat": lat,
            "lon": lon,
        }

    # Step 3: Build index records + GeoJSON map pins
    index_records: list[dict[str, Any]] = []
    geo_features: list[dict[str, Any]] = []
    archive_totals: Counter[str] = Counter()

    for p in all_people:
        pid = p["id"]
        qid = resolved_qid.get(pid)
        ent = entities.get(qid, {}) if qid else {}
        lbls = ent.get("labels", {})
        claims = ent.get("claims", {})

        is_human = "Q5" in all_item_ids(claims, "P31")
        wd_b = parse_wd_year(claims, "P569")
        wd_d = parse_wd_year(claims, "P570")
        ycheck = check_years(p.get("birth_year"), p.get("death_year"), wd_b, wd_d)

        p18 = best_claim_value(claims, "P18")
        p18_str = p18 if isinstance(p18, str) else None

        p373 = best_claim_value(claims, "P373")
        p373_str = p373 if isinstance(p373, str) else None
        p373_url = (
            "https://commons.wikimedia.org/wiki/Category:" + urllib.parse.quote(p373_str.replace(" ", "_"))
            if p373_str
            else None
        )

        p109 = best_claim_value(claims, "P109")
        p109_str = p109 if isinstance(p109, str) else None

        bp_val = best_claim_value(claims, "P19")
        dp_val = best_claim_value(claims, "P20")
        bp_geo = build_place_geo(bp_val.get("id") if isinstance(bp_val, dict) else None)
        dp_geo = build_place_geo(dp_val.get("id") if isinstance(dp_val, dict) else None)

        ext_archives: dict[str, dict[str, str]] = {}
        for key, prop, url_fn in ARCHIVE_PROPS:
            v = best_claim_value(claims, prop)
            if isinstance(v, str) and v.strip():
                ext_archives[key] = {"property": prop, "id": v.strip(), "url": url_fn(v.strip())}
                archive_totals[key] += 1

        if pid.startswith("PENDING-B2-"):
            linked_vis = [p["portrait_asset_id"], p["card_asset_id"]]
            prt_rec = vis_by_id.get(p["portrait_asset_id"])
            crd_rec = vis_by_id.get(p["card_asset_id"])
            q_list = [p["quest"]]
        else:
            linked_vis = sorted(set(vis_by_pid.get(pid, [])))
            prt_rec = prt_by_pid.get(pid)
            crd_rec = crd_by_pid.get(pid)
            q_list = sorted(quests_by_pid.get(pid, set()))

        rec = {
            "person_id": pid,
            "full_name": p["full_name"],
            "era": p["era"],
            "wikidata_qid": qid,
            "wikidata_url": f"https://www.wikidata.org/wiki/{qid}" if qid else None,
            "is_human_q5": is_human,
            "birth_year_db": p.get("birth_year"),
            "death_year_db": p.get("death_year"),
            "birth_year_wd": wd_b,
            "death_year_wd": wd_d,
            "year_check": ycheck,
            "labels": {
                "en": lbls.get("en", {}).get("value"),
                "ru": lbls.get("ru", {}).get("value"),
                "he": lbls.get("he", {}).get("value"),
            },
            "commons_p18": p18_str,
            "commons_category": p373_str,
            "commons_category_url": p373_url,
            "signature_file": p109_str,
            "birth_place_geo": bp_geo,
            "death_place_geo": dp_geo,
            "external_archives": ext_archives,
            "linked_visual_asset_ids": linked_vis,
        }
        index_records.append(rec)

        if bp_geo and bp_geo["lat"] is not None and bp_geo["lon"] is not None:
            geo_features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [bp_geo["lon"], bp_geo["lat"]]},
                    "properties": {
                        "person_id": pid,
                        "full_name": p["full_name"],
                        "era": p["era"],
                        "primary_category": p.get("primary_category"),
                        "birth_place_ru": bp_geo["label_ru"] or bp_geo["label_en"],
                        "birth_place_en": bp_geo["label_en"],
                        "wikidata_qid": qid,
                        "linked_quests": q_list,
                        "portrait_webp": prt_rec["file_path"] if (prt_rec and prt_rec["readiness_status"] == "ready") else None,
                        "portrait_is_ai": bool(prt_rec.get("is_ai_reconstruction")) if prt_rec else False,
                        "card_webp": crd_rec["file_path"] if (crd_rec and crd_rec["readiness_status"] == "ready") else None,
                    },
                }
            )

    # Validate against JSON Schema
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)
    errs = []
    for r in index_records:
        for e in validator.iter_errors(r):
            errs.append(f"[{r['person_id']}] {list(e.path)}: {e.message}")
    if errs:
        print("SCHEMA ERRORS:", errs[:20], file=sys.stderr)
        return 1

    OUT_INDEX.write_text(json.dumps(index_records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    OUT_GEOJSON.write_text(
        json.dumps({"type": "FeatureCollection", "features": geo_features}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # Duplicate Q-ID check
    q_counts = Counter(r["wikidata_qid"] for r in index_records if r["wikidata_qid"])
    dups = {q: c for q, c in q_counts.items() if c > 1}
    print("Duplicate Q-IDs:", dups if dups else "none")
    print("Year check summary:", dict(Counter(r["year_check"] for r in index_records)))
    print("Non-Q5 entities:", [(r["person_id"], r["full_name"], r["wikidata_qid"]) for r in index_records if not r["is_human_q5"]])
    print("Year mismatches:", [(r["person_id"], r["full_name"], r["wikidata_qid"], r["birth_year_db"], r["birth_year_wd"], r["death_year_db"], r["death_year_wd"]) for r in index_records if r["year_check"] == "mismatch"])
    print("GeoJSON map pins (birth coords):", f"{len(geo_features)}/{len(index_records)}")
    print("Commons categories (P373):", sum(1 for r in index_records if r["commons_category"]))
    print("Historical signatures (P109):", sum(1 for r in index_records if r["signature_file"]))
    print("External archive links:", dict(archive_totals.most_common()))
    print("OK: data/wikidata_index.json validated against schema.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
