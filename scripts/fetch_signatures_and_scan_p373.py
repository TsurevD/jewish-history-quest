#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Wikidata P109 Signatures Fetcher & P373 Category Hi-Res Scanner.

1. Downloads verified free-licensed historical autographs/signatures (Wikidata P109)
   as reusable Game assets (JQV-GAM-0005+): SVG kept native lossless vector, raster
   converted to lightweight WebP (thumb_256w / mobile_480w).
2. Scans Wikidata P373 Wikimedia Commons categories for all portraits with width < 500px
   (or planned_archival) to list genuinely higher-resolution free portrait candidates
   for manual/visual QA before swapping.
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from io import BytesIO
from pathlib import Path
from typing import Any

import requests
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_and_optimize_visuals as fv

ROOT = Path(__file__).resolve().parent.parent
WD_INDEX_PATH = ROOT / "data" / "wikidata_index.json"
REGISTRY_PATH = ROOT / "data" / "visual_assets.json"
P373_REPORT_PATH = Path(r"C:\Users\tsure\.gemini\antigravity\brain\6823fcdd-9575-45a8-a59b-a7b306b9f480\scratch\p373_candidates.json")

HEADERS = {
    "User-Agent": "JewishHistoryQuestVisualStudio/1.0 (educational historical game; https://jcwc-database.org)"
}

BAD_CAT_TOKENS = (
    "grave", "tomb", "cemetery", "могила", "кладбище", "plaque", "memorial",
    "street", "улица", "school", "museum", "house", "building", "signature",
    "autograph", "stamp", "coin", "medal", "book", "cover", "title_page",
    "letter", "manuscript", "map", "chart", "diagram", "logo", "flag",
    "statue", "bust", "monument", "stolperstein", "bridge", "square", "park",
    "ship", "hospital", "university", "institute", "laboratory", "commemorative",
)


