// ============================================================================
// VERIFIED DATA FOR:
// 1. Детективное расследование (Detective Investigation Case Files)
// 2. Ребусы (Visual Rebus Puzzles)
// Every case, fact, image, and answer is grounded in verified JCWC records.
// ============================================================================

export interface CaseDocument {
  id: string;
  title: string;
  datePlace: string;
  archiveTag: string;
  excerpt: string;
  analysisHint: string;
}

export interface CasePhotoEvidence {
  id: string;
  imageUrl: string;
  captionBeforeSolve: string;
  captionAfterSolve: string;
  isAiReconstruction: boolean;
  licenseNote: string;
}

export interface CaseWitness {
  id: string;
  name: string;
  role: string;
  era: string;
  testimony: string;
}

export interface CaseQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface InvestigationCase {
  id: string;
  caseNumber: string;
  title: string;
  era: string;
  region: string;
  difficulty: "Историк" | "Детектив" | "Эксперт";
  brief: string;
  personId: string;
  personName: string;
  revealPortraitUrl: string;
  revealPortraitIsAi: boolean;
  revealPortraitLicense: string;
  documents: CaseDocument[];
  photos: CasePhotoEvidence[];
  witnesses: CaseWitness[];
  questions: CaseQuestion[];
  finalResolution: string;
  sources: string[];
}

