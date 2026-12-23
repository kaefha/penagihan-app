"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

const TOOL_TABS = [
  { href: "/tools/kml-dwg/kml-to-dwg", label: "KML / KMZ → DWG" },
  { href: "/tools/kml-dwg/read-dwg", label: "DWG / DXF → KML" },
  { href: "/tools/kml-dwg/span-generator", label: "Generator Titik & Span" },
];

export function KmlToolPageHeader({
  activeHref,
}: {
  title?: string;
  description?: string;
  activeHref: string;
}) {
  return (
    <div className="flex flex-col gap-2 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4">
        <Link
          href="/tools/kml-dwg"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tools
        </Link>

        <nav
          aria-label="Navigasi KML & DWG Tools"
          className="flex items-center gap-5 overflow-x-auto"
        >
          {TOOL_TABS.map((tab) => {
            const isActive = tab.href === activeHref;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative whitespace-nowrap pb-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