def fetch_signatures(wd_records: list[dict[str, Any]], vis_records: list[dict[str, Any]]) -> int:
    seen_hashes = {r["sha256"] for r in vis_records if r.get("sha256")}
    existing_sig_pids = {
        pid
        for r in vis_records
        if "signature" in r.get("reuse_tags", [])
        for pid in r.get("linked_person_ids", [])
    }
    existing_gam_nums = [
        int(r["asset_id"].split("-")[-1])
        for r in vis_records
        if r["asset_id"].startswith("JQV-GAM-")
    ]
    next_num = max(existing_gam_nums, default=4) + 1

    # Also collect linked quests per person_id
    quests_by_pid: dict[str, list[str]] = {}
    for r in vis_records:
        qs = [q for q in r.get("linked_quests", []) if q.startswith("QUEST-")]
        for pid in r.get("linked_person_ids", []):
            if qs:
                quests_by_pid.setdefault(pid, [])
                for q in qs:
                    if q not in quests_by_pid[pid]:
                        quests_by_pid[pid].append(q)

    added = 0
    sig_rows = [w for w in wd_records if w.get("signature_file")]
    print(f"=== Fetching P109 signatures ({len(sig_rows)} total) ===")

    for w in sig_rows:
        pid = w["person_id"]
        if pid in existing_sig_pids:
            continue
        fname = w["signature_file"]
        info = fv.fetch_commons_file_info(fname)
        if not info:
            print(f"  SKIP {pid} {w['full_name']}: no free license info for {fname}")
            continue

        is_svg = fname.lower().endswith(".svg") or "svg" in (info.get("mime") or "").lower()
        dl_url = info["full_url"] if is_svg else info["download_url"]
        if not dl_url:
            continue

        try:
            resp = requests.get(dl_url, headers=HEADERS, timeout=25)
            resp.raise_for_status()
            raw = resp.content
            sha = hashlib.sha256(raw).hexdigest()
            if sha in seen_hashes:
                print(f"  DUP  {pid} {w['full_name']}: duplicate hash")
                continue

            aid = f"JQV-GAM-{next_num:04d}"
            next_num += 1
            linked_q = quests_by_pid.get(pid) or ["SHARED-BATCH-01"]
            linked_pids = [pid] if pid.startswith("JCWC-") else []

            if is_svg:
                orig_rel = f"assets/originals/game_assets/{aid}.svg"
                out_abs = ROOT / orig_rel
                out_abs.parent.mkdir(parents=True, exist_ok=True)
                out_abs.write_bytes(raw)
                dims = f"{info.get('width') or 400}x{info.get('height') or 150}"
                rec = {
                    "asset_id": aid,
                    "title": f"Исторический автограф: {w['full_name']} ({pid})",
                    "linked_quests": linked_q,
                    "linked_person_ids": linked_pids,
                    "visual_category": "Game assets",
                    "source_or_model": f"Wikimedia Commons via Wikidata P109 ({info['title']})",
                    "generation_prompt": None,
                    "license": info["license"],
                    "author": info["author"],
                    "source_url": info["description_url"] or info["full_url"],
                    "is_ai_reconstruction": False,
                    "verification_status": "verified_archival",
                    "file_path": orig_rel,
                    "original_path": orig_rel,
                    "derived_versions": [],
                    "dimensions": dims,
                    "format": "svg",
                    "file_size_bytes": len(raw),
                    "sha256": sha,
                    "reuse_tags": ["signature", "autograph", "wikidata_p109", "svg", w["wikidata_qid"]],
                    "readiness_status": "ready",
                    "notes": f"Подлинный исторический автограф (Wikidata {w['wikidata_qid']}, P109); используется для улик и карточек.",
                }
                print(f"  OK SVG  {aid} | {w['full_name'][:28]:28s} | {len(raw)/1024:5.1f} KB | {info['license']}")
            else:
                ext = "png" if "png" in (info.get("mime") or "").lower() else "jpg"
                orig_rel = f"assets/originals/game_assets/{aid}_orig.{ext}"
                (ROOT / orig_rel).write_bytes(raw)
                im = Image.open(BytesIO(raw))
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGBA")
                derived = []
                primary_rel = ""
                primary_dims = ""
                primary_size = 0
                for vname, max_w, q in (("thumb_256w", 256, 82), ("mobile_480w", 480, 86)):
                    c = im.copy()
                    if c.width > max_w:
                        ratio = max_w / float(c.width)
                        c = c.resize((max_w, max(1, int(round(c.height * ratio)))), Image.Resampling.LANCZOS)
                    out_rel = f"assets/derived/webp/game_assets/{aid}_{vname}.webp"
                    c.save(ROOT / out_rel, format="WEBP", quality=q, method=6)
                    sz = (ROOT / out_rel).stat().st_size
                    dstr = f"{c.width}x{c.height}"
                    derived.append({"variant": vname, "file_path": out_rel, "dimensions": dstr, "format": "webp", "file_size_bytes": sz})
                    if vname == "mobile_480w":
                        primary_rel = out_rel
                        primary_dims = dstr
                        primary_size = sz
                rec = {
                    "asset_id": aid,
                    "title": f"Исторический автограф: {w['full_name']} ({pid})",
                    "linked_quests": linked_q,
                    "linked_person_ids": linked_pids,
                    "visual_category": "Game assets",
                    "source_or_model": f"Wikimedia Commons via Wikidata P109 ({info['title']})",
                    "generation_prompt": None,
                    "license": info["license"],
                    "author": info["author"],
                    "source_url": info["description_url"] or info["full_url"],
                    "is_ai_reconstruction": False,
                    "verification_status": "verified_archival",
                    "file_path": primary_rel,
                    "original_path": orig_rel,
                    "derived_versions": derived,
                    "dimensions": primary_dims,
                    "format": "webp",
                    "file_size_bytes": primary_size,
                    "sha256": sha,
                    "reuse_tags": ["signature", "autograph", "wikidata_p109", "webp", w["wikidata_qid"]],
                    "readiness_status": "ready",
                    "notes": f"Подлинный исторический автограф (Wikidata {w['wikidata_qid']}, P109); оптимизирован в WebP.",
                }
                print(f"  OK WEBP {aid} | {w['full_name'][:28]:28s} | {primary_size/1024:5.1f} KB | {primary_dims} | {info['license']}")

            vis_records.append(rec)
            seen_hashes.add(sha)
            added += 1
        except Exception as exc:
            print(f"  ERR  {pid} {w['full_name']}: {exc}")
        time.sleep(0.12)

    print(f"Added {added} verified signatures.")
    return added


