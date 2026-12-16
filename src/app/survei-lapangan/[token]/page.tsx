import { PublicSurveiClient } from "@/components/lop/PublicSurveiClient";

export default async function PublicSurveiPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicSurveiClient token={decodeURIComponent(token)} />;
}
