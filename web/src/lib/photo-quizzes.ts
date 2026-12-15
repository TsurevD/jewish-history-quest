import rawCuratedPacks from "@/data/photo-quiz-200.json";
import rawMomentsPacks from "@/data/photo-quiz-moments-500.json";
import rawIsraelPack from "@/data/photo-quiz-israel.json";

export type PhotoQuizQuestion = {
  id: string;
  imageSrc: string;
  imageAlt: string;
  photoYear: string;
  photoLocation: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  difficulty: "Лёгкий" | "Средний" | "Сложный";
  explanation: string;
  sourceLabel: string;
};

export type PhotoQuizPack = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  coverSrc: string;
  timerSeconds: number;
  questions: PhotoQuizQuestion[];
};

export const ISRAEL_PHOTO_QUIZ_PACK = rawIsraelPack as PhotoQuizPack;
const momentsPacks = (rawMomentsPacks as PhotoQuizPack[]).filter((p) => p.questions.length >= 4);
const curatedPacks = (rawCuratedPacks as PhotoQuizPack[]).filter((p) => p.questions.length >= 4);

export const PHOTO_QUIZ_PACKS: PhotoQuizPack[] = [
  ISRAEL_PHOTO_QUIZ_PACK,
  ...momentsPacks,
  ...curatedPacks,
];