def scan_p373_low_res(wd_records: list[dict[str, Any]], vis_records: list[dict[str, Any]]) -> dict[str, Any]:
    wd_by_pid = {w["person_id"]: w for w in wd_records}
    # Map PENDING-B2-* by portrait asset id too
    wd_by_asset = {}
    for w in wd_records:
        for aid in w.get("linked_visual_asset_ids", []):
            wd_by_asset[aid] = w

    targets = []
    for r in vis_records:
        if r["visual_category"] != "Historical portraits" or r.get("is_ai_reconstruction"):
            continue
        aid = r["asset_id"]
        w = wd_by_asset.get(aid) or (wd_by_pid.get(r["linked_person_ids"][0]) if r.get("linked_person_ids") else None)
        if not w or not w.get("commons_category"):
            continue
        cur_w = 0
        if r["readiness_status"] == "ready" and "x" in r.get("dimensions", ""):
            cur_w = int(r["dimensions"].split("x")[0])
        if r["readiness_status"] == "planned_archival" or cur_w < 500:
            targets.append((r, w, cur_w))

    print(f"\n=== Scanning P373 categories for {len(targets)} low-res / planned_archival portraits ===")
    report: dict[str, Any] = {}

    for r, w, cur_w in targets:
        aid = r["asset_id"]
        cat = w["commons_category"]
        try:
            resp = requests.get(
                "https://commons.wikimedia.org/w/api.php",
                params={
                    "action": "query",
                    "generator": "categorymembers",
                    "gcmtitle": f"Category:{cat}",
                    "gcmtype": "file",
                    "gcmlimit": 25,
                    "prop": "imageinfo",
                    "iiprop": "url|size|mime|extmetadata",
                    "iiurlwidth": 1000,
                    "format": "json",
                },
                headers=HEADERS,
                timeout=20,
            )
            resp.raise_for_status()
            pages = resp.json().get("query", {}).get("pages", {})
            cands = []
            for p in pages.values():
                title = p.get("title", "")
                low = title.lower().replace(" ", "_")
                if not any(low.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp")):
                    continue
                if any(bad in low for bad in BAD_CAT_TOKENS):
                    continue
                infos = p.get("imageinfo") or []
                if not infos:
                    continue
                inf = infos[0]
                width = inf.get("width") or 0
                height = inf.get("height") or 0
                if width <= max(cur_w + 120, 450) or height < 350:
                    continue
                # Prefer portrait or near-square ratios
                ratio = width / max(1, height)
                if ratio > 1.85 or ratio < 0.42:
                    continue
                meta = inf.get("extmetadata", {})
                lic_s = fv.strip_html(meta.get("LicenseShortName", {}).get("value"))
                usage = fv.strip_html(meta.get("UsageTerms", {}).get("value"))
                if not fv.is_license_free(lic_s, usage):
                    continue
                # Skip current file
                if title in r.get("source_or_model", ""):
                    continue
                cands.append({
                    "title": title,
                    "width": width,
                    "height": height,
                    "license": lic_s if lic_s != "Unknown" else usage,
                    "author": fv.strip_html(meta.get("Artist", {}).get("value"))[:140],
                    "download_url": inf.get("thumburl") or inf.get("url"),
                    "description_url": inf.get("descriptionurl") or inf.get("url"),
                    "mime": inf.get("mime", ""),
                })
            cands.sort(key=lambda x: (0 if x["height"] >= x["width"] else 1, -min(x["width"], 1600)))
            if cands:
                report[aid] = {
                    "name": w["full_name"],
                    "category": cat,
                    "current_dims": r["dimensions"],
                    "current_src": r["source_or_model"],
                    "candidates": cands[:4],
                }
                top = cands[0]
                print(f"  FOUND {aid} ({w['full_name'][:22]:22s}, cur={r['dimensions']:8s}) -> {len(cands)} hit(s) | top: {top['title'][:52]} ({top['width']}x{top['height']}, {top['license']})")
            else:
                print(f"  NONE  {aid} ({w['full_name'][:22]:22s}, cur={r['dimensions']:8s}) in Category:{cat}")
        except Exception as exc:
            print(f"  ERR   {aid} ({cat}): {exc}")
        time.sleep(0.12)

    P373_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    P373_REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved P373 candidate report ({len(report)} portraits with bigger options) to {P373_REPORT_PATH}")
    return report


def main() -> int:
    wd_records = json.loads(WD_INDEX_PATH.read_text(encoding="utf-8"))
    vis_records = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))

    added = fetch_signatures(wd_records, vis_records)
    if added:
        REGISTRY_PATH.write_text(json.dumps(vis_records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    scan_p373_low_res(wd_records, vis_records)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
