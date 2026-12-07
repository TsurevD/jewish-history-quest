#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Archival Fetcher, Deduplicator & Mobile WebP Optimizer.

- Fetches verified free-licensed images from Wikimedia Commons (via Wikipedia/Commons API).
- Preserves unmodified originals in assets/originals/<category>/ with SHA-256 deduplication.
- Generates mobile-optimized WebP derivatives (thumb_256w, mobile_480w, tablet_768w).
- Creates lightweight reusable modular SVG Game Assets, Character Card frames, and Mystery Backgrounds.
- Logs Colab AI reconstruction tasks ONLY where authentic historical imagery does not exist,
  always setting is_ai_reconstruction=True and verification_status='needs_generation'.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import time
from io import BytesIO
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ORIG_DIR = ROOT / "assets" / "originals"
DERIVED_DIR = ROOT / "assets" / "derived" / "webp"
REGISTRY_PATH = ROOT / "data" / "visual_assets.json"

HEADERS = {
    "User-Agent": "JewishHistoryQuestVisualStudio/1.0 (educational historical game; https://jcwc-database.org)"
}

CAT_FOLDER = {
    "Historical portraits": "portraits",
    "Historical environments": "environments",
    "Historical illustrations": "illustrations",
    "Mystery backgrounds": "mystery_backgrounds",
    "Character cards": "character_cards",
    "Quiz illustrations": "quiz_illustrations",
    "Interactive maps": "maps",
    "Game assets": "game_assets",
}

FREE_LICENSE_MARKERS = (
    "public domain",
    "pd",
    "cc0",
    "cc-zero",
    "cc by",
    "cc-by",
    "gfdl",
    "free art",
    "attribution",
    "usgov",
)

DISALLOWED_LICENSE_MARKERS = (
    "non-free",
    "fair use",
    "copyrighted",
    "all rights reserved",
    "no commercial",
    "nc",
)


def strip_html(raw: str | None) -> str:
    if not raw:
        return "Unknown"
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text or "Unknown"


def is_license_free(license_short: str, license_usage: str) -> bool:
    blob = f"{license_short} {license_usage}".lower()
    if not blob.strip():
        return False
    if any(bad in blob for bad in DISALLOWED_LICENSE_MARKERS):
        return False
    return any(ok in blob for ok in FREE_LICENSE_MARKERS)


def fetch_commons_file_info(file_title: str) -> dict[str, Any] | None:
    if not file_title.startswith("File:"):
        file_title = "File:" + file_title
    resp = requests.get(
        "https://commons.wikimedia.org/w/api.php",
        params={
            "action": "query",
            "titles": file_title,
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": 1280,
            "format": "json",
        },
        headers=HEADERS,
        timeout=25,
    )
    resp.raise_for_status()
    pages = resp.json().get("query", {}).get("pages", {})
    for page in pages.values():
        if "missing" in page:
            continue
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        meta = info.get("extmetadata", {})
        lic_short = strip_html(meta.get("LicenseShortName", {}).get("value"))
        usage = strip_html(meta.get("UsageTerms", {}).get("value"))
        artist = strip_html(meta.get("Artist", {}).get("value"))
        credit = strip_html(meta.get("Credit", {}).get("value"))
        if artist == "Unknown" and credit != "Unknown":
            artist = credit
        if not is_license_free(lic_short, usage):
            return None
        download_url = info.get("thumburl") or info.get("url")
        return {
            "title": page.get("title", file_title),
            "download_url": download_url,
            "full_url": info.get("url"),
            "description_url": info.get("descriptionurl"),
            "width": info.get("width"),
            "height": info.get("height"),
            "mime": info.get("mime", ""),
            "license": lic_short if lic_short != "Unknown" else usage,
            "author": artist[:180],
        }
    return None


