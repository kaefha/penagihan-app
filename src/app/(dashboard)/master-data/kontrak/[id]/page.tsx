import { KontrakDetailView } from "@/components/master-data/KontrakDetailView";

export default async function MasterDataKontrakDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <KontrakDetailView kontrakId={decodeURIComponent(id)} />;
}