export const INVESTIGATION_CASES: InvestigationCase[] = [
  {
    id: "case_avicebron",
    caseNumber: "ДЕЛО № 01",
    title: "Тайна «Авицеброна»: восемь веков под чужим именем",
    era: "XI–XIX века",
    region: "Аль-Андалус (Испания) → Толедо → Париж",
    difficulty: "Эксперт",
    brief:
      "Почти восемь столетий в университетах Европы читали и обсуждали трактат Fons Vitae («Источник жизни») некоего «Авицеброна». С ним спорил Фома Аквинский, считая его мусульманином или христианином. Лишь в 1846 году в Париже архивная находка перевернула историю философии. Изучите документы, улики и свидетельства — и раскройте истинную личность автора.",
    personId: "JCWC-0013",
    personName: "Соломон ибн Габироль",
    revealPortraitUrl: "/media/derived/webp/portraits/JQV-PRT-0003_tablet_768w.webp",
    revealPortraitIsAi: false,
    revealPortraitLicense: "Архив · Wikimedia Commons (памятник в Малаге)",
    documents: [
      {
        id: "doc-1",
        title: "Латинская рукопись Fons Vitae («Источник жизни»)",
        datePlace: "Толедо, XII век (перевод с утраченного арабского оригинала)",
        archiveTag: "Схоластический кодекс",
        excerpt:
          "Философский диалог Учителя и Ученика об «универсальном гилеморфизме» — учении о том, что даже духовные субстанции состоят из материи и формы. В тексте нет ни одной цитаты из Библии, Талмуда или Корана.",
        analysisHint: "Отсутствие религиозных цитат скрыло происхождение автора от европейских читателей на 800 лет.",
      },
      {
        id: "doc-2",
        title: "Еврейский конспект Шем-Това ибн Фалакеры (XIII в.)",
        datePlace: "Национальная библиотека Франции, Париж, 1846",
        archiveTag: "Архивная находка",
        excerpt:
          "В парижском фонде еврейских рукописей найден перевод-конспект арабского трактата «Мекор Хаим» («Источник жизни»). Сопоставление глав слово в слово совпало с латинским текстом Fons Vitae.",
        analysisHint: "В еврейской рукописи указано подлинное имя автора из Малаги, искажённое в латыни как «Avicebron».",
      },
      {
        id: "doc-3",
        title: "Литургический сборник Йом-Кипура («Кетер Малхут»)",
        datePlace: "Сефардская традиция, с XI века",
        archiveTag: "Поэтический источник",
        excerpt:
          "Величественная философская поэма на иврите «Венец царства» («Кетер Малхут»), сочетающая астрономию, космологию и молитву. Автор родился в Малаге около 1021 года.",
        analysisHint: "Пока в Европе спорили об «Авицеброне», в синагогах веками читали стихи того же самого человека.",
      },
    ],
    photos: [
      {
        id: "ph-1",
        imageUrl: "/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
        captionBeforeSolve: "Архитектурная среда Аль-Андалуса (Испания XI века) — культурный контекст фигуранта.",
        captionAfterSolve: "Аль-Андалус — родина Соломона ибн Габироля (Малага, Сарагоса, Валенсия).",
        isAiReconstruction: false,
        licenseNote: "Архивный материал · Public Domain / Wikimedia",
      },
    ],
    witnesses: [
      {
        id: "w-1",
        name: "Фома Аквинский",
        role: "Доминиканский теолог и схоласт",
        era: "XIII век",
        testimony:
          "В своих трудах активно цитировал «Авицеброна» и критиковал его идею материальности духовных существ, не подозревая, что спорит с еврейским поэтом из Малаги.",
      },
      {
        id: "w-2",
        name: "Соломон Мунк",
        role: "Востоковед и исследователь рукописей",
        era: "Париж, 1846 год",
        testimony:
          "Изучив рукопись Шем-Това ибн Фалакеры в Париже, документально доказал в 1846 году (и в труде Mélanges de philosophie juive et arabe, 1859), что латинское имя Avicebron — это искажённая транскрипция фамилии ибн Габироль.",
      },
    ],
    questions: [
      {
        id: "q1",
        prompt: "1. Кто на самом деле скрывался под латинским именем «Авицеброн»?",
        options: [
          "Маймонид (Моше бен Маймон)",
          "Соломон ибн Габироль",
          "Шмуэль ха-Нагид",
          "Авраам ибн Эзра",
        ],
        correctIndex: 1,
        explanation: "Соломон ибн Габироль (ок. 1021 – ок. 1058) — поэт и неоплатонический философ из Малаги.",
      },
      {
        id: "q2",
        prompt: "2. Почему Европа почти 800 лет не знала, что автор Fons Vitae — еврейский мыслитель?",
        options: [
          "Книга была запрещена к печати до XIX века",
          "В латинском переводе не было библейских/талмудических цитат, а фамилия была искажена до Avicebron",
          "Он сам официально принял ислам в Толедо",
          "Рукопись хранилась в закрытом архиве Багдада",
        ],
        correctIndex: 1,
        explanation: "Ибн Габироль построил диалог исключительно на доводах разума, а арабский оригинал был утрачен.",
      },
      {
        id: "q3",
        prompt: "3. Как именно была раскрыта эта историческая тайна в 1846 году?",
        options: [
          "При раскопках в Малаге нашли его дневник",
          "Соломон Мунк в Париже сопоставил латинский Fons Vitae с еврейским конспектом Шем-Това ибн Фалакеры",
          "Ватикан рассекретил переписку Фомы Аквинского",
          "Нашли автограф на полях Корана в Кордове",
        ],
        correctIndex: 1,
        explanation: "Сопоставление латинского текста с еврейским переводом «Мекор Хаим» дало неопровержимое доказательство.",
      },
    ],
    finalResolution:
      "Дело закрыто! Соломон ибн Габироль (ок. 1021 – ок. 1058) оказался одновременно классиком синагогальной поэзии («Кетер Малхут») и «Авицеброном», сформировавшим споры европейской схоластики XIII века.",
    sources: [
      "Stanford Encyclopedia of Philosophy — Solomon Ibn Gabirol [Avicebron]",
      "Encyclopaedia Judaica, 2nd ed.",
      "S. Munk, Mélanges de philosophie juive et arabe (1859)",
    ],
  },
  {
    id: "case_ancona_boycott",
    caseNumber: "ДЕЛО № 02",
    title: "Бойкот порта Анкона (1556): кто бросил вызов Папской области?",
    era: "XVI век (Раннее Новое время)",
    region: "Лиссабон → Антверпен → Феррара → Константинополь",
    difficulty: "Детектив",
    brief:
      "Весной 1556 года в итальянском порту Анкона были казнены португальские конверсос. Вскоре торговые суда Леванта неожиданно перестали заходить в Анкону и повернули в соседний порт Пезаро. За этой беспрецедентной экономической блокадой стояла одна женщина, которую современники называли просто La Señora. Соберите улики и установите все факты.",
    personId: "JCWC-0024",
    personName: "Грация Мендес Наси",
    revealPortraitUrl: "/media/derived/webp/portraits/JQV-PRT-0005_tablet_768w.webp",
    revealPortraitIsAi: false,
    revealPortraitLicense: "Архив · Портретная медаль Пасторино де Пасторини (XVI в.)",
    documents: [
      {
        id: "doc-a1",
        title: "Донесение из порта Анкона (1556)",
        datePlace: "Папская область, 1556 год",
        archiveTag: "Торговая хроника",
        excerpt:
          "После казни около двух десятков португальских конверсос по приказу папы Павла IV из Константинополя пришло воззвание к купцам Османской империи полностью бойкотировать Анкону и перевести грузы в Пезаро.",
        analysisHint: "Это один из первых в мировой истории скоординированных международных экономических бойкотов в защиту преследуемых.",
      },
      {
        id: "doc-a2",
        title: "Кредитные книги дома Мендес-Бенвенисте",
        datePlace: "Лиссабон / Антверпен, 1535–1545",
        archiveTag: "Банковский реестр",
        excerpt:
          "После смерти мужа Франсишку Мендеса (1535) и деверя Диогу вдова взяла под контроль транснациональную торговую империю пряностей и банковских векселей, использовав флот для тайной эвакуации сотен семей конверсос от инквизиции.",
        analysisHint: "В Европе её знали под крещёным именем Беатрис де Луна, но в Ферраре она открыто вернулась к иудаизму.",
      },
      {
        id: "doc-a3",
        title: "Фирман об аренде разрушенной Тверии",
        datePlace: "Константинополь, 1560-е годы",
        archiveTag: "Дипломатический акт",
        excerpt:
          "При дворе султана Сулеймана Великолепного она добилась долгосрочной аренды Тверии в Галилее, профинансировала восстановление городских стен и посадку тутовых деревьев для шелководства.",
        analysisHint: "Проект Тверии стал одним из самых ранних прообразов организованного переселения беженцев в Землю Израиля.",
      },
    ],
    photos: [
      {
        id: "ph-a1",
        imageUrl: "/media/derived/webp/environments/JQV-ENV-0003_tablet_768w.webp",
        captionBeforeSolve: "Ренессансная Италия XVI века — арена дипломатического и торгового противостояния.",
        captionAfterSolve: "В итальянской Ферраре донья Грасия открыто вернулась к иудаизму и поддержала издание Феррарской Библии (1553).",
        isAiReconstruction: false,
        licenseNote: "Архивный материал · Public Domain / Wikimedia",
      },
    ],
    witnesses: [
      {
        id: "w-a1",
        name: "Издатели «Феррарской Библии»",
        role: "Сефардские типографы",
        era: "Феррара, 1553 год",
        testimony:
          "Посвятили своё знаменитое издание Библии на испанском языке (ладино) покровительнице общины — донье Грасии, прибывшей из Антверпена и Венеции.",
      },
      {
        id: "w-a2",
        name: "Купцы Леванта",
        role: "Торговцы Константинополя и Салоник",
        era: "1556 год",
        testimony:
          "Свидетельствовали о её беспрецедентном авторитете: она вела переговоры напрямую с венецианским сенатом и османским двором Сулеймана Великолепного.",
      },
    ],
    questions: [
      {
        id: "qa1",
        prompt: "1. Кто скрывалась за титулом La Señora и возглавила торговый бойкот Анконы?",
        options: [
          "Дольче из Вормса",
          "Грация Мендес Наси (Беатрис де Луна)",
          "Береника Киликийская",
          "Гликель из Хамельна",
        ],
        correctIndex: 1,
        explanation: "Грация Мендес Наси (1510–1569) — банкир, дипломат и лидер сефардской диаспоры XVI века.",
      },
      {
        id: "qa2",
        prompt: "2. Какую тайную гуманитарную операцию она финансировала из Антверпена?",
        options: [
          "Строительство университета в Саламанке",
          "Сеть спасения сотен семей конверсос от португальской и испанской инквизиции",
          "Экспедицию в Южную Америку",
          "Выкуп библиотеки Александрии",
        ],
        correctIndex: 1,
        explanation: "Её торговые корабли и агенты действовали как «подпольная железная дорога» XVI века.",
      },
      {
        id: "qa3",
        prompt: "3. Какой город в Земле Израиля она взяла в аренду у султана Сулеймана Великолепного?",
        options: ["Хайфу", "Тверию", "Яффо", "Хеврон"],
        correctIndex: 1,
        explanation: "В Тверии на её средства восстановили стены и заложили тутовые плантации для шелководства.",
      },
    ],
    finalResolution:
      "Дело закрыто! Грация Мендес Наси (1510–1569) превратила финансовую империю в инструмент спасения беженцев, организовала первый в истории международный торговый бойкот (Анкона, 1556) и профинансировала возрождение Тверии.",
    sources: [
      "Jewish Women's Archive — Gracia Mendes Nasi",
      "Jewish Virtual Library — Doña Gracia Nasi",
      "C. Roth, Doña Gracia of the House of Nasi (1948)",
    ],
  },
  {
    id: "case_pallache",
    caseNumber: "ДЕЛО № 03",
    title: "Суд в Англии: пират или посланник султана?",
    era: "Начало XVII века (1610–1616)",
    region: "Фес (Марокко) → Гаага / Амстердам → Плимут",
    difficulty: "Историк",
    brief:
      "В 1614 году испанский посол в Англии добился ареста капитана вооружённого корабля по обвинению в пиратстве против испанского флота. Однако на суде выяснилось, что обвиняемый — сын раввина из Феса, дипломат марокканского султана и близкий союзник нидерландского принца. Разберите архивные улики и отделите факты от мифов.",
    personId: "JCWC-0026",
    personName: "Самуэль Паллаче",
    revealPortraitUrl: "/media/derived/webp/portraits/JQV-PRT-0006_tablet_768w.webp",
    revealPortraitIsAi: true,
    revealPortraitLicense: "Художественная AI-реконструкция (JQV-GAM-0002) · прижизненный портрет отсутствует",
    documents: [
      {
        id: "doc-p1",
        title: "Мароккано-нидерландский договор 1610 года",
        datePlace: "Гаага, 24 декабря 1610",
        archiveTag: "Дипломатический трактат",
        excerpt:
          "Один из первых в истории формальных союзных договоров о торговле, мореплавании и обороне между европейским христианским государством (Республикой Соединённых провинций) и мусульманским государством (султанатом Саадитов).",
        analysisHint: "Обе державы объединяла борьба против Испанской империи.",
      },
      {
        id: "doc-p2",
        title: "Каперский патент и протокол ареста в Плимуте",
        datePlace: "Англия, 1614–1615",
        archiveTag: "Судебное досье",
        excerpt:
          "Захватив испанские торговые призы, капитан зашёл в английский порт, где испанский посол потребовал казнить его как пирата. Суд рассмотрел его дипломатические верительные грамоты и вмешательство принца Морица Оранского.",
        analysisHint: "Между пиратом и капером (действующим по государственному патенту) существовала чёткая юридическая разница.",
      },
    ],
    photos: [
      {
        id: "ph-p1",
        imageUrl: "/media/derived/webp/environments/JQV-ENV-0004_tablet_768w.webp",
        captionBeforeSolve: "Морская гавань и флот Нидерландов XVII века — театр событий дела.",
        captionAfterSolve: "Гавань Нидерландов, откуда действовал дипломат и капер Самуэль Паллаче.",
        isAiReconstruction: false,
        licenseNote: "Архивный материал · Public Domain / Wikimedia",
      },
    ],
    witnesses: [
      {
        id: "w-p1",
        name: "Принц Мориц Оранский",
        role: "Штатгальтер Нидерландов",
        era: "Гаага, февраль 1616",
        testimony:
          "Поддержал снятие обвинений в английском суде, а в феврале 1616 года лично присутствовал на похоронах фигуранта в Гааге вместе с городскими старейшинами.",
      },
      {
        id: "w-p2",
        name: "Сефардская община Амстердама",
        role: "Первые миньяны Нидерландов",
        era: "Начало XVII века",
        testimony:
          "Зафиксировала участие семьи Паллаче (выходцев из Испании через марокканский Фес) в становлении первых молитвенных собраний Амстердама и захоронение на кладбище Бет-Хаим.",
      },
    ],
    questions: [
      {
        id: "qp1",
        prompt: "1. Кто был главным фигурантом этого «дела трёх миров»?",
        options: [
          "Авраам Закуто",
          "Самуэль Паллаче",
          "Вениамин Тудельский",
          "Хасдай ибн Шапрут",
        ],
        correctIndex: 1,
        explanation: "Самуэль Паллаче (ок. 1550–1616) — марокканский дипломат, купец и капер.",
      },
      {
        id: "qp2",
        prompt: "2. Чем закончился суд в Англии по обвинению в пиратстве?",
        options: [
          "Смертным приговором в Тауэре",
          "Обвинения были сняты благодаря дипломатическому статусу и заступничеству принца Морица Оранского",
          "Выдачей в Мадрид",
          "Побегом на угнанном фрегате",
        ],
        correctIndex: 1,
        explanation: "Легенда о «побеге из Тауэра» — миф; суд снял обвинения законным путём.",
      },
      {
        id: "qp3",
        prompt: "3. Чем исторически знаменит договор 1610 года, к которому он привёл?",
        options: [
          "Это был первый торговый договор Испании и Англии",
          "Один из первых формальных союзов между христианской европейской республикой и мусульманским государством",
          "Он запретил каперство во всём Атлантическом океане",
          "Он передал Марокко под власть Нидерландов",
        ],
        correctIndex: 1,
        explanation: "Договор 1610 года соединил Республику Соединённых провинций и Марокко против общего соперника — Испании.",
      },
    ],
    finalResolution:
      "Дело закрыто! Самуэль Паллаче (ок. 1550–1616) вошёл в научную историю как «Человек трёх миров» — исламского, протестантского и католического.",
    sources: [
      "M. García-Arenal & G. Wiegers, A Man of Three Worlds (Johns Hopkins Univ. Press, 2003)",
      "Encyclopaedia Judaica, 2nd ed. — Pallache",
    ],
  },
];

