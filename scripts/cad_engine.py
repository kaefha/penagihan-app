import glob
import json
import math
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from typing import Any, Dict, List, Optional, Tuple

import ezdxf
from pyproj import Transformer


def sanitize_layer_name(name: str, fallback: str = "KML_DEFAULT") -> str:
    cleaned = re.sub(r'[<>\\/"\":;?*|=`,]', "_", name.strip())
    cleaned = re.sub(r"\s+", "_", cleaned)
    cleaned = cleaned[:60].strip("_")
    return cleaned if cleaned else fallback


def find_accoreconsole() -> Optional[str]:
    env_path = os.environ.get("AUTOCAD_CORE_CONSOLE")
    if env_path and os.path.isfile(env_path):
        return env_path
    candidates = sorted(
        glob.glob(r"C:\Program Files\Autodesk\AutoCAD *\accoreconsole.exe"),
        reverse=True,
    )
    for path in candidates:
        if os.path.isfile(path):
            return path
    return None


def find_oda_converter() -> Optional[str]:
    in_path = shutil.which("ODAFileConverter")
    if in_path:
        return in_path
    candidates = sorted(
        glob.glob(r"C:\Program Files\ODA\ODAFileConverter*\ODAFileConverter.exe"),
        reverse=True,
    )
    for path in candidates:
        if os.path.isfile(path):
            return path
    return None


def get_utm_epsg(lat: float, lon: float) -> Tuple[int, str]:
    zone = int((lon + 180.0) / 6.0) + 1
    if lat >= 0:
        return 32600 + zone, f"{zone}N"
    return 32700 + zone, f"{zone}S"


def extract_kml_bytes(file_path: str) -> bytes:
    if file_path.lower().endswith(".kmz") or zipfile.is_zipfile(file_path):
        with zipfile.ZipFile(file_path, "r") as zf:
            names = zf.namelist()
            if "doc.kml" in names:
                return zf.read("doc.kml")
            for name in names:
                if name.lower().endswith(".kml"):
                    return zf.read(name)
        raise ValueError("File KMZ tidak berisi file .kml di dalamnya.")
    with open(file_path, "rb") as f:
        return f.read()


def parse_coord_string(coord_text: str) -> List[List[float]]:
    points: List[List[float]] = []
    if not coord_text:
        return points
    for token in coord_text.strip().split():
        parts = token.split(",")
        if len(parts) >= 2:
            try:
                lon = float(parts[0])
                lat = float(parts[1])
                points.append([lat, lon])
            except ValueError:
                continue
    return points


