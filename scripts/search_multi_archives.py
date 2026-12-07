#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Multi-Archive Open Visual Search & Ingestion Tool.

Searches multiple verified open museum, library, and archival APIs simultaneously:
  1. Cleveland Museum of Art Open Access API (CC0 1.0 Public Domain, no key)
  2. Art Institute of Chicago Open Access API (CC0 Public Domain + IIIF, no key)
  3. Wellcome Collection Catalogue API (Public Domain / CC BY 4.0, no key)
  4. Victoria & Albert Museum API (api.vam.ac.uk, open collection search, no key)
  5. SMK — National Gallery of Denmark API (CC0 Public Domain, no key)
  6. Wikimedia Commons API (PD / CC0 / CC BY / CC BY-SA, no key)
  7. Europeana Search API (reusability=open, requires EUROPEANA_API_KEY env var)

Usage:
  python scripts/search_multi_archives.py "astrolabe" --limit 3
  python scripts/search_multi_archives.py "Waldemar Haffkine" --sources wellcome,wikimedia
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_and_optimize_visuals as fv

HEADERS = {
    "User-Agent": "JewishHistoryQuestVisualStudio/1.0 (educational historical game; https://jcwc-database.org)"
}


@dataclass
class ArchiveHit:
    source: str
    source_id: str
    title: str
    author: str
    date: str
    license: str
    image_url: str
    source_url: str
    width: int | None = None
    height: int | None = None


