import { OpnameMandorView } from "@/components/opname/OpnameMandorView";

export default async function OpnameStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ lopId?: string; mandorId?: string }>;
}) {
  const params = await searchParams;
  return (
    <OpnameMandorView
      section="status"
      initialLopId={params.lopId}
      initialMandorId={params.mandorId}
    />
  );
}