def resolve_via_wikipedia_or_commons(
    wiki_titles: list[str] | None = None,
    commons_files: list[str] | None = None,
    commons_search: str | None = None,
) -> dict[str, Any] | None:
    for fname in commons_files or []:
        try:
            info = fetch_commons_file_info(fname)
            if info:
                return info
        except Exception:
            pass
        time.sleep(0.15)

    for wtitle in wiki_titles or []:
        try:
            resp = requests.get(
                "https://en.wikipedia.org/w/api.php",
                params={
                    "action": "query",
                    "titles": wtitle,
                    "redirects": 1,
                    "prop": "pageimages",
                    "piprop": "name",
                    "format": "json",
                },
                headers=HEADERS,
                timeout=20,
            )
            resp.raise_for_status()
            pages = resp.json().get("query", {}).get("pages", {})
            for page in pages.values():
                img_name = page.get("pageimage")
                if img_name:
                    info = fetch_commons_file_info(img_name)
                    if info:
                        return info
        except Exception:
            pass
        time.sleep(0.15)

    if commons_search:
        try:
            resp = requests.get(
                "https://commons.wikimedia.org/w/api.php",
                params={
                    "action": "query",
                    "list": "search",
                    "srnamespace": 6,
                    "srsearch": commons_search,
                    "srlimit": 5,
                    "format": "json",
                },
                headers=HEADERS,
                timeout=20,
            )
            resp.raise_for_status()
            for hit in resp.json().get("query", {}).get("search", []):
                t = hit.get("title", "")
                if any(t.lower().endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp")):
                    info = fetch_commons_file_info(t)
                    if info:
                        return info
        except Exception:
            pass
    return None


def save_original_and_webp(
    asset_id: str,
    category: str,
    raw_bytes: bytes,
    orig_ext: str,
) -> dict[str, Any]:
    folder = CAT_FOLDER[category]
    orig_rel = f"assets/originals/{folder}/{asset_id}_orig.{orig_ext}"
    orig_abs = ROOT / orig_rel
    orig_abs.parent.mkdir(parents=True, exist_ok=True)
    orig_abs.write_bytes(raw_bytes)
    sha = hashlib.sha256(raw_bytes).hexdigest()

    img = Image.open(BytesIO(raw_bytes))
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")

    derived_versions = []
    variants = [
        ("thumb_256w", 256, 80),
        ("mobile_480w", 480, 82),
        ("tablet_768w", 768, 84),
    ]
    primary_rel = ""
    primary_dims = ""
    primary_size = 0

    for variant_name, max_w, quality in variants:
        copy = img.copy()
        if copy.width > max_w:
            ratio = max_w / float(copy.width)
            new_h = max(1, int(round(copy.height * ratio)))
            copy = copy.resize((max_w, new_h), Image.Resampling.LANCZOS)
        out_rel = f"assets/derived/webp/{folder}/{asset_id}_{variant_name}.webp"
        out_abs = ROOT / out_rel
        out_abs.parent.mkdir(parents=True, exist_ok=True)
        copy.save(out_abs, format="WEBP", quality=quality, method=6)
        fsize = out_abs.stat().st_size
        dims = f"{copy.width}x{copy.height}"
        derived_versions.append(
            {
                "variant": variant_name,
                "file_path": out_rel,
                "dimensions": dims,
                "format": "webp",
                "file_size_bytes": fsize,
            }
        )
        if variant_name == "tablet_768w":
            primary_rel = out_rel
            primary_dims = dims
            primary_size = fsize

    return {
        "sha256": sha,
        "original_path": orig_rel,
        "file_path": primary_rel,
        "dimensions": primary_dims,
        "format": "webp",
        "file_size_bytes": primary_size,
        "derived_versions": derived_versions,
    }


def generate_mystery_backgrounds() -> list[dict[str, Any]]:
    """Create 4 lightweight, reusable era-themed mystery backgrounds (WebP)."""
    specs = [
        (
            "JQV-MYS-0001",
            "Фон загадок: Античность и Средневековье (пергамент и индиго)",
            ["QUEST-01", "QUEST-02", "QUEST-03", "QUEST-04", "SHARED-ERA-ANCIENT-MEDIEVAL"],
            (22, 27, 46),
            (66, 48, 28),
            (212, 175, 110),
        ),
        (
            "JQV-MYS-0002",
            "Фон загадок: Раннее Новое время (морская карта и охра)",
            ["QUEST-05", "QUEST-06", "QUEST-07", "SHARED-ERA-EARLY-MODERN"],
            (28, 34, 38),
            (74, 52, 34),
            (196, 152, 92),
        ),
        (
            "JQV-MYS-0003",
            "Фон загадок: XIX — начало XX века (архивная сепия и досье)",
            ["QUEST-08", "QUEST-09", "QUEST-10", "QUEST-12", "SHARED-ERA-19C-EARLY20C"],
            (36, 30, 26),
            (68, 56, 46),
            (205, 185, 155),
        ),
        (
            "JQV-MYS-0004",
            "Фон загадок: XX — XXI век (нуар-архив и чертёжная сетка)",
            ["QUEST-11", "QUEST-13", "QUEST-14", "QUEST-15", "QUEST-16", "QUEST-17", "QUEST-18", "QUEST-19", "QUEST-20", "SHARED-ERA-20C-21C"],
            (18, 24, 34),
            (38, 52, 72),
            (130, 175, 210),
        ),
    ]
    records = []
    for aid, title, quests, c_top, c_bot, accent in specs:
        w, h = 900, 1200
        img = Image.new("RGB", (w, h))
        draw = ImageDraw.Draw(img)
        for y in range(h):
            t = y / float(h - 1)
            r = int(c_top[0] * (1 - t) + c_bot[0] * t)
            g = int(c_top[1] * (1 - t) + c_bot[1] * t)
            b = int(c_top[2] * (1 - t) + c_bot[2] * t)
            draw.line([(0, y), (w, y)], fill=(r, g, b))
        # Subtle geometric compass/grid motif
        step = 90
        grid_col = tuple(min(255, int(c_top[i] * 0.75 + accent[i] * 0.25)) for i in range(3))
        for x in range(0, w, step):
            draw.line([(x, 0), (x, h)], fill=grid_col, width=1)
        for y in range(0, h, step):
            draw.line([(0, y), (w, y)], fill=grid_col, width=1)
        cx, cy = w // 2, int(h * 0.36)
        for radius in (140, 220, 310):
            draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], outline=accent, width=2)
        draw.rectangle([32, 32, w - 32, h - 32], outline=accent, width=3)
        img = img.filter(ImageFilter.GaussianBlur(radius=0.6))

        buf = BytesIO()
        img.save(buf, format="PNG")
        res = save_original_and_webp(aid, "Mystery backgrounds", buf.getvalue(), "png")
        records.append(
            {
                "asset_id": aid,
                "title": title,
                "linked_quests": quests,
                "linked_person_ids": [],
                "visual_category": "Mystery backgrounds",
                "source_or_model": "Procedural Pillow Renderer (Jewish Quest Visual Studio)",
                "generation_prompt": None,
                "license": "Project-owned (CC0 / MIT procedural asset)",
                "author": "Jewish Quest Visual Studio",
                "source_url": None,
                "is_ai_reconstruction": False,
                "verification_status": "verified_archival",
                "reuse_tags": ["mystery_bg", "reusable", "mobile_ready"],
                "readiness_status": "ready",
                "notes": "Процедурный модульный фон без спойлеров для экранов загадок; переиспользуется внутри эпохи.",
                **res,
            }
        )
    return records


