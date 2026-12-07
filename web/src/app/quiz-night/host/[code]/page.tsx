import { QuizNightHostClient } from "@/components/QuizNightHostClient";

export const dynamic = "force-dynamic";

export default async function QuizNightHostPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <QuizNightHostClient code={code.toUpperCase()} />;
}
