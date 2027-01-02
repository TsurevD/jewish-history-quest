/** Static homepage content. No D1 reads. */

export const HOME_STATS = {
  biographies: 4012,
  questions: 12036,
  archivePhotos: 479,
} as const;

export const HOME_ARCHIVE_PHOTOS = [
  {
    src: "/media/photo-quiz/israel/01-herzl-basel.webp",
    alt: "Студийный портрет Теодора Герцля",
    caption: "Теодор Герцль. Архивный студийный портрет",
    width: 640,
    height: 800,
  },
  {
    src: "/media/photo-quiz/israel/02-declaration-1948.webp",
    alt: "Провозглашение независимости Израиля в Тель-Авиве, 1948 год",
    caption: "Провозглашение независимости Израиля, 1948",
    width: 960,
    height: 640,
  },
  {
    src: "/media/photo-quiz/moments/mome012-golda-meir-moscow-1948-jpg.webp",
    alt: "Толпа у Московской хоральной синагоги в 1948 году, в дни визита Голды Меир",
    caption: "Голда Меир у синагоги в Москве, 1948",
    width: 960,
    height: 640,
  },
  {
    src: "/media/photo-quiz/israel/03-tel-aviv-lottery.webp",
    alt: "Архивная фотография улицы в Тель-Авиве",
    caption: "Тель-Авив. Подлинный архивный снимок",
    width: 720,
    height: 960,
  },
] as const;

export interface StarterQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  photoSrc?: string;
  photoAlt?: string;
  photoCaption?: string;
}

/** Easy, well-known questions for the first visit. Photos never show the answer object. */
export const STARTER_QUESTIONS: StarterQuestion[] = [
  {
    id: "start-usb",
    topic: "Изобретения",
    prompt:
      "Какое повседневное устройство изобрёл в 1999 году израильский инженер Дов Моран после поломки ноутбука перед презентацией?",
    options: ["Беспроводную мышь", "USB-флешку", "Внешний аккумулятор", "Сенсорный экран"],
    correctIndex: 1,
    explanation:
      "Дов Моран и компания M-Systems сделали карманный USB-накопитель DiskOnKey. Идея появилась, когда перед презентацией сломался ноутбук.",
    photoSrc: "/media/photo-quiz/israel/02-declaration-1948.webp",
    photoAlt: "Архивное фото Израиля: торжественное собрание 1948 года",
    photoCaption: "Архивное фото задаёт место и время. Самого устройства на снимке нет.",
  },
  {
    id: "start-telaviv",
    topic: "Израиль",
    prompt: "Какой город вырос на песчаных дюнах у Яффо в начале XX века и стал первым современным еврейским городом?",
    options: ["Хайфа", "Тель-Авив", "Цфат", "Беэр-Шева"],
    correctIndex: 1,
    explanation:
      "В 1909 году на дюнах севернее Яффо разыграли участки будущего квартала Ахузат-Байт. Из него вырос Тель-Авив.",
    photoSrc: "/media/photo-quiz/israel/03-tel-aviv-lottery.webp",
    photoAlt: "Архивная фотография улицы в Тель-Авиве",
    photoCaption: "Подлинный архивный снимок Тель-Авива.",
  },
  {
    id: "start-herzl",
    topic: "История",
    prompt: "Кого считают основателем политического сионизма и автором книги «Еврейское государство»?",
    options: ["Теодора Герцля", "Давида Бен-Гуриона", "Хаима Вейцмана", "Зеэва Жаботинского"],
    correctIndex: 0,
    explanation:
      "Теодор Герцль в 1896 году издал книгу «Еврейское государство» и в 1897 году созвал Первый сионистский конгресс в Базеле.",
    photoSrc: "/media/photo-quiz/israel/01-herzl-basel.webp",
    photoAlt: "Студийный портрет Теодора Герцля",
    photoCaption: "Портрет откроется после ответа, чтобы фото не подсказывало имя.",
  },
];
