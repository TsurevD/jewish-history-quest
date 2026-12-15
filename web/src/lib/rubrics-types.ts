export interface RubricQuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: "Лёгкий" | "Средний" | "Сложный";
  explanation: string;
  source?: string;
  imageSrc?: string;
  imageAlt?: string;
}

export interface RubricQuizPack {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  description: string;
  timerSeconds: number;
  questions: RubricQuizQuestion[];
}

export interface RubricReferenceCard {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  summary: string;
  fact: string;
}

export interface TrueFalseCard {
  id: string;
  statement: string;
  isTrue: boolean;
  category: string;
  explanation: string;
  source?: string;
}

export interface TrueFalseDeck {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  description: string;
  cards: TrueFalseCard[];
}

export interface RubricSummary {
  slug: string;
  href: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  statsLabel: string;
  accent: string;
}
