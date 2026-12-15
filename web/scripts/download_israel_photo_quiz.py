#!/usr/bin/env python3
"""Download 20 curated, verified Wikimedia Commons photographs for the Israel, Zionism,
Judea & Samaria, Samaritans, Druze & Peoples of Israel Photo Quiz.
Outputs optimized WebP images to web/public/media/photo-quiz/israel/ and
web/src/data/photo-quiz-israel.json (with shuffled A/B/C/D answers and neutral imageAlt).
"""
import io
import json
import random
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
OUT_DIR = WEB / "public" / "media" / "photo-quiz" / "israel"
OUT_JSON = WEB / "src" / "data" / "photo-quiz-israel.json"
OUT_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "JewishHistoryQuestBot/1.0 (https://jewishquiz.gtags.link; educational archive)"}

# Each item: (slug, wiki_en_title, commons_query, prompt, correct_answer, distractors, year, location, difficulty, explanation)
ITEMS = [
    (
        "01-herzl-basel",
        "Theodor Herzl",
        "Theodor Herzl balcony Basel 1901",
        "Какой исторический момент зарождения сионизма запечатлён на этой знаменитой фотографии?",
        "Теодор Герцль на балконе отеля «Три короля» в Базеле",
        ["Хаим Вейцман в Лондоне", "Давид Бен-Гурион в Яффо", "Зеэв Жаботинский в Одессе"],
        "1901",
        "Базель, Швейцария",
        "Лёгкий",
        "Культовый снимок Эфраима Моше Лилиена (1901): Теодор Герцль смотрит на Рейн с балкона отеля «Les Trois Rois» во время Пятого сионистского конгресса.",
    ),
    (
        "02-declaration-1948",
        "Israeli Declaration of Independence",
        "Declaration of State of Israel 1948 Ben Gurion",
        "Какое эпохальное событие 14 мая 1948 года запечатлено на этом архивном снимке?",
        "Провозглашение независимости Государства Израиль в Тель-Авиве",
        ["Открытие Первого Кнессета в Иерусалиме", "Подписание Декларации Бальфура", "Открытие Еврейского университета"],
        "1948",
        "Тель-Авив, бульвар Ротшильда",
        "Лёгкий",
        "14 мая 1948 года (5 ияра 5708) Давид Бен-Гурион под портретом Теодора Герцля зачитал Декларацию независимости Израиля.",
    ),
    (
        "03-tel-aviv-lottery",
        "Ahuzat Bayit",
        "Founding of Tel Aviv 1909 seashell lottery",
        "Какой знаменитый момент основания первого еврейского города XX века запечатлён на песчаных дюнах в 1909 году?",
        "Лотерея на морских ракушках при основании Тель-Авива (Ахузат-Байт)",
        ["Основание первого кибуца Дгания", "Открытие порта Хайфы", "Закладка Петах-Тиквы"],
        "1909",
        "Тель-Авив",
        "Лёгкий",
        "11 апреля 1909 года 66 семей разыграли на ракушках участки будущего Тель-Авива на дюнах к северу от Яффо.",
    ),
    (
        "04-hebrew-university-1925",
        "Hebrew University of Jerusalem",
        "Opening ceremony Hebrew University Mount Scopus 1925",
        "Открытие какого главного научного центра Земли Израиля на горе Скопус запечатлено на этой фотографии 1925 года?",
        "Еврейского университета в Иерусалиме",
        ["Техниона в Хайфе", "Института Вейцмана в Реховоте", "Театра «Габима» в Тель-Авиве"],
        "1925",
        "Иерусалим, гора Скопус",
        "Средний",
        "1 апреля 1925 года на горе Скопус в присутствии лорда Бальфура, Хаима Вейцмана и поэта Бялика был открыт Еврейский университет.",
    ),
    (
        "05-degania",
        "Degania Alef",
        "Degania Alef historic kibbutz",
        "Какое знаменитое поселение у озера Кинерет (1910), ставшее «матерью всех кибуцев», изображено на этом снимке?",
        "Кибуц Дгания-Алеф",
        ["Мошава Петах-Тиква", "Кибуц Сде-Бокер", "Кибуц Кфар-Эцион"],
        "архив",
        "Долина Кинерет",
        "Средний",
        "Основанная в 1910 году Дгания-Алеф стала первым кибуцем в истории — моделью коллективного труда и взаимопомощи.",
    ),
    (
        "06-hebron-machpela",
        "Cave of the Patriarchs",
        "Cave of the Patriarchs Hebron Machpela",
        "Какая древняя святыня Иудеи, построенная царём Иродом 2 000 лет назад над гробницей праотцев, изображена на фотографии?",
        "Пещера Патриархов (Махпела) в Хевроне",
        ["Цитадель Давида в Иерусалиме", "Крепость Масада", "Синагога в Капернауме"],
        "архив",
        "Хеврон, Иудея",
        "Лёгкий",
        "В Пещере Махпела, купленной праотцом Авраамом в Хевроне, покоятся Авраам и Сара, Ицхак и Ривка, Яаков и Лея.",
    ),
    (
        "07-tel-shiloh",
        "Shiloh (biblical city)",
        "Tel Shiloh archaeology Samaria",
        "Какой древний археологический центр в Самарии, где 369 лет стояла Скиния Завета до Иерусалима, показан на этой фотографии?",
        "Древний Шило (Тель-Шило)",
        ["Древний Мегиддо", "Кейсария Приморская", "Бейт-Шеан"],
        "совр.",
        "Самария",
        "Средний",
        "Тель-Шило в Самарии — духовная столица всех 12 колен Израиля в эпоху Судей; здесь молилась Хана и служил пророк Шмуэль.",
    ),
    (
        "08-gush-etzion-oak",
        "Gush Etzion",
        "Lone Oak Alon Shvut Gush Etzion",
        "Какой знаменитый символ еврейских поселений к югу от Иерусалима, к которому дети защитников 1948 года вернулись в 1967-м, изображён на фото?",
        "Одинокий дуб (Алон ха-Бодед) в Гуш-Эционе",
        ["Дубрава Мамре в Хевроне", "Кедры горы Хермон", "Оливковая роща Гефсимании"],
        "совр.",
        "Гуш-Эцион, Иудея",
        "Средний",
        "Вековой дуб Гуш-Эциона стал символом памяти о защитниках 1948 года и возрождения Иудейских гор в 1967 году.",
    ),
    (
        "09-rachels-tomb",
        "Rachel's Tomb",
        "Rachel's Tomb Bethlehem historic",
        "Какая почитаемая святыня у дороги на Бейт-Лехем на южной границе Иерусалима запечатлена на этой фотографии?",
        "Гробница праматери Рахели (Кевер Рахель)",
        ["Гробница царя Давида", "Гробница пророка Шмуэля", "Пещера пророка Элиягу"],
        "архив",
        "Иудея (дорога на Бейт-Лехем)",
        "Лёгкий",
        "Кевер Рахель — одно из главных мест молитвы в Иудее, связанное с пророчеством Иеремии о возвращении детей Израиля на родину.",
    ),
    (
        "10-ariel-samaria",
        "Ariel (city)",
        "Ariel Samaria Israel view",
        "Какой крупный город и университетский центр в сердце Самарии, носящий поэтическое библейское имя Иерусалима, изображён на фото?",
        "Ариэль",
        ["Модиин", "Маале-Адумим", "Бейт-Шемеш"],
        "совр.",
        "Самария",
        "Средний",
        "Основанный в 1978 году Ариэль стал крупнейшим образовательным и культурным центром Самарии с собственным университетом.",
    ),
    (
        "11-mount-gerizim",
        "Mount Gerizim",
        "Mount Gerizim Samaritan",
        "Какая священная гора в Самарии, на вершине которой живёт древняя община самаритян (Кирьят-Луза), изображена на фотографии?",
        "Гора Гризим",
        ["Гора Тавор", "Гора Кармель", "Гора Масада"],
        "совр.",
        "Самария (у Шхема)",
        "Средний",
        "Гора Гризим («Гора благословения») — главный духовный центр самаритян (Шомроним) на протяжении более двух с половиной тысячелетий.",
    ),
    (
        "12-samaritan-passover",
        "Samaritans",
        "Samaritan Passover Mount Gerizim",
        "Представители какой древней общины Земли Израиля запечатлены в белых одеждах во время пасхального торжества на горе Гризим?",
        "Самаритяне (Шомроним)",
        ["Караимы Рамлы", "Друзы Галилеи", "Эфиопские евреи Бета Исраэль"],
        "совр.",
        "Гора Гризим, Самария",
        "Лёгкий",
        "Самаритяне — единственная община в мире, сохранившая библейский обряд пасхального жертвоприношения (Корбан Песах) на горе Гризим.",
    ),
    (
        "13-samaritan-torah",
        "Samaritan Pentateuch",
        "Samaritan Torah scroll paleo-hebrew",
        "Какой уникальный древний свиток, написанный палеоеврейским письмом эпохи Первого Храма, изображён на фотографии?",
        "Самаритянский свиток Торы (Пятикнижие)",
        ["Кумранский свиток Исайи", "Алеппский кодекс", "Вавилонский Талмуд"],
        "архив",
        "Самария / Холон",
        "Средний",
        "Самаритяне бережно сохранили древнейшее палеоеврейское письмо; старейшая их реликвия — знаменитый свиток Авиши.",
    ),
    (
        "14-nabi-shuayb",
        "Nabi Shu'ayb",
        "Nabi Shu'ayb Horns of Hattin Druze shrine",
        "Какая главная святыня друзов Израиля в Нижней Галилее (у Карней-Хиттин) изображена на этой фотографии?",
        "Гробница пророка Шуайба (библейского Итро — тестя Моше)",
        ["Усыпальница Бахауллы в Акко", "Синагога в Пкиине", "Крепость крестоносцев Бельвуар"],
        "совр.",
        "Нижняя Галилея",
        "Средний",
        "Неби Шуайб — главное место паломничества друзов всего мира; праздник Зиярат ан-Наби Шуайб отмечается ежегодно в конце апреля.",
    ),
    (
        "15-druze-flag",
        "Druze in Israel",
        "Druze star flag Israel",
        "Какой общине Израиля, связанной с еврейским народом «союзом крови» и службой в ЦАХАЛе, принадлежит этот пятицветный символ?",
        "Друзам Израиля",
        ["Черкесам Галилеи", "Самаритянам Самарии", "Бедуинам Негева"],
        "совр.",
        "Галилея и гора Кармель",
        "Лёгкий",
        "Пять цветов друзского флага (зелёный, красный, жёлтый, синий, белый) символизируют пять космических принципов их веры.",
    ),
    (
        "16-daliyat-el-carmel",
        "Daliyat al-Karmel",
        "Daliyat al-Karmel Israel",
        "Какой крупнейший друзский город на зелёных склонах горы Кармель, знаменитый рынком и гостеприимством, виден на фотографии?",
        "Далият-эль-Кармель",
        ["Кфар-Кама", "Рахат", "Назарет"],
        "совр.",
        "Гора Кармель (возле Хайфы)",
        "Средний",
        "Далият-эль-Кармель и соседняя Исфия на горе Кармель — центры друзской культуры, кухни и ремёсел в Израиле.",
    ),
    (
        "17-peqiin",
        "Peki'in",
        "Peki'in ancient synagogue Galilee",
        "Какая уникальная галилейская деревня, где евреи, друзы, христиане и мусульмане веками жили бок о бок, изображена на снимке?",
        "Пкиин (Галилея)",
        ["Цфат", "Тверия", "Метула"],
        "совр.",
        "Верхняя Галилея",
        "Сложный",
        "В Пкиине сохранились древняя синагога, пещера рабби Шимона бар Йохая и многовековая дружба друзских и еврейских семей.",
    ),
    (
        "18-bahai-haifa",
        "Bahá'í World Centre",
        "Bahai Gardens Haifa terraces",
        "Какой всемирно известный комплекс из 19 террас на склоне горы Кармель в Хайфе (объект ЮНЕСКО) изображён на фотографии?",
        "Бахайские сады и усыпальница Баба",
        ["Национальный парк Кейсарии", "Ботанический сад Иерусалима", "Парк Ротшильда в Зихрон-Яакове"],
        "совр.",
        "Хайфа, гора Кармель",
        "Лёгкий",
        "Всемирный центр веры Бахаи в Хайфе и Акко — один из самых красивых архитектурно-парковых ансамблей Ближнего Востока.",
    ),
    (
        "19-kfar-kama",
        "Kfar Kama",
        "Kfar Kama Circassian village Israel",
        "Какая живописная черкесская деревня в Галилее, вошедшая в список лучших туристических деревень мира ООН (UNWTO), изображена на фото?",
        "Кфар-Кама",
        ["Джулис", "Кирьят-Луза", "Неве-Шалом"],
        "совр.",
        "Нижняя Галилея",
        "Средний",
        "Черкесы Кфар-Камы и Рихании бережно сохраняют адыгский язык, танцы и культуру с 1870-х годов и служат в ЦАХАЛе.",
    ),
    (
        "20-ben-gurion-sde-boker",
        "Sde Boker",
        "Ben Gurion hut Sde Boker Negev",
        "Чей скромный дом-хижина в пустыне Негев (кибуц Сде-Бокер), ставший символом освоения юга Израиля, изображён на фотографии?",
        "Давида Бен-Гуриона (первого премьер-министра Израиля)",
        ["Голды Меир", "Менахема Бегина", "Ицхака Рабина"],
        "совр.",
        "Сде-Бокер, пустыня Негев",
        "Лёгкий",
        "Бен-Гурион переехал в пустынный кибуц Сде-Бокер, показав личным примером свою мечту: «В Негеве будет испытана творческая сила Израиля».",
    ),
]


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def http_download(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def get_wiki_image(title: str):
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "prop": "pageimages",
        "piprop": "original|name",
        "format": "json",
        "redirects": "1",
    })
    try:
        data = http_get_json(f"https://en.wikipedia.org/w/api.php?{q}")
        for p in data.get("query", {}).get("pages", {}).values():
            src = p.get("original", {}).get("source")
            if src and not src.lower().endswith(".svg") and not src.lower().endswith(".tif"):
                return src, f"Wikimedia Commons ({title})"
    except Exception:
        pass
    return None, None


