// ============================================================================
// VERIFIED DATA FOR:
// «Кто я? — Улики по деталям» (Visual Detail Detective Mysteries)
// Uses real archival images already stored in web/public/media/ with focused
// CSS crop/zoom coordinates so the face/answer is NOT revealed immediately.
// ============================================================================

import { VISUAL_CLUE_MYSTERIES_EXTRA } from "./visual-mysteries-extra";

export interface VisualClueItem {
  number: number;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  /** CSS object-position and scale to focus on a non-obvious detail (beard, object, patent, sketch) */
  objectPosition: string;
  zoomScale: number;
  detailBadge: string;
  isAiReconstruction?: boolean;
}

export interface VisualClueMystery {
  id: string;
  dossierNumber: string;
  title: string;
  difficulty: "средняя" | "высокая" | "эксперт";
  intro: string;
  clues: VisualClueItem[];
  options: [string, string, string, string];
  correctIndex: number;
  personId: string;
  personName: string;
  years: string;
  revealImageUrl: string;
  revealCredit: string;
  revealIsAi?: boolean;
  summary: string;
  originNote: string;
  sources: string[];
}

const VISUAL_CLUE_MYSTERIES_CORE: VisualClueMystery[] = [
  {
    id: "vm_einstein",
    dossierNumber: "Досье № 001",
    title: "Кто я? — Загадка деталей и приборов",
    difficulty: "высокая",
    intro: "Перед тобой пять визуальных улик — от предметов и усов до научной символики. Они связаны с одним человеком.",
    clues: [
      {
        number: 1,
        title: "Улика № 1 — деревянные счёты и борода",
        description: "Присмотрись к нижней части этой архивной карикатуры: человек изображён не с формулой, а со старинным счётным прибором.",
        imageUrl: "/media/derived/archive_satire/einstein_caricature_hirshman.jpg",
        imageAlt: "Фрагмент архивной карикатуры: счёты и борода",
        objectPosition: "50% 82%",
        zoomScale: 2.35,
        detailBadge: "Фрагмент: счёты и воротник",
      },
      {
        number: 2,
        title: "Улика № 2 — непокорные белые вихры",
        description: "Его причёска стала едва ли не таким же узнаваемым символом XX века, как его главная физическая теория.",
        imageUrl: "/media/derived/archive_satire/einstein_caricature_hirshman.jpg",
        imageAlt: "Фрагмент архивной карикатуры: верхняя часть волос",
        objectPosition: "50% 22%",
        zoomScale: 2.4,
        detailBadge: "Фрагмент: волосы",
      },
      {
        number: 3,
        title: "Улика № 3 — бытовой патент 1930 года",
        description: "Вместе с венгерским коллегой он запатентовал безопасный холодильник без движущихся частей и токсичных утечек.",
        imageUrl: "/media/derived/archive_satire/einstein_caricature_hirshman.jpg",
        imageAlt: "Общий вид архивной карикатуры",
        objectPosition: "50% 50%",
        zoomScale: 1.55,
        detailBadge: "Фрагмент: центр шаржа",
      },
      {
        number: 4,
        title: "Улика № 4 — 1921 год, фотоэффект",
        description: "Нобелевскую премию он получил вовсе не за теорию относительности, а за квантовое объяснение фотоэффекта.",
        imageUrl: "/media/derived/webp/portraits/JQV-PRT-0077_tablet_768w.webp",
        imageAlt: "Сильно увеличенный фрагмент архивного фото",
        objectPosition: "52% 28%",
        zoomScale: 2.6,
        detailBadge: "Фрагмент: архивный снимок",
      },
      {
        number: 5,
        title: "Улика № 5 — формула E = mc²",
        description: "Он родился в Ульме, участвовал в основании Еврейского университета в Иерусалиме и завещал ему весь свой личный архив.",
        imageUrl: "/media/derived/webp/portraits/JQV-PRT-0077_tablet_768w.webp",
        imageAlt: "Фрагмент портрета перед раскрытием",
        objectPosition: "50% 42%",
        zoomScale: 1.6,
        detailBadge: "Финальная улика",
      },
    ],
    options: ["Макс Борн", "Альберт Эйнштейн", "Лео Силард", "Нильс Бор"],
    correctIndex: 1,
    personId: "JCWC-0065",
    personName: "Альберт Эйнштейн",
    years: "1879–1955",
    revealImageUrl: "/media/derived/webp/portraits/JQV-PRT-0077_tablet_768w.webp",
    revealCredit: "Архивный портрет · Public domain (JQV-PRT-0077)",
    summary: "Создатель специальной и общей теорий относительности, лауреат Нобелевской премии 1921 года и автор патента на безопасный холодильник (1930).",
    originNote: "Родился в ашкеназской еврейской семье в Ульме; открыто идентифицировал себя как светского еврея и завещал архив Еврейскому университету в Иерусалиме.",
    sources: ["NobelPrize.org (1921)", "Архив Альберта Эйнштейна в Еврейском университете в Иерусалиме"],
  },
  {
    id: "vm_freud",
    dossierNumber: "Досье № 002",
    title: "Кто я? — Борода, воротничок и обложка 1924 года",
    difficulty: "высокая",
    intro: "Перед тобой увеличенные детали реальных архивных снимков и журнальной графики. Определи личность до раскрытия лица.",
    clues: [
      {
        number: 1,
        title: "Улика № 1 — аккуратная седая борода",
        description: "Венский врач начала XX века: его борода и жёсткий накрахмаленный воротничок стали эталоном кабинета эпохи модерна.",
        imageUrl: "/media/derived/archive_satire/freud_photo_1921.jpg",
        imageAlt: "Крупный план бороды и воротничка на архивном фото",
        objectPosition: "50% 62%",
        zoomScale: 2.7,
        detailBadge: "Фрагмент: борода и костюм",
      },
      {
        number: 2,
        title: "Улика № 2 — деталь журнальной обложки",
        description: "В октябре 1924 года его портрет появился на обложке влиятельного американского еженедельника TIME.",
        imageUrl: "/media/derived/archive_satire/freud_time_1924.jpg",
        imageAlt: "Фрагмент обложки журнала TIME 1924 года",
        objectPosition: "50% 80%",
        zoomScale: 2.1,
        detailBadge: "Фрагмент: обложка 1924 г.",
      },
      {
        number: 3,
        title: "Улика № 3 — книга с датой «1900»",
        description: "Его главный труд о снах вышел в ноябре 1899 года, но автор попросил поставить на титульном листе дату нового века — «1900».",
        imageUrl: "/media/derived/archive_satire/freud_photo_1921.jpg",
        imageAlt: "Фрагмент костюма и галстука",
        objectPosition: "48% 85%",
        zoomScale: 2.2,
        detailBadge: "Фрагмент: костюм 1921 г.",
      },
      {
        number: 4,
        title: "Улика № 4 — кушетка и бессознательное",
        description: "Он изобрёл клинический метод, радикально изменивший медицину, искусство и словарь XX века.",
        imageUrl: "/media/derived/archive_satire/freud_time_1924.jpg",
        imageAlt: "Часть портрета на обложке TIME",
        objectPosition: "50% 42%",
        zoomScale: 1.9,
        detailBadge: "Фрагмент: силуэт",
      },
      {
        number: 5,
        title: "Улика № 5 — венская ложа «Бней-Брит»",
        description: "При рождении получил еврейское имя Шломо. Оставаясь светским учёным, всю жизнь состоял в венской еврейской ложе «Бней-Брит».",
        imageUrl: "/media/derived/archive_satire/freud_photo_1921.jpg",
        imageAlt: "Финальный фрагмент снимка Макса Хальберштадта",
        objectPosition: "50% 35%",
        zoomScale: 1.45,
        detailBadge: "Финальная улика",
      },
    ],
    options: ["Зигмунд Фрейд", "Карл Юнг", "Альфред Адлер", "Виктор Франкл"],
    correctIndex: 0,
    personId: "JCWC-0251",
    personName: "Зигмунд Фрейд",
    years: "1856–1939",
    revealImageUrl: "/media/derived/archive_satire/freud_photo_1921.jpg",
    revealCredit: "Фото Макса Хальберштадта, ок. 1921 · Public domain",
    summary: "Основатель психоанализа, автор «Толкования сновидений» (1899/1900). В 1938 году бежал от нацизма из Вены в Лондон.",
    originNote: "Родился в еврейской семье Якоба Фрейда и Амалии Натансон; получил еврейское имя Шломо и состоял в венской ложе «Бней-Брит».",
    sources: ["Encyclopaedia Judaica, 2nd ed.", "Encyclopædia Britannica"],
  },
  {
    id: "vm_lamarr",
    dossierNumber: "Досье № 003",
    title: "Кто я? — Чертёж без лица",
    difficulty: "эксперт",
    intro: "Никакого портрета до самого конца — только фрагменты настоящего патентного чертежа США 1941–1942 годов.",
    clues: [
      {
        number: 1,
        title: "Улика № 1 — зубцы и схема механизма",
        description: "Этот технический чертёж скрывает принцип, который сегодня работает внутри вашего смартфона.",
        imageUrl: "/media/derived/archive_satire/hedy_lamarr_patent_1942.webp",
        imageAlt: "Фрагмент чертежа патента США",
        objectPosition: "25% 40%",
        zoomScale: 2.3,
        detailBadge: "Чертёж: левый узел",
      },
      {
        number: 2,
        title: "Улика № 2 — перфолента на 88 позиций",
        description: "Идея синхронной перестройки частот родилась из механизма обычного механического пианино с 88 клавишами.",
        imageUrl: "/media/derived/archive_satire/hedy_lamarr_patent_1942.webp",
        imageAlt: "Правый узел патентной схемы",
        objectPosition: "75% 45%",
        zoomScale: 2.2,
        detailBadge: "Чертёж: правый узел",
      },
      {
        number: 3,
        title: "Улика № 3 — номер патента 2,292,387",
        description: "Заявка подана 10 июня 1941 года под фамилией Kiesler Markey совместно с композитором-авангардистом Джорджем Антейлом.",
        imageUrl: "/media/derived/archive_satire/hedy_lamarr_patent_1942.webp",
        imageAlt: "Нижняя часть патентной схемы",
        objectPosition: "50% 80%",
        zoomScale: 2.0,
        detailBadge: "Чертёж: нижняя секция",
      },
      {
        number: 4,
        title: "Улика № 4 — днём киностудия, вечером — инженерия",
        description: "Удивительно, но автор этого военного патента в те же годы была одной из самых знаменитых актрис Золотого века Голливуда.",
        imageUrl: "/media/derived/webp/portraits/JQV-PRT-0093_tablet_768w.webp",
        imageAlt: "Сильно приближённый фрагмент снимка",
        objectPosition: "30% 70%",
        zoomScale: 2.5,
        detailBadge: "Фрагмент: наряд 1940-х",
      },
      {
        number: 5,
        title: "Улика № 5 — предтеча Wi-Fi и Bluetooth",
        description: "Её технология псевдослучайной перестройки частоты легла в основу современных стандартов защищённой беспроводной связи.",
        imageUrl: "/media/derived/archive_satire/hedy_lamarr_patent_1942.webp",
        imageAlt: "Общий вид патента 1942 года",
        objectPosition: "50% 50%",
        zoomScale: 1.05,
        detailBadge: "Полный чертёж",
      },
    ],
    options: ["Розалинд Франклин", "Хеди Ламарр", "Лиза Мейтнер", "Ада Лавлейс"],
    correctIndex: 1,
    personId: "JCWC-0087",
    personName: "Хеди Ламарр",
    years: "1914–2000",
    revealImageUrl: "/media/derived/webp/portraits/JQV-PRT-0093_tablet_768w.webp",
    revealCredit: "Архивный портрет · Public domain (JQV-PRT-0093)",
    summary: "Звезда Голливуда и соавтор патента США № 2,292,387 (1942) на систему секретной связи с перестройкой частот — предшественницу Bluetooth и Wi-Fi.",
    originNote: "Родилась в Вене в ассимилированной еврейской семье Эмиля Кислера и Гертруды Лихтвиц; помогла матери бежать от нацистов в США.",
    sources: ["U.S. Patent 2,292,387 (1942)", "National Inventors Hall of Fame (2014)"],
  },
  {
    id: "vm_kafka",
    dossierNumber: "Досье № 004",
    title: "Кто я? — Рисунок тушью на полях тетради",
    difficulty: "высокая",
    intro: "Перед тобой подлинный рисунок автора (ок. 1911 г.), а не фотография. Пройди пять улик, чтобы установить его имя.",
    clues: [
      {
        number: 1,
        title: "Улика № 1 — тонкая линия пером",
        description: "Этот угловатый выразительный набросок тушью сделан самим автором на свободном листке около 1911 года.",
        imageUrl: "/media/derived/archive_satire/kafka_self_portrait_1911.jpg",
        imageAlt: "Увеличенный фрагмент рисунка тушью",
        objectPosition: "32% 45%",
        zoomScale: 2.5,
        detailBadge: "Набросок: левый край",
      },
      {
        number: 2,
        title: "Улика № 2 — силуэт за письменным столом",
        description: "На рисунке угадывается фигура, будто сжавшаяся под тяжестью бесконечных папок и бюрократии.",
        imageUrl: "/media/derived/archive_satire/kafka_self_portrait_1911.jpg",
        imageAlt: "Центральный фрагмент автопортрета",
        objectPosition: "55% 48%",
        zoomScale: 2.1,
        detailBadge: "Набросок: центр",
      },
      {
        number: 3,
        title: "Улика № 3 — Прага, страховое ведомство",
        description: "Днём этот юрист готовил чертежи безопасных строгальных станков, чтобы спасать пальцы рабочих от травм.",
        imageUrl: "/media/derived/archive_satire/kafka_photo_1923.jpg",
        imageAlt: "Нижний фрагмент одежды на снимке 1923 года",
        objectPosition: "50% 82%",
        zoomScale: 2.6,
        detailBadge: "Фрагмент: костюм 1923 г.",
      },
      {
        number: 4,
        title: "Улика № 4 — идиш и иврит",
        description: "В зрелые годы он страстно увлёкся восточноевропейским театром на идише, а с 1917 года изучал иврит.",
        imageUrl: "/media/derived/archive_satire/kafka_self_portrait_1911.jpg",
        imageAlt: "Общий вид автопортрета тушью 1911 года",
        objectPosition: "50% 50%",
        zoomScale: 1.05,
        detailBadge: "Весь автопортрет",
      },
      {
        number: 5,
        title: "Улика № 5 — «Процесс», «Замок», «Превращение»",
        description: "Он завещал сжечь свои рукописи, но друг сохранил их — и они стали символом литературы XX века.",
        imageUrl: "/media/derived/archive_satire/kafka_photo_1923.jpg",
        imageAlt: "Приближённый фрагмент снимка",
        objectPosition: "50% 35%",
        zoomScale: 1.65,
        detailBadge: "Финальная улика",
      },
    ],
    options: ["Стефан Цвейг", "Йозеф Рот", "Франц Кафка", "Вальтер Беньямин"],
    correctIndex: 2,
    personId: "JCWC-0367",
    personName: "Франц Кафка",
    years: "1883–1924",
    revealImageUrl: "/media/derived/archive_satire/kafka_photo_1923.jpg",
    revealCredit: "Прижизненное фото, 1923–1924 · Public domain",
    summary: "Один из ключевых писателей-модернистов XX века, автор повести «Превращение» и романов «Процесс» и «Замок», а также новаторского отчёта по технике безопасности (1909).",
    originNote: "Родился в еврейской семье Германа Кафки и Юлии Лёви в Праге (еврейское имя Аншел); изучал иврит и интересовался культурой на идише.",
    sources: ["Encyclopaedia Britannica", "YIVO Encyclopedia of Jews in Eastern Europe"],
  },
  {
    id: "vm_sholem",
    dossierNumber: "Досье № 005",
    title: "Кто я? — Газетный набросок 1916 года и усы",
    difficulty: "средняя",
    intro: "Угадай великого писателя и сатирика по старому рисунку его героя, титульному листу книги и фрагментам портрета.",
    clues: [
      {
        number: 1,
        title: "Улика № 1 — озорная улыбка на газетном рисунке",
        description: "Этот персонаж-подросток из газетной карикатуры 1916 года — сын кантора, рассказавший историю эмиграции в Америку.",
        imageUrl: "/media/derived/archive_satire/sholem_motl_cartoon_1916.jpg",
        imageAlt: "Крупный план лица мальчика на рисунке 1916 года",
        objectPosition: "50% 35%",
        zoomScale: 2.1,
        detailBadge: "Карикатура 1916 г.",
      },
      {
        number: 2,
        title: "Улика № 2 — буквы на старой книге",
        description: "Присмотрись к переплёту рядом с портретом: книга напечатана на языке, который автор превратил в мировую классику.",
        imageUrl: "/media/derived/archive_satire/sholem_photo.jpg",
        imageAlt: "Фрагмент старого издания рядом с фото",
        objectPosition: "22% 52%",
        zoomScale: 2.1,
        detailBadge: "Фрагмент: обложка книги",
      },
      {
        number: 3,
        title: "Улика № 3 — пенсне и добрые усы",
        description: "Его псевдоним звучит точно как традиционное еврейское приветствие — «Мир вам!».",
        imageUrl: "/media/derived/archive_satire/sholem_photo.jpg",
        imageAlt: "Увеличенный фрагмент нижней части лица и усов",
        objectPosition: "72% 58%",
        zoomScale: 2.5,
        detailBadge: "Фрагмент: усы и очки",
      },
      {
        number: 4,
        title: "Улика № 4 — Нью-Йорк, май 1916 года",
        description: "Проводить этого писателя в последний путь в Нью-Йорке вышли свыше ста тысяч благодарных читателей.",
        imageUrl: "/media/derived/archive_satire/sholem_motl_cartoon_1916.jpg",
        imageAlt: "Нижняя часть карикатуры 1916 года",
        objectPosition: "50% 72%",
        zoomScale: 1.8,
        detailBadge: "Фрагмент: подпись рисунка",
      },
      {
        number: 5,
        title: "Улика № 5 — Тевье-молочник",
        description: "Его рассказы о деревенском молочнике позже легли в основу легендарного бродвейского мюзикла «Скрипач на крыше».",
        imageUrl: "/media/derived/archive_satire/sholem_photo.jpg",
        imageAlt: "Архивный снимок и книга",
        objectPosition: "50% 45%",
        zoomScale: 1.15,
        detailBadge: "Финальная улика",
      },
    ],
    options: ["Менделе Мойхер-Сфорим", "Шолом-Алейхем", "Ицхок-Лейбуш Перец", "Исаак Башевис Зингер"],
    correctIndex: 1,
    personId: "JCWC-0350",
    personName: "Шолом-Алейхем",
    years: "1859–1916",
    revealImageUrl: "/media/derived/archive_satire/sholem_photo.jpg",
    revealCredit: "Архивное фото и издание · Public domain",
    summary: "Классик новой литературы на языке идиш, создатель Тевье-молочника, Менахем-Мендла и мальчика Мотла.",
    originNote: "Родился в традиционной еврейской семье Рабинович в Переяславе, учился в хедере и служил казённым раввином в Лубнах (1880–1883).",
    sources: ["YIVO Encyclopedia of Jews in Eastern Europe", "Encyclopaedia Judaica, 2nd ed."],
  },
];

export const VISUAL_CLUE_MYSTERIES: VisualClueMystery[] = [
  ...VISUAL_CLUE_MYSTERIES_CORE,
  ...VISUAL_CLUE_MYSTERIES_EXTRA,
];
