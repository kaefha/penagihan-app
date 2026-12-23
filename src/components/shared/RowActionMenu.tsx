"use client";

import Link from "next/link";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Menu aksi titik tiga standar untuk baris tabel (opsional Lihat Detail, Edit, Hapus).
 */
export function RowActionMenu({
  ariaLabel,
  detailHref,
  onDetail,
  onEdit,
  onDelete,
}: {
  ariaLabel: string;
  detailHref?: string;
  onDetail?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" variant="ghost" size="icon" aria-label={ariaLabel} />
        }
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {detailHref && (
          <DropdownMenuItem render={<Link href={detailHref} />}>
            <Eye />
            <span>Lihat Detail</span>
          </DropdownMenuItem>
        )}
        {!detailHref && onDetail && (
          <DropdownMenuItem onClick={onDetail}>
            <Eye />
            <span>Lihat Profil</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onEdit}>
          <Pencil />
          <span>Edit</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 />
          <span>Hapus</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
