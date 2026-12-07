import { QuizNightScreenClient } from "@/components/QuizNightScreenClient";

export const dynamic = "force-dynamic";

export default async function QuizNightScreenPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <QuizNightScreenClient code={code.toUpperCase()} />;
}
