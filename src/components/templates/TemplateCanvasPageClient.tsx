"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type {
  CustomDocToken,
  DocTemplateVersion,
  TemplatesDatabase,
} from "@/types/opname";
import { useMasterData } from "@/components/master-data/use-master-data";
import { DocxPreviewDialog } from "@/components/shared/DocxPreviewDialog";
import { TemplateCanvasEditorDialog } from "@/components/templates/TemplateCanvasEditorDialog";
import { buttonVariants } from "@/components/ui/button";

export function TemplateCanvasPageClient({
  templateId,
}: {
  templateId: string;
}) {
  const router = useRouter();
  const { data: masterData } = useMasterData();
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<DocTemplateVersion | null>(null);
  const [customTokens, setCustomTokens] = useState<CustomDocToken[]>([]);
  const [previewInfo, setPreviewInfo] = useState<{
    tpl: DocTemplateVersion;
    lopId: string;
  } | null>(null);

  const loadTemplate = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/templates", { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal memuat data template.");
      const db = (await res.json()) as TemplatesDatabase;
      setCustomTokens(db.customTokens ?? []);
      const found =
        (db.templates ?? []).find((t) => t.id === templateId) ?? null;
      setTemplate(found);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat data template."
      );
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    void loadTemplate();
  }, [loadTemplate]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat editor template...
      </div>
    );
  }

  if (!template) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-medium">Template tidak ditemukan.</p>
        <Link
          href="/templates"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Kembali ke Manajemen Template
        </Link>
      </div>
    );
  }

  return (
    <>
      <TemplateCanvasEditorDialog
        key={template.id}
        mode="page"
        template={template}
        lops={masterData.lops}
        penandatangans={masterData.penandatangans}
        customTokens={customTokens}
        onOpenChange={(open) => {
          if (!open) router.push("/templates");
        }}
        onSaved={async (savedTpl) => {
          setTemplate(savedTpl);
          if (savedTpl.id !== templateId) {
            router.replace(`/templates/${encodeURIComponent(savedTpl.id)}`);
          } else {
            await loadTemplate();
          }
        }}
        onOpenWordPreview={(tpl, lopId) => setPreviewInfo({ tpl, lopId })}
      />

      <DocxPreviewDialog
        open={Boolean(previewInfo)}
        onOpenChange={(open) => !open && setPreviewInfo(null)}
        title={
          previewInfo
            ? `Preview ${previewInfo.tpl.originalName} (v${previewInfo.tpl.version})`
            : "Preview Template"
        }
        subtitle={
          previewInfo && previewInfo.lopId !== "NONE"
            ? "Simulasi hasil dokumen dengan token terisi dari data LOP terpilih."
            : "Pratinjau visual sesuai layout asli dokumen Word (.docx)."
        }
        docxUrl={
          previewInfo
            ? previewInfo.lopId !== "NONE"
              ? `/api/templates/file?id=${encodeURIComponent(
                  previewInfo.tpl.id
                )}&lopId=${encodeURIComponent(previewInfo.lopId)}`
              : `/api/templates/file?id=${encodeURIComponent(previewInfo.tpl.id)}`
            : null
        }
      />
    </>
  );
}
