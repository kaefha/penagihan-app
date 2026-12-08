import { LopDetailView } from "@/components/lop/LopDetailView";

export default async function LopDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LopDetailView lopId={decodeURIComponent(id)} />;
}
