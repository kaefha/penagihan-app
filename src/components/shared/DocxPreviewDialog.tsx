"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Download, Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Dialog pratinjau dokumen Word (.docx): memprioritaskan hasil render PDF resmi via Microsoft Word
 * agar font, header/footer, tab stop, garis/shape, margin, dan halaman 100% persis Word,
 * dengan fallback ke `docx-preview` apabila layanan konversi PDF tidak tersedia.
 */
export function DocxPreviewDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  docxUrl,
  headerExtra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  docxUrl: string | null;
  headerExtra?: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !docxUrl) return;

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    const controller = new AbortController();

    async function loadPreview() {
      if (!docxUrl) return;
      setLoading(true);
      setErrorMsg(null);
      setPdfBlobUrl(null);
      if (containerRef.current) containerRef.current.innerHTML = "";

      try {
        const pdfEndpoint = /([?&])format=[^&]*/i.test(docxUrl)
          ? docxUrl.replace(/([?&])format=[^&]*/i, "$1format=pdf")
          : `${docxUrl}${docxUrl.includes("?") ? "&" : "?"}format=pdf`;
        const pdfRes = await fetch(pdfEndpoint, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (pdfRes.ok && (pdfRes.headers.get("content-type") ?? "").includes("application/pdf")) {
          const pdfBlob = await pdfRes.blob();
          if (cancelled) return;
          createdBlobUrl = URL.createObjectURL(pdfBlob);
          setPdfBlobUrl(createdBlobUrl);
          return;
        }

        // Fallback ke docx-preview bila konversi PDF server tidak tersedia
        const res = await fetch(docxUrl, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || "Gagal memuat file dokumen (.docx).");
        }
        const arrayBuf = await res.arrayBuffer();
        if (cancelled) return;

        const { renderAsync } = await import("docx-preview");
        if (cancelled || !containerRef.current) return;

        containerRef.current.innerHTML = "";
        await renderAsync(arrayBuf, containerRef.current, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          experimental: true,
          ignoreLastRenderedPageBreak: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          useBase64URL: true,
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Gagal merender pratinjau dokumen.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPreview();

    return () => {
      cancelled = true;
      controller.abort();
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [open, docxUrl]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] max-w-[96vw] sm:max-w-[96vw]">
        <DialogHeader className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-base">{title}</DialogTitle>
              {subtitle && (
                <DialogDescription className="text-xs">{subtitle}</DialogDescription>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {headerExtra}
              {docxUrl && (
                <a
                  href={docxUrl}
                  className={buttonVariants({ variant: "default", size: "sm" })}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Unduh .docx
                </a>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="relative h-[82vh] overflow-auto rounded-lg border bg-zinc-200/70 dark:bg-zinc-900">
          {loading && (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat pratinjau dokumen Word...
            </div>
          )}

          {errorMsg && !loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-destructive">
              <AlertCircle className="h-5 w-5" />
              <p>{errorMsg}</p>
            </div>
          )}

          {pdfBlobUrl && !loading && !errorMsg && (
            <iframe
              src={`${pdfBlobUrl}#view=FitH`}
              title={title}
              className="h-full w-full border-0 bg-white"
            />
          )}

          <div
            ref={containerRef}
            className="min-h-[400px] text-zinc-900 [&_.docx-wrapper]:!flex [&_.docx-wrapper]:!flex-col [&_.docx-wrapper]:!items-center [&_.docx-wrapper]:!gap-6 [&_.docx-wrapper]:!bg-transparent [&_.docx-wrapper]:!p-4 [&_.docx-wrapper>section.docx]:!mb-0 [&_.docx-wrapper>section.docx]:!border [&_.docx-wrapper>section.docx]:!border-zinc-300 [&_.docx-wrapper>section.docx]:!shadow-md [&_.docx_img]:!inline-block [&_.docx_img]:!max-w-none [&_.docx_svg]:!max-w-none"
            style={{
              visibility: loading || errorMsg || pdfBlobUrl ? "hidden" : "visible",
              position: loading || errorMsg || pdfBlobUrl ? "absolute" : "relative",
              inset: 0,
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
