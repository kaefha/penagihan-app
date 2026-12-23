import { KmlToDwgPanel } from "@/components/tools/KmlToDwgPanel";
import { KmlToolPageHeader } from "@/components/tools/KmlToolPageHeader";

export default function KmlToDwgPage() {
  return (
    <div className="space-y-5">
      <KmlToolPageHeader
        activeHref="/tools/kml-dwg/kml-to-dwg"
        title="KML / KMZ → Preview → DWG"
        description="Unggah file .kml / .kmz, preview peta & jaringan jalan sekitar, atur simbol serta layer CAD, lalu ekspor ke .dwg / .dxf."
      />
      <KmlToDwgPanel />
    </div>
  );
}
