import Link from "next/link";
import { ArrowRight, Layers, Map as MapIcon, Route } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const KML_DWG_TOOLS = [
  {
    href: "/tools/kml-dwg/kml-to-dwg",
    title: "KML / KMZ → Preview → DWG",
    description:
      "Unggah file .kml / .kmz, preview peta & jaringan jalan sekitar, atur simbol dan layer CAD, lalu ekspor ke .dwg / .dxf.",
    icon: MapIcon,
  },
  {
    href: "/tools/kml-dwg/read-dwg",
    title: "DWG / DXF → Preview → KML",
    description:
      "Unggah file .dwg / .dxf untuk inspeksi layer, entitas teks, preview koordinat, serta ekspor balik ke file .kml.",
    icon: Layers,
  },
  {
    href: "/tools/kml-dwg/span-generator",
    title: "Generator Titik & Span Rute",
    description:
      "Pecah rute ke beberapa Span, atur jarak antar Span, jumlah/jarak titik per meter, kelompokkan layer per Span, set simbol Google Earth per titik, lalu ekspor ke Excel, KML, atau DWG/DXF.",
    icon: Route,
  },
];

export default function KmlDwgToolsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">KML &amp; DWG Tools</h1>
        <p className="text-sm text-muted-foreground">
          Pilih alat pemetaan &amp; konversi CAD untuk fokus ke masing-masing pekerjaan.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {KML_DWG_TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.href}
              href={tool.href}
              className="group block rounded-xl outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
            >
              <Card className="h-full transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-muted/40 group-hover:shadow-md group-hover:ring-primary/50 group-focus-visible:-translate-y-1 group-focus-visible:ring-primary/60">
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-all duration-200 group-hover:translate-x-1 group-hover:text-primary" />
                </CardHeader>
                <CardContent className="space-y-1">
                  <CardTitle className="text-base">{tool.title}</CardTitle>
                  <CardDescription>{tool.description}</CardDescription>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
