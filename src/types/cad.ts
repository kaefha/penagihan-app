export interface KmlFeature {
  id: string;
  name: string;
  description: string;
  layer: string;
  type: "Point" | "LineString" | "Polygon";
  coordinates: [number, number][];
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
