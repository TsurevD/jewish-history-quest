#!/usr/bin/env python3
"""Strict logical curation & spoiler-removal pass across:
1. web/src/data/photo-quiz-moments-500.json (remove off-topic/document/text-spoiler/duplicate images,
   clean all Russian labels, strip trailing numbers/codes/unclosed parens, rebuild logical mutually-exclusive
   4-option sets with zero prompt leaks and neutral imageAlt).
2. web/src/data/photo-quiz-200.json (neutralize imageAlt so zero hints leak).
3. web/var/jhq.db + data/all_quiz.json + D1 SQL (fix the 4 self-spoiling riddles + 1 answer mismatch).
"""
import json
import random
import re
import sqlite3
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"

# Hard-reject off-topic, document, text-heavy, plaque, sign, map, stamp, or non-Jewish images
REJECT_IMG_OR_TEXT = re.compile(
    r"(саентолог|scientolog|экслибрис|bookplate|углеродн|carbon.dating|обрезка стр|page-\d+|"
    r"схема городск|city.plan|планирован|uss harry|cvn\s*75|вмс сша|petra|петре, иордания|"
    r"бедуин|bedouin|францисканц|franciscan|мечеть омара|mosque of omar|dome of the rock|"
    r"документ|document|письмо|letter|сертификат|certificate|билет|ticket|открытка|postcard|"
    r"табличка|plaque|вывеска|sign|надгроби|tombstone|grave|headstone|epitaph|плакат|poster|"
    r"афиша|flyer|логотип|logo|флаг|flag|карта|map|диаграмма|diagram|схема|chart|stamp|марка|"
    r"коллаж|collage|обложка|cover|newspaper|газета|титульн|title.?page|музея? билет|"
    r"испытания и ошибки|trials and errors|ггбейн|ggbain|matpc)",
    re.I,
)

# Specific machine-translation / translit cleanups
MANUAL_REPLACEMENTS = [
    (re.compile(r"Evreikskie\s*\(sic\)\s*svadebnye\s*obriady\.\s*Zhenikh\s*\(khatan\)\s*Mulla\s*Borukh.*", re.I),
     "Бухарский еврейский жених в традиционном свадебном наряде"),
    (re.compile(r"Еврейкские\s*\(так в оригинале\)\s*свадебные обряды\.\s*Невиеста.*", re.I),
     "Бухарская еврейская невеста в свадебном наряде"),
    (re.compile(r"Tel\s*aviv\s*beit\s*yafa\s*yarkoni.*", re.I),
     "Дом Яфы Яркони в старом Тель-Авиве"),
    (re.compile(r"Tel\s*aviv\s*-\s*herzliya\s*gymnasium.*", re.I),
     "Гимназия «Герцлия» — первая ивритская гимназия"),
    (re.compile(r"Konskie[\s\-]*synagog[ae].*", re.I),
     "Деревянная синагога в Коньске (Польша)"),
    (re.compile(r"QpaleoLev\s*-\s*Кумранская пещера.*", re.I),
     "Кумранская пещера и палеоеврейский свиток Левит"),
    (re.compile(r"Бета Исраэль Геэз написал книгу Холли.*", re.I),
     "Священная рукопись общины Бета Исраэль на языке геэз"),
    (re.compile(r"Бета-израильская древняя книга Холли.*", re.I),
     "Древняя священная книга эфиопских евреев (Орит)"),
    (re.compile(r"Бета-израильский молитвенник.*", re.I),
     "Традиционный молитвенник общины Бета Исраэль"),
    (re.compile(r"Адрес древнего суда в Алме.*", re.I),
     "Древняя арамейская надпись синагоги в Альме"),
    (re.compile(r"Еще один адрес древнего суда в Маламе.*", re.I),
     "Каменная надпись древней синагоги в Галилее"),
    (re.compile(r"Тора Сролл", re.I), "Свиток Торы в резном футляре"),
    (re.compile(r"ПарашаЗахор", re.I), "Чтение свитка Торы в субботу Захор"),
    (re.compile(r"ТЕОДОР ГЕРЦЛЬ С НЕМЕЦКИМ КАЙЗЕРОМ ВИЛЬГЕЛЬМОМ II В МИКВЕ ИСРАЭЛЬ.*", re.I),
     "Встреча Теодора Герцля с кайзером Вильгельмом II в Микве-Исраэль"),
    (re.compile(r"Голда Меир Москва\s*\d*", re.I),
     "Голда Меир у Московской хоральной синагоги (1948)"),
    (re.compile(r"Вейцман и Фейсал\s*\d*", re.I),
     "Встреча Хаима Вейцмана и эмира Фейсала (1918)"),
    (re.compile(r"Вейцман\s*\d+", re.I),
     "Хаим Вейцман на исторической церемонии"),
    (re.compile(r"Иерусалим Яффатор.*", re.I),
     "Яффские ворота Старого Иерусалима"),
    (re.compile(r"Сефер Тора\s*\(Торарол\)\s*-\s*Синагога Буртанж", re.I),
     "Свиток Торы в синагоге Буртанж (Нидерланды)"),
    (re.compile(r"Недействительный свиток Торы-Жертвоприношение Исаака", re.I),
     "Старинный свиток Торы с главой о жертвоприношении Ицхака"),
    (re.compile(r"Перед свадебного платья Эстер Манасса", re.I),
     "Традиционное свадебное платье Эстер Менаше"),
    (re.compile(r"Часна", re.I), "Традиционная еврейская свадьба (хасене)"),
]

