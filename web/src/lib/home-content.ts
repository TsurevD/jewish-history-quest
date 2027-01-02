import starter from "@/data/starter-riddles.json";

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

const HOME_STARTER_PHOTOS: Record<string, Pick<StarterQuestion, "photoSrc" | "photoAlt" | "photoCaption">> = {
  "JCWC-0348-Q1": {
    photoSrc: "/media/photo-quiz/israel/01-herzl-basel.webp",
    photoAlt: "Студийный портрет Теодора Герцля",
    photoCaption: "Портрет открывается после ответа, чтобы фото не подсказывало имя.",
  },
};

/** Easy questions about widely known people, taken from difficulty 1–2 catalog riddles. */
export const STARTER_QUESTIONS: StarterQuestion[] = starter.questions.slice(0, 3).map((question) => ({
  id: question.riddleId,
  topic: question.personName,
  prompt: question.prompt,
  options: question.options,
  correctIndex: question.correctIndex,
  explanation: question.explanation,
  ...HOME_STARTER_PHOTOS[question.riddleId],
}));
