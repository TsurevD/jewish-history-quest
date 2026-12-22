import { Disc3 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { WheelOfFortuneGame } from "@/components/WheelOfFortuneGame";
import { MonthlyWheelBanner } from "@/components/MonthlyWheelBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Поле чудес — Jewish History Quest",
  description:
    "Крутите барабан, называйте буквы и угадывайте фамилии выдающихся исторических личностей.",
};

export default function WheelPage() {
  return (
    <>
      <PageHeader
        icon={Disc3}
        eyebrow="Новый режим · барабан"
        title="Поле чудес"
        description="Крутите барабан, называйте буквы и отгадывайте фамилии реальных исторических личностей. Все ответы проверяются на сервере."
      />
      <div className="px-4 pt-6 sm:px-6">
        <MonthlyWheelBanner />
      </div>
      <WheelOfFortuneGame />
    </>
  );
}
