#!/usr/bin/env python3
"""
Static site generator for Jewish History Quest (SEO pages, share cards, catalog, Riddle of the Day).

Usage:
  python scripts/build_site.py --base-url https://your-domain.example [--limit N] [--no-cards]

Outputs into ./site:
  persons/<ID>.html   SEO page per person (JSON-LD, Open Graph, related persons, CTA)
  cards/<ID>.png      1200x630 share card per person (Open Graph image)
  index.html          searchable catalog
  daily/index.html    Riddle of the Day with streak + daily/pool.js
  sitemap.xml, robots.txt, style.css
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import random
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"

# Google Analytics 4 — same property as the main Next.js site (web/src/lib/gtag.ts).
GA_MEASUREMENT_ID = "G-LW09N0F4BZ"
GA_SNIPPET = (
    f'<script async src="https://www.googletagmanager.com/gtag/js?id={GA_MEASUREMENT_ID}"></script>'
    "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
    f"gtag('js',new Date());gtag('config','{GA_MEASUREMENT_ID}');</script>"
)

RARITY_STYLE = {
    "Классическая": {"bg": (38, 56, 84), "accent": (150, 180, 220), "slug": "classic"},
    "Редкая": {"bg": (24, 80, 120), "accent": (90, 200, 250), "slug": "rare"},
    "Эпическая": {"bg": (76, 40, 120), "accent": (200, 140, 255), "slug": "epic"},
    "Архивная редкость": {"bg": (96, 64, 16), "accent": (255, 205, 90), "slug": "archive"},
}

FONT_REG = ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
FONT_BOLD = ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf",
             "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]


def find_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for c in candidates:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    raise RuntimeError("No Cyrillic-capable TTF font found; install DejaVu Sans or Segoe UI.")


def esc(x) -> str:
    return html.escape(str(x), quote=True)


def years(rec: dict) -> str:
    b, d = str(rec["birth_year"]), str(rec["death_year"])
    return b if b == d else f"{b} – {d}"


# ----------------------------------------------------------------------------- data

def load_data():
    persons = json.loads((ROOT / "data" / "all_persons.json").read_text(encoding="utf-8"))
    quiz = {q["person_id"]: q for q in json.loads((ROOT / "data" / "all_quiz.json").read_text(encoding="utf-8"))}
    visuals = json.loads((ROOT / "data" / "visual_assets.json").read_text(encoding="utf-8"))
    portraits: dict[str, tuple[Path, bool]] = {}
    for a in visuals:
        if a.get("visual_category") != "Historical portraits" or len(a.get("linked_person_ids", [])) != 1:
            continue
        pid = a["linked_person_ids"][0]
        rel = None
        for dv in a.get("derived_versions", []):
            if dv.get("variant", "").startswith("thumb"):
                rel = dv["file_path"]
        rel = rel or a.get("file_path")
        if rel and (ROOT / rel).exists():
            portraits[pid] = (ROOT / rel, bool(a.get("is_ai_reconstruction")))
    return persons, quiz, portraits


# ----------------------------------------------------------------------------- share card

def wrap(draw, text, font, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=font) <= max_w:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def make_card(rec, meta, portrait: tuple[Path, bool] | None, out: Path, fonts) -> None:
    W, H = 1200, 630
    st = RARITY_STYLE.get(meta.get("card_rarity", ""), RARITY_STYLE["Классическая"])
    img = Image.new("RGB", (W, H), st["bg"])
    d = ImageDraw.Draw(img)
    d.rectangle([18, 18, W - 18, H - 18], outline=st["accent"], width=4)

    text_w = W - 120 - (330 if portrait else 0)
    if portrait:
        try:
            p = Image.open(portrait[0]).convert("RGB")
            p.thumbnail((270, 360))
            px, py = W - 60 - p.width, 120
            d.rectangle([px - 6, py - 6, px + p.width + 6, py + p.height + 6], outline=st["accent"], width=3)
            img.paste(p, (px, py))
            cap = "ИИ-реконструкция" if portrait[1] else "Архивное изображение"
            d.text((px, py + p.height + 14), cap, font=fonts["tiny"], fill=(200, 208, 225))
        except Exception:
            text_w = W - 120

    d.text((60, 50), meta["card_rarity"].upper(), font=fonts["small"], fill=st["accent"])
    y = 110
    for line in wrap(d, rec["full_name"], fonts["name"], text_w)[:3]:
        d.text((60, y), line, font=fonts["name"], fill=(255, 255, 255))
        y += 70
    y += 10
    for line in wrap(d, meta["card_tagline"], fonts["tag"], text_w)[:3]:
        d.text((60, y), line, font=fonts["tag"], fill=(225, 232, 245))
        y += 44
    d.text((60, H - 130), f"{years(rec)} · {rec['era']}", font=fonts["small"], fill=st["accent"])
    geo = meta.get("geo_region_norm") or meta.get("geo_macro_region") or rec.get("country_region") or ""
    d.text((60, H - 95), geo, font=fonts["small"], fill=(200, 208, 225))
    d.text((60, H - 55), "Jewish History Quest · сыграйте в загадку об этой личности", font=fonts["tiny"], fill=(170, 180, 200))
    # 128-colour palette keeps 1200 cards ~4x smaller with no visible loss for share previews
    img = img.convert("P", palette=Image.ADAPTIVE, colors=128)
    img.save(out, "PNG", optimize=True)


# ----------------------------------------------------------------------------- pages

CSS = """
:root{--bg:#0f1624;--card:#18223a;--text:#e8edf7;--mute:#a7b3cc;--acc:#6cc4ff;--gold:#ffcd5a}
*{box-sizing:border-box}body{margin:0;font:17px/1.6 system-ui,Segoe UI,Arial,sans-serif;background:var(--bg);color:var(--text)}
a{color:var(--acc)}main{max-width:820px;margin:0 auto;padding:24px 16px 64px}
header.site{padding:14px 16px;border-bottom:1px solid #263250}header.site a{color:var(--text);text-decoration:none;font-weight:700}
h1{font-size:2rem;line-height:1.2;margin:.2em 0}.meta{color:var(--mute)}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;border:1px solid var(--gold);color:var(--gold);font-size:.85rem}
.card{background:var(--card);border-radius:14px;padding:18px 20px;margin:18px 0}
.cta{display:inline-block;background:var(--acc);color:#06121f;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none}
.portrait{float:right;max-width:200px;margin:0 0 12px 16px;border-radius:10px}
ul.rel{padding-left:20px}.src{font-size:.9rem;color:var(--mute)}
input,select,button{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid #33425f;background:#101a2e;color:var(--text)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin-top:16px}
.grid a{display:block;background:var(--card);border-radius:12px;padding:12px;text-decoration:none;color:var(--text)}
.grid small{color:var(--mute);display:block}
.opt{display:block;width:100%;text-align:left;margin:8px 0;padding:12px 14px;cursor:pointer}
.opt.ok{border-color:#4cd08a;background:#12372a}.opt.bad{border-color:#ff6b6b;background:#3a1a1f}
"""


def page_person(rec, meta, riddle, related, portrait_rel, base_url):
    pid = rec["id"]
    title = f"{rec['full_name']} ({years(rec)}) — {meta['card_tagline']} | Jewish History Quest"
    desc = rec["main_achievement"][:155].rstrip() + ("…" if len(rec["main_achievement"]) > 155 else "")
    url = f"{base_url}/persons/{pid}.html"
    ld = {
        "@context": "https://schema.org", "@type": "Person", "name": rec["full_name"],
        "alternateName": rec.get("alternative_names", []), "jobTitle": rec["profession"],
        "description": rec["main_achievement"], "birthPlace": rec["birth_place"], "url": url,
        "image": f"{base_url}/cards/{pid}.png",
    }
    sources = [rec["origin_source"], rec["achievement_source"]] + list(rec.get("additional_sources", []))
    rel_html = "".join(
        f'<li><a href="{esc(r["id"])}.html">{esc(r["full_name"])}</a> <span class="meta">— {esc(r["era"])}</span></li>'
        for r in related)
    img = (f'<figure class="portrait"><img style="width:100%;border-radius:10px" src="{esc(portrait_rel[0])}" '
           f'alt="{esc(rec["full_name"])}"><figcaption class="meta" style="font-size:.8rem">{esc(portrait_rel[1])}'
           f'</figcaption></figure>') if portrait_rel else ""
    play = f"../daily/index.html?utm_source=person_page&utm_medium=cta&utm_campaign={pid}"
    return f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{esc(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="{esc(rec['full_name'])} — {esc(meta['card_tagline'])}">
<meta property="og:description" content="{esc(desc)}"><meta property="og:image" content="{esc(base_url)}/cards/{pid}.png">
<meta property="og:url" content="{esc(url)}"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../style.css">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>{GA_SNIPPET}</head><body>
<header class="site"><a href="../index.html">Jewish History Quest</a></header><main>
<span class="badge">{esc(meta['card_rarity'])}</span>
<h1>{esc(rec['full_name'])}</h1>
<p class="meta">{esc(years(rec))} · {esc(rec['profession'])} · {esc(rec['birth_place'])}, {esc(rec['country_region'])}</p>
{img}<p><strong>{esc(rec['main_achievement'])}</strong></p>
<p>{esc(rec['detailed_biography'])}</p>
<div class="card"><strong>Малоизвестный факт.</strong> {esc(rec['little_known_fact'])}</div>
<div class="card"><strong>Проверьте себя.</strong> {esc(riddle['question'])}<br><br>
<a class="cta" href="{esc(play)}">Сыграть в Загадку дня</a></div>
<h2>Подтверждение происхождения</h2><p>{esc(rec['jewish_origin_confirmation'])}
<span class="meta">({esc(rec['confirmation_type'])}; уровень достоверности: {esc(rec['confidence_level'])})</span></p>
<h2>Источники</h2><ul class="src">{''.join(f'<li>{esc(s)}</li>' for s in sources)}</ul>
<h2>Читайте также</h2><ul class="rel">{rel_html}</ul>
</main></body></html>"""


def page_index(persons, quiz):
    items = [{"id": r["id"], "n": r["full_name"], "e": r["era"], "c": r["primary_category"],
              "g": (
                  quiz[r["id"]]["game_metadata"].get("geo_region_norm")
                  or quiz[r["id"]]["game_metadata"].get("geo_macro_region")
                  or r.get("country_region")
                  or ""
              ),
              "r": quiz[r["id"]]["game_metadata"]["card_rarity"],
              "t": quiz[r["id"]]["game_metadata"]["card_tagline"]} for r in persons]
    opts = lambda key: "".join(f'<option>{esc(v)}</option>' for v in sorted({i[key] for i in items}))
    return f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Каталог личностей | Jewish History Quest</title>
<meta name="description" content="Каталог верифицированных исторических личностей еврейского происхождения: поиск по эпохе, региону и категории.">
<link rel="stylesheet" href="style.css">{GA_SNIPPET}</head><body><header class="site"><a href="index.html">Jewish History Quest</a> · <a href="daily/index.html">Загадка дня</a></header>
<main><h1>Каталог личностей</h1><p class="meta" id="count"></p>
<input id="q" placeholder="Поиск по имени или достижению"> <select id="e"><option value="">Все эпохи</option>{opts('e')}</select>
<select id="g"><option value="">Все регионы</option>{opts('g')}</select><select id="c"><option value="">Все категории</option>{opts('c')}</select>
<div class="grid" id="list"></div></main>
<script>const D={json.dumps(items, ensure_ascii=False)};
const $=id=>document.getElementById(id);
function render(){{const q=$('q').value.toLowerCase(),e=$('e').value,g=$('g').value,c=$('c').value;
const r=D.filter(x=>(!q||(x.n+' '+x.t).toLowerCase().includes(q))&&(!e||x.e===e)&&(!g||x.g===g)&&(!c||x.c===c));
$('count').textContent='Найдено: '+r.length+' из '+D.length;
$('list').innerHTML=r.slice(0,120).map(x=>`<a href="persons/${{x.id}}.html"><strong>${{x.n}}</strong><small>${{x.t}}</small><small>${{x.e}} · ${{x.r}}</small></a>`).join('');}}
['q','e','g','c'].forEach(i=>$(i).addEventListener('input',render));render();</script></body></html>"""


# ----------------------------------------------------------------------------- daily riddle

def build_daily_pool(persons, quiz, limit=365):
    pmap = {p["id"]: p for p in persons}
    rng = random.Random(20261210)
    out = {2: [], 3: []}
    cands = []
    for pid, q in quiz.items():
        for r in q["riddles"]:
            if "обычная викторина" in r["game_modes"] and r["difficulty"] in (2, 3) and len(r["question"].split()) <= 32:
                cands.append((pid, r))
    rng.shuffle(cands)
    used = {2: set(), 3: set()}
    for pid, r in cands:
        d = r["difficulty"]
        if pid in used[d] or len(out[d]) >= limit:
            continue
        used[d].add(pid)
        out[d].append({"p": pid, "name": pmap[pid]["full_name"], "q": r["question"], "o": r["options"],
                       "a": r["correct_option_index"], "f": pmap[pid]["little_known_fact"]})
    return out


DAILY_HTML = """<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Загадка дня | Jewish History Quest</title>
<meta name="description" content="Одна историческая загадка в день. Сохраняйте серию и делитесь результатом.">
<link rel="stylesheet" href="../style.css">__GA_SNIPPET__</head><body>
<header class="site"><a href="../index.html">Jewish History Quest</a></header><main>
<h1>Загадка дня <span class="meta" id="num"></span></h1><p class="meta" id="streak"></p>
<div class="card" id="box"></div><div id="after"></div></main>
<script src="pool.js"></script><script>
const KEY='jhq_daily',$=id=>document.getElementById(id);
const t=new Date(),dayNum=Math.floor(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/864e5);
const wd=(t.getDay()+6)%7, diff=wd<3?2:3, list=window.JHQ_POOL[diff], item=list[dayNum%list.length];
const todayKey=t.getFullYear()+'-'+(t.getMonth()+1)+'-'+t.getDate();
const num=dayNum-20800; $('num').textContent='№'+num;
let st=JSON.parse(localStorage.getItem(KEY)||'{"streak":0,"best":0,"last":null,"result":null}');
function track(n,p){try{window.gtag&&window.gtag('event',n,p||{})}catch(e){}}
function yest(){const y=new Date(t);y.setDate(y.getDate()-1);return y.getFullYear()+'-'+(y.getMonth()+1)+'-'+y.getDate()}
function showStreak(){$('streak').textContent='Серия: '+st.streak+' · рекорд: '+st.best}
function finish(ok){const box=$('box');
 $('after').innerHTML='<div class="card"><strong>'+(ok?'Верно!':'Не угадали.')+' Это '+item.name+'.</strong><p>'+item.f+'</p>'+
 '<p><a href="../persons/'+item.p+'.html">Читать о личности</a></p><button id="sh">Поделиться результатом</button> <span id="msg" class="meta"></span>'+
 '<p class="meta">Новая загадка — завтра.</p></div>';
 $('sh').onclick=async()=>{const text='Jewish History Quest · Загадка дня '+'№'+num+' '+(ok?'✅':'❌')+'\\nСерия: '+st.streak+' 🔥\\n'+location.origin+location.pathname+'?utm_source=share&utm_medium=daily&utm_campaign=streak';
  track('result_shared',{game_mode:'daily',share_channel:navigator.share?'native':'clipboard'});
  try{navigator.share?await navigator.share({text}):await navigator.clipboard.writeText(text);$('msg').textContent='Готово';}catch(e){}}}
function render(){showStreak();const box=$('box');
 box.innerHTML='<p>'+item.q+'</p>'+item.o.map((o,i)=>'<button class="opt" data-i="'+i+'">'+o+'</button>').join('');
 if(st.last===todayKey){[...box.querySelectorAll('.opt')].forEach((b,i)=>{b.disabled=true;if(i===item.a)b.classList.add('ok')});finish(st.result);return}
 track('game_started',{game_mode:'daily',pack_id:'daily_'+num,stated_difficulty:diff});
 const t0=Date.now();
 box.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{const i=+b.dataset.i,ok=i===item.a;
  st.streak=(st.last===yest())?st.streak+1:1;st.best=Math.max(st.best,st.streak);st.last=todayKey;st.result=ok;
  localStorage.setItem(KEY,JSON.stringify(st));
  box.querySelectorAll('.opt').forEach((x,k)=>{x.disabled=true;if(k===item.a)x.classList.add('ok');else if(x===b)x.classList.add('bad')});
  track('question_answered',{game_mode:'daily',person_id:item.p,is_correct:ok,stated_difficulty:diff,response_time_ms:Date.now()-t0});
  track('game_completed',{game_mode:'daily',score:ok?1:0,streak:st.streak});showStreak();finish(ok)})}
if(st.last&&st.last!==todayKey&&st.last!==yest())st.streak=0;
render();</script></body></html>"""


# ----------------------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="https://example.org")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--no-cards", action="store_true")
    ap.add_argument("--cards-only", action="store_true",
                    help="Only render share cards (no HTML pages), e.g. for the Next.js app")
    ap.add_argument("--cards-dir", default="", help="Output dir for cards (default: site/cards)")
    args = ap.parse_args()
    base = args.base_url.rstrip("/")

    persons, quiz, portraits = load_data()
    all_persons = persons
    if args.limit:
        persons = persons[:args.limit]

    if args.cards_only:
        out_dir = Path(args.cards_dir) if args.cards_dir else SITE / "cards"
        out_dir.mkdir(parents=True, exist_ok=True)
        fonts = {"name": find_font(FONT_BOLD, 62), "tag": find_font(FONT_REG, 34),
                 "small": find_font(FONT_BOLD, 28), "tiny": find_font(FONT_REG, 24)}
        for r in persons:
            make_card(r, quiz[r["id"]]["game_metadata"], portraits.get(r["id"]), out_dir / f"{r['id']}.png", fonts)
        print(f"cards written: {len(persons)} -> {out_dir}")
        return 0
    for sub in ("persons", "cards", "daily", "img"):
        (SITE / sub).mkdir(parents=True, exist_ok=True)
    (SITE / "style.css").write_text(CSS, encoding="utf-8")

    fonts = {"name": find_font(FONT_BOLD, 62), "tag": find_font(FONT_REG, 34),
             "small": find_font(FONT_BOLD, 28), "tiny": find_font(FONT_REG, 24)}

    by_group: dict[tuple, list] = {}
    for r in persons:
        by_group.setdefault((r["primary_category"], r["era"]), []).append(r)
    by_cat: dict[str, list] = {}
    for r in persons:
        by_cat.setdefault(r["primary_category"], []).append(r)

    for r in persons:
        pid = r["id"]
        meta = quiz[pid]["game_metadata"]
        riddle = quiz[pid]["riddles"][0]
        pr = portraits.get(pid)
        portrait_rel = None
        if pr:
            dst = SITE / "img" / f"{pid}{pr[0].suffix}"
            shutil.copyfile(pr[0], dst)
            portrait_rel = (f"../img/{dst.name}", "Реконструкция, созданная ИИ" if pr[1] else "Архивное изображение")
        rel = [x for x in by_group[(r["primary_category"], r["era"])] if x["id"] != pid]
        rel = (rel + [x for x in by_cat[r["primary_category"]] if x["id"] != pid and x not in rel])[:4]
        (SITE / "persons" / f"{pid}.html").write_text(
            page_person(r, meta, riddle, rel, portrait_rel, base), encoding="utf-8")
        if not args.no_cards:
            make_card(r, meta, pr, SITE / "cards" / f"{pid}.png", fonts)

    (SITE / "index.html").write_text(page_index(persons, quiz), encoding="utf-8")

    pool = build_daily_pool(all_persons, quiz)
    (SITE / "daily" / "pool.js").write_text(
        "window.JHQ_POOL=" + json.dumps(pool, ensure_ascii=False) + ";", encoding="utf-8")
    (SITE / "daily" / "index.html").write_text(DAILY_HTML.replace("__GA_SNIPPET__", GA_SNIPPET), encoding="utf-8")

    urls = [f"{base}/index.html", f"{base}/daily/index.html"] + [f"{base}/persons/{r['id']}.html" for r in persons]
    (SITE / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>", encoding="utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n", encoding="utf-8")

    print(f"persons pages: {len(persons)}, cards: {0 if args.no_cards else len(persons)}, "
          f"portraits used: {sum(1 for r in persons if r['id'] in portraits)}, "
          f"daily pool: d2={len(pool[2])} d3={len(pool[3])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