def search_commons(query: str):
    q = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": "6",
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
        "format": "json",
    })
    try:
        data = http_get_json(f"https://commons.wikimedia.org/w/api.php?{q}")
        for p in data.get("query", {}).get("pages", {}).values():
            iis = p.get("imageinfo", [])
            if not iis:
                continue
            ii = iis[0]
            if ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
                continue
            if ii.get("width", 0) < 400 or ii.get("height", 0) < 250:
                continue
            return ii["url"], f"Wikimedia Commons ({p.get('title', '').replace('File:', '')[:45]})"
    except Exception:
        pass
    return None, None


def main():
    rng = random.Random(20261215)
    questions = []

    for slug, wiki_title, commons_q, prompt, ans, dists, year, loc, diff, expl in ITEMS:
        out_file = OUT_DIR / f"{slug}.webp"
        src_label = f"Wikimedia Commons ({wiki_title})"

        if not out_file.exists():
            url, label = search_commons(commons_q)
            time.sleep(0.25)
            if not url:
                url, label = get_wiki_image(wiki_title)
                time.sleep(0.25)
            if not url:
                print(f"[MISS] {slug}")
                continue
            src_label = label or src_label
            try:
                raw = http_download(url)
                img = Image.open(io.BytesIO(raw))
                if img.mode != "RGB":
                    img = img.convert("RGB")
                if img.width > 1080:
                    ratio = 1080 / img.width
                    img = img.resize((1080, max(1, int(img.height * ratio))), Image.LANCZOS)
                img.save(out_file, format="WEBP", quality=82, method=6)
                print(f"[OK] {slug} ({img.width}x{img.height})")
            except Exception as e:
                print(f"[ERR] {slug}: {e}")
                continue
            time.sleep(0.3)
        else:
            print(f"[CACHED] {slug}")

        opts = [ans] + list(dists)
        rng.shuffle(opts)
        ci = opts.index(ans)

        questions.append({
            "id": f"isr-photo-{slug[:2]}",
            "imageSrc": f"/media/photo-quiz/israel/{slug}.webp",
            "imageAlt": "Историческая фотография",
            "photoYear": year,
            "photoLocation": loc,
            "prompt": prompt,
            "options": opts,
            "correctIndex": ci,
            "difficulty": diff,
            "explanation": expl,
            "sourceLabel": src_label,
        })

    pack = {
        "id": "israel-zionism-judea-peoples",
        "title": "Израиль, сионизм, Иудея и Самария, народы",
        "subtitle": f"{len(questions)} подлинных фотографий · История, святыни и общины",
        "badge": "Израиль и народы",
        "description": "Теодор Герцль и Декларация 1948, Хеврон, Шило и Гуш-Эцион, самаритяне горы Гризим, друзы Кармеля и Галилеи, бахаи Хайфы и черкесы Кфар-Камы.",
        "timerSeconds": 35,
        "coverSrc": questions[0]["imageSrc"] if questions else "/media/photo-quiz/pla01-western-wall.jpg",
        "questions": questions,
    }

    OUT_JSON.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved {len(questions)} photo questions -> {OUT_JSON}")


if __name__ == "__main__":
    main()