// ============================================================================
// РЕБУСЫ — VISUAL REBUS PUZZLES
// ============================================================================

export interface RebusTile {
  kind: "picture" | "text" | "op";
  symbol?: string;        // emoji / pictogram
  baseWord?: string;      // revealed ONLY on hint (e.g. "СПИНА")
  dropLeft?: number;      // leading commas ','
  dropRight?: number;     // trailing commas ','
  replaceRule?: string;   // e.g. "4=О"
  text?: string;          // plain letters or '+'
  resultChunk?: string;   // exact resulting letters for breakdown
}

export interface RebusPuzzle {
  id: string;
  pack: "persons" | "discoveries";
  answer: string;
  personId: string;
  personName: string;
  categoryHint: string;
  tiles: RebusTile[];
  breakdown: string;
  historicalFact: string;
}

export const REBUS_PUZZLES: RebusPuzzle[] = [
  // Pack 1: Личности
  {
    id: "reb-1",
    pack: "persons",
    answer: "МАЙМОНИД",
    personId: "JCWC-0017",
    personName: "Маймонид (Моше бен Маймон)",
    categoryHint: "Средневековый врач и философ (8 букв)",
    tiles: [
      { kind: "picture", symbol: "🌸", baseWord: "МАЙ", resultChunk: "МАЙ" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🪙", baseWord: "МОНЕТА", dropRight: 3, resultChunk: "МОН" },
      { kind: "op", text: "+" },
      { kind: "text", text: "ИД", resultChunk: "ИД" },
    ],
    breakdown: "МАЙ (весенний месяц) + МОН(ета) без 3 букв + ИД = МАЙМОНИД.",
    historicalFact: "Придворный врач династии Саладина в Каире, автор 10 медицинских трактатов и «Путеводителя растерянных».",
  },
  {
    id: "reb-2",
    pack: "persons",
    answer: "СПИНОЗА",
    personId: "JCWC-0030",
    personName: "Барух Спиноза",
    categoryHint: "Нидерландский философ XVII века (7 букв)",
    tiles: [
      { kind: "picture", symbol: "🪑", baseWord: "СПИНА", dropRight: 1, resultChunk: "СПИН" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🐐", baseWord: "КОЗА", dropLeft: 1, resultChunk: "ОЗА" },
    ],
    breakdown: "СПИН(а) без 1 буквы в конце + (к)ОЗА без 1 буквы в начале = СПИНОЗА.",
    historicalFact: "Барух Спиноза (1632–1677) написал «Этику» и зарабатывал на жизнь шлифовкой оптических линз.",
  },
  {
    id: "reb-3",
    pack: "persons",
    answer: "АРЕНДТ",
    personId: "JCWC-0081",
    personName: "Ханна Арендт",
    categoryHint: "Политический философ XX века (6 букв)",
    tiles: [
      { kind: "picture", symbol: "🔑", baseWord: "АРЕНДА", dropRight: 1, resultChunk: "АРЕНД" },
      { kind: "op", text: "+" },
      { kind: "text", text: "Т", resultChunk: "Т" },
    ],
    breakdown: "АРЕНД(а) без последней буквы + Т = АРЕНДТ.",
    historicalFact: "Автор «Истоков тоталитаризма» (1951) и концепции «банальности зла» («Эйхман в Иерусалиме», 1963).",
  },
  {
    id: "reb-4",
    pack: "persons",
    answer: "ВЕРТОВ",
    personId: "JCWC-0074",
    personName: "Дзига Вертов",
    categoryHint: "Советский кинорежиссёр-авангардист (6 букв)",
    tiles: [
      { kind: "picture", symbol: "🏔️", baseWord: "ВЕРХ", dropRight: 1, resultChunk: "ВЕР" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "👍", baseWord: "ТОВ (טוב)", resultChunk: "ТОВ" },
    ],
    breakdown: "ВЕР(х) без последней буквы + ТОВ («хорошо» на иврите) = ВЕРТОВ.",
    historicalFact: "Давид Кауфман (Дзига Вертов) снял легендарный фильм «Человек с киноаппаратом» (1929).",
  },
  {
    id: "reb-5",
    pack: "persons",
    answer: "ФИЛОН",
    personId: "JCWC-0002",
    personName: "Филон Александрийский",
    categoryHint: "Античный философ из Александрии (5 букв)",
    tiles: [
      { kind: "picture", symbol: "🦉", baseWord: "ФИЛИН", replaceRule: "4=О", resultChunk: "ФИЛОН" },
    ],
    breakdown: "В слове ФИЛИН замените 4-ю букву (И) на О → ФИЛОН.",
    historicalFact: "Филон Александрийский (ок. 20 до н. э. – ок. 50 н. э.) создал учение о Логосе, соединив платонизм и библейскую традицию.",
  },

  // Pack 2: Открытия и понятия
  {
    id: "reb-6",
    pack: "discoveries",
    answer: "АСТРОЛЯБИЯ",
    personId: "JCWC-0022",
    personName: "Авраам Закуто",
    categoryHint: "Навигационный прибор XV века (10 букв)",
    tiles: [
      { kind: "picture", symbol: "🌸", baseWord: "АСТРА", dropRight: 1, resultChunk: "АСТР" },
      { kind: "op", text: "+" },
      { kind: "text", text: "О", resultChunk: "О" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🎵", baseWord: "ЛЯ", resultChunk: "ЛЯ" },
      { kind: "op", text: "+" },
      { kind: "text", text: "БИЯ", resultChunk: "БИЯ" },
    ],
    breakdown: "АСТР(а) + О + ЛЯ (нота) + БИЯ = АСТРОЛЯБИЯ.",
    historicalFact: "Авраам Закуто усовершенствовал металлическую морскую астролябию, заменив неточные деревянные приборы.",
  },
  {
    id: "reb-7",
    pack: "discoveries",
    answer: "АЦИКЛОВИР",
    personId: "JCWC-0089",
    personName: "Гертруда Белл Элайон",
    categoryHint: "Первый избирательный противовирусный препарат (9 букв)",
    tiles: [
      { kind: "text", text: "А", resultChunk: "А" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🔄", baseWord: "ЦИКЛ", resultChunk: "ЦИКЛ" },
      { kind: "op", text: "+" },
      { kind: "text", text: "О", resultChunk: "О" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🦠", baseWord: "ВИРУС", dropRight: 2, resultChunk: "ВИР" },
    ],
    breakdown: "А + ЦИКЛ + О + ВИР(ус) без 2 букв = АЦИКЛОВИР.",
    historicalFact: "Создан Гертрудой Элайон (Нобелевская премия 1988 г.) с помощью рационального дизайна лекарств.",
  },
  {
    id: "reb-8",
    pack: "discoveries",
    answer: "БАНАЛЬНОСТЬ",
    personId: "JCWC-0081",
    personName: "Ханна Арендт",
    categoryHint: "Первое слово знаменитой философской формулы 1963 года (11 букв)",
    tiles: [
      { kind: "picture", symbol: "🍌", baseWord: "БАНАН", dropRight: 1, resultChunk: "БАНА" },
      { kind: "op", text: "+" },
      { kind: "text", text: "ЛЬ", resultChunk: "ЛЬ" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "👃", baseWord: "НОС", resultChunk: "НОС" },
      { kind: "op", text: "+" },
      { kind: "text", text: "ТЬ", resultChunk: "ТЬ" },
    ],
    breakdown: "БАНА(н) без 1 буквы + ЛЬ + НОС + ТЬ = БАНАЛЬНОСТЬ («банальность зла»).",
    historicalFact: "Ханна Арендт ввела формулу «банальность зла» в книге «Эйхман в Иерусалиме» (1963).",
  },
  {
    id: "reb-9",
    pack: "discoveries",
    answer: "КИНОГЛАЗ",
    personId: "JCWC-0074",
    personName: "Дзига Вертов",
    categoryHint: "Знаменитая теория документального кино 1920-х годов (8 букв)",
    tiles: [
      { kind: "picture", symbol: "🎬", baseWord: "КИНО", resultChunk: "КИНО" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "👁️", baseWord: "ГЛАЗ", resultChunk: "ГЛАЗ" },
    ],
    breakdown: "КИНО + ГЛАЗ = КИНОГЛАЗ.",
    historicalFact: "Концепция Дзиги Вертова, провозгласившая камеру инструментом фиксации «жизни врасплох» без театральной постановки.",
  },
  {
    id: "reb-10",
    pack: "discoveries",
    answer: "АЛХИМИЯ",
    personId: "JCWC-0006",
    personName: "Мария Профетисса",
    categoryHint: "Древняя наука, из которой родилась водяная баня bain-marie (7 букв)",
    tiles: [
      { kind: "picture", symbol: "💎", baseWord: "АЛМАЗ", dropRight: 3, resultChunk: "АЛ" },
      { kind: "op", text: "+" },
      { kind: "picture", symbol: "🧪", baseWord: "ХИМИЯ", resultChunk: "ХИМИЯ" },
    ],
    breakdown: "АЛ(маз) без 3 букв + ХИМИЯ = АЛХИМИЯ.",
    historicalFact: "Мария Профетисса (Александрия, I–III вв. н. э.) — одна из первых известных женщин-алхимиков, изобретательница водяной бани bain-marie.",
  },
];