# Pack-specific redundant city/theme prefixes to strip so prompt doesn't overlap with answer
PACK_STRIP = {
    "moments-tel-aviv-birth": [
        re.compile(r",?\s*Тель-Авив[\s\-–—]*Яффо", re.I),
        re.compile(r",?\s*Тель-Авив[аеу]?", re.I),
        re.compile(r",?\s*Яффо", re.I),
    ],
    "moments-old-jerusalem": [
        re.compile(r"^Иерусалим[,.\s\-–—]+", re.I),
        re.compile(r",?\s*Старый город Иерусалима", re.I),
    ],
}

TOO_GENERIC = {
    "тель-авив", "иерусалим", "старый город иерусалима", "израиль", "синагога",
    "евреи", "штетл", "кибуц", "яффо", "хайфа", "свиток торы", "политика израиля",
    "достопримечательности иерусалима", "иерусалим в", "яффские ворота снаружи",
}


def clean_label(raw: str, pack_id: str) -> str | None:
    s = raw.strip()
    if REJECT_IMG_OR_TEXT.search(s):
        return None

    for pat, repl in MANUAL_REPLACEMENTS:
        if pat.search(s):
            s = pat.sub(repl, s)

    # Strip LCCN / archive codes / file extensions / trailing numbers / broken parens
    s = re.sub(r"\bLCCN\d+\b", "", s, flags=re.I)
    s = re.sub(r"\b(?:Image|File|Photo|IMG|DSC)[\s\-_:]*\d*", "", s, flags=re.I)
    s = re.sub(r"\.\.(?:II|I|III)\b", "", s)
    s = re.sub(r"\s*\([^)]*$", "", s)           # remove unclosed "(" tail
    s = re.sub(r"^[^(]*\)\s*", "", s)           # remove orphan ")" prefix
    s = re.sub(r"\s*[-–—]\s*\d{1,3}\s*$", "", s)
    s = re.sub(r"\s+\d{1,2}\s*$", "", s)
    s = re.sub(r",\s*\d{1,2}\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря).*", "", s, flags=re.I)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,.-–—;:")

    # Strip redundant pack city name if it leaves a meaningful label (>= 12 chars)
    for pat in PACK_STRIP.get(pack_id, []):
        cand = pat.sub("", s).strip(" ,.-–—;:")
        if len(cand) >= 12:
            s = cand

    # Fix ALL CAPS strings
    if len(s) > 10 and s.isupper():
        s = s[0] + s[1:].lower()

    # Capitalize first letter
    if s:
        s = s[0].upper() + s[1:]

    # Reject if still contains 3+ consecutive Latin letters (untranslated), stuck digits, or too short/long/generic
    if re.search(r"[A-Za-z]{3,}", s):
        return None
    if re.search(r"[а-яА-ЯёЁ]\d{4}|\d{4}[а-яА-ЯёЁ]", s):
        return None
    if len(s) < 8 or len(s) > 74:
        return None
    if s.lower() in TOO_GENERIC:
        return None
    if s.endswith("…") or s.endswith("..."):
        return None
    # Reject dangling prepositions
    if re.search(r"\s(в|на|с|из|к|у|о|по|для|при|от|до)$", s.lower()):
        return None

    return s


