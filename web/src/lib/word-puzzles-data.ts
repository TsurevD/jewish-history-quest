// ============================================================================
// VERIFIED WORD PUZZLES DATA:
// 1. תפזורת (Tafzoret / Word Search) — Russian & Hebrew (RTL) grids
// 2. תשבץ היגיון (Tashbetz Higayon / Cryptic Crossword) — mathematically verified grids
// Every historical reference is linked to a verified JCWC-XXXX entry in web/var/jhq.db.
// ============================================================================

export interface WordSearchTarget {
  word: string;
  display: string;
  personId: string;
  clue: string;
  fact: string;
}

export interface WordSearchPack {
  id: string;
  title: string;
  hebrewTitle: string;
  subtitle: string;
  lang: "ru" | "he";
  size: number;
  allowDiagonal: boolean;
  allowReverse: boolean;
  seed: number;
  words: WordSearchTarget[];
}

export const WORD_SEARCH_PACKS: WordSearchPack[] = [
  {
    id: "science_medicine_ru",
    title: "Первопроходцы науки и медицины",
    hebrewTitle: "תפזורת · מדע ורפואה",
    subtitle: "Найдите 10 фамилий и имён учёных, врачей и философов, изменивших мировую науку.",
    lang: "ru",
    size: 12,
    allowDiagonal: true,
    allowReverse: false,
    seed: 202601,
    words: [
      { word: "ХАВКИН", display: "Владимир Хавкин", personId: "JCWC-0058", clue: "Создатель первых вакцин против холеры и чумы", fact: "Обе вакцины впервые испытал на себе; основатель Института Хавкина в Мумбаи." },
      { word: "НЕТЕР", display: "Эмми Нётер", personId: "JCWC-0066", clue: "Теорема о связи симметрии и законов сохранения", fact: "Семь лет после защиты диссертации работала в Эрлангене без зарплаты." },
      { word: "ШТЕРН", display: "Лина Штерн", personId: "JCWC-0063", clue: "Первая женщина-академик АН СССР, открывшая ГЭБ", fact: "Ввела понятие гематоэнцефалического барьера в 1921 году." },
      { word: "ЭЛАЙОН", display: "Гертруда Элайон", personId: "JCWC-0089", clue: "Нобелевский лауреат, создательница ацикловира", fact: "Получила 45 патентов и Нобелевскую премию 1988 г. без степени PhD." },
      { word: "СЭЙБИН", display: "Альберт Сэйбин", personId: "JCWC-0079", clue: "Создатель пероральной вакцины от полиомиелита", fact: "Отказался патентовать вакцину, чтобы она была доступна детям во всём мире." },
      { word: "ЗАКУТО", display: "Авраам Закуто", personId: "JCWC-0022", clue: "Астроном XV века, автор Almanach Perpetuum", fact: "Его таблицами склонения Солнца пользовались Васко да Гама и Колумб." },
      { word: "РАШИ", display: "Раши (Шломо Ицхаки)", personId: "JCWC-0014", clue: "Средневековый комментатор из Шампани XI века", fact: "Сохранил более 3 000 глосс на старофранцузском языке XI века." },
      { word: "МАЙМОНИД", display: "Маймонид", personId: "JCWC-0017", clue: "Придворный врач Саладина и философ XII века", fact: "Автор «Путеводителя растерянных» и 10 медицинских трактатов." },
      { word: "ФИЛОН", display: "Филон Александрийский", personId: "JCWC-0002", clue: "Античный философ, автор учения о Логосе", fact: "Соединил греческий платонизм с библейским монотеизмом в I веке н. э." },
      { word: "АРЕНДТ", display: "Ханна Арендт", personId: "JCWC-0081", clue: "Автор «Истоков тоталитаризма» и формулы «банальность зла»", fact: "Освещала процесс Эйхмана в Иерусалиме для журнала The New Yorker (1961)." },
    ],
  },
  {
    id: "culture_unexpected_ru",
    title: "Культура, дипломатия и неожиданные судьбы",
    hebrewTitle: "תפזורת · תרבות וסיפורים מפתיעים",
    subtitle: "От пирата-дипломата XVII века до королевы немого Болливуда и олимпийской чемпионки.",
    lang: "ru",
    size: 12,
    allowDiagonal: true,
    allowReverse: true,
    seed: 202602,
    words: [
      { word: "ВЕРТОВ", display: "Дзига Вертов", personId: "JCWC-0074", clue: "Режиссёр «Человека с киноаппаратом» и теории «киноглаза»", fact: "Псевдоним Давида Кауфмана происходит от слова «волчок»." },
      { word: "РОССИ", display: "Саломоне Росси", personId: "JCWC-0027", clue: "Придворный композитор Мантуи, коллега Монтеверди", fact: "Впервые применил европейскую полифонию к ивритским псалмам (1622/23)." },
      { word: "ПАЛЛАЧЕ", display: "Самуэль Паллаче", personId: "JCWC-0026", clue: "Марокканский дипломат в Нидерландах и капер", fact: "Помог заключить мароккано-нидерландский договор 1610 года." },
      { word: "КЕЛЕТИ", display: "Агнеш Келети", personId: "JCWC-0092", clue: "10-кратная олимпийская медалистка по гимнастике", fact: "Пережила Холокост по поддельным документам; прожила 103 года." },
      { word: "ЗАМЕНГОФ", display: "Людвик Заменгоф", personId: "JCWC-0057", clue: "Врач-офтальмолог, создавший язык эсперанто", fact: "Вырос в многоязычном Белостоке и отказался от авторских прав на язык." },
      { word: "СУЛОЧАНА", display: "Сулочана (Руби Майерс)", personId: "JCWC-0082", clue: "Первая суперзвезда немого индийского кино (Болливуд)", fact: "Сыграла 8 ролей в одном фильме (1927) и получила премию Дадасахеба Фальке." },
      { word: "ЛИСПЕКТОР", display: "Клариси Лиспектор", personId: "JCWC-0091", clue: "Классик бразильской модернистской прозы XX века", fact: "Родилась под именем Хая в украинском Чечельнике в 1920 году." },
      { word: "СПИНОЗА", display: "Барух Спиноза", personId: "JCWC-0030", clue: "Нидерландский философ XVII века, автор «Этики»", fact: "Зарабатывал на жизнь шлифовкой оптических линз в Амстердаме и Гааге." },
      { word: "ГАБИРОЛЬ", display: "Соломон ибн Габироль", personId: "JCWC-0013", clue: "Поэт и философ, 800 лет известный как «Авицеброн»", fact: "Автор трактата Fons Vitae и синагогальной поэмы «Кетер Малхут»." },
      { word: "НАГИД", display: "Шмуэль ха-Нагид", personId: "JCWC-0012", clue: "Визирь и командующий армией Гранады XI века", fact: "Писал стихи на иврите прямо на поле боя и отправлял их с голубями." },
    ],
  },
  {
    id: "classic_hebrew",
    title: "Поиск слов на иврите",
    hebrewTitle: "תפזורת — גדולי הרוח והמדע",
    subtitle: "Сетка поиска слов на иврите с русскими подсказками и досье.",
    lang: "he",
    size: 11,
    allowDiagonal: true,
    allowReverse: false,
    seed: 202603,
    words: [
      { word: "רמבם", display: "רמב״ם (Маймонид)", personId: "JCWC-0017", clue: "Рофэ Саладина и автор «Морэ Невухим» (Путеводителя растерянных)", fact: "Моше бен Маймон (1138–1204) — врач, философ и кодификатор права." },
      { word: "רשי", display: "רש״י (Раши)", personId: "JCWC-0014", clue: "Главный средневековый комментатор Танаха и Талмуда из Труа", fact: "Рабби Шломо Ицхаки (1040–1105) сохранил тысячи старофранцузских слов." },
      { word: "שפינוזה", display: "שפינוזה (Барух Спиноза)", personId: "JCWC-0030", clue: "Философ «Этики» и мастер шлифовки линз из Амстердама", fact: "Один из главных мыслителей европейского Просвещения XVII века." },
      { word: "איינשטיין", display: "איינשטיין (Альберт Эйнштейн)", personId: "JCWC-0065", clue: "Автор общей теории относительности и Нобелевский лауреат 1921 г.", fact: "Его работы изменили физику пространства, времени и квантов." },
      { word: "נויתר", display: "אמי נויתר (Эмми Нётер)", personId: "JCWC-0066", clue: "Теорема о симметриях и основательница абстрактной алгебры", fact: "Альберт Эйнштейн назвал её величайшим математическим гением среди женщин." },
      { word: "הפקין", display: "הפקין (Владимир Хавкин)", personId: "JCWC-0058", clue: "Бактериолог из Одессы, создавший вакцины от холеры и чумы", fact: "Спас сотни тысяч жизней в Индии, испытав обе вакцины на себе." },
      { word: "זקוטו", display: "אברהם זקוטו (Авраам Закуто)", personId: "JCWC-0022", clue: "Астроном из Саламанки, автор таблиц Almanach Perpetuum", fact: "Его астрономические таблицы помогали Васко да Гаме и Колумбу." },
      { word: "רוסי", display: "סלומונה רוסי (Саломоне Росси)", personId: "JCWC-0027", clue: "Композитор Мантуи, автор «Ха-Ширим ашер ли-Шломо»", fact: "Освобождён герцогом от ношения жёлтого знака за музыкальные заслуги." },
    ],
  },
];

