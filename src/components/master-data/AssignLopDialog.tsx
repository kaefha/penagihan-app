"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckSquare, Loader2, MapPin, Save, Search } from "lucide-react";
import type { MasterLop, MasterSuratPesanan } from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { assignMasterEntityLops, type AssignableLopEntity } from "./master-helpers";

/**
 * Daftar centang LOP terpusat (mensyaratkan LOP sudah terinput di Master LOP).
 */
export function LopMultiSelectChecklist({
  label = "Tetapkan ke Lokasi / LOP",
  lops,
  selectedIds,
  onChange,
  getHintBadge,
  compact = false,
}: {
  label?: string;
  lops: MasterLop[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  getHintBadge?: (lop: MasterLop) => string | null;
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredLops = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lops;
    return lops.filter((l) =>
      `${l.name} ${l.area ?? ""} ${l.sto ?? ""} ${l.idIhld ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [lops, query]);

  function toggleOne(id: string, checked: boolean) {
    if (checked) {
      if (!selectedSet.has(id)) onChange([...selectedIds, id]);
    } else {
      onChange(selectedIds.filter((x) => x !== id));
    }
  }

  function selectAllFiltered() {
    const next = new Set(selectedIds);
    for (const l of filteredLops) next.add(l.id);
    onChange(Array.from(next));
  }

  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5 text-xs font-semibold">
          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
          {label}
          <Badge variant="secondary" className="ml-1 font-mono text-[10px]">
            {selectedIds.length}/{lops.length}
          </Badge>
        </Label>
        {lops.length > 0 && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={selectAllFiltered}
              className="h-6 px-2 text-[11px]"
            >
              Pilih Semua
            </Button>
            {selectedIds.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange([])}
                className="h-6 px-2 text-[11px] text-muted-foreground"
              >
                Bersihkan
              </Button>
            )}
          </div>
        )}
      </div>

      {lops.length === 0 ? (
        <div className="rounded-md border border-dashed bg-background p-3 text-xs text-muted-foreground">
          Belum ada LOP terdaftar. Silakan input LOP terlebih dahulu di{" "}
          <Link href="/lop" className="font-medium text-primary underline">
            Manajemen LOP
          </Link>{" "}
          atau{" "}
          <Link href="/master-data/lop" className="font-medium text-primary underline">
            Master Data LOP
          </Link>
          .
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama LOP, STO, District, IHLD..."
              className="h-8 bg-background pl-8 text-xs"
            />
          </div>

          <div
            className={`space-y-1 overflow-y-auto rounded-md border bg-background p-1.5 ${
              compact ? "max-h-36" : "max-h-56"
            }`}
          >
            {filteredLops.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Tidak ada LOP yang cocok dengan pencarian.
              </p>
            ) : (
              filteredLops.map((l) => {
                const checked = selectedSet.has(l.id);
                const hint = getHintBadge ? getHintBadge(l) : null;
                return (
                  <label
                    key={l.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-xs transition-colors ${
                      checked ? "bg-sky-50/80 dark:bg-sky-950/30" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => toggleOne(l.id, v === true)}
                      />
                      <div className="min-w-0">
                        <span className="block truncate font-medium text-foreground">
                          {l.name}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {[l.area, l.sto].filter(Boolean).join(" · ") || "Belum ada District/STO"}
                        </span>
                      </div>
                    </div>
                    {hint && (
                      <Badge variant="outline" className="shrink-0 text-[10px] font-normal">
                        {hint}
                      </Badge>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Dialog terpadu untuk mengatur LOP (dan opsional SP untuk Kontrak) langsung dari Master Data.
 */
export function AssignLopDialog({
  open,
  onOpenChange,
  entity,
  entityId,
  title,
  description,
  lops,
  initialLopIds,
  getHintBadge,
  suratPesanans,
  initialSpIds,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: AssignableLopEntity;
  entityId: string;
  title: string;
  description: string;
  lops: MasterLop[];
  initialLopIds: string[];
  getHintBadge?: (lop: MasterLop) => string | null;
  suratPesanans?: MasterSuratPesanan[];
  initialSpIds?: string[];
  onSaved: () => Promise<void> | void;
}) {
  const [selectedLopIds, setSelectedLopIds] = useState<string[]>(initialLopIds);
  const [selectedSpIds, setSelectedSpIds] = useState<string[]>(initialSpIds ?? []);
  const [saving, setSaving] = useState(false);

  const selectedSpSet = useMemo(() => new Set(selectedSpIds), [selectedSpIds]);

  async function handleSave() {
    setSaving(true);
    try {
      const ok = await assignMasterEntityLops({
        entity,
        id: entityId,
        lopIds: selectedLopIds,
        spIds: entity === "kontraks" && suratPesanans ? selectedSpIds : undefined,
      });
      if (!ok) return;
      onOpenChange(false);
      await onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <CheckSquare className="h-4 w-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {entity === "kontraks" && suratPesanans && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Surat Pesanan (SP) di Kontrak Ini ({selectedSpIds.length}/{suratPesanans.length})
                </Label>
              </div>
              {suratPesanans.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada data Surat Pesanan terdaftar.
                </p>
              ) : (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border bg-background p-1.5">
                  {suratPesanans.map((sp) => {
                    const checked = selectedSpSet.has(sp.id);
                    const isOtherKontrak = Boolean(sp.kontrakId && sp.kontrakId !== entityId);
                    return (
                      <label
                        key={sp.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                          checked ? "bg-sky-50/80 dark:bg-sky-950/30" : "hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) =>
                              setSelectedSpIds((prev) =>
                                v === true ? [...prev, sp.id] : prev.filter((x) => x !== sp.id)
                              )
                            }
                          />
                          <div className="min-w-0">
                            <span className="block truncate font-mono font-medium">
                              {sp.noSp}
                            </span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {sp.pekerjaan}
                            </span>
                          </div>
                        </div>
                        {isOtherKontrak && (
                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            SP Kontrak lain
                          </Badge>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <LopMultiSelectChecklist
            label="Pilih Lokasi / LOP"
            lops={lops}
            selectedIds={selectedLopIds}
            onChange={setSelectedLopIds}
            getHintBadge={getHintBadge}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="button" disabled={saving || lops.length === 0} onClick={() => void handleSave()}>
            {saving ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-3.5 w-3.5" />
            )}
            Simpan Pengaturan LOP
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
