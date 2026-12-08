"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  MapPin,
  Pentagon,
  Route,
} from "lucide-react";
import type { KmlTreeNode } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

function collectFeatureIds(node: KmlTreeNode): string[] {
  if (node.kind === "feature" && node.featureId) {
    return [node.featureId];
  }
  const ids: string[] = [];
  for (const child of node.children ?? []) {
    ids.push(...collectFeatureIds(child));
  }
  return ids;
}

interface TreeNodeRowProps {
  node: KmlTreeNode;
  depth: number;
  selectedFeatureIds: Record<string, boolean>;
  onToggleFeatureIds: (ids: string[], checked: boolean) => void;
  onFocusFeature: (featureId: string) => void;
}

function TreeNodeRow({
  node,
  depth,
  selectedFeatureIds,
  onToggleFeatureIds,
  onFocusFeature,
}: TreeNodeRowProps) {
  const [expanded, setExpanded] = useState(depth < 1);

  if (node.kind === "folder") {
    const childIds = collectFeatureIds(node);
    const selectedCount = childIds.filter((id) => selectedFeatureIds[id] !== false).length;
    const allChecked = childIds.length > 0 && selectedCount === childIds.length;
    const someChecked = selectedCount > 0 && selectedCount < childIds.length;

    return (
      <div>
        <div
          className="flex items-center justify-between gap-1.5 rounded px-1 py-1 hover:bg-muted/60"
          style={{ paddingLeft: `${depth * 14 + 4}px` }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={expanded ? "Tutup folder" : "Buka folder"}
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            <Checkbox
              checked={allChecked}
              onCheckedChange={(v) => onToggleFeatureIds(childIds, v === true)}
            />
            {expanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            )}
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="truncate text-left text-sm font-medium hover:underline"
              title={node.name}
            >
              {node.name}
            </button>
          </div>
          <Badge variant="secondary" className="shrink-0 text-xs px-1.5 py-0">
            {selectedCount}/{childIds.length}
          </Badge>
        </div>

        {expanded &&
          (node.children ?? []).map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedFeatureIds={selectedFeatureIds}
              onToggleFeatureIds={onToggleFeatureIds}
              onFocusFeature={onFocusFeature}
            />
          ))}
      </div>
    );
  }

  const featId = node.featureId || "";
  const isChecked = selectedFeatureIds[featId] !== false;
  const TypeIcon =
    node.featureType === "Point"
      ? MapPin
      : node.featureType === "Polygon"
        ? Pentagon
        : Route;

  return (
    <div
      className="flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-muted/60"
      style={{ paddingLeft: `${depth * 14 + 22}px` }}
    >
      <Checkbox
        checked={isChecked}
        onCheckedChange={(v) => onToggleFeatureIds([featId], v === true)}
      />
      {node.iconUrl ? (
        <img
          src={node.iconUrl}
          alt=""
          className="h-3.5 w-3.5 shrink-0 object-contain"
        />
      ) : node.color ? (
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60"
          style={{ backgroundColor: node.color }}
        />
      ) : (
        <TypeIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      )}
      <button
        type="button"
        onClick={() => onFocusFeature(featId)}
        className="truncate text-left text-xs text-foreground/90 hover:text-primary hover:underline"
        title={`Klik untuk zoom ke ${node.name}`}
      >
        {node.name}
      </button>
    </div>
  );
}

interface KmlLayerTreeProps {
  tree: KmlTreeNode[];
  selectedFeatureIds: Record<string, boolean>;
  onToggleFeatureIds: (ids: string[], checked: boolean) => void;
  onFocusFeature: (featureId: string) => void;
}

export function KmlLayerTree({
  tree,
  selectedFeatureIds,
  onToggleFeatureIds,
  onFocusFeature,
}: KmlLayerTreeProps) {
  return (
    <div className="space-y-0.5">
      {tree.map((node) => (
        <TreeNodeRow
          key={node.id}
          node={node}
          depth={0}
          selectedFeatureIds={selectedFeatureIds}
          onToggleFeatureIds={onToggleFeatureIds}
          onFocusFeature={onFocusFeature}
        />
      ))}
    </div>
  );
}
