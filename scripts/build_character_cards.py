#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Collectible Character Cards Compositor (600x840).

Builds 22 museum-grade collectible character cards (JQV-CRD-0005..0026) for all
20 pilot quests by reusing existing JQV-PRT-0001..0022 portraits, rembg cutouts,
and JQV-MYS-0001..0004 era mystery backgrounds. Zero redundant AI generation.
"""
from __future__ import annotations

import hashlib
import json
import textwrap
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_PATH = ROOT / "data" / "visual_assets.json"
BATCH_PATH = ROOT / "data" / "batch_01.json"
ORIG_CARDS_DIR = ROOT / "assets" / "originals" / "character_cards"
WEBP_CARDS_DIR = ROOT / "assets" / "derived" / "webp" / "character_cards"

FONT_DIR = Path("C:/Windows/Fonts")
FONT_SERIF_BOLD = str(FONT_DIR / "georgiab.ttf")
FONT_SERIF_REG = str(FONT_DIR / "georgia.ttf")
FONT_SERIF_ITAL = str(FONT_DIR / "georgiai.ttf")
FONT_SANS_BOLD = str(FONT_DIR / "segoeuib.ttf")
FONT_SANS_REG = str(FONT_DIR / "segoeui.ttf")

# Rarity palettes aligned with schema/quiz_pack.schema.json
RARITY_THEMES = {
    "Классическая": {
        "bg": (244, 239, 228),
        "panel": (235, 228, 212),
        "border": (140, 114, 72),
        "accent": (166, 130, 68),
        "title": (42, 31, 22),
        "body": (68, 54, 42),
        "muted": (116, 98, 76),
        "pill_bg": (122, 96, 56),
        "pill_fg": (255, 252, 245),
        "label": "КЛАССИЧЕСКАЯ",
    },
    "Редкая": {
        "bg": (20, 35, 56),
        "panel": (27, 46, 73),
        "border": (186, 160, 108),
        "accent": (132, 178, 222),
        "title": (246, 248, 252),
        "body": (212, 223, 238),
        "muted": (150, 172, 198),
        "pill_bg": (41, 86, 138),
        "pill_fg": (255, 255, 255),
        "label": "РЕДКАЯ",
    },
    "Эпическая": {
        "bg": (40, 20, 24),
        "panel": (54, 28, 34),
        "border": (214, 158, 86),
        "accent": (235, 186, 118),
        "title": (252, 245, 236),
        "body": (232, 216, 198),
        "muted": (182, 152, 126),
        "pill_bg": (142, 66, 36),
        "pill_fg": (255, 248, 240),
        "label": "ЭПИЧЕСКАЯ",
    },
    "Архивная редкость": {
        "bg": (16, 20, 32),
        "panel": (24, 30, 48),
        "border": (218, 178, 72),
        "accent": (240, 208, 112),
        "title": (250, 244, 226),
        "body": (222, 215, 196),
        "muted": (166, 158, 136),
        "pill_bg": (168, 124, 28),
        "pill_fg": (255, 252, 242),
        "label": "АРХИВНАЯ РЕДКОСТЬ",
    },
}

ERA_MYSTERY_BG = {
    "Древний мир": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp",
    "Средние века": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp",
    "Раннее Новое время": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0002_tablet_768w.webp",
    "XIX век": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0003_tablet_768w.webp",
    "XX век": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
    "XXI век": "assets/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
}

# Fallback metadata for the 3 pilot quest heroes pending batch_02
EXTRA_HERO_META = {
    "JQV-PRT-0017": {
        "display_name": "Вера Аткинс",
        "lifespan": "1908–2000",
        "region": "Румыния / Великобритания",
        "era": "XX век",
        "category": "История и политика",
        "tagline": "Офицер разведки SOE (секция F), установившая судьбу 117 из 118 пропавших агентов во Франции.",
        "rarity": "Эпическая",
        "code": "BATCH-02",
    },
    "JQV-PRT-0018": {
        "display_name": "Борис Евсеевич Черток",
        "lifespan": "1912–2011",
        "region": "Лодзь / СССР / Россия",
        "era": "XX век",
        "category": "Наука",
        "tagline": "Заместитель С. П. Королёва, создатель систем управления ракеты Р-7, «Спутника-1» и «Востока-1».",
        "rarity": "Эпическая",
        "code": "BATCH-02",
    },
    "JQV-PRT-0022": {
        "display_name": "Дов Моран",
        "lifespan": "род. 1955",
        "region": "Израиль",
        "era": "XXI век",
        "category": "Экономика и бизнес",
        "tagline": "Основатель M-Systems и изобретатель первого массового USB-флеш-накопителя (DiskOnKey, 2000).",
        "rarity": "Классическая",
        "code": "BATCH-02",
    },
}

# Portraits that look best with full framed image (illustrations, medals, statues, paintings, wide/low-res)
FULL_FRAME_PORTRAITS = {
    "JQV-PRT-0001",
    "JQV-PRT-0002",
    "JQV-PRT-0003",
    "JQV-PRT-0004",
    "JQV-PRT-0005",
    "JQV-PRT-0006",
    "JQV-PRT-0007",
    "JQV-PRT-0011",
    "JQV-PRT-0017",
    "JQV-PRT-0018",
    "JQV-PRT-0022",
}


def pick_rarity(person: dict[str, Any]) -> str:
    diff = person.get("quiz_difficulty", 2)
    era = person.get("era", "")
    if diff >= 5 or era == "Древний мир":
        return "Архивная редкость"
    if diff == 4 or era in ("Средние века", "Раннее Новое время"):
        return "Эпическая"
    if diff == 3:
        return "Редкая"
    return "Классическая"


def short_region(raw: str) -> str:
    clean = raw.split("(")[0].strip()
    parts = [p.strip() for p in clean.split("/") if p.strip()]
    joined = " / ".join(parts[:2])
    return joined[:42]


def short_lifespan(p: dict[str, Any]) -> str:
    b = str(p.get("birth_year", "")).strip()
    d = str(p.get("death_year", "")).strip()
    if not d or d.lower() in ("none", "н.в.", "жив", "жива", "present"):
        return f"род. {b}"
    if b == d:
        return b
    return f"{b}–{d}"


def clean_tagline(text: str, max_chars: int = 126) -> str:
    dangling = {"и", "в", "во", "на", "с", "со", "к", "о", "об", "по", "для", "а", "но", "из", "за", "от", "до", "при", "или"}
    first = text.split(". ")[0].strip().rstrip(".")
    if len(first) <= max_chars:
        return first + "."
    words = first[: max_chars - 1].rsplit(" ", 1)[0].split()
    while len(words) > 3 and words[-1].rstrip(",;:–—-").lower() in dangling:
        words.pop()
    return " ".join(words).rstrip(",;:–—-") + "…"


def fit_cover(im: Image.Image, tw: int, th: int, bias_y: float = 0.22) -> Image.Image:
    sw, sh = im.size
    scale = max(tw / sw, th / sh)
    nw, nh = max(tw, int(round(sw * scale))), max(th, int(round(sh * scale)))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - tw) // 2
    top = int(round((nh - th) * bias_y))
    top = max(0, min(nh - th, top))
    return resized.crop((left, top, left + tw, top + th))


def add_rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return mask


def render_card(
    portrait_rec: dict[str, Any],
    meta: dict[str, str],
) -> Image.Image:
    W, H = 600, 840
    theme = RARITY_THEMES[meta["rarity"]]
    aid = portrait_rec["asset_id"]
    is_ai = bool(portrait_rec.get("is_ai_reconstruction"))
    quest_code = portrait_rec["linked_quests"][0]

    card = Image.new("RGBA", (W, H), theme["bg"] + (255,))
    draw = ImageDraw.Draw(card)

    # Subtle lower card info panel
    draw.rounded_rectangle([28, 530, W - 28, H - 28], radius=16, fill=theme["panel"] + (255,))

    # Double museum border
    draw.rounded_rectangle([14, 14, W - 14, H - 14], radius=24, outline=theme["border"] + (255,), width=4)
    draw.rounded_rectangle([24, 24, W - 24, H - 24], radius=18, outline=theme["border"] + (155,), width=2)

    # Corner gold diamonds
    for cx, cy in ((32, 32), (W - 32, 32), (32, H - 32), (W - 32, H - 32)):
        pts = [(cx, cy - 6), (cx + 6, cy), (cx, cy + 6), (cx - 6, cy)]
        draw.polygon(pts, fill=theme["accent"] + (255,))

    # Header bar: Quest/Collection code (left), Rarity pill (center), Era tag (right)
    f_pill = ImageFont.truetype(FONT_SANS_BOLD, 13)
    f_meta_sm = ImageFont.truetype(FONT_SANS_BOLD, 12)
    f_tiny = ImageFont.truetype(FONT_SANS_REG, 11)

    header_code = meta["code"] if quest_code.startswith("SHARED-") else quest_code
    draw.text((48, 43), header_code, font=f_meta_sm, fill=theme["muted"] + (255,))

    pill_text = theme["label"]
    pb = draw.textbbox((0, 0), pill_text, font=f_pill)
    pw = (pb[2] - pb[0]) + 34
    px0 = (W - pw) // 2
    draw.rounded_rectangle([px0, 34, px0 + pw, 64], radius=15, fill=theme["pill_bg"] + (255,), outline=theme["accent"] + (180,), width=1)
    draw.text((W // 2, 49), pill_text, font=f_pill, fill=theme["pill_fg"] + (255,), anchor="mm")

    era_short = meta["era"].upper()
    if len(era_short) > 14:
        era_short = era_short.replace("РАННЕЕ НОВОЕ ВРЕМЯ", "XVI–XVII ВВ.")
    draw.text((W - 48, 43), era_short, font=f_meta_sm, fill=theme["muted"] + (255,), anchor="ra")

    # Portrait frame area
    PX, PY, PW, PH = 48, 82, 504, 452
    bg_rel = ERA_MYSTERY_BG.get(meta["era"], ERA_MYSTERY_BG["XX век"])
    bg_im = Image.open(ROOT / bg_rel).convert("RGBA")
    window = fit_cover(bg_im, PW, PH, bias_y=0.35)

    # Soft vignette inside portrait window
    vig = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vig)
    for step in range(36):
        alpha = int(115 * ((36 - step) / 36.0) ** 2)
        vd.rectangle([step, step, PW - 1 - step, PH - 1 - step], outline=(10, 12, 18, alpha), width=2)
    window = Image.alpha_composite(window, vig)

    # Load portrait: rembg cutout for studio photos, full-frame for woodcuts/medals/paintings
    cut_rel = f"assets/derived/webp/portraits/{aid}_cutout_rgba.webp"
    use_cutout = (aid not in FULL_FRAME_PORTRAITS) and (ROOT / cut_rel).exists()

    if use_cutout:
        fg = Image.open(ROOT / cut_rel).convert("RGBA")
        # Fit cutout generously inside window leaving subtle top headroom
        max_fw, max_fh = PW - 24, PH - 18
        scale = min(max_fw / fg.width, max_fh / fg.height)
        nw, nh = max(1, int(round(fg.width * scale))), max(1, int(round(fg.height * scale)))
        fg_r = fg.resize((nw, nh), Image.Resampling.LANCZOS)
        fx = (PW - nw) // 2
        fy = PH - nh

        # Subtle warm halo behind cutout
        glow_alpha = fg_r.getchannel("A").filter(ImageFilter.GaussianBlur(radius=14))
        glow = Image.new("RGBA", (nw, nh), theme["accent"] + (0,))
        glow.putalpha(glow_alpha.point(lambda a: int(a * 0.28)))
        window.alpha_composite(glow, (fx, fy))
        window.alpha_composite(fg_r, (fx, fy))
    else:
        src_path = ROOT / (portrait_rec.get("original_path") or portrait_rec["file_path"])
        fg = Image.open(src_path).convert("RGBA")
        if aid in ("JQV-PRT-0017", "JQV-PRT-0018") or min(fg.width, fg.height) < 250:
            # Vintage inset mat for low-resolution archival originals so they look crisp and authentic
            aspect = fg.width / max(1, fg.height)
            if aspect >= 1.15:
                mat_w, mat_h = 390, 290
            else:
                mat_w, mat_h = 290, 380
            inset = fit_cover(fg, mat_w, mat_h, bias_y=0.18)
            imask = add_rounded_mask((mat_w, mat_h), 12)
            mx, my = (PW - mat_w) // 2, (PH - mat_h) // 2
            wd = ImageDraw.Draw(window)
            wd.rounded_rectangle([mx - 8, my - 8, mx + mat_w + 8, my + mat_h + 8], radius=16, fill=(238, 230, 214, 240), outline=theme["border"] + (255,), width=3)
            window.paste(inset, (mx, my), imask)
        else:
            bias = 0.04 if aid == "JQV-PRT-0001" else 0.16
            fitted = fit_cover(fg, PW, PH, bias_y=bias)
            window = Image.alpha_composite(fitted, vig)

    # Bottom subtle gradient inside portrait window for badge readability
    bgrad = Image.new("RGBA", (PW, 66), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bgrad)
    for y in range(66):
        a = int(155 * (y / 65.0))
        bd.line([(0, y), (PW, y)], fill=(8, 10, 16, a))
    window.alpha_composite(bgrad, (0, PH - 66))

    # Mandatory transparency disclosure badge (drawn vector icon — zero missing font glyphs!)
    wd = ImageDraw.Draw(window)
    f_badge = ImageFont.truetype(FONT_SANS_BOLD, 11)
    if is_ai:
        b_label = "AI-РЕКОНСТРУКЦИЯ"
        b_fill = (122, 42, 34, 238)
        b_stroke = (244, 168, 102, 255)
    else:
        b_label = "АРХИВНЫЙ МАТЕРИАЛ"
        b_fill = (22, 72, 52, 238)
        b_stroke = (146, 214, 178, 255)
    bb = wd.textbbox((0, 0), b_label, font=f_badge)
    tw_badge = bb[2] - bb[0]
    bw = tw_badge + 38
    bx0, by0 = PW - bw - 12, PH - 36
    cy_b = by0 + 12
    wd.rounded_rectangle([bx0, by0, bx0 + bw, by0 + 25], radius=12, fill=b_fill, outline=b_stroke, width=1)
    ix = bx0 + 14
    if is_ai:
        star = [
            (ix, cy_b - 6), (ix + 2, cy_b - 2), (ix + 6, cy_b),
            (ix + 2, cy_b + 2), (ix, cy_b + 6), (ix - 2, cy_b + 2),
            (ix - 6, cy_b), (ix - 2, cy_b - 2),
        ]
        wd.polygon(star, fill=b_stroke)
    else:
        wd.ellipse([ix - 6, cy_b - 6, ix + 6, cy_b + 6], fill=b_stroke)
        wd.line([(ix - 3, cy_b), (ix - 1, cy_b + 2.5), (ix + 3.5, cy_b - 2.5)], fill=b_fill[:3] + (255,), width=2)
    wd.text((bx0 + 26 + tw_badge // 2, cy_b), b_label, font=f_badge, fill=(255, 255, 255, 255), anchor="mm")

    # Apply rounded window mask and paste onto card
    wmask = add_rounded_mask((PW, PH), 14)
    card.paste(window, (PX, PY), wmask)
    draw.rounded_rectangle([PX, PY, PX + PW, PY + PH], radius=14, outline=theme["border"] + (255,), width=3)

    # Hero Name (auto-fit up to 2 lines)
    name = meta["display_name"]
    name_size = 28 if len(name) <= 22 else (24 if len(name) <= 32 else 21)
    f_name = ImageFont.truetype(FONT_SERIF_BOLD, name_size)
    name_lines = textwrap.wrap(name, width=26 if name_size >= 26 else 32)[:2]
    ny = 562 if len(name_lines) == 1 else 552
    for line in name_lines:
        draw.text((W // 2, ny), line, font=f_name, fill=theme["title"] + (255,), anchor="ma")
        ny += name_size + 5

    # Lifespan & Region subtitle
    f_sub = ImageFont.truetype(FONT_SERIF_ITAL, 15)
    sub_text = f"{meta['lifespan']}  ·  {meta['region']}"
    sub_y = ny + 6
    draw.text((W // 2, sub_y), sub_text, font=f_sub, fill=theme["accent"] + (255,), anchor="ma")

    # Ornamental divider rule
    div_y = sub_y + 28
    draw.line([(92, div_y), (W // 2 - 14, div_y)], fill=theme["border"] + (190,), width=1)
    draw.line([(W // 2 + 14, div_y), (W - 92, div_y)], fill=theme["border"] + (190,), width=1)
    draw.polygon([(W // 2, div_y - 5), (W // 2 + 5, div_y), (W // 2, div_y + 5), (W // 2 - 5, div_y)], fill=theme["accent"] + (255,))

    # Tagline / Achievement (max 3 clean wrapped lines)
    f_body = ImageFont.truetype(FONT_SANS_REG, 15)
    tag_lines = textwrap.wrap(meta["tagline"], width=48)[:3]
    ty = div_y + 18
    for line in tag_lines:
        draw.text((W // 2, ty), line, font=f_body, fill=theme["body"] + (255,), anchor="ma")
        ty += 22

    # Footer metadata strip
    draw.line([(48, H - 68), (W - 48, H - 68)], fill=theme["border"] + (120,), width=1)
    cat_short = meta["category"]
    if len(cat_short) > 22:
        cat_short = "Философия" if "Философия" in cat_short else cat_short[:21] + "…"
    lic_short = "AI-reconst." if is_ai else portrait_rec["license"][:22]
    draw.text((48, H - 56), f"{meta['code']} · {cat_short}", font=f_tiny, fill=theme["muted"] + (255,))
    draw.text((W - 48, H - 56), f"Источник: {lic_short}", font=f_tiny, fill=theme["muted"] + (255,), anchor="ra")
    draw.text((W // 2, H - 36), "JEWISH HISTORY QUEST", font=ImageFont.truetype(FONT_SERIF_REG, 10), fill=theme["border"] + (215,), anchor="mm")

    return card.convert("RGB")


def main() -> int:
    ORIG_CARDS_DIR.mkdir(parents=True, exist_ok=True)
    WEBP_CARDS_DIR.mkdir(parents=True, exist_ok=True)

    persons = {p["id"]: p for p in json.loads(BATCH_PATH.read_text(encoding="utf-8"))}
    records = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))

    # Preserve existing composite cards JQV-CRD-0005+ indexed by source portrait ID (deterministic IDs!)
    existing_cards_by_prt: dict[str, str] = {}
    max_cid = 4
    for r in records:
        if r["asset_id"].startswith("JQV-CRD-"):
            num = int(r["asset_id"].split("-")[-1])
            if num > max_cid:
                max_cid = num
            if num >= 5:
                for tag in r.get("reuse_tags", []):
                    if tag.startswith("JQV-PRT-"):
                        existing_cards_by_prt[tag] = r["asset_id"]

    skip_existing = "--rebuild-all" not in __import__("sys").argv
    base_records = [
        r for r in records
        if not (r["asset_id"].startswith("JQV-CRD-") and int(r["asset_id"].split("-")[-1]) >= 5 and not skip_existing)
    ]

    ready_portraits = [
        r for r in records
        if r["visual_category"] == "Historical portraits"
        and r["readiness_status"] == "ready"
    ]
    ready_portraits.sort(key=lambda r: int(r["asset_id"].split("-")[-1]))

    new_cards: list[dict[str, Any]] = []
    for prt in ready_portraits:
        prt_id = prt["asset_id"]
        if skip_existing and prt_id in existing_cards_by_prt:
            continue
        if prt_id in existing_cards_by_prt:
            cid = existing_cards_by_prt[prt_id]
        else:
            max_cid += 1
            cid = f"JQV-CRD-{max_cid:04d}"
        pids = prt.get("linked_person_ids", [])
        if pids and pids[0] in persons:
            p = persons[pids[0]]
            meta = {
                "display_name": p["full_name"],
                "lifespan": short_lifespan(p),
                "region": short_region(p["country_region"]),
                "era": p["era"],
                "category": p["primary_category"],
                "tagline": clean_tagline(p["main_achievement"]),
                "rarity": pick_rarity(p),
                "code": p["id"],
            }
        else:
            meta = EXTRA_HERO_META[prt["asset_id"]]

        card_img = render_card(prt, meta)

        # Save original master PNG
        buf = BytesIO()
        card_img.save(buf, format="PNG", optimize=True)
        raw_png = buf.getvalue()
        orig_rel = f"assets/originals/character_cards/{cid}_orig.png"
        (ROOT / orig_rel).write_bytes(raw_png)
        sha = hashlib.sha256(raw_png).hexdigest()

        # Save mobile-optimized WebP derivatives
        derived = []
        primary_rel = ""
        primary_size = 0
        for variant, tw, th, q in (
            ("thumb_256w", 256, 358, 80),
            ("mobile_480w", 480, 672, 84),
            ("card_600x840", 600, 840, 86),
        ):
            im_v = card_img if (tw == 600 and th == 840) else card_img.resize((tw, th), Image.Resampling.LANCZOS)
            out_rel = f"assets/derived/webp/character_cards/{cid}_{variant}.webp"
            out_abs = ROOT / out_rel
            im_v.save(out_abs, format="WEBP", quality=q, method=6)
            sz = out_abs.stat().st_size
            derived.append(
                {
                    "variant": variant,
                    "file_path": out_rel,
                    "dimensions": f"{tw}x{th}",
                    "format": "webp",
                    "file_size_bytes": sz,
                }
            )
            if variant == "card_600x840":
                primary_rel = out_rel
                primary_size = sz

        is_ai = bool(prt.get("is_ai_reconstruction"))
        new_cards.append(
            {
                "asset_id": cid,
                "title": f"Коллекционная карточка: {meta['display_name']} ({meta['rarity']})",
                "linked_quests": prt["linked_quests"],
                "linked_person_ids": pids,
                "visual_category": "Character cards",
                "source_or_model": f"Composite Pillow Renderer — {prt['asset_id']} ({prt['source_or_model']})",
                "generation_prompt": prt["generation_prompt"] if is_ai else None,
                "license": (
                    "AI-generated — project-owned (composite card with labeled AI reconstruction)"
                    if is_ai
                    else f"CC / Public domain composite — portrait: {prt['license']}; frame: MIT"
                ),
                "author": f"Jewish Quest Visual Studio; portrait: {prt['author'][:100]}",
                "source_url": prt.get("source_url"),
                "is_ai_reconstruction": is_ai,
                "verification_status": "verified_ai_reconstruction" if is_ai else "verified_archival",
                "file_path": primary_rel,
                "original_path": orig_rel,
                "derived_versions": derived,
                "dimensions": "600x840",
                "format": "webp",
                "file_size_bytes": primary_size,
                "sha256": sha,
                "reuse_tags": ["character_card", "composite", meta["rarity"].lower().replace(" ", "_"), prt["asset_id"]],
                "readiness_status": "ready",
                "notes": f"Композитная карточка собрана из {prt['asset_id']} и эпохального фона без повторной генерации. Встроен бейдж {'AI-реконструкции' if is_ai else 'архивного материала'}.",
            }
        )
        print(f"BUILT {cid} | {meta['display_name']} | {meta['rarity']} | {primary_size/1024:.1f} KB WebP")

    merged = base_records + new_cards
    REGISTRY_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nAdded {len(new_cards)} composite cards. Total registry size: {len(merged)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
