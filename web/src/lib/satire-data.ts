// ============================================================================
// VERIFIED DATA FOR:
// Документальная сатира и шаржи (Documentary Satire & Editorial Caricatures)
// Every entry is grounded in verified JCWC records in web/var/jhq.db.
// ============================================================================

export type SatireSection = "science" | "literature" | "cinema_comics";

export type CaricatureArtId =
  | "einstein_fridge"
  | "freud_calendar"
  | "feynman_ice"
  | "kafka_blueprint"
  | "groucho_letter"
  | "lamarr_piano"
  | "siegel_check"
  | "stan_lee_pen"
  | "sholem_fiddle"
  | "shaprut_scales";

export interface SatireCard {
  id: string;
  issueNumber: string;
  section: SatireSection;
  sectionLabel: string;
  artId: CaricatureArtId;
  /** Optional real historical caricature / magazine cover shown BEFORE answering */
  caricatureImageUrl?: string;
  caricatureCredit?: string;
  caricatureIsAi?: boolean;
  /** Optional real archival photo / portrait revealed AFTER answering */
  revealPhotoUrl?: string;
  revealPhotoCredit?: string;
  revealPhotoIsAi?: boolean;
  newspaperHeading: string;
  caption: string;
  feuilleton: string;
  hints: [string, string];
  options: [string, string, string, string];
  correctIndex: number;
  personId: string;
  personName: string;
  years: string;
  era: string;
  documentaryFact: string;
  originNote: string;
  sources: string[];
}

