import { Disc3 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { WheelOfFortuneGame } from "@/components/WheelOfFortuneGame";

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
      <WheelOfFortuneGame />
    </>
  );
}