def local_tag(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def parse_kml_file(file_path: str, fetch_roads: bool = False) -> Dict[str, Any]:
    raw = extract_kml_bytes(file_path)
    root = ET.fromstring(raw)

    features: List[Dict[str, Any]] = []
    layers_set: Dict[str, int] = {}
    counter = 0

    def walk(node: ET.Element, folder_stack: List[str]) -> None:
        nonlocal counter
        tag = local_tag(node.tag)

        if tag in ("Document", "Folder"):
            name_el = next((c for c in node if local_tag(c.tag) == "name"), None)
            folder_name = (name_el.text or "").strip() if name_el is not None else ""
            next_stack = folder_stack + ([folder_name] if folder_name and tag == "Folder" else [])
            for child in node:
                walk(child, next_stack)
            return

        if tag == "Placemark":
            name_el = next((c for c in node if local_tag(c.tag) == "name"), None)
            desc_el = next((c for c in node if local_tag(c.tag) == "description"), None)
            pm_name = (name_el.text or "").strip() if name_el is not None else f"Item {counter + 1}"
            pm_desc = (desc_el.text or "").strip() if desc_el is not None else ""
            layer_name = " / ".join(folder_stack) if folder_stack else "Default Layer"

            geoms: List[Tuple[str, List[List[float]]]] = []
            for el in node.iter():
                t = local_tag(el.tag)
                if t == "Point":
                    c_el = next((c for c in el.iter() if local_tag(c.tag) == "coordinates"), None)
                    if c_el is not None and c_el.text:
                        pts = parse_coord_string(c_el.text)
                        if pts:
                            geoms.append(("Point", [pts[0]]))
                elif t == "LineString":
                    c_el = next((c for c in el.iter() if local_tag(c.tag) == "coordinates"), None)
                    if c_el is not None and c_el.text:
                        pts = parse_coord_string(c_el.text)
                        if len(pts) >= 2:
                            geoms.append(("LineString", pts))
                elif t == "Polygon":
                    c_el = next((c for c in el.iter() if local_tag(c.tag) == "coordinates"), None)
                    if c_el is not None and c_el.text:
                        pts = parse_coord_string(c_el.text)
                        if len(pts) >= 3:
                            geoms.append(("Polygon", pts))

            for gtype, pts in geoms:
                counter += 1
                features.append(
                    {
                        "id": f"kml-{counter}",
                        "name": pm_name,
                        "description": pm_desc,
                        "layer": layer_name,
                        "type": gtype,
                        "coordinates": pts,
                    }
                )
                layers_set[layer_name] = layers_set.get(layer_name, 0) + 1
            return

        for child in node:
            walk(child, folder_stack)

    walk(root, [])

    all_lats = [pt[0] for feat in features for pt in feat["coordinates"]]
    all_lons = [pt[1] for feat in features for pt in feat["coordinates"]]

    bounds = None
    roads: List[Dict[str, Any]] = []
    road_warning: Optional[str] = None

    if all_lats and all_lons:
        min_lat, max_lat = min(all_lats), max(all_lats)
        min_lon, max_lon = min(all_lons), max(all_lons)
        # Pad ~150m (~0.0015 deg) so surrounding roads are visible
        pad = 0.0015
        bounds = [min_lat - pad, min_lon - pad, max_lat + pad, max_lon + pad]

        if fetch_roads:
            # Guard against huge country-wide bounding boxes
            lat_span = bounds[2] - bounds[0]
            lon_span = bounds[3] - bounds[1]
            if lat_span > 0.25 or lon_span > 0.25:
                road_warning = "Area KML terlalu luas (>25 km) untuk mengambil jaringan jalan otomatis."
            else:
                try:
                    roads = fetch_osm_roads(bounds)
                except Exception as exc:
                    road_warning = f"Gagal mengambil data jalan OSM: {exc}"

    return {
        "features": features,
        "layers": [{"name": k, "count": v} for k, v in layers_set.items()],
        "bounds": bounds,
        "roads": roads,
        "roadWarning": road_warning,
    }


def fetch_osm_roads(bounds: List[float]) -> List[Dict[str, Any]]:
    south, west, north, east = bounds
    query = (
        f'[out:json][timeout:20];'
        f'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street)$"]'
        f'({south},{west},{north},{east});'
        f'out body;>;out skel qt;'
    )
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=data,
        headers={"User-Agent": "AplikasiPenagihan-KML2DWG/1.0"},
    )
    with urllib.request.urlopen(req, timeout=22) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    nodes: Dict[int, Tuple[float, float]] = {}
    for el in payload.get("elements", []):
        if el.get("type") == "node":
            nodes[el["id"]] = (el["lat"], el["lon"])

    roads: List[Dict[str, Any]] = []
    for el in payload.get("elements", []):
        if el.get("type") == "way":
            coords = [list(nodes[nid]) for nid in el.get("nodes", []) if nid in nodes]
            if len(coords) < 2:
                continue
            tags = el.get("tags", {})
            hw = tags.get("highway", "unclassified")
            name = tags.get("name") or f"Jalan ({hw})"
            roads.append(
                {
                    "id": f"road-{el['id']}",
                    "name": name,
                    "highway": hw,
                    "coordinates": coords,
                }
            )
    return roads


