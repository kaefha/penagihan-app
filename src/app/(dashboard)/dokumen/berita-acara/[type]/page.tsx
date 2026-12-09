import { notFound } from "next/navigation";
import type { BaDocType } from "@/lib/ba-docx-generator";
import { DokumenManagementView } from "@/components/dokumen/DokumenManagementView";

const VALID_TYPES = new Set<BaDocType>(["ba-survei", "bact", "baut"]);

export default async function DokumenBeritaAcaraTypePage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  if (!VALID_TYPES.has(type as BaDocType)) {
    notFound();
  }
  return <DokumenManagementView focusType={type as BaDocType} />;
}
