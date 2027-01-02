import { Disc3 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { WheelOfFortuneGame } from "@/components/WheelOfFortuneGame";
import { GameRulesNote } from "@/components/GameRulesNote";
import { STATIC_DEMO } from "@/lib/runtime-mode";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Поле чудес — Jewish History Quiz",
  description:
    "Крутите барабан, называйте буквы и угадывайте фамилии выдающихся исторических личностей.",
};

export default function WheelPage() {
  return (
    <>
      <PageHeader
        icon={Disc3}
        eyebrow="Новый режим · барабан"
        title="Поле чудес — угадать слово по буквам"
        description="Крутите барабан и называйте буквы, пока не откроется слово."
      />
      <div className="mx-auto max-w-3xl px-4 pt-6">
        <GameRulesNote mode="wheel" />
      </div>
      <WheelOfFortuneGame />
    </>
  );
}