export const SATIRE_CARDS: SatireCard[] = [
  {
    id: "satire_einstein_fridge",
    issueNumber: "ВЫПУСК № 01",
    section: "science",
    sectionLabel: "Наука и патенты",
    artId: "einstein_fridge",
    caricatureImageUrl: "/media/derived/archive_satire/einstein_caricature_hirshman.jpg",
    caricatureCredit: "Архивная карикатура Лу Хиршмана · Wikimedia Commons (CC BY-SA 4.0)",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/webp/portraits/JQV-PRT-0077_tablet_768w.webp",
    revealPhotoCredit: "Архивное фото · Public domain (JQV-PRT-0077)",
    revealPhotoIsAi: false,
    newspaperHeading: "ПАТЕНТНЫЙ ВЕСТНИК · БЕРЛИН, 1930",
    caption: "«Когда искривление пространства-времени уже доказано, самое время починить домашний холодильник»",
    feuilleton:
      "Один из величайших теоретиков космоса неожиданно оставил уравнения Вселенной, чтобы вместе с коллегой запатентовать безопасный бытовой холодильник без движущихся деталей — после того как прочитал в газете о семье, отравившейся утечкой хладагента.",
    hints: [
      "XX век · Германия / Швейцария / США · физик-теоретик и нобелевский лауреат 1921 года.",
      "Автор специальной и общей теорий относительности и формулы E = mc².",
    ],
    options: [
      "Нильс Бор",
      "Альберт Эйнштейн",
      "Роберт Оппенгеймер",
      "Макс Борн",
    ],
    correctIndex: 1,
    personId: "JCWC-0065",
    personName: "Альберт Эйнштейн",
    years: "1879–1955",
    era: "XX век",
    documentaryFact:
      "В 1930 году Альберт Эйнштейн и венгерский физик Лео Силард получили патент США № 1,781,541 на безопасный абсорбционный холодильник без движущихся частей и токсичных утечек.",
    originNote:
      "Родился в ашкеназской еврейской семье в Ульме; открыто идентифицировал себя как светского еврея, участвовал в основании Еврейского университета в Иерусалиме и завещал ему свой архив.",
    sources: [
      "NobelPrize.org (официальная биография лауреата 1921 г.)",
      "Архив Альберта Эйнштейна в Еврейском университете в Иерусалиме",
      "Pais, A. Subtle Is the Lord (Oxford University Press, 1982)",
    ],
  },
  {
    id: "satire_freud_1900",
    issueNumber: "ВЫПУСК № 02",
    section: "science",
    sectionLabel: "Наука и патенты",
    artId: "freud_calendar",
    caricatureImageUrl: "/media/derived/archive_satire/freud_time_1924.jpg",
    caricatureCredit: "Обложка журнала TIME, 27 окт. 1924 · Public domain",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/freud_photo_1921.jpg",
    revealPhotoCredit: "Фото Макса Хальберштадта, ок. 1921 · Public domain",
    revealPhotoIsAi: false,
    newspaperHeading: "КНИЖНОЕ ОБОЗРЕНИЕ · ВЕНА, НОЯБРЬ 1899",
    caption: "«Книга вышла в ноябре 1899-го, но автор велел перевести календарь прямо в XX век»",
    feuilleton:
      "Венский врач был настолько уверен, что его трактат о снах откроет новую эпоху, что попросил издателя поставить на титульном листе дату «1900». Ирония истории: первый тираж в 600 экземпляров после такого громкого жеста распродавался целых восемь лет.",
    hints: [
      "Рубеж XIX–XX веков · Австро-Венгрия / Великобритания · невролог и психиатр.",
      "Основатель психоанализа и автор книги «Толкование сновидений».",
    ],
    options: [
      "Зигмунд Фрейд",
      "Альфред Адлер",
      "Виктор Франкл",
      "Чезаре Ломброзо",
    ],
    correctIndex: 0,
    personId: "JCWC-0251",
    personName: "Зигмунд Фрейд",
    years: "1856–1939",
    era: "XX век",
    documentaryFact:
      "«Толкование сновидений» вышло 4 ноября 1899 года, но издатель по желанию Фрейда указал на обложке «1900», чтобы символически открыть новый век; первые 600 экземпляров разошлись лишь за восемь лет.",
    originNote:
      "Родился в еврейской семье Якоба Фрейда и Амалии Натансон (еврейское имя Шломо); оставаясь нерелигиозным, подчёркивал свою еврейскую идентичность и состоял в венской ложе «Бней-Брит».",
    sources: [
      "Encyclopaedia Judaica, 2nd ed., статья «Freud, Sigmund»",
      "Encyclopædia Britannica, статья «Sigmund Freud»",
    ],
  },
  {
    id: "satire_feynman_ice",
    issueNumber: "ВЫПУСК № 03",
    section: "science",
    sectionLabel: "Наука и патенты",
    artId: "feynman_ice",
    caricatureImageUrl: "/media/derived/archive_satire/feynman_los_alamos_badge.jpg",
    caricatureCredit: "Фото пропуска Лос-Аламосской лаборатории · CC0",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/feynman_photo_1984.jpg",
    revealPhotoCredit: "Фото Tamiko Thiel, 1984 · CC BY-SA 3.0",
    revealPhotoIsAi: false,
    newspaperHeading: "ХРОНИКА СЛУШАНИЙ · ВАШИНГТОН, 1986",
    caption: "«Один стакан со льдом и струбцина против сотен страниц бюрократических отчётов»",
    feuilleton:
      "Пока комиссия по расследованию космической катастрофы тонула в многотомных рапортах, этот нобелевский лауреат, обожавший играть на барабанах бонго и ради шутки вскрывавший сейфы в Лос-Аламосе, просто опустил в прямом эфире резиновое кольцо в стакан с ледяной водой.",
    hints: [
      "XX век · США · физик-теоретик, лауреат Нобелевской премии 1965 года.",
      "Создатель квантовой электродинамики и знаменитых графических диаграмм частиц.",
    ],
    options: [
      "Джон фон Нейман",
      "Мюррей Гелл-Манн",
      "Ричард Филлипс Фейнман",
      "Эдвард Теллер",
    ],
    correctIndex: 2,
    personId: "JCWC-0377",
    personName: "Ричард Филлипс Фейнман",
    years: "1918–1988",
    era: "XX век",
    documentaryFact:
      "В 1986 году на телеслушаниях комиссии по катастрофе шаттла «Челленджер» Фейнман опустил зажатое струбциной резиновое уплотнительное кольцо в стакан со льдом, наглядно показав потерю эластичности на морозе.",
    originNote:
      "Родился в светской ашкеназской еврейской семье: отец Мелвилл Фейнман эмигрировал из Минска, мать Люсиль Филлипс происходила из семьи польско-еврейских иммигрантов.",
    sources: [
      "NobelPrize.org (биография лауреата 1965 г.)",
      "Encyclopaedia Britannica, статья «Richard P. Feynman»",
      "Архив Калифорнийского технологического института (Caltech)",
    ],
  },
  {
    id: "satire_kafka_safety",
    issueNumber: "ВЫПУСК № 04",
    section: "literature",
    sectionLabel: "Литература и пресса",
    artId: "kafka_blueprint",
    caricatureImageUrl: "/media/derived/archive_satire/kafka_self_portrait_1911.jpg",
    caricatureCredit: "Собственный рисунок тушью (автопортрет), ок. 1911 · Public domain",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/kafka_photo_1923.jpg",
    revealPhotoCredit: "Прижизненное фото, 1923–1924 · Public domain",
    revealPhotoIsAi: false,
    newspaperHeading: "ПРАЖСКИЙ СТРАХОВОЙ ЛИСТОК · 1909",
    caption: "«Днём — чертежи безопасных станков, вечером — хроника бюрократического абсурда»",
    feuilleton:
      "Человек, чья фамилия стала синонимом безысходного чиновничьего кошмара, на собственной службе в страховом ведомстве оказался блестящим практиком: он составил первый в учреждении иллюстрированный инженерный отчёт о том, как спасти пальцы рабочих на строгальных станках.",
    hints: [
      "XX век · Австро-Венгрия / Прага · писатель-модернист и юрист.",
      "Автор повести «Превращение» и романов «Процесс» и «Замок».",
    ],
    options: [
      "Стефан Цвейг",
      "Франц Кафка",
      "Исаак Бабель",
      "Йозеф Рот",
    ],
    correctIndex: 1,
    personId: "JCWC-0367",
    personName: "Франц Кафка",
    years: "1883–1924",
    era: "XX век",
    documentaryFact:
      "Работая в пражском страховом ведомстве, Кафка в 1909–1910 годах подготовил новаторский технический отчёт с чертежами, убедив внедрять круглые безопасные ножевые валы вместо травмоопасных квадратных.",
    originNote:
      "Родился в еврейской семье Германа Кафки и Юлии Лёви в Праге (еврейское имя Аншел); в зрелые годы изучал иврит и увлекался восточноевропейским театром на идише.",
    sources: [
      "Encyclopaedia Britannica, статья «Franz Kafka»",
      "YIVO Encyclopedia of Jews in Eastern Europe",
      "Бодлианская библиотека Оксфорда и Национальная библиотека Израиля",
    ],
  },
  {
    id: "satire_groucho_eliot",
    issueNumber: "ВЫПУСК № 05",
    section: "cinema_comics",
    sectionLabel: "Кино и комиксы",
    artId: "groucho_letter",
    caricatureImageUrl: "/media/derived/archive_satire/groucho_cartoon_1947.jpg",
    caricatureCredit: "Винтажная карикатура из Skyman #3, 1947 · Public domain",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/groucho_photo_1940.jpg",
    revealPhotoCredit: "Студийный портрет, ок. 1940 · Public domain",
    revealPhotoIsAi: false,
    newspaperHeading: "СВЕТСКАЯ ПОЧТА · ЛОНДОН, 1964",
    caption: "«Когда автор „Бесплодной земли“ годами переписывается с мастером голливудского абсурда»",
    feuilleton:
      "Мастер молниеносных каламбуров в нарисованных усах покорил не только кинозалы, но и высокую поэзию: строгий нобелевский лауреат по литературе Т. С. Элиот годами вёл с ним тёплую переписку, выпрашивал его фотопортрет и в 1964 году пригласил комика на ужин в Лондоне.",
    hints: [
      "XX век · США · легендарный актёр-комик, сценарист и телеведущий.",
      "Лидер комедийного ансамбля в фильмах «Утиный суп» (1933) и «Вечер в опере» (1935).",
    ],
    options: [
      "Мел Брукс",
      "Билли Уайлдер",
      "Граучо Маркс",
      "Эрнст Любич",
    ],
    correctIndex: 2,
    personId: "JCWC-0768",
    personName: "Граучо Маркс",
    years: "1890–1977",
    era: "XX век",
    documentaryFact:
      "Остроумием Граучо Маркса восхищался нобелевский лауреат Т. С. Элиот: поэт и голливудский комик годами вели тёплую переписку, обменивались портретами и в 1964 году поужинали вместе в Лондоне.",
    originNote:
      "Родился в Нью-Йорке в семье еврейских иммигрантов Сэма Маркса (Эльзас) и Минни Шёнберг (Германия); еврейские корни широко отражены в его автобиографиях и архивах.",
    sources: [
      "Groucho Marx, «Groucho and Me» (1959)",
      "Encyclopaedia Britannica, статья «Groucho Marx»",
      "Encyclopaedia Judaica (2-е изд.)",
    ],
  },
  {
    id: "satire_lamarr_piano",
    issueNumber: "ВЫПУСК № 06",
    section: "science",
    sectionLabel: "Наука и патенты",
    artId: "lamarr_piano",
    caricatureImageUrl: "/media/derived/archive_satire/hedy_lamarr_patent_1942.webp",
    caricatureCredit: "Чертёж патента США № 2,292,387 (1941–1942) · CC BY-SA 2.0",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/webp/portraits/JQV-PRT-0093_tablet_768w.webp",
    revealPhotoCredit: "Архивное фото · Public domain (JQV-PRT-0093)",
    revealPhotoIsAi: false,
    newspaperHeading: "ГОЛЛИВУД И ИНЖЕНЕРИЯ · 1942",
    caption: "«Между съёмочными дублями: как 88 клавиш пианино научили радиосигнал „прыгать“»",
    feuilleton:
      "Во время войны студийная пресса писала о её нарядах, а она в это время вместе с композитором-авангардистом придумывала систему защиты радиоуправляемых торпед от помех — вдохновившись перфолентой механического пианино с 88 клавишами.",
    hints: [
      "XX век · Австрия / США · киноактриса Золотого века Голливуда и изобретательница.",
      "Соавтор патента 1942 года на скачкообразную перестройку частот — предтечи Bluetooth и Wi-Fi.",
    ],
    options: [
      "Хеди Ламарр",
      "Розалинд Франклин",
      "Ада Лавлейс",
      "Лиза Мейтнер",
    ],
    correctIndex: 0,
    personId: "JCWC-0087",
    personName: "Хеди Ламарр",
    years: "1914–2000",
    era: "XX век",
    documentaryFact:
      "Идея синхронизировать скачкообразную смену 88 радиочастот родилась у Хеди Ламарр и Джорджа Антейла из механизма перфоленты механического пианино; их патент 1942 года стал технологическим предшественником Bluetooth, GPS и Wi-Fi.",
    originNote:
      "Родилась в Вене в ассимилированной еврейской семье Эмиля Кислера (из Львова) и Гертруды Лихтвиц (из Будапешта); помогла матери бежать от нацистов в США.",
    sources: [
      "U.S. Patent 2,292,387 (Secret Communication System, 1942)",
      "National Inventors Hall of Fame (введена в 2014 г.)",
    ],
  },
  {
    id: "satire_siegel_check",
    issueNumber: "ВЫПУСК № 07",
    section: "cinema_comics",
    sectionLabel: "Кино и комиксы",
    artId: "siegel_check",
    caricatureImageUrl: "/media/derived/archive_satire/reign_of_superman_1933.jpg",
    caricatureCredit: "Обложка фэнзина «Reign of the Superman», 1933 · Public domain",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/jerry_siegel_1976.jpg",
    revealPhotoCredit: "Фото Alan Light, Comic-Con 1976 · CC BY 2.0",
    revealPhotoIsAi: false,
    newspaperHeading: "ФИНАНСОВАЯ ХРОНИКА · КЛИВЛЕНД, 1938",
    caption: "«Сделка века: права на самого могучего супергероя Земли за 65 долларов на руки»",
    feuilleton:
      "В 1938 году два молодых автора из Кливленда продали издателю полные права на придуманного ими летающего героя с другой планеты за чек в 130 долларов на двоих. Пока персонаж приносил корпорациям миллионы, его создатель спустя тридцать лет работал клерком в Калифорнии.",
    hints: [
      "XX век · США · сценарист комиксов, родившийся в семье литовско-еврейских иммигрантов.",
      "Вместе с художником Джо Шустером создал Супермена (Кал-Эла).",
    ],
    options: [
      "Джек Кирби",
      "Уилл Айснер",
      "Джерри Сигел",
      "Боб Кейн",
    ],
    correctIndex: 2,
    personId: "JCWC-0476",
    personName: "Джерри Сигел",
    years: "1914–1996",
    era: "XX век",
    documentaryFact:
      "В 1938 году Джерри Сигел и Джо Шустер получили за полную передачу прав на Супермена чек на 130 долларов США — по 65 долларов на каждого; лишь десятилетия спустя, после долгой борьбы, авторы добились пожизненной пенсии и указания их имён в титрах.",
    originNote:
      "Родился в Кливленде в семье литовско-еврейских иммигрантов Михеля Сигела и Соры Файн; исследователи отмечают еврейские мотивы в образе Супермена (от параллели с Моисеем до имени Кал-Эл).",
    sources: [
      "Encyclopaedia Britannica, статьи «Jerry Siegel» и «Superman»",
      "Will Eisner Comic Book Hall of Fame",
    ],
  },
  {
    id: "satire_stan_lee_pen",
    issueNumber: "ВЫПУСК № 08",
    section: "cinema_comics",
    sectionLabel: "Кино и комиксы",
    artId: "stan_lee_pen",
    revealPhotoUrl: "/media/derived/archive_satire/stan_lee_photo_2014.jpg",
    revealPhotoCredit: "Фото Gage Skidmore, 2014 · CC BY-SA 3.0",
    revealPhotoIsAi: false,
    newspaperHeading: "РЕДАКЦИОННАЯ ЗАМЕТКА · НЬЮ-ЙОРК, 1941",
    caption: "«Временный псевдоним, чтобы не портить настоящую фамилию „несерьёзными“ комиксами»",
    feuilleton:
      "Молодой редактор в 1941 году разделил своё имя пополам и придумал короткий псевдоним, чтобы приберечь настоящую фамилию для будущего «великого американского романа». В итоге «временный» псевдоним стал одним из самых знаменитых брендов поп-культуры и вошёл в его паспорт.",
    hints: [
      "XX век · США · сценарист, главный редактор и лицо вселенной Marvel Comics.",
      "Участвовал в создании Человека-паука, Людей Икс, Железного человека и Халка.",
    ],
    options: [
      "Стэн Ли",
      "Джерри Сигел",
      "Арт Шпигельман",
      "Макс Флейшер",
    ],
    correctIndex: 0,
    personId: "JCWC-0477",
    personName: "Стэн Ли",
    years: "1922–2018",
    era: "XX век",
    documentaryFact:
      "Стэнли Мартин Либер придумал псевдоним «Стэн Ли» в 1941 году, считая комиксы временным занятием и мечтая написать «великий роман» под настоящей фамилией; позже он закрепил псевдоним юридически.",
    originNote:
      "Родился в Нью-Йорке в семье румынско-еврейских иммигрантов Джейкоба Либера и Селии Соломон, прошёл бар-мицву в 1935 году и отмечал влияние еврейской этики на сюжеты о Людях Икс.",
    sources: [
      "Encyclopaedia Britannica, статья «Stan Lee»",
      "Национальная медаль США в области искусств (2008)",
    ],
  },
  {
    id: "satire_sholem_fiddle",
    issueNumber: "ВЫПУСК № 09",
    section: "literature",
    sectionLabel: "Литература и пресса",
    artId: "sholem_fiddle",
    caricatureImageUrl: "/media/derived/archive_satire/sholem_motl_cartoon_1916.jpg",
    caricatureCredit: "Газетная карикатура Сэмюэла Кэхана «Мотл», январь 1916 · Public domain",
    caricatureIsAi: false,
    revealPhotoUrl: "/media/derived/archive_satire/sholem_photo.jpg",
    revealPhotoCredit: "Архивная фотография · Public domain",
    revealPhotoIsAi: false,
    newspaperHeading: "ЛИТЕРАТУРНЫЙ ФЕЛЬЕТОН · НЬЮ-ЙОРК, 1916",
    caption: "«Когда сам Марк Твен просит называть себя американским воплощением вашего гостя»",
    feuilleton:
      "Взяв себе в качестве псевдонима традиционное приветствие «Мир вам!», этот сатирик превратил житейские злоключения маленького местечка в мировую классику. Когда его не стало в мае 1916 года, проводить автора в последний путь в Нью-Йорке вышли свыше ста тысяч человек.",
    hints: [
      "XIX – начало XX века · Российская империя / США · классик сатиры на языке идиш.",
      "Создатель образов Тевье-молочника, Менахем-Мендла и мальчика Мотла.",
    ],
    options: [
      "Менделе Мойхер-Сфорим",
      "Ицхок-Лейбуш Перец",
      "Шолом-Алейхем",
      "Исаак Башевис Зингер",
    ],
    correctIndex: 2,
    personId: "JCWC-0350",
    personName: "Шолом-Алейхем",
    years: "1859–1916",
    era: "XIX век",
    documentaryFact:
      "Похороны Шолом-Алейхема (Соломона Рабиновича) в Нью-Йорке в мае 1916 года собрали свыше ста тысяч человек, а его рассказы о Тевье-молочнике легли в основу мирового хита «Скрипач на крыше».",
    originNote:
      "Родился в традиционной еврейской семье Рабинович в Переяславе, учился в хедере, служил казённым раввином в Лубнах (1880–1883) и стал классиком литературы на идише.",
    sources: [
      "The YIVO Encyclopedia of Jews in Eastern Europe, статья «Sholem Aleichem»",
      "Dauber, J. The Worlds of Sholem Aleichem (Schocken Books, 2013)",
    ],
  },
  {
    id: "satire_shaprut_scales",
    issueNumber: "ВЫПУСК № 10",
    section: "literature",
    sectionLabel: "Литература и пресса",
    artId: "shaprut_scales",
    revealPhotoUrl: "/media/derived/webp/portraits/JQV-PRT-0032_tablet_768w.webp",
    revealPhotoCredit: "Художественная реконструкция X века (JQV-PRT-0032)",
    revealPhotoIsAi: true,
    newspaperHeading: "ДИПЛОМАТИЧЕСКИЙ КУРЬЁЗ · КОРДОВА, X ВЕК",
    caption: "«Диета как инструмент большой геополитики: вернуть королю трон с помощью рецепта»",
    feuilleton:
      "Свергнутый король Леона Санчо I по прозвищу Толстый не мог ни сидеть в седле, ни удержать корону. Придворный дипломат и врач из Кордовы блестяще решил политическую задачу: прописал монарху строгий курс лечения, вернул ему стройность — а вместе с ней трон и выгодный мир для халифата.",
    hints: [
      "Средние века (X век) · Кордовский халифат (Аль-Андалус, Испания) · дипломат, врач и меценат.",
      "Возглавлял внешнюю политику Кордовы и вёл знаменитую переписку с Хазарским каганатом.",
    ],
    options: [
      "Маймонид",
      "Шмуэль ха-Нагид",
      "Хасдай ибн Шапрут",
      "Соломон ибн Габироль",
    ],
    correctIndex: 2,
    personId: "JCWC-0011",
    personName: "Хасдай ибн Шапрут",
    years: "ок. 915–ок. 970",
    era: "Средние века",
    documentaryFact:
      "Во время дипломатической поездки в Наварру Хасдай ибн Шапрут как врач вылечил от тяжёлого ожирения свергнутого короля Леона Санчо I Толстого, что позволило тому вернуть трон и заключить выгодный для Кордовы мир.",
    originNote:
      "Родился в знатной сефардской семье Хаэна, носил официальный титул наси (главы) еврейских общин Аль-Андалуса, что подтверждено арабскими хрониками и еврейскими письмами X века.",
    sources: [
      "Encyclopaedia Judaica, 2nd ed., статья «Hisdai (Hasdai) ibn Shaprut»",
      "Encyclopaedia Britannica, статья «Hasdai ibn Shaprut»",
      "Коковцов П. К., «Еврейско-хазарская переписка в X веке» (АН СССР, 1932)",
    ],
  },
];