export interface PlacedWord {
  word: string;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  cells: Array<{ r: number; c: number }>;
}

export interface GeneratedWordSearch {
  grid: string[][];
  placed: PlacedWord[];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RU_FILL = "АБВГДЕЖИКЛМНОПРСТУФХЦЧШЩЭЮЯ";
const HE_FILL = "אבגדהוזחטיכלמנסעפצקרשת";

export function generateWordSearchGrid(pack: WordSearchPack, seedOffset = 0): GeneratedWordSearch {
  const n = pack.size;
  const rng = mulberry32(pack.seed + seedOffset * 97);
  const grid: string[][] = Array.from({ length: n }, () => Array(n).fill(""));

  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
  ];
  if (pack.allowDiagonal) {
    dirs.push([1, 1], [1, -1]);
  }
  if (pack.allowReverse) {
    dirs.push([0, -1], [-1, 0]);
    if (pack.allowDiagonal) {
      dirs.push([-1, -1], [-1, 1]);
    }
  }

  // Place longest words first for maximum success
  const sortedWords = [...pack.words].sort((a, b) => b.word.length - a.word.length);
  const placed: PlacedWord[] = [];

  for (const item of sortedWords) {
    const letters = Array.from(item.word);
    let success = false;

    for (let attempt = 0; attempt < 260 && !success; attempt++) {
      const [dr, dc] = dirs[Math.floor(rng() * dirs.length)];
      const r0 = Math.floor(rng() * n);
      const c0 = Math.floor(rng() * n);
      const rEnd = r0 + dr * (letters.length - 1);
      const cEnd = c0 + dc * (letters.length - 1);
      if (rEnd < 0 || rEnd >= n || cEnd < 0 || cEnd >= n) continue;

      let ok = true;
      for (let i = 0; i < letters.length; i++) {
        const cur = grid[r0 + dr * i][c0 + dc * i];
        if (cur !== "" && cur !== letters[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      const cells: Array<{ r: number; c: number }> = [];
      for (let i = 0; i < letters.length; i++) {
        const r = r0 + dr * i;
        const c = c0 + dc * i;
        grid[r][c] = letters[i];
        cells.push({ r, c });
      }
      placed.push({
        word: item.word,
        startRow: r0,
        startCol: c0,
        endRow: rEnd,
        endCol: cEnd,
        cells,
      });
      success = true;
    }
  }

  const alphabet = pack.lang === "he" ? HE_FILL : RU_FILL;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === "") {
        grid[r][c] = alphabet[Math.floor(rng() * alphabet.length)];
      }
    }
  }

