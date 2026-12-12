"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
  LopBoqRow,
  LopProjectDetail,
  LopUploadedAsset,
  MasterDesignator,
  MasterKontrak,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { LopAssetGallery } from "./LopAssetGallery";
import { LopBoqTab } from "./LopBoqTab";

type SurveiBlockKey = "lingkungan" | "boq" | "otdr" | "kml";

interface SurveiBlockConfig {
  key: SurveiBlockKey;
  title: string;
  description: string;
  countLabel: string;
  filled: boolean;
  renderContent: () => ReactNode;
}

/**
 * Tab Survei: 4 blok collapsible untuk Evidence Lingkungan, BOQ Survei, Evidence OTDR, dan Evidence KML/Jalur FO.
 */
export function LopSurveiTab({
  lopId,
  lopName,
  kontrak,
  kontraks = [],
  designators,
  detail,
  onSaveDetailPatch,
  onSaveBoqRows,
}: {
  lopId: string;
  lopName: string;
  kontrak?: MasterKontrak | null;
  kontraks?: MasterKontrak[];
  designators: MasterDesignator[];
  detail: LopProjectDetail;
  onSaveDetailPatch: (patch: Partial<LopProjectDetail>) => Promise<void>;
  onSaveBoqRows: (rows: LopBoqRow[]) => Promise<void>;
}) {
  const [openMap, setOpenMap] = useState<Record<SurveiBlockKey, boolean>>({
    lingkungan: true,
    boq: false,
    otdr: false,
    kml: false,
  });

  const blocks: SurveiBlockConfig[] = [
    {
      key: "lingkungan",
      title: "Evidence Lingkungan",
      description:
        "Dokumentasi foto kondisi lingkungan, titik catuan, akses jalur, dan tiang eksisting saat survei.",
      countLabel:
        detail.surveiLingkunganFiles.length > 0
          ? `${detail.surveiLingkunganFiles.length} file`
          : "Kosong",
      filled: detail.surveiLingkunganFiles.length > 0,
      renderContent: () => (
        <LopAssetGallery
          lopId={lopId}
          bucket="survei-lingkungan"
          title="Evidence Lingkungan"
          description="Unggah foto atau dokumen kondisi lingkungan lapangan hasil survei."
          emptyText='Belum ada file Evidence Lingkungan. Klik "Unggah File".'
          accept="image/*,.pdf"
          assets={detail.surveiLingkunganFiles}
          onAssetsChange={(assets: LopUploadedAsset[]) =>
            onSaveDetailPatch({ surveiLingkunganFiles: assets })
          }
        />
      ),
    },
    {
      key: "boq",
      title: "BOQ Survei",
      description:
        "Rincian kebutuhan material/jasa survei (DRM) dan lampiran BOQ yang tersinkron dengan tab BOQ & token BA Survei.",
      countLabel:
        detail.boqRows.length > 0
          ? `${detail.boqRows.length} baris`
          : detail.boqAttachments.length > 0
            ? `${detail.boqAttachments.length} lampiran`
            : "Kosong",
      filled: detail.boqRows.length + detail.boqAttachments.length > 0,
      renderContent: () => (
        <LopBoqTab
          lopId={lopId}
          lopName={lopName}
          kontrak={kontrak}
          kontraks={kontraks}
          boqKontrakId={detail.boqKontrakId}
          onChangeBoqKontrakId={(nextId) => void onSaveDetailPatch({ boqKontrakId: nextId })}
          designators={designators}
          boqRows={detail.boqRows}
          boqAttachments={detail.boqAttachments}
          onSaveBoqRows={onSaveBoqRows}
          onSaveBoqAttachments={(assets: LopUploadedAsset[]) =>
            onSaveDetailPatch({ boqAttachments: assets })
          }
        />
      ),
    },
    {
      key: "otdr",
      title: "Evidence OTDR",
      description:
        "Hasil ukur atau trace OTDR saat survei awal (tersinkronisasi dengan tab OTDR).",
      countLabel:
        detail.otdrFiles.length > 0 ? `${detail.otdrFiles.length} file` : "Kosong",
      filled: detail.otdrFiles.length > 0,
      renderContent: () => (
        <LopAssetGallery
          lopId={lopId}
          bucket="otdr"
          title="Evidence OTDR"
          description="Unggah gambar/PDF hasil ukur OTDR untuk lokasi ini."
          emptyText='Belum ada file OTDR. Klik "Unggah File".'
          accept="image/*,.pdf"
          assets={detail.otdrFiles}
          onAssetsChange={(assets: LopUploadedAsset[]) =>
            onSaveDetailPatch({ otdrFiles: assets })
          }
        />
      ),
    },
    {
      key: "kml",
      title: "Evidence KML/Jalur FO",
      description:
        "Peta/screenshot jalur KML Plan & Survei (atas-bawah, lebar 18 cm) maupun file .kml/.kmz.",
      countLabel:
        (detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length > 0
          ? `${(detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length} file`
          : "Kosong",
      filled: (detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length > 0,
      renderContent: () => (
        <div className="space-y-4">
          <LopAssetGallery
            lopId={lopId}
            bucket="kml-plan"
            title="KML Plan (Bagian Atas)"
            description="Unggah foto/screenshot jalur KML Plan — ditampilkan di bagian atas lampiran KML BA Survei dengan lebar 18 cm."
            emptyText='Belum ada foto KML Plan. Klik "Unggah File".'
            accept="image/*,.pdf,.kml,.kmz"
            assets={detail.kmlPlanFiles ?? []}
            onAssetsChange={(assets: LopUploadedAsset[]) =>
              onSaveDetailPatch({ kmlPlanFiles: assets })
            }
          />
          <LopAssetGallery
            lopId={lopId}
            bucket="kml"
            title="KML Survei (Bagian Bawah)"
            description="Unggah foto/screenshot jalur KML hasil Survei atau berkas .kml/.kmz — ditampilkan di bawah KML Plan dengan lebar 18 cm."
            emptyText='Belum ada foto KML Survei. Klik "Unggah File".'
            accept="image/*,.pdf,.kml,.kmz"
            assets={detail.kmlFiles}
            onAssetsChange={(assets: LopUploadedAsset[]) =>
              onSaveDetailPatch({ kmlFiles: assets })
            }
          />
        </div>
      ),
    },
  ];

  const filledCount = blocks.filter((b) => b.filled).length;
  const allOpen = blocks.every((b) => openMap[b.key]);

  function setAllBlocksOpen(nextOpen: boolean) {
    setOpenMap({
      lingkungan: nextOpen,
      boq: nextOpen,
      otdr: nextOpen,
      kml: nextOpen,
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Kelengkapan Survei Lapangan
          </p>
          <p className="text-xs text-muted-foreground">
            {filledCount}/4 blok survei terisi untuk lokasi ini.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setAllBlocksOpen(!allOpen)}
        >
          {allOpen ? "Tutup Semua" : "Buka Semua"}
        </Button>
      </div>

      <div className="space-y-2.5">
        {blocks.map((block) => {
          const isOpen = openMap[block.key];
          return (
            <Card key={block.key} className="gap-0 overflow-hidden py-0">
              <Collapsible
                open={isOpen}
                onOpenChange={(nextOpen) =>
                  setOpenMap((prev) => ({ ...prev, [block.key]: nextOpen }))
                }
              >
                <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-semibold text-foreground">
                        {block.title}
                      </span>
                      <p className="truncate text-xs text-muted-foreground">
                        {block.description}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={block.filled ? "default" : "secondary"}
                    className="shrink-0 font-normal"
                  >
                    {block.countLabel}
                  </Badge>
                </CollapsibleTrigger>

                <CollapsibleContent className="border-t bg-muted/10 p-4">
                  {block.renderContent()}
                </CollapsibleContent>
              </Collapsible>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
