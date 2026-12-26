import { OpnameMandorView } from "@/components/opname/OpnameMandorView";

export default async function OpnameProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ lopId?: string; mandorId?: string }>;
}) {
  const params = await searchParams;
  return (
    <OpnameMandorView
      section="progress"
      initialLopId={params.lopId}
      initialMandorId={params.mandorId}
    />
  );
}