def generate_reusable_svgs() -> list[dict[str, Any]]:
    """Create 4 reusable Character Card SVG frames + 4 core Game Assets SVG icons."""
    records = []
    card_specs = [
        ("JQV-CRD-0001", "Рамка карточки персонажа: Классическая", "#8C7853", "#F4EFE6", "КЛАССИЧЕСКАЯ"),
        ("JQV-CRD-0002", "Рамка карточки персонажа: Редкая", "#2B6CB0", "#EBF4FF", "РЕДКАЯ"),
        ("JQV-CRD-0003", "Рамка карточки персонажа: Эпическая", "#7B341E", "#FFF5EB", "ЭПИЧЕСКАЯ"),
        ("JQV-CRD-0004", "Рамка карточки персонажа: Архивная редкость", "#B7791F", "#1A202C", "АРХИВНАЯ РЕДКОСТЬ"),
    ]
    for aid, title, stroke, bg, label in card_specs:
        svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 840" width="600" height="840">
  <rect x="0" y="0" width="600" height="840" rx="28" fill="{bg}"/>
  <rect x="18" y="18" width="564" height="804" rx="20" fill="none" stroke="{stroke}" stroke-width="6"/>
  <rect x="30" y="30" width="540" height="780" rx="14" fill="none" stroke="{stroke}" stroke-width="1.5" stroke-dasharray="6 4"/>
  <rect x="54" y="88" width="492" height="460" rx="12" fill="none" stroke="{stroke}" stroke-width="3"/>
  <rect x="150" y="34" width="300" height="36" rx="18" fill="{stroke}"/>
  <text x="300" y="58" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="bold" fill="#FFFFFF" letter-spacing="2">{label}</text>
  <line x1="64" y1="588" x2="536" y2="588" stroke="{stroke}" stroke-width="2"/>
  <text x="300" y="794" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="{stroke}" letter-spacing="3">JEWISH HISTORY QUEST</text>
</svg>
"""
        raw = svg.encode("utf-8")
        orig_rel = f"assets/originals/character_cards/{aid}.svg"
        (ROOT / orig_rel).write_bytes(raw)
        records.append(
            {
                "asset_id": aid,
                "title": title,
                "linked_quests": ["SHARED-CHARACTER-CARDS"],
                "linked_person_ids": [],
                "visual_category": "Character cards",
                "source_or_model": "Vector SVG Design System (Jewish Quest Visual Studio)",
                "generation_prompt": None,
                "license": "Project-owned (MIT)",
                "author": "Jewish Quest Visual Studio",
                "source_url": None,
                "is_ai_reconstruction": False,
                "verification_status": "verified_archival",
                "file_path": orig_rel,
                "original_path": orig_rel,
                "derived_versions": [],
                "dimensions": "600x840",
                "format": "svg",
                "file_size_bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
                "reuse_tags": ["character_card_frame", "svg", "reusable"],
                "readiness_status": "ready",
                "notes": "Универсальная SVG-рамка коллекционной карточки; комбинируется с любым портретом JQV-PRT-xxxx.",
            }
        )

    game_svgs = [
        (
            "JQV-GAM-0001",
            "Бейдж: Подлинный архивный материал",
            """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 48" width="220" height="48">
  <rect x="2" y="2" width="216" height="44" rx="22" fill="#1B4332" stroke="#95D5B2" stroke-width="2"/>
  <circle cx="28" cy="24" r="10" fill="#95D5B2"/>
  <path d="M23 24l3.5 3.5L34 20" fill="none" stroke="#1B4332" stroke-width="2.5" stroke-linecap="round"/>
  <text x="122" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">АРХИВНОЕ ФОТО</text>
</svg>
""",
            "220x48",
        ),
        (
            "JQV-GAM-0002",
            "Бейдж: Художественная AI-реконструкция (маркировка прозрачности)",
            """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 48" width="240" height="48">
  <rect x="2" y="2" width="236" height="44" rx="22" fill="#5A2A27" stroke="#F4A261" stroke-width="2"/>
  <polygon points="28,13 32,21 40,24 32,27 28,35 24,27 16,24 24,21" fill="#F4A261"/>
  <text x="134" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#FFFFFF">AI-РЕКОНСТРУКЦИЯ</text>
</svg>
""",
            "240x48",
        ),
        (
            "JQV-GAM-0003",
            "Иконка квеста: Исторический компас (географический квест)",
            """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <circle cx="64" cy="64" r="56" fill="#1D2D44" stroke="#D4AF37" stroke-width="5"/>
  <circle cx="64" cy="64" r="44" fill="none" stroke="#D4AF37" stroke-width="1.5" stroke-dasharray="4 4"/>
  <polygon points="64,20 74,64 64,56 54,64" fill="#E63946"/>
  <polygon points="64,108 54,64 64,72 74,64" fill="#F1FAEE"/>
  <circle cx="64" cy="64" r="6" fill="#D4AF37"/>
