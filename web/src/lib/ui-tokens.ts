export interface ResolvedVisual {
  assetId: string;
  title: string;
  category: string;
  src: string;
  mobileSrc: string;
  thumbSrc: string;
  license: string;
  author: string;
  sourceOrModel: string;
  sourceUrl: string | null;
  isAiReconstruction: boolean;
  verificationStatus: string;
}

export interface PersonCardData {
  id: string;
  fullName: string;
  alternativeNames: string[];
  birthYear: string;
  deathYear: string;
  lifespan: string;
  birthPlace: string;
  countryRegion: string;
  countrySummary: string;
  geoMacroRegion: string;
  era: string;
  eraSortYear: number;
  profession: string;
  primaryCategory: string;
  mainAchievement: string;
  littleKnownFact: string;
  quizDifficulty: number;
  verificationStatus: string;
  confidenceLevel: string;
  cardRarity: string;
  cardTagline: string;
  visual: ResolvedVisual | null;
}

export const RARITY_STYLES: Record<
  string,
  { badge: string; border: string; bg: string; label: string }
> = {
  Классическая: {
    badge: "bg-slate-100 text-slate-700 border-slate-300",
    border: "border-slate-300",
    bg: "from-slate-50 to-stone-100",
    label: "Классическая",
  },
  Редкая: {
    badge: "bg-blue-50 text-blue-800 border-blue-200",
    border: "border-blue-300",
    bg: "from-blue-50/70 to-indigo-50/60",
    label: "Редкая",
  },
  Эпическая: {
    badge: "bg-purple-50 text-purple-800 border-purple-200",
    border: "border-purple-300",
    bg: "from-purple-50/70 to-fuchsia-50/50",
    label: "Эпическая",
  },
  "Архивная редкость": {
    badge: "bg-amber-50 text-amber-900 border-amber-300",
    border: "border-amber-400",
    bg: "from-amber-50/80 to-yellow-50/60",
    label: "Архивная редкость",
  },
};
