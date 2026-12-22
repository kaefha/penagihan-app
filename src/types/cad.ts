export interface KmlFeature {
  id: string;
  name: string;
  description: string;
  layer: string;
  type: "Point" | "LineString" | "Polygon";
  color?: string | null;
  iconUrl?: string | null;
  tintable?: boolean;
  coordinates: [number, number][];
}

export interface KmlTreeNode {
  id: string;
  kind: "folder" | "feature";
  name: string;
  children?: KmlTreeNode[];
  featureId?: string;
  featureType?: "Point" | "LineString" | "Polygon";
  color?: string | null;
  iconUrl?: string | null;
}

export interface KmlLayerSummary {
  name: string;
  count: number;
}

export interface OsmRoad {
  id: string;
  name: string;
  highway: string;
  coordinates: [number, number][];
}

export interface KmlParseResult {
  features: KmlFeature[];
  layers: KmlLayerSummary[];
  tree?: KmlTreeNode[];
  bounds: [number, number, number, number] | null;
  roads: OsmRoad[];
  roadWarning?: string | null;
}

export interface DwgReadResult {
  ok: boolean;
  sourceCrs: string;
  dxfVersion: string;
  totalEntities: number;
  entityTypes: Record<string, number>;
  layers: { name: string; color: number; entityCount: number }[];
  polylineLengthMeters: number;
  texts: { layer: string; text: string }[];
  features: KmlFeature[];
  bounds: [number, number, number, number] | null;
}
