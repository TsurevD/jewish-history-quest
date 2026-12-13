import type { Metadata } from "next";
import { Camera } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PhotoQuizClient } from "@/components/PhotoQuizClient";
import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";

export const metadata: Metadata = {
  title: "Фото-квиз по еврейской истории (580+ фото) — Jewish History Quest",
  description:
    "21 тематический фото-квиз и 586 подлинных фотографий Wikimedia Commons на русском языке: исторические моменты, Тора и церемонии, Старый Иерусалим, штетл, синагоги мира и личности.",
};

export default function PhotoQuizPage() {
  const totalPhotos = PHOTO_QUIZ_PACKS.reduce((sum, p) => sum + p.questions.length, 0);

  return (
    <>
      <PageHeader
        icon={Camera}
        eyebrow="Визуальный архив"
        title="Фото-квиз по еврейской истории"
        description={`Двадцать один тематический раунд (${totalPhotos} подлинных фотографий из открытых архивов): исторические моменты и церемонии, Старый Иерусалим, живой штетл, синагоги мира, археология, Восток и личности.`}
        stats={[
          { value: PHOTO_QUIZ_PACKS.length, label: "тематических раундов" },
          { value: totalPhotos, label: "реальных фото" },
          { value: "PD / CC", label: "открытые архивы" },
        ]}
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <PhotoQuizClient packs={PHOTO_QUIZ_PACKS} />
      </div>
    </>
  );
}