def dxf_to_dwg_autocad(dxf_path: str, dwg_path: str, accore: str) -> None:
    work_dir = os.path.dirname(dxf_path)
    scr_path = os.path.join(work_dir, "convert_to_dwg.scr")
    dxf_norm = os.path.abspath(dxf_path).replace("\\", "/")
    dwg_norm = os.path.abspath(dwg_path).replace("\\", "/")

    with open(scr_path, "w", encoding="utf-8") as f:
        f.write(f'_SAVEAS\n2018\n"{dwg_norm}"\n_QUIT\n_Y\n')

    proc = subprocess.run(
        [accore, "/i", os.path.abspath(dxf_path), "/s", os.path.abspath(scr_path), "/l", "en-US"],
        cwd=work_dir,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if not os.path.isfile(dwg_path):
        raise RuntimeError(
            f"AutoCAD Core Console gagal membuat DWG (exit {proc.returncode}): {proc.stdout[-400:]}"
        )


def dwg_to_dxf_autocad(dwg_path: str, dxf_path: str, accore: str) -> None:
    work_dir = os.path.dirname(dxf_path)
    scr_path = os.path.join(work_dir, "convert_to_dxf.scr")
    dxf_norm = os.path.abspath(dxf_path).replace("\\", "/")

    with open(scr_path, "w", encoding="utf-8") as f:
        f.write(f'_SAVEAS\nDXF\n16\n"{dxf_norm}"\n_QUIT\n_Y\n')

    proc = subprocess.run(
        [accore, "/i", os.path.abspath(dwg_path), "/s", os.path.abspath(scr_path), "/l", "en-US"],
        cwd=work_dir,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if not os.path.isfile(dxf_path):
        raise RuntimeError(
            f"AutoCAD Core Console gagal membaca DWG (exit {proc.returncode}): {proc.stdout[-400:]}"
        )


def export_cad(payload_path: str, output_dir: str, basename: str) -> Dict[str, Any]:
    with open(payload_path, "r", encoding="utf-8") as f:
        payload = json.load(f)

    features: List[Dict[str, Any]] = payload.get("features", [])
    roads: List[Dict[str, Any]] = payload.get("roads", [])
    options: Dict[str, Any] = payload.get("options", {})
    include_coord_labels = bool(options.get("includeCoordLabels", True))
    include_road_labels = bool(options.get("includeRoadLabels", True))
    target_format = options.get("format", "dwg").lower()

    all_pts = [pt for feat in features for pt in feat.get("coordinates", [])]
    if not all_pts:
        all_pts = [pt for road in roads for pt in road.get("coordinates", [])]
    if not all_pts:
        raise ValueError("Tidak ada fitur atau jalan yang dipilih untuk diekspor.")

    avg_lat = sum(p[0] for p in all_pts) / len(all_pts)
    avg_lon = sum(p[1] for p in all_pts) / len(all_pts)
    epsg, utm_zone = get_utm_epsg(avg_lat, avg_lon)
    transformer = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True)

    doc = ezdxf.new("R2018")
    msp = doc.modelspace()

    # Standard road & label layers
    road_layers = {
        "JALAN_UTAMA": 1,       # Red
        "JALAN_KOLEKTOR": 30,   # Orange
        "JALAN_LINGKUNGAN": 8,  # Gray
        "NAMA_JALAN": 7,        # White/Black
        "KML_LABEL": 3,         # Green
    }
    for lname, color in road_layers.items():
        if lname not in doc.layers:
            doc.layers.add(lname, color=color)

    # Draw roads
    major_hw = {"motorway", "trunk", "primary"}
    collector_hw = {"secondary", "tertiary"}
    for road in roads:
        coords = road.get("coordinates", [])
        if len(coords) < 2:
            continue
        hw = road.get("highway", "unclassified")
        if hw in major_hw:
            lname = "JALAN_UTAMA"
        elif hw in collector_hw:
            lname = "JALAN_KOLEKTOR"
        else:
            lname = "JALAN_LINGKUNGAN"

        utm_pts = [transformer.transform(lon, lat) for lat, lon in coords]
        msp.add_lwpolyline(utm_pts, dxfattribs={"layer": lname})

        if include_road_labels and road.get("name") and not road["name"].startswith("Jalan ("):
            mid_idx = len(utm_pts) // 2
            mx, my = utm_pts[mid_idx]
            msp.add_text(
                road["name"],
                height=2.0,
                dxfattribs={"layer": "NAMA_JALAN"},
            ).set_placement((mx, my))

    # Draw KML features grouped by layer
    layer_colors = [5, 6, 4, 2, 40, 140, 210]
    assigned_colors: Dict[str, int] = {}

    for feat in features:
        raw_layer = feat.get("layer", "Default")
        lname = sanitize_layer_name(f"KML_{raw_layer}")
        if lname not in assigned_colors:
            color = layer_colors[len(assigned_colors) % len(layer_colors)]
            assigned_colors[lname] = color
            if lname not in doc.layers:
                doc.layers.add(lname, color=color)

        coords = feat.get("coordinates", [])
        ftype = feat.get("type")
        fname = feat.get("name", "")
        if not coords:
            continue

        utm_pts = [transformer.transform(lon, lat) for lat, lon in coords]

        if ftype == "Point":
            px, py = utm_pts[0]
            lat0, lon0 = coords[0]
            msp.add_point((px, py), dxfattribs={"layer": lname})
            msp.add_circle((px, py), radius=1.5, dxfattribs={"layer": lname})
            if include_coord_labels:
                label = f"{fname} ({lat0:.6f}, {lon0:.6f})" if fname else f"({lat0:.6f}, {lon0:.6f})"
                msp.add_text(
                    label,
                    height=1.8,
                    dxfattribs={"layer": "KML_LABEL"},
                ).set_placement((px + 2.0, py + 1.5))
        elif ftype == "LineString" and len(utm_pts) >= 2:
            msp.add_lwpolyline(utm_pts, dxfattribs={"layer": lname})
            if include_coord_labels and fname:
                mx, my = utm_pts[len(utm_pts) // 2]
                msp.add_text(
                    fname,
                    height=1.8,
                    dxfattribs={"layer": "KML_LABEL"},
                ).set_placement((mx, my + 1.5))
        elif ftype == "Polygon" and len(utm_pts) >= 3:
            msp.add_lwpolyline(utm_pts, close=True, dxfattribs={"layer": lname})

    os.makedirs(output_dir, exist_ok=True)
    dxf_path = os.path.join(output_dir, f"{basename}.dxf")
    doc.saveas(dxf_path)

    if target_format == "dwg":
        accore = find_accoreconsole()
        if accore:
            dwg_path = os.path.join(output_dir, f"{basename}.dwg")
            dxf_to_dwg_autocad(dxf_path, dwg_path, accore)
            return {
                "ok": True,
                "format": "dwg",
                "filePath": dwg_path,
                "epsg": epsg,
                "utmZone": utm_zone,
                "converter": os.path.basename(os.path.dirname(accore)),
                "featureCount": len(features),
                "roadCount": len(roads),
            }
        raise RuntimeError("Tidak ditemukan AutoCAD Core Console untuk mengonversi DXF ke DWG.")

    return {
        "ok": True,
        "format": "dxf",
        "filePath": dxf_path,
        "epsg": epsg,
        "utmZone": utm_zone,
        "converter": "ezdxf",
        "featureCount": len(features),
        "roadCount": len(roads),
    }


def read_dwg_file(input_path: str, work_dir: str, source_crs: str = "EPSG:32647") -> Dict[str, Any]:
    os.makedirs(work_dir, exist_ok=True)
    ext = os.path.splitext(input_path)[1].lower()

    if ext == ".dwg":
        accore = find_accoreconsole()
        if not accore:
            raise RuntimeError("AutoCAD Core Console tidak ditemukan untuk membaca file .dwg.")
        dxf_path = os.path.join(work_dir, "converted.dxf")
        dwg_to_dxf_autocad(input_path, dxf_path, accore)
    elif ext == ".dxf":
        dxf_path = input_path
    else:
        raise ValueError("Format file harus .dwg atau .dxf")

    doc = ezdxf.readfile(dxf_path)
    msp = doc.modelspace()

    to_wgs84 = (
        None
        if source_crs.upper() == "EPSG:4326"
        else Transformer.from_crs(source_crs, "EPSG:4326", always_xy=True)
    )

    def to_latlon(x: float, y: float) -> Optional[List[float]]:
        if to_wgs84 is None:
            lat, lon = y, x
        else:
            lon, lat = to_wgs84.transform(x, y)
        if not (math.isfinite(lat) and math.isfinite(lon)):
            return None
        if abs(lat) > 90 or abs(lon) > 180:
            return None
        return [lat, lon]

    layer_counts: Dict[str, int] = {}
    type_counts: Dict[str, int] = {}
    texts: List[Dict[str, Any]] = []
    features: List[Dict[str, Any]] = []
    polylines_length = 0.0
    feat_counter = 0

    for entity in msp:
        etype = entity.dxftype()
        layer = entity.dxf.layer
        layer_counts[layer] = layer_counts.get(layer, 0) + 1
        type_counts[etype] = type_counts.get(etype, 0) + 1

        if etype in ("TEXT", "MTEXT"):
            content = entity.plain_text() if etype == "MTEXT" else entity.dxf.text
            if content and content.strip() and len(texts) < 100:
                texts.append({"layer": layer, "text": content.strip()})
        elif etype == "POINT":
            loc = entity.dxf.location
            ll = to_latlon(float(loc.x), float(loc.y))
            if ll:
                feat_counter += 1
                features.append(
                    {
                        "id": f"cad-{feat_counter}",
                        "name": f"Point {feat_counter}",
                        "description": f"Layer: {layer}",
                        "layer": layer,
                        "type": "Point",
                        "coordinates": [ll],
                    }
                )
        elif etype == "CIRCLE":
            c = entity.dxf.center
            ll = to_latlon(float(c.x), float(c.y))
            if ll:
                feat_counter += 1
                features.append(
                    {
                        "id": f"cad-{feat_counter}",
                        "name": f"Circle {feat_counter}",
                        "description": f"Layer: {layer}",
                        "layer": layer,
                        "type": "Point",
                        "coordinates": [ll],
                    }
                )
        elif etype == "LINE":
            s = entity.dxf.start
            e = entity.dxf.end
            polylines_length += math.hypot(float(e.x) - float(s.x), float(e.y) - float(s.y))
            ll1 = to_latlon(float(s.x), float(s.y))
            ll2 = to_latlon(float(e.x), float(e.y))
            if ll1 and ll2:
                feat_counter += 1
                features.append(
                    {
                        "id": f"cad-{feat_counter}",
                        "name": f"Line {feat_counter}",
                        "description": f"Layer: {layer}",
                        "layer": layer,
                        "type": "LineString",
                        "coordinates": [ll1, ll2],
                    }
                )
        elif etype == "LWPOLYLINE":
            pts = list(entity.get_points("xy"))
            for i in range(len(pts) - 1):
                dx = pts[i + 1][0] - pts[i][0]
                dy = pts[i + 1][1] - pts[i][1]
                polylines_length += math.hypot(dx, dy)
            coords = [ll for (x, y) in pts if (ll := to_latlon(float(x), float(y))) is not None]
            if len(coords) >= 2:
                feat_counter += 1
                is_closed = bool(getattr(entity, "closed", False)) and len(coords) >= 3
                features.append(
                    {
                        "id": f"cad-{feat_counter}",
                        "name": f"Polyline {feat_counter}",
                        "description": f"Layer: {layer}",
                        "layer": layer,
                        "type": "Polygon" if is_closed else "LineString",
                        "coordinates": coords,
                    }
                )
        elif etype == "POLYLINE":
            pts = [(float(v.dxf.location.x), float(v.dxf.location.y)) for v in entity.vertices]
            for i in range(len(pts) - 1):
                polylines_length += math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
            coords = [ll for (x, y) in pts if (ll := to_latlon(x, y)) is not None]
            if len(coords) >= 2:
                feat_counter += 1
                features.append(
                    {
                        "id": f"cad-{feat_counter}",
                        "name": f"Polyline {feat_counter}",
                        "description": f"Layer: {layer}",
                        "layer": layer,
                        "type": "LineString",
                        "coordinates": coords,
                    }
                )

    all_lats = [pt[0] for feat in features for pt in feat["coordinates"]]
    all_lons = [pt[1] for feat in features for pt in feat["coordinates"]]
    bounds = None
    if all_lats and all_lons:
        pad = 0.0005
        bounds = [min(all_lats) - pad, min(all_lons) - pad, max(all_lats) + pad, max(all_lons) + pad]

    layers = []
    for l in doc.layers:
        layers.append(
            {
                "name": l.dxf.name,
                "color": l.dxf.color,
                "entityCount": layer_counts.get(l.dxf.name, 0),
            }
        )

    return {
        "ok": True,
        "sourceCrs": source_crs,
        "dxfVersion": doc.dxfversion,
        "totalEntities": sum(type_counts.values()),
        "entityTypes": type_counts,
        "layers": layers,
        "polylineLengthMeters": round(polylines_length, 2),
        "texts": texts,
        "features": features,
        "bounds": bounds,
    }


def export_kml_file(payload_path: str, output_kml_path: str) -> Dict[str, Any]:
    with open(payload_path, "r", encoding="utf-8") as f:
        payload = json.load(f)

    features: List[Dict[str, Any]] = payload.get("features", [])
    doc_name: str = payload.get("docName", "Export CAD to KML")
    if not features:
        raise ValueError("Tidak ada fitur geometri yang dipilih untuk diekspor ke KML.")

    kml_el = ET.Element("kml", xmlns="http://www.opengis.net/kml/2.2")
    doc_el = ET.SubElement(kml_el, "Document")
    ET.SubElement(doc_el, "name").text = doc_name

    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for feat in features:
        layer = feat.get("layer") or "Default"
        grouped.setdefault(layer, []).append(feat)

    for layer_name, items in grouped.items():
        folder_el = ET.SubElement(doc_el, "Folder")
        ET.SubElement(folder_el, "name").text = layer_name
        for feat in items:
            pm = ET.SubElement(folder_el, "Placemark")
            ET.SubElement(pm, "name").text = feat.get("name") or "Item"
            if feat.get("description"):
                ET.SubElement(pm, "description").text = feat["description"]

            coords = feat.get("coordinates", [])
            ftype = feat.get("type")
            coord_str = " ".join(f"{lon:.7f},{lat:.7f},0" for lat, lon in coords)

            if ftype == "Point" and coords:
                pt_el = ET.SubElement(pm, "Point")
                ET.SubElement(pt_el, "coordinates").text = f"{coords[0][1]:.7f},{coords[0][0]:.7f},0"
            elif ftype == "LineString" and len(coords) >= 2:
                ls_el = ET.SubElement(pm, "LineString")
                ET.SubElement(ls_el, "tessellate").text = "1"
                ET.SubElement(ls_el, "coordinates").text = coord_str
            elif ftype == "Polygon" and len(coords) >= 3:
                poly_el = ET.SubElement(pm, "Polygon")
                outer_el = ET.SubElement(poly_el, "outerBoundaryIs")
                ring_el = ET.SubElement(outer_el, "LinearRing")
                closed_coords = coords if coords[0] == coords[-1] else coords + [coords[0]]
                ET.SubElement(ring_el, "coordinates").text = " ".join(
                    f"{lon:.7f},{lat:.7f},0" for lat, lon in closed_coords
                )

    os.makedirs(os.path.dirname(output_kml_path), exist_ok=True)
    tree = ET.ElementTree(kml_el)
    ET.indent(tree, space="  ")
    tree.write(output_kml_path, encoding="utf-8", xml_declaration=True)

    return {
        "ok": True,
        "filePath": output_kml_path,
        "featureCount": len(features),
        "layerCount": len(grouped),
    }


def main() -> None:
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing subcommand"}))
        sys.exit(1)

    cmd = sys.argv[1]
    try:
        if cmd == "parse-kml":
            file_path = sys.argv[2]
            fetch_roads = "--fetch-roads" in sys.argv[3:]
            result = parse_kml_file(file_path, fetch_roads=fetch_roads)
        elif cmd == "export-cad":
            payload_path = sys.argv[2]
            output_dir = sys.argv[3]
            basename = sys.argv[4]
            result = export_cad(payload_path, output_dir, basename)
        elif cmd == "read-dwg":
            input_path = sys.argv[2]
            work_dir = sys.argv[3]
            crs = "EPSG:32647"
            if "--crs" in sys.argv:
                idx = sys.argv.index("--crs")
                if idx + 1 < len(sys.argv):
                    crs = sys.argv[idx + 1]
            result = read_dwg_file(input_path, work_dir, source_crs=crs)
        elif cmd == "export-kml":
            payload_path = sys.argv[2]
            output_kml_path = sys.argv[3]
            result = export_kml_file(payload_path, output_kml_path)
        else:
            raise ValueError(f"Unknown subcommand: {cmd}")
        print(json.dumps(result, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
