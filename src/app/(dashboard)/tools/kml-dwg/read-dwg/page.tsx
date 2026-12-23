import { DwgToKmlPanel } from "@/components/tools/DwgToKmlPanel";
import { KmlToolPageHeader } from "@/components/tools/KmlToolPageHeader";

export default function ReadDwgPage() {
  return (
    <div className="space-y-5">
      <KmlToolPageHeader
        activeHref="/tools/kml-dwg/read-dwg"
        title="DWG / DXF → Preview → KML"
        description="Unggah file .dwg / .dxf untuk inspeksi layer, entitas teks, preview koordinat peta, serta ekspor balik ke file .kml."
      />
      <DwgToKmlPanel />
    </div>
  );
}