def norm_key(s: str) -> str:
    words = re.findall(r"[а-яё]{4,}", s.lower())
    return " ".join(words[:4])


def curate_moments():
    p = WEB / "src" / "data" / "photo-quiz-moments-500.json"
    packs = json.loads(p.read_text(encoding="utf-8"))
    rng = random.Random(20261214)

    total_before = sum(len(pk["questions"]) for pk in packs)
    cleaned_packs = []

    for pk in packs:
        pack_id = pk["id"]
        kept = []
        seen_keys = []
        seen_exact = set()

        for q in pk["questions"]:
            img = q.get("imageSrc", "")
            if REJECT_IMG_OR_TEXT.search(img):
                continue
            raw_ans = q["options"][q["correctIndex"]]
            ans = clean_label(raw_ans, pack_id)
            if not ans:
                continue

            low = ans.lower()
            if low in seen_exact:
                continue

            # Deduplicate near-identical subjects in the same pack
            too_close = False
            for prev in seen_keys:
                if SequenceMatcher(None, low, prev).ratio() >= 0.72:
                    too_close = True
                    break
            if too_close:
                continue

            seen_exact.add(low)
            seen_keys.append(low)
            kept.append((q, ans))

        if len(kept) < 6:
            continue

        # Rebuild 4 mutually-exclusive, logical options for each question from kept pool
        all_answers = [ans for _, ans in kept]
        new_questions = []
        for idx, (q, ans) in enumerate(kept, start=1):
            # Pick 3 distractors that are clearly distinct (ratio < 0.65) and similar in length
            candidates = [
                a for a in all_answers
                if a != ans and SequenceMatcher(None, a.lower(), ans.lower()).ratio() < 0.65
            ]
            # Sort by closeness in length to avoid length-giveaway, then sample from top 10
            candidates.sort(key=lambda a: abs(len(a) - len(ans)))
            pool = candidates[:min(12, len(candidates))]
            if len(pool) < 3:
                pool = [a for a in all_answers if a != ans]
            distractors = rng.sample(pool, 3)

            opts = distractors + [ans]
            rng.shuffle(opts)
            ci = opts.index(ans)

            # Build clean explanation without leaked codes
            loc = q.get("photoLocation", "").strip()
            yr = q.get("photoYear", "").strip()
            meta_str = f" ({loc}, {yr})" if (loc and yr and yr != "архив") else (f" ({loc})" if loc else "")
            expl = f"{ans}{meta_str}. Подлинная историческая фотография из архива Wikimedia Commons."

            new_q = dict(q)
            new_q["id"] = f"{q['id'].rsplit('-', 1)[0]}-{idx:02d}"
            new_q["imageAlt"] = "Историческая фотография"
            new_q["options"] = opts
            new_q["correctIndex"] = ci
            new_q["explanation"] = expl
            new_questions.append(new_q)

        new_pk = dict(pk)
        new_pk["questions"] = new_questions
        # Ensure coverSrc is from a surviving clean photo
        new_pk["coverSrc"] = new_questions[0]["imageSrc"]
        # Update subtitle count if it mentions number of photos
        new_pk["subtitle"] = re.sub(r"\d+\s+фотографий|\d+\s+фото", f"{len(new_questions)} фото", new_pk.get("subtitle", ""))
        cleaned_packs.append(new_pk)

    p.write_text(json.dumps(cleaned_packs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total_after = sum(len(pk["questions"]) for pk in cleaned_packs)
    print(f"Moments curated: {total_before} -> {total_after} clean logical questions across {len(cleaned_packs)} packs")
    for pk in cleaned_packs:
        print(f"  - {pk['id']}: {len(pk['questions'])} questions")
    return total_after


def neutralize_curated_200():
    p = WEB / "src" / "data" / "photo-quiz-200.json"
    packs = json.loads(p.read_text(encoding="utf-8"))
    cnt = 0
    for pk in packs:
        for q in pk["questions"]:
            q["imageAlt"] = "Историческая фотография"
            cnt += 1
    p.write_text(json.dumps(packs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Curated 200: neutralized imageAlt on {cnt} questions")
    return cnt


def fix_db_riddles():
    fixes = {
        "JCWC-0002-Q1": (
            "question",
            "В 40 году н. э. этот эллинистический еврейский мыслитель стоял перед римским императором Калигулой, защищая права своей общины, а в своих трактатах соединил Тору с философией Платона. Кто это?",
        ),
        "JCWC-0003-Q1": (
            "question",
            "Племянник знаменитого эллинистического философа Филона, он оставил обычаи предков, дослужился до префекта Египта и в 70 году участвовал в осаде Иерусалима. Назовите его.",
        ),
        "JCWC-0003-Q3": (
            "question",
            "Он родился в Египте, был прокуратором Иудеи в 46–48 гг. н. э., а в 70 году служил начальником штаба у Тита при осаде Иерусалима. Кто это?",
        ),
        "JCWC-0018-Q1": (
            "question",
            "Мы знаем о деловой хватке этой жительницы средневекового рейнского города благодаря скорбной поэме её мужа-раввина Элиэзера: она содержала семью и учеников его иешивы. Как её звали?",
        ),
    }

    con = sqlite3.connect(WEB / "var" / "jhq.db")
    cur = con.cursor()
    sql_lines = ["-- Fix 4 self-spoiling riddles + 1 answer alignment in main DB\nPRAGMA foreign_keys = OFF;"]

    for rid, (col, new_val) in fixes.items():
        cur.execute(f"UPDATE riddles SET {col} = ? WHERE riddle_id = ?", (new_val, rid))
        esc = new_val.replace("'", "''")
        sql_lines.append(f"UPDATE \"riddles\" SET \"{col}\" = '{esc}' WHERE \"riddle_id\" = '{rid}';")

    # Fix JCWC-1201-Q2 correct_answer alignment with options[1]
    cur.execute(
        "UPDATE riddles SET correct_answer = ? WHERE riddle_id = 'JCWC-1201-Q2'",
        ("Петровичи (Шумячский район)",),
    )
    sql_lines.append(
        "UPDATE \"riddles\" SET \"correct_answer\" = 'Петровичи (Шумячский район)' WHERE \"riddle_id\" = 'JCWC-1201-Q2';"
    )
    con.commit()
    con.close()

    # Also sync data/all_quiz.json if present
    quiz_json = ROOT / "data" / "all_quiz.json"
    if quiz_json.exists():
        data = json.loads(quiz_json.read_text(encoding="utf-8"))
        items = data if isinstance(data, list) else data.get("questions", [])
        changed = 0
        for item in items:
            rid = item.get("riddle_id") or item.get("id")
            if rid in fixes:
                item["question"] = fixes[rid][1]
                changed += 1
            if rid == "JCWC-1201-Q2":
                item["correct_answer"] = "Петровичи (Шумячский район)"
                changed += 1
        quiz_json.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Synced {changed} fixes to data/all_quiz.json")

    sql_path = WEB / "var" / "d1-export" / "fix-riddle-spoilers.sql"
    sql_path.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    print(f"Updated local SQLite and wrote {sql_path}")


if __name__ == "__main__":
    m_cnt = curate_moments()
    c_cnt = neutralize_curated_200()
    fix_db_riddles()
    print(f"\nTOTAL CLEAN PHOTO QUIZ QUESTIONS: {m_cnt + c_cnt} ({c_cnt} curated + {m_cnt} moments)")
