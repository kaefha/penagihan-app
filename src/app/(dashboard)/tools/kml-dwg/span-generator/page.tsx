"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KmlToolPageHeader } from "@/components/tools/KmlToolPageHeader";
import { RouteSpanGeneratorPanel } from "@/components/tools/RouteSpanGeneratorPanel";
import { saveKmlToDwgTransfer } from "@/lib/kml-dwg-transfer";

export default function SpanGeneratorPage() {
  const router = useRouter();

  return (
    <div className="space-y-5">
      <KmlToolPageHeader
        activeHref="/tools/kml-dwg/span-generator"
        title="Generator Titik & Span Rute"
        description="Bagi rute menjadi beberapa Span, atur jarak antar Span, jumlah atau interval titik per meter, kelompokkan layer per Span, set simbol Google Earth per titik, lalu ekspor ke Excel, KML, atau DWG."
      />
      <RouteSpanGeneratorPanel
        onSendToKmlToDwg={(payload) => {
          saveKmlToDwgTransfer(payload);
          toast.info("Mengirim hasil Span ke halaman KML / KMZ → DWG...");
          router.push("/tools/kml-dwg/kml-to-dwg");
        }}
      />
    </div>
  );
}
