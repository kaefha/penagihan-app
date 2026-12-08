import { PersonelDetailView } from "@/components/master-data/PersonelDetailView";

export default async function MasterDataPersonelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PersonelDetailView personelId={decodeURIComponent(id)} />;
}