  return { grid, placed };
}

// ============================================================================
// תשבץ היגיון — CRYPTIC CROSSWORD PUZZLES (MATHEMATICALLY VERIFIED INTERSECTIONS)
// ============================================================================

export interface CrypticClue {
  number: number;
  dir: "across" | "down";
  row: number;
  col: number;
  answer: string;
  personId: string;
  personName: string;
  clue: string;
  wordplayType: string;
  logicHint: string;
  logicExplanation: string;
}

export interface CrypticCrosswordPack {
  id: string;
  title: string;
  hebrewTitle: string;
  subtitle: string;
  lang: "ru" | "he";
  rows: number;
  cols: number;
  clues: CrypticClue[];
}

export const CRYPTIC_CROSSWORD_PACKS: CrypticCrosswordPack[] = [
  {
    id: "higayon_ru_1",
    title: "Классика логики: учёные и мыслители",
    hebrewTitle: "תשבץ היגיון · מדע והגות",
    subtitle: "6 пересекающихся непрямых определений в стиле израильского логического кроссворда (шарады, двойной смысл, игра букв).",
    lang: "ru",
    rows: 10,
    cols: 9,
    clues: [
      {
        number: 1,
        dir: "down",
        row: 0,
        col: 5,
        answer: "ВЕРТОВ",
        personId: "JCWC-0074",
        personName: "Дзига Вертов",
        clue: "«Верх» без последней буквы + «хорошо» на иврите = режиссёр, смотревший на мир «киноглазом» (6)",
        wordplayType: "Шарада (русский + иврит)",
        logicHint: "Соедините ВЕР(х) и ивритское слово «тов» (טוב — хорошо).",
        logicExplanation: "ВЕР(х) + ТОВ («хорошо» на иврите) = ВЕРТОВ. Давид Кауфман (Дзига Вертов) — создатель фильма «Человек с киноаппаратом» (1929).",
      },
      {
        number: 2,
        dir: "down",
        row: 0,
        col: 7,
        answer: "ХАВКИН",
        personId: "JCWC-0058",
        personName: "Владимир Хавкин",
        clue: "Остановил холеру и чуму в Бомбее, спрятав внутри «кино» без финала после «хав» (6)",
        wordplayType: "Шарада / усечение",
        logicHint: "Слог «ХАВ» + слово «КИН(о)» без буквы О.",
        logicExplanation: "ХАВ + КИН(о) = ХАВКИН. Бактериолог из Одессы, создавший первые вакцины от холеры (1892) и бубонной чумы (1896) и испытавший обе на себе.",
      },
      {
        number: 3,
        dir: "across",
        row: 2,
        col: 1,
        answer: "НЕТЕР",
        personId: "JCWC-0066",
        personName: "Эмми Нётер",
        clue: "Отрицание без последней буквы перед концовкой «ве-тер» — женщина, связавшая симметрию с законами сохранения (5)",
        wordplayType: "Шарада",
        logicHint: "Возьмите «НЕ(т)» + вторую часть слова «ве-ТЕР» (Е/Ё засчитываются одинаково).",
        logicExplanation: "НЕ(т) + ТЕР = НЕТЕР (Эмми Нётер, 1882–1935) — автор теоремы Нётер и реформатор абстрактной алгебры.",
      },
      {
        number: 4,
        dir: "across",
        row: 4,
        col: 1,
        answer: "МАЙМОНИД",
        personId: "JCWC-0017",
        personName: "Маймонид",
        clue: "Весенний месяц + «мой» по-французски + инстанция психики по Фрейду = придворный врач Саладина (8)",
        wordplayType: "Тройная шарада",
        logicHint: "Сложите три коротких слова: месяц (3) + французское mon (3) + фрейдистское «Оно» (2).",
        logicExplanation: "МАЙ + МОН + ИД = МАЙМОНИД (Моше бен Маймон, 1138–1204) — автор «Путеводителя растерянных» и 10 медицинских трудов.",
      },
      {
        number: 5,
        dir: "down",
        row: 4,
        col: 2,
        answer: "АРЕНДТ",
        personId: "JCWC-0081",
        personName: "Ханна Арендт",
        clue: "Наём жилья без финальной гласной, но с «Т» в конце — автор формулы «банальность зла» (6)",
        wordplayType: "Игра букв",
        logicHint: "Возьмите слово «АРЕНДА», уберите А и поставьте Т.",
        logicExplanation: "АРЕНД(а) + Т = АРЕНДТ (Ханна Арендт, 1906–1975) — автор «Истоков тоталитаризма» и «Эйхмана в Иерусалиме».",
      },
      {
        number: 6,
        dir: "across",
        row: 6,
        col: 0,
        answer: "ШТЕРН",
        personId: "JCWC-0063",
        personName: "Лина Штерн",
        clue: "По-немецки — «звезда», а в советской науке — первая женщина-академик, описавшая барьер мозга (5)",
        wordplayType: "Двойной смысл / перевод",
        logicHint: "Как звучит немецкое слово Stern («звезда») в русской транскрипции?",
        logicExplanation: "Stern (нем. «звезда») = ШТЕРН. Лина Соломоновна Штерн (1878–1968) ввела понятие гематоэнцефалического барьера и пережила процесс ЕАК 1952 года.",
      },
    ],
  },
  {
    id: "higayon_ru_2",
    title: "Средневековье, музыка и Просвещение",
    hebrewTitle: "תשבץ היגיון · ימי הביניים והמוזיקה",
    subtitle: "5 плотно пересекающихся логических загадок от античной Александрии до XVII века.",
    lang: "ru",
    rows: 9,
    cols: 7,
    clues: [
      {
        number: 1,
        dir: "across",
        row: 0,
        col: 2,
        answer: "РОССИ",
        personId: "JCWC-0027",
        personName: "Саломоне Росси",
        clue: "По-итальянски буквально «рыжие», а при дворе Мантуи — композитор без жёлтого знака (5)",
        wordplayType: "Двойной смысл / перевод",
        logicHint: "Самая распространённая итальянская фамилия со значением «рыжие/красные».",
        logicExplanation: "Итал. Rossi = РОССИ. Саломоне Росси (ок. 1570 – ок. 1630) — коллега Монтеверди и автор сборника полифонических псалмов «Песни Соломона».",
      },
      {
        number: 1,
        dir: "down",
        row: 0,
        col: 2,
        answer: "РАШИ",
        personId: "JCWC-0014",
        personName: "Раши (Шломо Ицхаки)",
        clue: "Четыре буквы из Шампани XI века: аббревиатура Рабби Шломо Ицхаки, сохранившая старофранцузский язык (4)",
        wordplayType: "Акроним (рашей тейвот)",
        logicHint: "Сложите начальные звуки: РА-бби Ш-ломо И-цхаки.",
        logicExplanation: "РА(бби) Ш(ломо) И(цхаки) = РАШИ (1040–1105). В его комментариях зафиксировано более 3 000 старофранцузских слов XI века.",
      },
      {
        number: 2,
        dir: "across",
        row: 3,
        col: 0,
        answer: "СПИНОЗА",
        personId: "JCWC-0030",
        personName: "Барух Спиноза",
        clue: "«Спина» без окончания + начало «озарения» (3 буквы) = амстердамский философ, шлифовавший линзы (7)",
        wordplayType: "Шарада",
        logicHint: "Соедините СПИН(а) + ОЗА(рение).",
        logicExplanation: "СПИН + ОЗА = СПИНОЗА (Барух Спиноза, 1632–1677) — автор «Этики», зарабатывавший шлифовкой оптических линз.",
      },
      {
        number: 3,
        dir: "down",
        row: 3,
        col: 5,
        answer: "ЗАКУТО",
        personId: "JCWC-0022",
        personName: "Авраам Закуто",
        clue: "Предлог «за» + «кут(ок)» + «о» — астроном из Саламанки, чьи таблицы лежали в каюте Васко да Гамы (6)",
        wordplayType: "Шарада",
        logicHint: "Сложите по частям: ЗА + КУТ + О.",
        logicExplanation: "ЗА + КУТ + О = ЗАКУТО (Авраам Закуто, ок. 1452 – ок. 1515) — автор таблиц Almanach Perpetuum (1496).",
      },
      {
        number: 4,
        dir: "across",
        row: 8,
        col: 2,
        answer: "ФИЛОН",
        personId: "JCWC-0002",
        personName: "Филон Александрийский",
        clue: "Начало «философии» (3 буквы) + мужское местоимение = античный мыслитель из Александрии (5)",
        wordplayType: "Шарада",
        logicHint: "Возьмите первые 3 буквы слова «ФИЛософия» и добавьте «ОН».",
        logicExplanation: "ФИЛ + ОН = ФИЛОН (Филон Александрийский, I в. н. э.) — разработал учение о Логосе.",
      },
    ],
  },
  {
    id: "higayon_he_1",
    title: "Логический кроссворд на иврите",
    hebrewTitle: "הפוך על הפוך · היסטוריה יהודית",
    subtitle: "Настоящий израильский логический кроссворд на иврите справа налево с подсказками логики на русском.",
    lang: "he",
    rows: 6,
    cols: 9,
    clues: [
      {
        number: 1,
        dir: "down",
        row: 0,
        col: 0,
        answer: "רשי",
        personId: "JCWC-0014",
        personName: "Раши (רש״י)",
        clue: "ראשי תיבות של גדול הפרשנים מטרואה — רבי שלמה יצחקי (3) · [Акроним комментатора из Труа]",
        wordplayType: "ראשי תיבות (Акроним)",
        logicHint: "Первые буквы слов רבי שלמה יצחקי (без кавычек: 3 буквы).",
        logicExplanation: "רש״י (רשי) = Рабби Шломо Ицхаки (1040–1105), классик комментариев к Танаху и Талмуду.",
      },
      {
        number: 2,
        dir: "down",
        row: 0,
        col: 2,
        answer: "פילון",
        personId: "JCWC-0002",
        personName: "Филон Александрийский",
        clue: "חיה גדולה עם חדק עם סיומת ״ון״ — הפילוסוף מאלכסנדריה (5) · [Животное с хоботом + «он»]",
        wordplayType: "הלחם / Шарада",
        logicHint: "«Слон» на иврите (פיל) + окончание ון.",
        logicExplanation: "פיל (слон) + ון = פילון (Филон Александрийский, I в. н. э., учение о Логосе).",
      },
      {
        number: 3,
        dir: "across",
        row: 1,
        col: 0,
        answer: "שפינוזה",
        personId: "JCWC-0030",
        personName: "Барух Спиноза",
        clue: "מלטש העדשות מאמסטרדם: ״שפי״ (שקט) + ״נוזה״ — מחבר ״תורת המידות״ (7) · [Шлифовщик линз]",
        wordplayType: "פירוק מילה / Шарада",
        logicHint: "Знаменитый нидерландский философ XVII века, начинается с שפי.",
        logicExplanation: "שפינוזה (Барух Спиноза, 1632–1677) — автор «Этики».",
      },
      {
        number: 4,
        dir: "down",
        row: 1,
        col: 5,
        answer: "זקוטו",
        personId: "JCWC-0022",
        personName: "Авраам Закуто",
        clue: "האסטרונום מסלמנקה שטבלאותיו הנחו את ואסקו דה גאמה וקולומבוס (5) · [Астроном из Саламанки]",
        wordplayType: "הגדרה היסטורית",
        logicHint: "Фамилия начинается с ז (пересекает שפינוזה на букве ז).",
        logicExplanation: "אברהם זקוטו (Авраам Закуто, XV в.) — создатель Almanach Perpetuum (1496).",
      },
      {
        number: 5,
        dir: "across",
        row: 3,
        col: 4,
        answer: "נויתר",
        personId: "JCWC-0066",
        personName: "Эмми Нётер",
        clue: "מתמטיקאית הסימטריה: מילת זירוז ״נו״ + הצלע הארוכה במשולש ישר-זווית (5) · [«Ну» + гипотенуза]",
        wordplayType: "הלחם / Шарада",
        logicHint: "«נו» + «יתר» (гипотенуза на иврите!).",
        logicExplanation: "נו + יתר (гипотенуза) = נויתר (Эмми Нётер, 1882–1935) — автор теоремы Нётер.",
      },
      {
        number: 6,
        dir: "across",
        row: 5,
        col: 4,
        answer: "רוסי",
        personId: "JCWC-0027",
        personName: "Саломоне Росси",
        clue: "נשמע כמו אזרח ממוסקבה, אבל היה מלחין איטלקי בחצר מנטובה (4) · [Звучит как «русский», но композитор из Мантуи]",
        wordplayType: "כפל משמעות (Двойной смысл)",
        logicHint: "Слово «русский» на иврите совпадает с фамилией итальянского композитора XVI–XVII вв.!",
        logicExplanation: "רוסי («русский» / Росси) — Саломоне Росси, придворный композитор Мантуи, автор «Песен Соломона».",
      },
    ],
  },
];
