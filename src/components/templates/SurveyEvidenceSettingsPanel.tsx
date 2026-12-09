"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Images,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  SURVEY_SECTION_ORDER,
  normalizeSurveyEvidenceSettings,
  recommendedPhotoWidthForCols,
} from "@/lib/survey-evidence-settings";
import type { SurveyEvidenceSectionKey, SurveyEvidenceSettings } from "@/types/opname";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const WIDTH_PRESETS_BY_COLS: Record<1 | 2 | 3, Array<{ val: number; label: string }>> = {
  1: [
    { val: 3.5, label: '3.5"' },
    { val: 4.5, label: '4.5" (Default)' },
    { val: 5.5, label: '5.5"' },
  ],
  2: [
    { val: 2.2, label: '2.2"' },
    { val: 2.6, label: '2.6"' },
    { val: 2.9, label: '2.9" (Maks)' },
  ],
  3: [
    { val: 1.5, label: '1.5"' },
    { val: 1.8, label: '1.8"' },
    { val: 1.95, label: '1.95" (3/Baris)' },
  ],
};
const PHOTO_COUNT_PRESETS = [1, 2, 3, 4, 5, 6] as const;
const FONT_CHOICES = ["Arial Narrow", "Arial", "Calibri", "Times New Roman", "Tahoma"] as const;

