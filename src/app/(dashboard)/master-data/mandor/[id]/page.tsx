import { MandorDetailView } from "@/components/master-data/MandorDetailView";

export default async function MasterDataMandorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MandorDetailView mandorId={decodeURIComponent(id)} />;
}
