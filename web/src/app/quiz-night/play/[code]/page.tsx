import { QuizNightTeamClient } from "@/components/QuizNightTeamClient";

export const dynamic = "force-dynamic";

export default async function QuizNightTeamPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <QuizNightTeamClient code={code.toUpperCase()} />;
}