export function SurveyEvidenceSettingsPanel({
  value,
  onChange,
  compact = false,
  selectedImageWidthIn,
  onApplyRebuild,
  applying = false,
}: {
  value: SurveyEvidenceSettings;
  onChange: (next: SurveyEvidenceSettings) => void;
  compact?: boolean;
  selectedImageWidthIn?: number | null;
  onApplyRebuild?: () => void;
  applying?: boolean;
}) {
  const settings = normalizeSurveyEvidenceSettings(value);
  const cmText = (settings.photoWidthIn * 2.54).toFixed(2);

  function updateField<K extends keyof SurveyEvidenceSettings>(
    key: K,
    nextVal: SurveyEvidenceSettings[K]
  ) {
    onChange({
      ...settings,
      [key]: nextVal,
    });
  }

  function updateSection(
    key: SurveyEvidenceSectionKey,
    patch: Partial<SurveyEvidenceSettings["sections"][SurveyEvidenceSectionKey]>
  ) {
    onChange({
      ...settings,
      sections: {
        ...settings.sections,
        [key]: {
          ...settings.sections[key],
          ...patch,
        },
      },
    });
  }

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2 rounded-md border bg-muted/30 p-2.5">
        <label className="flex cursor-pointer items-start gap-2">
          <Checkbox
            checked={settings.enabled}
            onCheckedChange={(v) => updateField("enabled", v === true)}
            className="mt-0.5"
          />
          <div>
            <span className="block font-semibold text-foreground">
              Lampiran Simulasi & Evidence Survei
            </span>
            <span className="block text-[11px] text-muted-foreground">
              Menampilkan foto prototype di template & mengatur format foto nyata saat export.
            </span>
          </div>
        </label>
      </div>

      {settings.enabled && (
        <>
          {/* Ukuran Foto */}
          <div className="space-y-2 rounded-md border p-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="flex items-center gap-1.5 text-xs font-semibold">
                <Images className="h-3.5 w-3.5 text-sky-600" />
                Lebar Foto Proporsional
              </Label>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {settings.photoWidthIn.toFixed(2)}&quot; ({cmText} cm)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {WIDTH_PRESETS_BY_COLS[settings.photoCols].map((preset) => (
                <Button
                  key={preset.val}
                  type="button"
                  size="sm"
                  variant={Math.abs(settings.photoWidthIn - preset.val) < 0.04 ? "default" : "outline"}
                  onClick={() => updateField("photoWidthIn", preset.val)}
                  className="h-7 px-2 text-[11px] tabular-nums"
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Lebar (inci)</span>
                <Input
                  type="number"
                  step={0.05}
                  min={1.0}
                  max={7.2}
                  value={settings.photoWidthIn}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1.0 && n <= 7.2) {
                      updateField("photoWidthIn", Math.round(n * 100) / 100);
                    }
                  }}
                  className="h-7 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Tinggi Maks (inci)</span>
                <Input
                  type="number"
                  step={0.2}
                  min={2}
                  max={9.5}
                  value={settings.photoMaxHeightIn}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 2 && n <= 9.5) {
                      updateField("photoMaxHeightIn", Math.round(n * 100) / 100);
                    }
                  }}
                  className="h-7 text-xs tabular-nums"
                />
              </div>
            </div>

            {selectedImageWidthIn != null && selectedImageWidthIn > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  updateField(
                    "photoWidthIn",
                    Math.max(1.0, Math.min(7.2, Math.round(selectedImageWidthIn * 100) / 100))
                  )
                }
                className="h-7 w-full text-[11px]"
              >
                Ambil Lebar dari Gambar Terpilih ({selectedImageWidthIn.toFixed(2)}&quot;)
              </Button>
            )}
          </div>

          {/* Grid, Perataan, Font & Opsi Halaman */}
          <div className="space-y-2.5 rounded-md border p-2.5">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Tata Letak Grid Foto per Baris
              </span>
              <div className="grid grid-cols-3 gap-1">
                {([
                  [1, "1 Kolom"],
                  [2, "2 Kolom"],
                  [3, "3 / Baris"],
                ] as const).map(([cols, colLabel]) => (
                  <Button
                    key={cols}
                    type="button"
                    size="sm"
                    variant={settings.photoCols === cols ? "default" : "outline"}
                    onClick={() =>
                      onChange({
                        ...settings,
                        photoCols: cols,
                        photoWidthIn: recommendedPhotoWidthForCols(cols),
                      })
                    }
                    className="h-7 px-2 text-[11px]"
                  >
                    {colLabel}
                  </Button>
                ))}
              </div>
              {settings.photoCols > 1 && (
                <p className="text-[10px] text-muted-foreground">
                  Otomatis menyesuaikan lebar maks {settings.photoCols} kolom pada lebar margin A4.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">Perataan Foto di Sel</span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ["left", AlignLeft, "Kiri"],
                    ["center", AlignCenter, "Tengah"],
                    ["right", AlignRight, "Kanan"],
                  ] as const
                ).map(([al, Icon, title]) => (
                  <Button
                    key={al}
                    type="button"
                    size="icon"
                    variant={settings.photoAlign === al ? "default" : "outline"}
                    onClick={() => updateField("photoAlign", al)}
                    className="h-7 w-full"
                    title={title}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Font Lampiran</span>
                <Select
                  value={settings.fontFamily}
                  onValueChange={(v) => v && updateField("fontFamily", v)}
                >
                  <SelectTrigger className="h-7 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONT_CHOICES.map((f) => (
                      <SelectItem key={f} value={f} className="text-xs">
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Ukuran Judul (pt)</span>
                <Input
                  type="number"
                  step={0.5}
                  min={9}
                  max={20}
                  value={settings.titleFontSizePt}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 9 && n <= 20) {
                      updateField("titleFontSizePt", n);
                    }
                  }}
                  className="h-7 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={settings.separatePages}
                  onCheckedChange={(v) => updateField("separatePages", v === true)}
                />
                <span>Pisahkan tiap seksi di halaman tersendiri</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={settings.includeCaption}
                  onCheckedChange={(v) => updateField("includeCaption", v === true)}
                />
                <span>Tampilkan deskripsi / keterangan di bawah foto</span>
              </label>
            </div>
          </div>

          {/* Bagian Seksi Evidence */}
          <div className="space-y-2 rounded-md border p-2.5">
            <p className="font-semibold text-foreground">Bagian Lampiran Survei</p>
            <div className="space-y-2">
              {SURVEY_SECTION_ORDER.map(({ key, label }) => {
                const sec = settings.sections[key];
                return (
                  <div key={key} className="space-y-1.5 rounded border bg-muted/20 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 font-medium">
                        <Checkbox
                          checked={sec.enabled}
                          onCheckedChange={(v) => updateSection(key, { enabled: v === true })}
                        />
                        <span>{label}</span>
                      </label>
                      {sec.enabled && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] text-muted-foreground">Simulasi:</span>
                          {PHOTO_COUNT_PRESETS.map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => updateSection(key, { prototypePhotoCount: cnt })}
                              className={`rounded border px-1.5 py-0.5 text-[10px] tabular-nums ${
                                sec.prototypePhotoCount === cnt
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-background text-muted-foreground hover:text-foreground"
                              }`}
                              title={`Simulasikan ${cnt} foto (${Math.ceil(cnt / settings.photoCols)} baris pada grid ${settings.photoCols} kolom)`}
                            >
                              {cnt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {sec.enabled && !compact && (
                      <div className="space-y-1 pl-6">
                        <Input
                          value={sec.title}
                          onChange={(e) => updateSection(key, { title: e.target.value })}
                          placeholder="Judul seksi..."
                          className="h-7 text-[11px] font-medium"
                        />
                        <Input
                          value={sec.subtitle}
                          onChange={(e) => updateSection(key, { subtitle: e.target.value })}
                          placeholder="Subjudul seksi..."
                          className="h-7 text-[11px]"
                        />
                        {key === "boq" && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                              <Checkbox
                                checked={settings.includeBoqTable}
                                onCheckedChange={(v) =>
                                  updateField("includeBoqTable", v === true)
                                }
                              />
                              <span>Tabel BOQ</span>
                            </label>
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                              <Checkbox
                                checked={settings.includeBoqPhotos}
                                onCheckedChange={(v) =>
                                  updateField("includeBoqPhotos", v === true)
                                }
                              />
                              <span>Lampiran Gambar BOQ</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {onApplyRebuild && (
        <Button
          type="button"
          size="sm"
          disabled={applying}
          onClick={onApplyRebuild}
          className="w-full text-xs"
        >
          {applying ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          )}
          Terapkan &amp; Simulasikan ke Canvas
        </Button>
      )}
    </div>
  );
}
