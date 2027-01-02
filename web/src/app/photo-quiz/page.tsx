import type { Metadata } from "next";
import { Camera } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PhotoQuizClient } from "@/components/PhotoQuizClient";
import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";

export const metadata: Metadata = {
  title: "Фото-квиз по еврейской истории — Jewish History Quiz",
  description:
    "Вопросы по подлинным архивным фотографиям: исторические моменты, Иерусалим, синагоги и личности.",
};

export default function PhotoQuizPage() {
  const totalPhotos = PHOTO_QUIZ_PACKS.reduce((sum, p) => sum + p.questions.length, 0);

  return (
    <>
      <PageHeader
        icon={Camera}
        eyebrow="Визуальный архив"
        title="Фото-квиз по еврейской истории"
        description={`${PHOTO_QUIZ_PACKS.length} тематических раундов и ${totalPhotos} подлинных фотографий из открытых архивов. Смотрите снимок и выберите ответ.`}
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