def search_cleveland(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://openaccess-api.clevelandart.org/api/artworks/",
        params={"q": query, "cc0": "1", "has_image": "1", "limit": limit},
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    for it in r.json().get("data", []):
        if (it.get("share_license_status") or "").upper() != "CC0":
            continue
        web_img = (it.get("images") or {}).get("web") or {}
        url = web_img.get("url")
        if not url:
            continue
        creators = it.get("creators") or []
        author = creators[0].get("description") if creators else (it.get("culture") or ["Unknown"])[0]
        w = int(web_img["width"]) if str(web_img.get("width", "")).isdigit() else None
        h = int(web_img["height"]) if str(web_img.get("height", "")).isdigit() else None
        hits.append(
            ArchiveHit(
                source="Cleveland Museum of Art",
                source_id=str(it.get("accession_number") or it.get("id")),
                title=(it.get("title") or "Untitled").strip(),
                author=(author or "Unknown")[:160],
                date=str(it.get("creation_date") or ""),
                license="CC0 1.0 Public Domain",
                image_url=url,
                source_url=it.get("url") or f"https://www.clevelandart.org/art/{it.get('accession_number')}",
                width=w,
                height=h,
            )
        )
    return hits


def search_aic(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://api.artic.edu/api/v1/artworks/search",
        params={
            "q": query,
            "query[term][is_public_domain]": "true",
            "fields": "id,title,artist_title,date_display,image_id,is_public_domain",
            "limit": limit,
        },
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    j = r.json()
    iiif_base = (j.get("config") or {}).get("iiif_url", "https://www.artic.edu/iiif/2")
    for it in j.get("data", []):
        if not it.get("is_public_domain") or not it.get("image_id"):
            continue
        iid = it["image_id"]
        hits.append(
            ArchiveHit(
                source="Art Institute of Chicago",
                source_id=str(it["id"]),
                title=(it.get("title") or "Untitled").strip(),
                author=(it.get("artist_title") or "Unknown")[:160],
                date=str(it.get("date_display") or ""),
                license="CC0 Public Domain",
                image_url=f"{iiif_base}/{iid}/full/1000,/0/default.jpg",
                source_url=f"https://www.artic.edu/artworks/{it['id']}",
            )
        )
    return hits


def search_wellcome(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    allowed_licenses = {"pdm", "cc0", "cc-by", "cc-by-4.0", "cc-by-sa"}
    r = requests.get(
        "https://api.wellcomecollection.org/catalogue/v2/images",
        params={"query": query, "pageSize": limit * 2},
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    for it in r.json().get("results", []):
        locs = it.get("locations") or []
        if not locs:
            continue
        loc = locs[0]
        lic_obj = loc.get("license") or {}
        lic_id = (lic_obj.get("id") or "").lower()
        if lic_id not in allowed_licenses and "public domain" not in (lic_obj.get("label") or "").lower():
            continue
        thumb = it.get("thumbnail") or {}
        thumb_url = thumb.get("url") or ""
        if not thumb_url:
            continue
        # Convert Wellcome IIIF info.json or 300px thumb URL to direct 1000px JPEG
        if thumb_url.endswith("/info.json"):
            img_url = thumb_url[: -len("/info.json")] + "/full/1000,/0/default.jpg"
        else:
            img_url = thumb_url.replace("/full/300,/", "/full/1000,/")
        src_obj = it.get("source") or {}
        work_id = src_obj.get("id") or it.get("id")
        contribs = src_obj.get("contributors") or []
        author = contribs[0].get("agent", {}).get("label") if contribs else "Wellcome Collection archive"
        lic_label = "Public domain (PDM)" if lic_id == "pdm" else (lic_obj.get("label") or lic_id.upper())
        hits.append(
            ArchiveHit(
                source="Wellcome Collection",
                source_id=str(it.get("id")),
                title=(src_obj.get("title") or "Untitled").strip()[:180],
                author=(author or "Wellcome Collection")[:160],
                date="",
                license=lic_label,
                image_url=img_url,
                source_url=f"https://wellcomecollection.org/works/{work_id}",
            )
        )
        if len(hits) >= limit:
            break
    return hits


def search_smk(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://api.smk.dk/api/v1/art/search/",
        params={
            "keys": query,
            "filters": "[public_domain:true],[has_image:true]",
            "rows": limit,
        },
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    for it in r.json().get("items", []):
        if not it.get("public_domain"):
            continue
        url = it.get("image_thumbnail") or ""
        if not url:
            continue
        titles = it.get("titles") or []
        title = titles[0].get("title") if titles else "Untitled"
        artists = it.get("artist") or ["Unknown"]
        prod_date = (it.get("production_date") or [{}])[0].get("period", "")
        obj_num = it.get("object_number", "")
        hits.append(
            ArchiveHit(
                source="SMK (National Gallery of Denmark)",
                source_id=str(obj_num),
                title=title.strip()[:180],
                author=", ".join(artists)[:160],
                date=str(prod_date),
                license="CC0 Public Domain",
                image_url=url,
                source_url=f"https://open.smk.dk/en/artwork/image/{obj_num}",
                width=it.get("image_width"),
                height=it.get("image_height"),
            )
        )
    return hits


def search_europeana(query: str, limit: int = 5) -> list[ArchiveHit]:
    api_key = os.environ.get("EUROPEANA_API_KEY", "").strip()
    if not api_key:
        return []
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://api.europeana.eu/record/v2/search.json",
        params={
            "wskey": api_key,
            "query": query,
            "qf": "TYPE:IMAGE",
            "reusability": "open",
            "rows": limit,
        },
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    for it in r.json().get("items", []):
        imgs = it.get("edmIsShownBy") or it.get("edmPreview") or []
        if not imgs:
            continue
        rights = (it.get("rights") or ["Open"])[0]
        lic = "Public domain" if "publicdomain" in rights else rights
        title = (it.get("title") or ["Untitled"])[0]
        author = (it.get("dcCreator") or it.get("dataProvider") or ["Europeana contributor"])[0]
        hits.append(
            ArchiveHit(
                source=f"Europeana ({(it.get('dataProvider') or ['Archive'])[0]})",
                source_id=str(it.get("id", "")),
                title=str(title)[:180],
                author=str(author)[:160],
                date=str((it.get("year") or [""])[0]),
                license=str(lic),
                image_url=imgs[0],
                source_url=it.get("guid") or f"https://www.europeana.eu/item{it.get('id', '')}",
            )
        )
    return hits


def search_wikimedia(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://commons.wikimedia.org/w/api.php",
        params={
            "action": "query",
            "list": "search",
            "srnamespace": 6,
            "srsearch": query,
            "srlimit": limit * 2,
            "format": "json",
        },
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    for hit in r.json().get("query", {}).get("search", []):
        t = hit.get("title", "")
        if not any(t.lower().endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp")):
            continue
        info = fv.fetch_commons_file_info(t)
        if not info:
            continue
        hits.append(
            ArchiveHit(
                source="Wikimedia Commons",
                source_id=info["title"],
                title=info["title"].replace("File:", ""),
                author=info["author"],
                date="",
                license=info["license"],
                image_url=info["download_url"],
                source_url=info["description_url"] or info["full_url"],
                width=info.get("width"),
                height=info.get("height"),
            )
        )
        if len(hits) >= limit:
            break
    return hits


def search_met(query: str, limit: int = 5) -> list[ArchiveHit]:
    hits: list[ArchiveHit] = []
    r = requests.get(
        "https://collectionapi.metmuseum.org/public/collection/v1.1/search",
        params={"q": query, "isPublicDomain": "true", "hasImages": "true"},
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    ids = (r.json().get("objectIDs") or [])[: limit * 3]
    for oid in ids:
        try:
            obj = requests.get(
                f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{oid}",
                headers=HEADERS,
                timeout=12,
            ).json()
        except Exception:
            continue
        if not obj.get("isPublicDomain"):
            continue
        img_url = obj.get("primaryImageSmall") or obj.get("primaryImage")
        if not img_url:
            continue
        author = obj.get("artistDisplayName") or obj.get("culture") or obj.get("department") or "The Met Open Access"
        hits.append(
            ArchiveHit(
                source="The Metropolitan Museum of Art",
                source_id=str(obj.get("accessionNumber") or oid),
                title=(obj.get("title") or "Untitled").strip()[:180],
                author=author[:160],
                date=str(obj.get("objectDate") or ""),
                license="CC0 1.0 Public Domain",
                image_url=img_url,
                source_url=obj.get("objectURL") or f"https://www.metmuseum.org/art/collection/search/{oid}",
            )
        )
        if len(hits) >= limit:
            break
    return hits


PROVIDERS = {
    "met": search_met,
    "cleveland": search_cleveland,
    "aic": search_aic,
    "wellcome": search_wellcome,
    "smk": search_smk,
    "europeana": search_europeana,
    "wikimedia": search_wikimedia,
}


def search_all(query: str, sources: list[str] | None = None, limit: int = 3) -> list[ArchiveHit]:
    chosen = sources or ["met", "cleveland", "aic", "wellcome", "smk", "europeana", "wikimedia"]
    out: list[ArchiveHit] = []
    for name in chosen:
        fn = PROVIDERS.get(name)
        if not fn:
            continue
        try:
            out.extend(fn(query, limit=limit))
        except Exception as exc:
            print(f"[WARN] {name} query '{query}' failed: {exc}", file=sys.stderr)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Search multiple open museum/archive APIs.")
    parser.add_argument("query", help="Search keywords")
    parser.add_argument("--sources", default="met,cleveland,aic,wellcome,smk,europeana,wikimedia")
    parser.add_argument("--limit", type=int, default=3)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    srcs = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    hits = search_all(args.query, sources=srcs, limit=args.limit)

    if args.json:
        print(json.dumps([asdict(h) for h in hits], ensure_ascii=False, indent=2))
        return 0

    print(f"Found {len(hits)} open-licensed hits for '{args.query}':")
    for i, h in enumerate(hits, 1):
        dims = f" {h.width}x{h.height}" if h.width and h.height else ""
        print(f"  {i:2d}. [{h.source}] {h.title[:70]} | {h.license}{dims}")
        print(f"      author: {h.author[:70]} | url: {h.source_url}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
