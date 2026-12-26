import { OpnameMandorView } from "@/components/opname/OpnameMandorView";

export default async function OpnameKasbonPage({
  searchParams,
}: {
  searchParams: Promise<{ lopId?: string; mandorId?: string }>;
}) {
  const params = await searchParams;
  return (
    <OpnameMandorView
      section="kasbon"
      initialLopId={params.lopId}
      initialMandorId={params.mandorId}
    />
  );
}