</svg>
""",
            "128x128",
        ),
        (
            "JQV-GAM-0004",
            "Иконка квеста: Исторический свиток и лупа (детектив / загадка)",
            """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <rect x="22" y="18" width="64" height="84" rx="8" fill="#F4EBD0" stroke="#8C6D1F" stroke-width="4"/>
  <line x1="34" y1="40" x2="74" y2="40" stroke="#8C6D1F" stroke-width="3"/>
  <line x1="34" y1="56" x2="74" y2="56" stroke="#8C6D1F" stroke-width="3"/>
  <line x1="34" y1="72" x2="60" y2="72" stroke="#8C6D1F" stroke-width="3"/>
  <circle cx="82" cy="80" r="20" fill="#1D2D44" fill-opacity="0.85" stroke="#D4AF37" stroke-width="4"/>
  <line x1="96" y1="94" x2="112" y2="110" stroke="#D4AF37" stroke-width="7" stroke-linecap="round"/>
</svg>
""",
            "128x128",
        ),
    ]
    for aid, title, svg, dims in game_svgs:
        raw = svg.encode("utf-8")
        orig_rel = f"assets/originals/game_assets/{aid}.svg"
        (ROOT / orig_rel).write_bytes(raw)
        records.append(
            {
                "asset_id": aid,
                "title": title,
                "linked_quests": ["SHARED-UI-ICONS"],
                "linked_person_ids": [],
                "visual_category": "Game assets",
                "source_or_model": "Vector SVG Design System (Jewish Quest Visual Studio)",
                "generation_prompt": None,
                "license": "Project-owned (MIT)",
                "author": "Jewish Quest Visual Studio",
                "source_url": None,
                "is_ai_reconstruction": False,
                "verification_status": "verified_archival",
                "file_path": orig_rel,
                "original_path": orig_rel,
                "derived_versions": [],
                "dimensions": dims,
                "format": "svg",
                "file_size_bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
                "reuse_tags": ["ui_icon", "svg", "reusable"],
                "readiness_status": "ready",
                "notes": "Переиспользуемый UI-элемент платформы Jewish History Quest.",
            }
        )
    return records


# Curated archival targets covering all 20 pilot quests + shared environments, illustrations, quiz clues & maps
ARCHIVAL_TARGETS: list[dict[str, Any]] = [
    # --- HISTORICAL PORTRAITS (20 pilot quests + Q12 trio = 22 heroes) ---
    {
        "asset_id": "JQV-PRT-0001",
        "title": "Мария Профетисса — гравюра из трактата М. Майера (1617)",
        "linked_quests": ["QUEST-01"],
        "linked_person_ids": ["JCWC-0006"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Mary the Jewess"],
        "commons_files": ["File:Maria Prophetissima.jpg", "File:Symbola aureae mensae - Maria Prophetissima.jpg"],
        "commons_search": "Maria Prophetissima Maier",
        "reuse_tags": ["portrait", "ancient", "alchemy", "science"],
        "fallback_ai_prompt": "Historical woodcut and museum-grade oil reconstruction of Mary the Jewess (Maria Prophetissima) in an Alexandrian 2nd-century laboratory with bronze bain-marie double boiler and tribikos alembic, warm scholarly lighting, strictly labeled artistic historical reconstruction",
    },
    {
        "asset_id": "JQV-PRT-0002",
        "title": "Шмуэль ха-Нагид — художественная историческая реконструкция (XI век, Гранада)",
        "linked_quests": ["QUEST-02"],
        "linked_person_ids": ["JCWC-0012"],
        "visual_category": "Historical portraits",
        "force_colab_ai": True,
        "reuse_tags": ["portrait", "medieval", "al-andalus", "politics"],
        "fallback_ai_prompt": "Museum-quality historical illustration of Samuel ibn Naghrillah (Shmuel HaNagid), 11th-century Sephardic Jewish vizier and poet of Granada, wearing Andalusian court robes, holding Hebrew calligraphy scroll and astrolabe in an arched Alhambra-style courtyard, painterly classical style, NOT a photograph",
    },
    {
        "asset_id": "JQV-PRT-0003",
        "title": "Соломон ибн Габироль — исторический памятник в Малаге",
        "linked_quests": ["QUEST-03"],
        "linked_person_ids": ["JCWC-0013"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Solomon ibn Gabirol"],
        "commons_files": ["File:Ibn Gabirol, Málaga.jpg", "File:Estatua de Ibn Gabirol.jpg"],
        "commons_search": "Solomon ibn Gabirol Malaga statue",
        "reuse_tags": ["portrait", "medieval", "al-andalus", "philosophy"],
        "fallback_ai_prompt": "Historical painted reconstruction of Solomon ibn Gabirol (Avicebron), 11th-century Sephardic philosopher and poet of Malaga writing Fons Vitae by candlelight in medieval Al-Andalus, classical museum illustration style, NOT a photograph",
    },
    {
        "asset_id": "JQV-PRT-0004",
        "title": "Авраам Закуто — исторический портрет/гравюра астронома",
        "linked_quests": ["QUEST-04"],
        "linked_person_ids": ["JCWC-0022"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Abraham Zacuto"],
        "commons_search": "Abraham Zacuto",
        "reuse_tags": ["portrait", "medieval", "astronomy", "navigation"],
        "fallback_ai_prompt": "Historical Renaissance-style painted reconstruction of astronomer Abraham Zacuto (1452-1515) in Salamanca studying celestial tables and a copper mariner astrolabe, scholarly warm lighting, museum illustration style, NOT a photograph",
    },
    {
        "asset_id": "JQV-PRT-0005",
        "title": "Грация Мендес Наси — портретная медаль Пасторино де Пасторини (1558)",
        "linked_quests": ["QUEST-05"],
        "linked_person_ids": ["JCWC-0024"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Gracia Mendes Nasi"],
        "commons_search": "Gracia Mendes Nasi medal",
        "reuse_tags": ["portrait", "early_modern", "sephardic", "diplomacy"],
    },
    {
        "asset_id": "JQV-PRT-0006",
        "title": "Самуэль Паллаче — художественная историческая реконструкция (XVII век)",
        "linked_quests": ["QUEST-06"],
        "linked_person_ids": ["JCWC-0026"],
        "visual_category": "Historical portraits",
        "force_colab_ai": True,
        "reuse_tags": ["portrait", "early_modern", "morocco", "netherlands"],
        "fallback_ai_prompt": "Dutch Golden Age oil-painting style historical reconstruction of Samuel Pallache (1550-1616), Sephardic Moroccan envoy and merchant-privateer in Amsterdam, dignified 17th-century diplomatic coat and ruff collar with harbor tall ships behind, painterly museum illustration, NOT a photograph",
    },
    {
        "asset_id": "JQV-PRT-0007",
        "title": "Саломоне Росси — художественная реконструкция композитора эпохи Ренессанса",
        "linked_quests": ["QUEST-07"],
        "linked_person_ids": ["JCWC-0027"],
        "visual_category": "Historical portraits",
        "force_colab_ai": True,
        "reuse_tags": ["portrait", "early_modern", "mantua", "music"],
        "fallback_ai_prompt": "Italian late-Renaissance oil-painting style historical reconstruction of composer Salamone Rossi (1570-1630) at the Mantua Gonzaga court holding a baroque violin and Hebrew polyphonic musical manuscript, chiaroscuro lighting, museum illustration, NOT a photograph",
    },
    {
        "asset_id": "JQV-PRT-0008",
        "title": "Вальдемар (Владимир Аронович) Хавкин — архивный портрет",
        "linked_quests": ["QUEST-08"],
        "linked_person_ids": ["JCWC-0058"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Waldemar Haffkine"],
        "commons_search": "Waldemar Haffkine",
        "reuse_tags": ["portrait", "19c", "medicine", "india", "odessa"],
    },
    {
        "asset_id": "JQV-PRT-0009",
        "title": "Лина Соломоновна Штерн — архивный портрет",
        "linked_quests": ["QUEST-09"],
        "linked_person_ids": ["JCWC-0063"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Lina Stern"],
        "commons_search": "Lina Stern",
        "reuse_tags": ["portrait", "20c", "medicine", "physiology"],
    },
    {
        "asset_id": "JQV-PRT-0010",
        "title": "Эмми Нётер — архивный портрет математика",
        "linked_quests": ["QUEST-10"],
        "linked_person_ids": ["JCWC-0066"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Emmy Noether"],
        "commons_search": "Emmy Noether",
        "reuse_tags": ["portrait", "20c", "mathematics", "physics"],
    },
    {
        "asset_id": "JQV-PRT-0011",
        "title": "Моррис «Два Пистолета» Коэн — архивный портрет",
        "linked_quests": ["QUEST-11"],
        "linked_person_ids": ["JCWC-0069"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Morris Cohen (adventurer)"],
        "commons_search": "Morris Cohen Two-Gun",
        "reuse_tags": ["portrait", "20c", "china", "history"],
    },
    {
        "asset_id": "JQV-PRT-0012",
        "title": "Дзига Вертов (Давид Кауфман) — архивный портрет",
        "linked_quests": ["QUEST-12"],
        "linked_person_ids": ["JCWC-0074"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Dziga Vertov"],
        "commons_search": "Dziga Vertov",
        "reuse_tags": ["portrait", "20c", "cinema", "bialystok"],
    },
    {
        "asset_id": "JQV-PRT-0013",
        "title": "Людвик Лазарь Заменгоф — архивный портрет",
        "linked_quests": ["QUEST-12"],
        "linked_person_ids": ["JCWC-0057"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["L. L. Zamenhof"],
        "commons_search": "Zamenhof",
        "reuse_tags": ["portrait", "19c", "linguistics", "bialystok"],
    },
    {
        "asset_id": "JQV-PRT-0014",
        "title": "Альберт Брюс Сэйбин — архивный портрет",
        "linked_quests": ["QUEST-12"],
        "linked_person_ids": ["JCWC-0079"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Albert Sabin"],
        "commons_search": "Albert Sabin",
        "reuse_tags": ["portrait", "20c", "medicine", "bialystok"],
    },
    {
        "asset_id": "JQV-PRT-0015",
        "title": "Ханна Арендт — архивный портрет философа",
        "linked_quests": ["QUEST-13"],
        "linked_person_ids": ["JCWC-0081"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Hannah Arendt"],
        "commons_search": "Hannah Arendt",
        "reuse_tags": ["portrait", "20c", "philosophy"],
    },
    {
        "asset_id": "JQV-PRT-0016",
        "title": "Сулочана (Руби Майерс) — архивный портрет актрисы немого кино (1920-е)",
        "linked_quests": ["QUEST-14"],
        "linked_person_ids": ["JCWC-0082"],
        "visual_category": "Historical portraits",
        "commons_files": ["File:Sulochana in the 1920s.jpg", "File:Sulochana - wildcat of bombay 1927.jpg"],
        "reuse_tags": ["portrait", "20c", "cinema", "india"],
    },
    {
        "asset_id": "JQV-PRT-0017",
        "title": "Вера Аткинс — архивный портрет (разведка SOE)",
        "linked_quests": ["QUEST-15"],
        "linked_person_ids": [],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Vera Atkins"],
        "commons_search": "Vera Atkins",
        "reuse_tags": ["portrait", "20c", "ww2", "soe"],
    },
    {
        "asset_id": "JQV-PRT-0018",
        "title": "Борис Евсеевич Черток — архивный портрет конструктора",
        "linked_quests": ["QUEST-16"],
        "linked_person_ids": [],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Boris Chertok"],
        "commons_search": "Boris Chertok",
        "reuse_tags": ["portrait", "20c", "space", "engineering"],
    },
    {
        "asset_id": "JQV-PRT-0019",
        "title": "Гертруда Белл Элайон — архивный портрет (Нобелевский лауреат)",
        "linked_quests": ["QUEST-17"],
        "linked_person_ids": ["JCWC-0089"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Gertrude B. Elion"],
        "commons_search": "Gertrude Elion",
        "reuse_tags": ["portrait", "20c", "medicine", "chemistry"],
    },
    {
        "asset_id": "JQV-PRT-0020",
        "title": "Клариси Лиспектор — архивный портрет писательницы",
        "linked_quests": ["QUEST-18"],
        "linked_person_ids": ["JCWC-0091"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Clarice Lispector"],
        "commons_search": "Clarice Lispector",
        "reuse_tags": ["portrait", "20c", "literature", "brazil"],
    },
    {
        "asset_id": "JQV-PRT-0021",
        "title": "Агнеш Келети — архивный олимпийский портрет",
        "linked_quests": ["QUEST-19"],
        "linked_person_ids": ["JCWC-0092"],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Ágnes Keleti"],
        "commons_search": "Agnes Keleti",
        "reuse_tags": ["portrait", "20c", "sport", "olympics"],
    },
    {
        "asset_id": "JQV-PRT-0022",
        "title": "Дов Моран — портрет изобретателя USB-флеш-накопителя",
        "linked_quests": ["QUEST-20"],
        "linked_person_ids": [],
        "visual_category": "Historical portraits",
        "wiki_titles": ["Dov Moran"],
        "commons_search": "Dov Moran",
        "reuse_tags": ["portrait", "21c", "technology", "israel"],
    },
    # --- REUSABLE HISTORICAL ENVIRONMENTS (6 shared across all 20 quests!) ---
    {
        "asset_id": "JQV-ENV-0001",
        "title": "Античная Александрия — историческая гравюра города и гавани",
        "linked_quests": ["QUEST-01", "SHARED-ERA-ANCIENT"],
        "linked_person_ids": ["JCWC-0006"],
        "visual_category": "Historical environments",
        "wiki_titles": ["Library of Alexandria"],
        "commons_search": "Ancient Alexandria engraving",
        "reuse_tags": ["environment", "ancient", "alexandria", "reusable"],
    },
    {
        "asset_id": "JQV-ENV-0002",
        "title": "Аль-Андалус: архитектура Гранады и Кордовы (Альгамбра)",
        "linked_quests": ["QUEST-02", "QUEST-03", "QUEST-04", "SHARED-ERA-AL-ANDALUS"],
        "linked_person_ids": ["JCWC-0012", "JCWC-0013", "JCWC-0022"],
        "visual_category": "Historical environments",
        "wiki_titles": ["Alhambra"],
        "commons_search": "Alhambra Granada courtyard historical",
        "reuse_tags": ["environment", "medieval", "al-andalus", "reusable"],
    },
    {
        "asset_id": "JQV-ENV-0003",
        "title": "Ренессансная Италия: исторический вид Мантуи / Венеции",
        "linked_quests": ["QUEST-05", "QUEST-07", "SHARED-ERA-RENAISSANCE-ITALY"],
        "linked_person_ids": ["JCWC-0024", "JCWC-0027"],
        "visual_category": "Historical environments",
        "wiki_titles": ["Palazzo Ducale, Mantua"],
        "commons_search": "Mantua Ducal Palace historical",
        "reuse_tags": ["environment", "early_modern", "italy", "reusable"],
    },
    {
        "asset_id": "JQV-ENV-0004",
        "title": "Морской флот и гавань Нидерландов XVII века (историческая живопись)",
        "linked_quests": ["QUEST-05", "QUEST-06", "SHARED-ERA-DUTCH-GOLDEN-AGE"],
        "linked_person_ids": ["JCWC-0024", "JCWC-0026"],
        "visual_category": "Historical environments",
        "commons_files": [
            "File:Ludolf Bakhuizen 004.jpg",
            "File:Cornelis Vroom Spanish Men of War Engaging Barbary Corsairs.jpg",
        ],
        "reuse_tags": ["environment", "early_modern", "amsterdam", "reusable"],
    },
    {
        "asset_id": "JQV-ENV-0005",
        "title": "Исторический центр Белостока (Рынок Костюшки и Ратуша)",
        "linked_quests": ["QUEST-08", "QUEST-09", "QUEST-10", "QUEST-12", "SHARED-ERA-19C-EUROPE"],
        "linked_person_ids": ["JCWC-0057", "JCWC-0058", "JCWC-0074", "JCWC-0079"],
        "visual_category": "Historical environments",
        "commons_files": [
            "File:Rynek Kościuszki and Town Hall in Białystok.jpg",
            "File:Rynek Kościuszki, Białystok.jpg",
        ],
        "reuse_tags": ["environment", "19c", "eastern_europe", "reusable"],
    },
    {
        "asset_id": "JQV-ENV-0006",
        "title": "Научная лаборатория середины XX века (архивное фото)",
        "linked_quests": ["QUEST-09", "QUEST-16", "QUEST-17", "QUEST-20", "SHARED-ERA-20C-SCIENCE"],
        "linked_person_ids": ["JCWC-0063", "JCWC-0089"],
        "visual_category": "Historical environments",
        "commons_search": "chemistry laboratory 1950s archive",
        "reuse_tags": ["environment", "20c", "laboratory", "reusable"],
    },
    # --- HISTORICAL ILLUSTRATIONS & QUIZ ARTIFACTS (Spoiler-free clues!) ---
    {
        "asset_id": "JQV-ILL-0001",
        "title": "Астрономические таблицы Almanach Perpetuum Авраама Закуто (1496)",
        "linked_quests": ["QUEST-04"],
        "linked_person_ids": ["JCWC-0022"],
        "visual_category": "Historical illustrations",
        "wiki_titles": ["Almanach Perpetuum"],
        "commons_search": "Almanach Perpetuum Zacuto",
        "reuse_tags": ["manuscript", "astronomy", "clue"],
    },
    {
        "asset_id": "JQV-ILL-0002",
        "title": "Титульный лист сборника Саломоне Росси «Песни Соломона» (Венеция, 1622)",
        "linked_quests": ["QUEST-07"],
        "linked_person_ids": ["JCWC-0027"],
        "visual_category": "Historical illustrations",
        "wiki_titles": ["Salamone Rossi"],
        "commons_search": "Salamone Rossi Hashirim",
        "reuse_tags": ["manuscript", "music", "clue"],
    },
    {
        "asset_id": "JQV-ILL-0003",
        "title": "Спутник-1 — историческая модель / архивная иллюстрация (1957)",
        "linked_quests": ["QUEST-16"],
        "linked_person_ids": [],
        "visual_category": "Historical illustrations",
        "wiki_titles": ["Sputnik 1"],
        "commons_search": "Sputnik asm",
        "reuse_tags": ["space", "engineering", "clue"],
    },
    {
        "asset_id": "JQV-QIZ-0001",
        "title": "Улика квиза: Лабораторная водяная баня / перегонный аппарат (алембик)",
        "linked_quests": ["QUEST-01"],
        "linked_person_ids": ["JCWC-0006"],
        "visual_category": "Quiz illustrations",
        "wiki_titles": ["Alembic"],
        "commons_search": "Alembic historical engraving",
        "reuse_tags": ["quiz_clue", "alchemy", "spoiler_free"],
    },
    {
        "asset_id": "JQV-QIZ-0002",
        "title": "Улика квиза: USB-флеш-накопитель (изобретение M-Systems / DiskOnKey)",
        "linked_quests": ["QUEST-20"],
        "linked_person_ids": [],
        "visual_category": "Quiz illustrations",
        "wiki_titles": ["USB flash drive"],
        "commons_search": "USB flash drive close up",
        "reuse_tags": ["quiz_clue", "technology", "spoiler_free"],
    },
    # --- INTERACTIVE MAPS (3 reusable base maps) ---
    {
        "asset_id": "JQV-MAP-0001",
        "title": "Историческая карта Средиземноморья и Пиренейского полуострова",
        "linked_quests": ["QUEST-01", "QUEST-02", "QUEST-03", "QUEST-04", "QUEST-05", "QUEST-06", "QUEST-07", "SHARED-MAP-MEDITERRANEAN"],
        "linked_person_ids": [],
        "visual_category": "Interactive maps",
        "commons_files": [
            "File:Chart of the Mediterranean Sea LOC 2006635243.jpg",
            "File:Relief Map of Mediterranean Sea.png",
        ],
        "reuse_tags": ["map", "mediterranean", "reusable"],
    },
    {
        "asset_id": "JQV-MAP-0002",
        "title": "Карта Европы и Восточной Европы (маршруты XIX–XX вв.)",
        "linked_quests": ["QUEST-09", "QUEST-10", "QUEST-12", "QUEST-13", "QUEST-15", "QUEST-16", "QUEST-19", "SHARED-MAP-EUROPE"],
        "linked_person_ids": [],
        "visual_category": "Interactive maps",
        "commons_search": "Europe physical map",
        "reuse_tags": ["map", "europe", "reusable"],
    },
    {
        "asset_id": "JQV-MAP-0003",
        "title": "Мировая карта трансконтинентальных маршрутов (Евразия — Америка — Азия)",
        "linked_quests": ["QUEST-08", "QUEST-11", "QUEST-14", "QUEST-17", "QUEST-18", "QUEST-20", "SHARED-MAP-WORLD"],
        "linked_person_ids": [],
        "visual_category": "Interactive maps",
        "commons_files": [
            "File:Equirectangular projection SW.jpg",
            "File:Physical World Map 2004-04-01.jpeg",
        ],
        "reuse_tags": ["map", "world", "reusable"],
    },
]


def main() -> int:
    records: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()

    for spec in ARCHIVAL_TARGETS:
        aid = spec["asset_id"]
        cat = spec["visual_category"]
        print(f"Processing {aid} ({spec['title']})...")

        if spec.get("force_colab_ai"):
            records.append(
                {
                    "asset_id": aid,
                    "title": spec["title"],
                    "linked_quests": spec["linked_quests"],
                    "linked_person_ids": spec["linked_person_ids"],
                    "visual_category": cat,
                    "source_or_model": "Google Colab — FLUX.1-schnell / SDXL (planned)",
                    "generation_prompt": spec["fallback_ai_prompt"],
                    "license": "AI-generated — project-owned (artistic historical reconstruction)",
                    "author": "Jewish Quest Visual Studio (Colab AI Pipeline)",
                    "source_url": None,
                    "is_ai_reconstruction": True,
                    "verification_status": "needs_generation",
                    "file_path": f"assets/derived/webp/{CAT_FOLDER[cat]}/{aid}_tablet_768w.webp",
                    "original_path": None,
                    "derived_versions": [],
                    "dimensions": "TBD",
                    "format": "TBD",
                    "file_size_bytes": None,
                    "sha256": None,
                    "reuse_tags": spec["reuse_tags"],
                    "readiness_status": "planned_colab_generation",
                    "notes": "Прижизненный портрет исторически отсутствует. Запланирована художественная AI-реконструкция в Google Colab с обязательным бейджем JQV-GAM-0002.",
                }
            )
            continue

        info = resolve_via_wikipedia_or_commons(
            wiki_titles=spec.get("wiki_titles"),
            commons_files=spec.get("commons_files"),
            commons_search=spec.get("commons_search"),
        )

        if info and info.get("download_url"):
            try:
                r = requests.get(info["download_url"], headers=HEADERS, timeout=30)
                r.raise_for_status()
                raw_bytes = r.content
                sha = hashlib.sha256(raw_bytes).hexdigest()
                if sha in seen_hashes:
                    print(f"  SKIP duplicate hash for {aid}")
                    info = None
                else:
                    mime = info.get("mime", "").lower()
                    ext = "png" if "png" in mime else "jpg"
                    res = save_original_and_webp(aid, cat, raw_bytes, ext)
                    seen_hashes.add(sha)
                    records.append(
                        {
                            "asset_id": aid,
                            "title": spec["title"],
                            "linked_quests": spec["linked_quests"],
                            "linked_person_ids": spec["linked_person_ids"],
                            "visual_category": cat,
                            "source_or_model": f"Wikimedia Commons ({info['title']})",
                            "generation_prompt": None,
                            "license": info["license"],
                            "author": info["author"],
                            "source_url": info["description_url"] or info["full_url"],
                            "is_ai_reconstruction": False,
                            "verification_status": "verified_archival",
                            "reuse_tags": spec["reuse_tags"],
                            "readiness_status": "ready",
                            "notes": "Подлинный открытый архивный материал с Wikimedia Commons; оптимизирован в WebP под мобильные устройства.",
                            **res,
                        }
                    )
                    print(f"  OK -> {res['file_path']} ({res['dimensions']}, {res['file_size_bytes']//1024} KB, {info['license']})")
                    time.sleep(0.25)
                    continue
            except Exception as exc:
                print(f"  WARN download failed for {aid}: {exc}")

        # Fallback if no free Wikimedia Commons image was found:
        if spec.get("fallback_ai_prompt"):
            records.append(
                {
                    "asset_id": aid,
                    "title": spec["title"],
                    "linked_quests": spec["linked_quests"],
                    "linked_person_ids": spec["linked_person_ids"],
                    "visual_category": cat,
                    "source_or_model": "Google Colab — FLUX.1-schnell / SDXL (planned)",
                    "generation_prompt": spec["fallback_ai_prompt"],
                    "license": "AI-generated — project-owned (artistic historical reconstruction)",
                    "author": "Jewish Quest Visual Studio (Colab AI Pipeline)",
                    "source_url": None,
                    "is_ai_reconstruction": True,
                    "verification_status": "needs_generation",
                    "file_path": f"assets/derived/webp/{CAT_FOLDER[cat]}/{aid}_tablet_768w.webp",
                    "original_path": None,
                    "derived_versions": [],
                    "dimensions": "TBD",
                    "format": "TBD",
                    "file_size_bytes": None,
                    "sha256": None,
                    "reuse_tags": spec["reuse_tags"],
                    "readiness_status": "planned_colab_generation",
                    "notes": "Свободный архивный файл на Wikimedia Commons не найден; назначена художественная AI-реконструкция в Colab.",
                }
            )
            print(f"  QUEUED Colab AI reconstruction -> {aid}")
        else:
            records.append(
                {
                    "asset_id": aid,
                    "title": spec["title"],
                    "linked_quests": spec["linked_quests"],
                    "linked_person_ids": spec["linked_person_ids"],
                    "visual_category": cat,
                    "source_or_model": "Pending Archive Lookup (Europeana / National Archives / Museum)",
                    "generation_prompt": None,
                    "license": "Pending archival verification (Public domain / CC required)",
                    "author": "Pending archival verification",
                    "source_url": None,
                    "is_ai_reconstruction": False,
                    "verification_status": "pending_license_check",
                    "file_path": f"assets/derived/webp/{CAT_FOLDER[cat]}/{aid}_tablet_768w.webp",
                    "original_path": None,
                    "derived_versions": [],
                    "dimensions": "TBD",
                    "format": "TBD",
                    "file_size_bytes": None,
                    "sha256": None,
                    "reuse_tags": spec["reuse_tags"],
                    "readiness_status": "planned_archival",
                    "notes": "Современная/XX-века персона без свободного фото на Wikimedia Commons — запрещено подменять AI-фото; требуется запрос в национальный архив/Europeana/музей.",
                }
            )
            print(f"  QUEUED archival check (no AI fake photo) -> {aid}")

    # Add procedural reusable Mystery Backgrounds & SVG Character Cards / Game Assets
    records.extend(generate_mystery_backgrounds())
    records.extend(generate_reusable_svgs())

    REGISTRY_PATH.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ready_n = sum(1 for r in records if r["readiness_status"] == "ready")
    print(f"\nSaved {len(records)} records to {REGISTRY_PATH} ({ready_n} ready now).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
