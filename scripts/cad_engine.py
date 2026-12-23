import base64
import glob
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import textwrap
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Tuple

import ezdxf
from ezdxf import bbox as ezdxf_bbox
from ezdxf.addons import Importer
from pyproj import Transformer
from shapely.geometry import LineString as ShapelyLineString, MultiPolygon, Polygon
from shapely.ops import unary_union


TEMPLATE_DXF_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "01 Referensi-Dokumen",
    "TEMPLATE.dxf",
)

TEMPLATE_BLOCK_NAMES = [
    "SYM_NEW_POLE",
    "SYM_EXISTING_POLE",
    "SYM_TIANG",
    "SYM_ODP",
    "SYM_ODC",
    "SYM_HH",
    "SYM_CLOSURE",
    "SYM_OTB",
    "SYM_SLACK_SUPPORT",
    "SYM_STO_OLT",
    "TOWER",
    "FRAME",
]


def setup_cad_symbols(doc: Any) -> None:
    if "DASHED" not in doc.linetypes:
        doc.linetypes.add("DASHED", pattern=[4.0, 2.5, -1.5], description="Dashed __ __ __")
    if "DASHDOT" not in doc.linetypes:
        doc.linetypes.add("DASHDOT", pattern=[6.0, 3.0, -1.0, 0.5, -1.5], description="Dash dot _ . _")
    if "DOTTED" not in doc.linetypes:
        doc.linetypes.add("DOTTED", pattern=[1.5, 0.3, -1.2], description="Dotted . . .")
    if "CENTER" not in doc.linetypes:
        doc.linetypes.add("CENTER", pattern=[8.0, 4.0, -1.0, 1.5, -1.5], description="Center ____ _ ____")
    if "HIDDEN" not in doc.linetypes:
        doc.linetypes.add("HIDDEN", pattern=[2.5, 1.5, -1.0], description="Hidden _ _ _")

    if os.path.isfile(TEMPLATE_DXF_PATH):
        try:
            tmpl_doc = ezdxf.readfile(TEMPLATE_DXF_PATH)
            importer = Importer(tmpl_doc, doc)
            for bname in TEMPLATE_BLOCK_NAMES:
                if bname in tmpl_doc.blocks and bname not in doc.blocks:
                    importer.import_block(bname)
            importer.finalize()
        except Exception:
            pass

    # Fallback / built-in block definitions if not in TEMPLATE.dxf
    b_attrs = {"layer": "0", "color": 256}

    if "SYM_TIANG" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_TIANG")
        blk.add_circle((0, 0), radius=1.5, dxfattribs=b_attrs)
        blk.add_line((-1.06, -1.06), (1.06, 1.06), dxfattribs=b_attrs)
        blk.add_line((-1.06, 1.06), (1.06, -1.06), dxfattribs=b_attrs)

    if "SYM_TIANG_EX" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_TIANG_EX")
        blk.add_circle((0, 0), radius=1.5, dxfattribs=b_attrs)
        blk.add_circle((0, 0), radius=0.8, dxfattribs=b_attrs)

    if "SYM_ODP" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP")
        r = 2.0
        pts = [(0.0, r), (-r * 0.866, -r * 0.5), (r * 0.866, -r * 0.5)]
        blk.add_lwpolyline(pts, close=True, dxfattribs=b_attrs)
        blk.add_circle((0, 0), radius=0.35, dxfattribs=b_attrs)

    if "SYM_ODC" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODC")
        s = 1.6
        blk.add_lwpolyline([(-s, -s), (s, -s), (s, s), (-s, s)], close=True, dxfattribs=b_attrs)
        blk.add_line((-s, -s), (s, s), dxfattribs=b_attrs)
        blk.add_line((-s, s), (s, -s), dxfattribs=b_attrs)

    if "SYM_HH" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_HH")
        blk.add_lwpolyline([(-1.8, -1.1), (1.8, -1.1), (1.8, 1.1), (-1.8, 1.1)], close=True, dxfattribs=b_attrs)
        blk.add_lwpolyline([(-1.2, -0.6), (1.2, -0.6), (1.2, 0.6), (-1.2, 0.6)], close=True, dxfattribs=b_attrs)

    if "SYM_CLOSURE" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_CLOSURE")
        d = 1.8
        blk.add_lwpolyline([(0, d), (d, 0), (0, -d), (-d, 0)], close=True, dxfattribs=b_attrs)
        blk.add_circle((0, 0), radius=0.45, dxfattribs=b_attrs)

    if "SYM_SOLID_DOT" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_SOLID_DOT")
        blk.add_circle((0, 0), radius=1.5, dxfattribs=b_attrs)
        blk.add_lwpolyline(
            [(-0.75, 0.0, 0.0, 0.0, 1.0), (0.75, 0.0, 0.0, 0.0, 1.0)],
            format="xyseb",
            close=True,
            dxfattribs={**b_attrs, "const_width": 1.5},
        )

    if "SYM_ODF_OTB" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODF_OTB")
        blk.add_lwpolyline([(-1.8, -0.95), (1.8, -0.95), (1.8, 0.95), (-1.8, 0.95)], close=True, dxfattribs=b_attrs)
        blk.add_line((-1.08, -0.95), (-1.08, 0.95), dxfattribs=b_attrs)
        blk.add_line((1.08, -0.95), (1.08, 0.95), dxfattribs=b_attrs)

    if "SYM_ODC_LEGEND" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODC_LEGEND")
        blk.add_lwpolyline([(0.0, 1.65), (1.65, -1.35), (-1.65, -1.35)], close=True, dxfattribs=b_attrs)
        blk.add_lwpolyline([(0.0, 0.55), (0.85, -0.95), (-0.85, -0.95)], close=True, dxfattribs=b_attrs)
        blk.add_line((0.0, 1.65), (0.0, -1.35), dxfattribs=b_attrs)

    if "SYM_ODP_AERIAL" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP_AERIAL")
        blk.add_lwpolyline([(0.0, 1.65), (1.55, -1.25), (-1.55, -1.25)], close=True, dxfattribs=b_attrs)

    if "SYM_ODP_AERIAL_NEW" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP_AERIAL_NEW")
        pts = [(0.0, 1.65), (1.55, -1.25), (-1.55, -1.25)]
        blk.add_lwpolyline(pts, close=True, dxfattribs=b_attrs)
        blk.add_solid(pts, dxfattribs=b_attrs)

    if "SYM_ODP_PEDESTAL" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP_PEDESTAL")
        blk.add_lwpolyline([(-1.55, 1.25), (1.55, 1.25), (0.0, -1.65)], close=True, dxfattribs=b_attrs)
        blk.add_lwpolyline([(-0.85, 1.25), (0.85, 1.25), (0.0, -0.35)], close=True, dxfattribs=b_attrs)
        blk.add_line((0.0, -0.35), (0.0, -1.65), dxfattribs=b_attrs)

    if "SYM_ODP_DINDING" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP_DINDING")
        blk.add_lwpolyline([(-1.55, 1.25), (1.55, 1.25), (0.0, -1.65)], close=True, dxfattribs=b_attrs)

    if "SYM_ODP_DINDING_NEW" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ODP_DINDING_NEW")
        pts = [(-1.55, 1.25), (1.55, 1.25), (0.0, -1.65)]
        blk.add_lwpolyline(pts, close=True, dxfattribs=b_attrs)
        blk.add_solid(pts, dxfattribs=b_attrs)

    if "SYM_OTP" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_OTP")
        blk.add_lwpolyline([(0.0, 1.65), (1.55, -1.25), (-1.55, -1.25)], close=True, dxfattribs=b_attrs)
        blk.add_circle((0.0, -0.25), radius=0.95, dxfattribs=b_attrs)

    for hname, hlabel in (("SYM_HANDHOLE_BOX", "HH"), ("SYM_MANHOLE_BOX", "MH")):
        if hname not in doc.blocks:
            blk = doc.blocks.new(name=hname)
            blk.add_lwpolyline([(-1.85, -1.05), (1.85, -1.05), (1.85, 1.05), (-1.85, 1.05)], close=True, dxfattribs=b_attrs)
            blk.add_line((-1.1, -1.05), (-1.1, 1.05), dxfattribs=b_attrs)
            blk.add_line((1.1, -1.05), (1.1, 1.05), dxfattribs=b_attrs)
            txt = blk.add_text(hlabel, height=0.85, dxfattribs=b_attrs)
            txt.set_placement((0.0, 0.0), align=ezdxf.enums.TextEntityAlignment.MIDDLE_CENTER)

    if "SYM_MSAN" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_MSAN")
        blk.add_lwpolyline([(-1.15, -1.55), (1.15, -0.85), (1.15, 0.85), (-1.15, 1.55)], close=True, dxfattribs=b_attrs)
        blk.add_line((-0.15, -1.25), (-0.15, 1.25), dxfattribs=b_attrs)

    if "SYM_SAMBUNGAN_TOTAL" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_SAMBUNGAN_TOTAL")
        blk.add_line((-2.0, 0.0), (-0.85, 0.0), dxfattribs=b_attrs)
        blk.add_line((0.85, 0.0), (2.0, 0.0), dxfattribs=b_attrs)
        blk.add_circle((0.0, 0.0), radius=0.85, dxfattribs=b_attrs)
        blk.add_line((-1.25, -1.25), (1.25, 1.25), dxfattribs=b_attrs)

    if "SYM_SAMBUNGAN_SUNTIK" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_SAMBUNGAN_SUNTIK")
        blk.add_lwpolyline([(-1.9, -0.8), (-1.9, 0.95), (1.9, 0.95)], close=False, dxfattribs=b_attrs)
        blk.add_line((-1.9, -0.2), (-0.7, -0.2), dxfattribs=b_attrs)
        blk.add_line((0.7, -0.2), (1.9, -0.2), dxfattribs=b_attrs)
        blk.add_circle((0.0, -0.2), radius=0.7, dxfattribs=b_attrs)
        blk.add_line((-0.95, -1.15), (0.95, 0.75), dxfattribs=b_attrs)

    if "SYM_SLACT_NON_JOINT" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_SLACT_NON_JOINT")
        blk.add_circle((0.0, 0.0), radius=1.35, dxfattribs=b_attrs)
        blk.add_line((-1.35, 0.0), (1.35, 0.0), dxfattribs=b_attrs)
        blk.add_line((0.0, -1.35), (0.0, 1.35), dxfattribs=b_attrs)

    if "SYM_ROSET" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_ROSET")
        blk.add_lwpolyline([(-1.3, -1.3), (1.3, -1.3), (1.3, 1.3), (-1.3, 1.3)], close=True, dxfattribs=b_attrs)
        blk.add_circle((0.0, 0.0), radius=0.85, dxfattribs=b_attrs)
        blk.add_circle((0.0, 0.0), radius=0.25, dxfattribs=b_attrs)

    if "SYM_CONNECTOR" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_CONNECTOR")
        blk.add_line((-1.9, 0.0), (1.9, 0.0), dxfattribs=b_attrs)
        blk.add_lwpolyline([(-1.05, 0.65), (-0.35, 0.0), (-1.05, -0.65)], close=False, dxfattribs=b_attrs)
        blk.add_lwpolyline([(1.05, 0.65), (0.35, 0.0), (1.05, -0.65)], close=False, dxfattribs=b_attrs)

    if "SYM_OAN_DLC_MSOAN" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_OAN_DLC_MSOAN")
        blk.add_circle((0.0, 0.0), radius=1.35, dxfattribs=b_attrs)
        blk.add_line((0.0, 0.0), (0.0, -1.35), dxfattribs=b_attrs)
        blk.add_line((0.0, 0.0), (-0.95, 0.95), dxfattribs=b_attrs)
        blk.add_line((0.0, 0.0), (0.95, 0.95), dxfattribs=b_attrs)

    if "SYM_TIANG_7M_BARU" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_TIANG_7M_BARU")
        blk.add_circle((0.0, 0.0), radius=1.35, dxfattribs=b_attrs)
        blk.add_lwpolyline(
            [(-0.675, 0.0, 0.0, 0.0, 1.0), (0.675, 0.0, 0.0, 0.0, 1.0)],
            format="xyseb",
            close=True,
            dxfattribs={**b_attrs, "const_width": 1.35},
        )

    if "SYM_TIANG_7M_EXIST" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_TIANG_7M_EXIST")
        blk.add_circle((0.0, 0.0), radius=1.35, dxfattribs=b_attrs)

    if "SYM_DEFAULT" not in doc.blocks:
        blk = doc.blocks.new(name="SYM_DEFAULT")
        blk.add_circle((0, 0), radius=1.5, dxfattribs=b_attrs)
        blk.add_point((0, 0), dxfattribs=b_attrs)


def detect_point_block(layer: str, name: str, desc: str) -> str:
    text = f" {layer} {name} {desc} ".lower()
    if any(k in text for k in ("tower", "site", "combat")):
        return "TOWER"
    if any(k in text for k in ("otb", "odf")):
        return "SYM_OTB"
    if any(k in text for k in ("slack",)):
        return "SYM_SLACK_SUPPORT"
    if any(k in text for k in ("sto", "olt")):
        return "SYM_STO_OLT"
    if any(k in text for k in ("handhole", "manhole", " hh ", " mh ", "hh-", "mh-", "hh_", "mh_")):
        return "SYM_HH"
    if any(k in text for k in ("odc", "cabinet", "kabinet")):
        return "SYM_ODC"
    if any(k in text for k in ("odp", "splitter")):
        return "SYM_ODP"
    if any(k in text for k in ("closure", "sambung", " jc ", "jc-")):
        return "SYM_CLOSURE"
    if any(k in text for k in ("eksisting", "existing", "lama", " te ", "te-", "te_")):
        return "SYM_EXISTING_POLE"
    if any(k in text for k in ("tiang", "pole", "t7", "t9", "t-7", "t-9", "pu-", " tn ", "tn-", "tn_")):
        return "SYM_NEW_POLE"
    return "SYM_DEFAULT"


def detect_line_style(layer: str, name: str, desc: str) -> Tuple[str, float]:
    text = f" {layer} {name} {desc} ".lower()
    if any(k in text for k in ("galian", "trench", "boring", "bore", "duct", "subduct", "tanam", "kt")):
        return "DASHED", 0.35
    if any(k in text for k in ("rencana", "plan", "usulan")):
        return "DASHDOT", 0.25
    return "CONTINUOUS", 0.25


def sanitize_layer_name(name: str, fallback: str = "KML_DEFAULT") -> str:
    cleaned = re.sub(r'[\r\n\t<>\\/"\":;?*|=`,]', "_", name.strip())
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


def clean_kml_description(raw_desc: str) -> str:
    if not raw_desc:
        return ""
    text = re.sub(r"<\s*br\s*/?\s*>", "\n", raw_desc, flags=re.IGNORECASE)
    text = re.sub(r"</\s*(p|div|tr|li|h[1-6])\s*>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", " ", text)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines()]
    lines = [ln for ln in lines if ln]
    return "\n".join(lines)


def kml_color_to_hex(kml_col: str) -> Optional[str]:
    col = kml_col.strip().lstrip("#")
    if len(col) == 8:
        # KML is aabbggrr -> CSS #rrggbb
        rr = col[6:8]
        gg = col[4:6]
        bb = col[2:4]
        return f"#{rr}{gg}{bb}"
    if len(col) == 6:
        return f"#{col}"
    return None


def extract_kmz_icons(file_path: str) -> Dict[str, str]:
    icons: Dict[str, str] = {}
    if not (file_path.lower().endswith(".kmz") or zipfile.is_zipfile(file_path)):
        return icons
    with zipfile.ZipFile(file_path, "r") as zf:
        for name in zf.namelist():
            lower = name.lower()
            if lower.endswith((".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg")):
                ext = lower.rsplit(".", 1)[-1]
                mime = "image/jpeg" if ext in ("jpg", "jpeg") else "image/svg+xml" if ext == "svg" else f"image/{ext}"
                b64 = base64.b64encode(zf.read(name)).decode("ascii")
                icons[name] = f"data:{mime};base64,{b64}"
    return icons


def extract_kml_styles(
    root: ET.Element, kmz_icons: Optional[Dict[str, str]] = None
) -> Tuple[Dict[str, str], Dict[str, str]]:
    styles: Dict[str, str] = {}
    icons: Dict[str, str] = {}
    style_maps: Dict[str, str] = {}
    kmz_icons = kmz_icons or {}

    def resolve_icon_href(href: str) -> str:
        clean = href.strip()
        if clean in kmz_icons:
            return kmz_icons[clean]
        if clean.startswith("http://maps.google.com/"):
            return "https://" + clean[len("http://") :]
        return clean

    for el in root.iter():
        tag = local_tag(el.tag)
        sid = el.attrib.get("id")
        if not sid:
            continue
        if tag == "Style":
            for sub_tag in ("LineStyle", "IconStyle", "PolyStyle"):
                sub = next((c for c in el if local_tag(c.tag) == sub_tag), None)
                if sub is not None:
                    col_el = next((c for c in sub if local_tag(c.tag) == "color"), None)
                    if col_el is not None and col_el.text:
                        hex_col = kml_color_to_hex(col_el.text)
                        if hex_col and f"#{sid}" not in styles:
                            styles[f"#{sid}"] = hex_col
            icon_style = next((c for c in el if local_tag(c.tag) == "IconStyle"), None)
            if icon_style is not None:
                icon_el = next((c for c in icon_style if local_tag(c.tag) == "Icon"), None)
                if icon_el is not None:
                    href_el = next((c for c in icon_el if local_tag(c.tag) == "href"), None)
                    if href_el is not None and href_el.text:
                        icons[f"#{sid}"] = resolve_icon_href(href_el.text)
        elif tag == "StyleMap":
            for pair in el:
                if local_tag(pair.tag) == "Pair":
                    key_el = next((c for c in pair if local_tag(c.tag) == "key"), None)
                    url_el = next((c for c in pair if local_tag(c.tag) == "styleUrl"), None)
                    if (
                        key_el is not None
                        and (key_el.text or "").strip() == "normal"
                        and url_el is not None
                        and url_el.text
                    ):
                        style_maps[f"#{sid}"] = url_el.text.strip()
                        break

    for sm_id, target_url in style_maps.items():
        if target_url in styles:
            styles[sm_id] = styles[target_url]
        if target_url in icons:
            icons[sm_id] = icons[target_url]
    return styles, icons


def parse_kml_file(
    file_path: str, fetch_roads: bool = False, buffer_meters: float = 150.0
) -> Dict[str, Any]:
    raw = extract_kml_bytes(file_path)
    kmz_icons = extract_kmz_icons(file_path)
    root = ET.fromstring(raw)
    style_colors, style_icons = extract_kml_styles(root, kmz_icons)

    features: List[Dict[str, Any]] = []
    layers_set: Dict[str, int] = {}
    counter = 0
    folder_counter = 0

    def walk(node: ET.Element, folder_stack: List[str]) -> List[Dict[str, Any]]:
        nonlocal counter, folder_counter
        tag = local_tag(node.tag)

        if tag in ("Document", "Folder"):
            name_el = next((c for c in node if local_tag(c.tag) == "name"), None)
            folder_name = (name_el.text or "").strip() if name_el is not None else ""
            next_stack = folder_stack + ([folder_name] if folder_name and tag == "Folder" else [])
            children_nodes: List[Dict[str, Any]] = []
            for child in node:
                children_nodes.extend(walk(child, next_stack))

            if tag == "Folder" and children_nodes:
                folder_counter += 1
                return [
                    {
                        "id": f"folder-{folder_counter}",
                        "kind": "folder",
                        "name": folder_name or f"Folder {folder_counter}",
                        "children": children_nodes,
                    }
                ]
            return children_nodes

        if tag == "Placemark":
            name_el = next((c for c in node if local_tag(c.tag) == "name"), None)
            desc_el = next((c for c in node if local_tag(c.tag) == "description"), None)
            style_el = next((c for c in node if local_tag(c.tag) == "styleUrl"), None)
            pm_name = (name_el.text or "").strip() if name_el is not None else f"Item {counter + 1}"
            pm_desc = clean_kml_description((desc_el.text or "").strip()) if desc_el is not None else ""
            style_url = (style_el.text or "").strip() if style_el is not None else ""
            pm_color = style_colors.get(style_url)
            pm_icon = style_icons.get(style_url)
            inline_style = next((c for c in node if local_tag(c.tag) == "Style"), None)
            if inline_style is not None and not pm_icon:
                is_el = next((c for c in inline_style if local_tag(c.tag) == "IconStyle"), None)
                ic_el = next((c for c in is_el if local_tag(c.tag) == "Icon"), None) if is_el is not None else None
                hr_el = next((c for c in ic_el if local_tag(c.tag) == "href"), None) if ic_el is not None else None
                if hr_el is not None and hr_el.text:
                    raw_href = hr_el.text.strip()
                    pm_icon = kmz_icons.get(
                        raw_href,
                        "https://" + raw_href[len("http://") :]
                        if raw_href.startswith("http://maps.google.com/")
                        else raw_href,
                    )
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
                elif t == "Track":
                    track_pts: List[List[float]] = []
                    for c_el in el:
                        if local_tag(c_el.tag) == "coord" and c_el.text:
                            parts = c_el.text.strip().split()
                            if len(parts) >= 2:
                                try:
                                    track_pts.append([float(parts[1]), float(parts[0])])
                                except ValueError:
                                    continue
                    if len(track_pts) >= 2:
                        geoms.append(("LineString", track_pts))
                elif t == "LinearRing":
                    # Standalone LinearRing not inside Polygon
                    parent_is_poly = any(
                        local_tag(p.tag) == "Polygon"
                        for p in node.iter()
                        if el in list(p.iter())
                    )
                    if not parent_is_poly:
                        c_el = next((c for c in el.iter() if local_tag(c.tag) == "coordinates"), None)
                        if c_el is not None and c_el.text:
                            pts = parse_coord_string(c_el.text)
                            if len(pts) >= 2:
                                geoms.append(("LineString", pts))

            item_nodes: List[Dict[str, Any]] = []
            for gtype, pts in geoms:
                counter += 1
                feat_id = f"kml-{counter}"
                features.append(
                    {
                        "id": feat_id,
                        "name": pm_name,
                        "description": pm_desc,
                        "layer": layer_name,
                        "type": gtype,
                        "color": pm_color,
                        "iconUrl": pm_icon,
                        "coordinates": pts,
                    }
                )
                layers_set[layer_name] = layers_set.get(layer_name, 0) + 1
                item_nodes.append(
                    {
                        "id": f"node-{feat_id}",
                        "kind": "feature",
                        "name": pm_name,
                        "featureId": feat_id,
                        "featureType": gtype,
                        "color": pm_color,
                        "iconUrl": pm_icon,
                    }
                )
            return item_nodes

        out_nodes: List[Dict[str, Any]] = []
        for child in node:
            out_nodes.extend(walk(child, folder_stack))
        return out_nodes

    tree = walk(root, [])

    all_lats = [pt[0] for feat in features for pt in feat["coordinates"]]
    all_lons = [pt[1] for feat in features for pt in feat["coordinates"]]

    bounds = None
    roads: List[Dict[str, Any]] = []
    road_warning: Optional[str] = None

    if all_lats and all_lons:
        min_lat, max_lat = min(all_lats), max(all_lats)
        min_lon, max_lon = min(all_lons), max(all_lons)
        pad = max(10.0, buffer_meters) / 111320.0
        bounds = [min_lat - pad, min_lon - pad, max_lat + pad, max_lon + pad]

        if fetch_roads:
            lat_span = bounds[2] - bounds[0]
            lon_span = bounds[3] - bounds[1]
            if lat_span > 0.85 or lon_span > 0.85:
                road_warning = "Area KML terlalu luas (>90 km) untuk mengambil jaringan jalan otomatis."
            else:
                try:
                    roads = fetch_osm_roads_for_features(features, buffer_meters)
                except Exception as exc:
                    road_warning = f"Gagal mengambil data jalan OSM: {exc}"

    return {
        "features": features,
        "layers": [{"name": k, "count": v} for k, v in layers_set.items()],
        "tree": tree,
        "bounds": bounds,
        "roads": roads,
        "roadWarning": road_warning,
    }


EXCLUDED_HIGHWAY_TYPES = {"proposed", "construction", "abandoned", "razed", "elevator"}
WATERWAY_TYPES = {"river", "stream", "canal", "drain", "ditch", "brook"}

OVERPASS_ENDPOINTS = [
    ("https://overpass-api.de/api/interpreter", 12),
    ("https://lz4.overpass-api.de/api/interpreter", 12),
    ("https://overpass.private.coffee/api/interpreter", 12),
    ("https://overpass.openstreetmap.fr/api/interpreter", 12),
]
_DEAD_OVERPASS_ENDPOINTS: set = set()
_PREFERRED_OVERPASS_ENDPOINT: Optional[str] = None
_OSM_CACHE_DIR = os.path.join(os.getcwd(), "data", "cache", "osm")
_OSM_CACHE_TTL_SEC = 24 * 3600


def _parse_overpass_payload(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    nodes: Dict[int, Tuple[float, float]] = {}
    for el in payload.get("elements", []):
        if el.get("type") == "node":
            nodes[el["id"]] = (el["lat"], el["lon"])

    roads: List[Dict[str, Any]] = []
    seen_ids = set()
    for el in payload.get("elements", []):
        if el.get("type") == "way":
            rid = f"road-{el['id']}"
            if rid in seen_ids:
                continue
            coords = [list(nodes[nid]) for nid in el.get("nodes", []) if nid in nodes]
            if len(coords) < 2:
                continue
            tags = el.get("tags", {})
            if "waterway" in tags:
                ww = tags["waterway"]
                if ww not in WATERWAY_TYPES:
                    continue
                name = tags.get("name") or f"Sungai ({ww})"
                hw_val = f"waterway:{ww}"
            else:
                hw_val = tags.get("highway", "unclassified")
                if hw_val in EXCLUDED_HIGHWAY_TYPES:
                    continue
                name = (
                    tags.get("name")
                    or tags.get("official_name")
                    or tags.get("alt_name")
                    or tags.get("ref")
                    or f"Jalan ({hw_val})"
                )
            seen_ids.add(rid)
            roads.append(
                {
                    "id": rid,
                    "name": name,
                    "highway": hw_val,
                    "coordinates": coords,
                }
            )
    return roads


def _post_overpass_query(query: str) -> List[Dict[str, Any]]:
    global _PREFERRED_OVERPASS_ENDPOINT
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    payload: Optional[Dict[str, Any]] = None
    last_error: Optional[Exception] = None

    active_endpoints = [
        (ep, to) for (ep, to) in OVERPASS_ENDPOINTS if ep not in _DEAD_OVERPASS_ENDPOINTS
    ] or OVERPASS_ENDPOINTS

    if _PREFERRED_OVERPASS_ENDPOINT:
        active_endpoints = sorted(
            active_endpoints,
            key=lambda item: 0 if item[0] == _PREFERRED_OVERPASS_ENDPOINT else 1,
        )

    for endpoint, req_timeout in active_endpoints:
        try:
            req = urllib.request.Request(
                endpoint,
                data=data,
                headers={"User-Agent": "AplikasiPenagihan-KML2DWG/1.0"},
            )
            with urllib.request.urlopen(req, timeout=req_timeout) as resp:
                raw = resp.read().decode("utf-8", errors="ignore")
                if not raw.lstrip().startswith("{"):
                    raise RuntimeError("Respon bukan JSON valid")
                payload = json.loads(raw)
                _PREFERRED_OVERPASS_ENDPOINT = endpoint
                break
        except Exception as exc:
            last_error = exc
            err_lower = str(exc).lower()
            if (
                "timed out" in err_lower
                or "refused" in err_lower
                or "429" in err_lower
                or "504" in err_lower
            ):
                _DEAD_OVERPASS_ENDPOINTS.add(endpoint)
            continue

    if payload is None:
        raise RuntimeError(f"Server Overpass gagal merespons ({last_error})")
    return _parse_overpass_payload(payload)


def _fetch_overpass_batch(tiles: List[List[float]]) -> List[Dict[str, Any]]:
    clauses: List[str] = []
    for s, w, n, e in tiles:
        clauses.append(f'way["highway"]({s},{w},{n},{e});')
        clauses.append(f'way["waterway"~"^(river|stream|canal|drain|ditch|brook)$"]({s},{w},{n},{e});')
    query = f'[out:json][timeout:25];({"".join(clauses)});out body;>;out skel qt;'
    return _post_overpass_query(query)


def _fetch_overpass_tile(south: float, west: float, north: float, east: float) -> List[Dict[str, Any]]:
    return _fetch_overpass_batch([[south, west, north, east]])


def _fetch_osm_api_tile(south: float, west: float, north: float, east: float) -> List[Dict[str, Any]]:
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={west},{south},{east},{north}"
    req = urllib.request.Request(url, headers={"User-Agent": "AplikasiPenagihan-KML2DWG/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        root = ET.fromstring(resp.read())

    nodes: Dict[str, Tuple[float, float]] = {}
    for n in root.findall("node"):
        nid = n.attrib.get("id")
        lat = n.attrib.get("lat")
        lon = n.attrib.get("lon")
        if nid and lat and lon:
            nodes[nid] = (float(lat), float(lon))

    roads: List[Dict[str, Any]] = []
    for w in root.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in w.findall("tag") if "k" in t.attrib and "v" in t.attrib}
        hw = tags.get("highway")
        ww = tags.get("waterway")
        if hw and hw not in EXCLUDED_HIGHWAY_TYPES:
            coords = [list(nodes[nd.attrib["ref"]]) for nd in w.findall("nd") if nd.attrib.get("ref") in nodes]
            if len(coords) < 2:
                continue
            name = (
                tags.get("name")
                or tags.get("official_name")
                or tags.get("alt_name")
                or tags.get("ref")
                or f"Jalan ({hw})"
            )
            roads.append(
                {
                    "id": f"road-{w.attrib.get('id', len(roads))}",
                    "name": name,
                    "highway": hw,
                    "coordinates": coords,
                }
            )
        elif ww and ww in WATERWAY_TYPES:
            coords = [list(nodes[nd.attrib["ref"]]) for nd in w.findall("nd") if nd.attrib.get("ref") in nodes]
            if len(coords) < 2:
                continue
            name = tags.get("name") or f"Sungai ({ww})"
            roads.append(
                {
                    "id": f"water-{w.attrib.get('id', len(roads))}",
                    "name": name,
                    "highway": f"waterway:{ww}",
                    "coordinates": coords,
                }
            )
    return roads


def _fetch_osm_api_recursive(bounds: List[float], depth: int = 0) -> List[Dict[str, Any]]:
    south, west, north, east = bounds
    try:
        return _fetch_osm_api_tile(south, west, north, east)
    except urllib.error.HTTPError as exc:
        if exc.code == 400 and depth < 2:
            mid_lat = (south + north) / 2.0
            mid_lon = (west + east) / 2.0
            tiles = [
                [south, west, mid_lat, mid_lon],
                [south, mid_lon, mid_lat, east],
                [mid_lat, west, north, mid_lon],
                [mid_lat, mid_lon, north, east],
            ]
            seen_ids = set()
            merged: List[Dict[str, Any]] = []
            for t in tiles:
                for r in _fetch_osm_api_recursive(t, depth=depth + 1):
                    if r["id"] not in seen_ids:
                        seen_ids.add(r["id"])
                        merged.append(r)
            return merged
        raise RuntimeError(f"Server OSM gagal merespons (HTTP {exc.code})")
    except Exception as exc:
        raise RuntimeError(f"Server OSM gagal merespons ({exc})")


def fetch_osm_roads(bounds: List[float], depth: int = 0) -> List[Dict[str, Any]]:
    south, west, north, east = bounds
    # Overpass API sebagai sumber utama agar semua jalan/gang/setapak/sungai lengkap tanpa batas 50k node
    try:
        return _fetch_overpass_tile(south, west, north, east)
    except Exception:
        if depth < 1 and ((north - south) > 0.03 or (east - west) > 0.03):
            mid_lat = (south + north) / 2.0
            mid_lon = (west + east) / 2.0
            tiles = [
                [south, west, mid_lat, mid_lon],
                [south, mid_lon, mid_lat, east],
                [mid_lat, west, north, mid_lon],
                [mid_lat, mid_lon, north, east],
            ]
            seen_ids = set()
            merged: List[Dict[str, Any]] = []
            for t in tiles:
                for r in fetch_osm_roads(t, depth=depth + 1):
                    if r["id"] not in seen_ids:
                        seen_ids.add(r["id"])
                        merged.append(r)
            return merged

    # Fallback langsung ke OSM v0.6 API (tanpa mengulang Overpass saat dipecah 2x2)
    return _fetch_osm_api_recursive(bounds, depth=0)


def _fetch_tiles_parallel(tiles: List[List[float]]) -> List[Dict[str, Any]]:
    if not tiles:
        return []
    if len(tiles) == 1:
        return fetch_osm_roads(tiles[0])

    seen_ids = set()
    merged: List[Dict[str, Any]] = []
    failed_tiles: List[List[float]] = []

    for idx in range(0, len(tiles), 6):
        batch = tiles[idx : idx + 6]
        try:
            for r in _fetch_overpass_batch(batch):
                if r["id"] not in seen_ids:
                    seen_ids.add(r["id"])
                    merged.append(r)
        except Exception:
            failed_tiles.extend(batch)

    if not failed_tiles:
        return merged

    last_error: Optional[Exception] = None
    succeeded = 1 if merged else 0
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(_fetch_osm_api_recursive, t): t for t in failed_tiles}
        for fut in as_completed(futures):
            try:
                for r in fut.result():
                    if r["id"] not in seen_ids:
                        seen_ids.add(r["id"])
                        merged.append(r)
                succeeded += 1
            except Exception as exc:
                last_error = exc

    if succeeded == 0 and last_error is not None:
        raise last_error
    return merged


def _sample_feature_corridor_points(
    features: List[Dict[str, Any]], buffer_meters: float
) -> List[Tuple[float, float]]:
    # Sampling sepanjang jalur/titik/poligon agar overlapping lingkaran `around:buffer` menutup 100% rute
    radius_m = max(120.0, buffer_meters)
    step_deg = max(80.0, radius_m * 0.85) / 111320.0
    sampled: List[Tuple[float, float]] = []
    seen_grid = set()

    def push_pt(lat: float, lon: float) -> None:
        key = (round(lat / (step_deg * 0.5)), round(lon / (step_deg * 0.5)))
        if key not in seen_grid:
            seen_grid.add(key)
            sampled.append((round(lat, 5), round(lon, 5)))

    for feat in features:
        coords = feat.get("coordinates", [])
        if not coords:
            continue
        if len(coords) == 1:
            push_pt(coords[0][0], coords[0][1])
            continue
        seg_count = len(coords) if feat.get("type") == "Polygon" else len(coords) - 1
        for i in range(seg_count):
            lat1, lon1 = coords[i][0], coords[i][1]
            lat2, lon2 = coords[(i + 1) % len(coords)][0], coords[(i + 1) % len(coords)][1]
            dist_deg = math.hypot(lat2 - lat1, lon2 - lon1)
            steps = max(1, int(math.ceil(dist_deg / step_deg)))
            for s in range(steps + 1):
                t = s / steps
                push_pt(lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t)

    return sampled


def _read_osm_cache(cache_key: str) -> Optional[List[Dict[str, Any]]]:
    try:
        cache_path = os.path.join(_OSM_CACHE_DIR, f"{cache_key}.json")
        stat = os.stat(cache_path)
        if time.time() - stat.st_mtime > _OSM_CACHE_TTL_SEC:
            return None
        with open(cache_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list):
            return data
    except Exception:
        pass
    return None


def _write_osm_cache(cache_key: str, roads: List[Dict[str, Any]]) -> None:
    try:
        os.makedirs(_OSM_CACHE_DIR, exist_ok=True)
        cache_path = os.path.join(_OSM_CACHE_DIR, f"{cache_key}.json")
        with open(cache_path, "w", encoding="utf-8") as fh:
            json.dump(roads, fh)
    except Exception:
        pass


def fetch_osm_roads_for_features(
    features: List[Dict[str, Any]], buffer_meters: float = 150.0
) -> List[Dict[str, Any]]:
    radius_m = int(max(120.0, min(500.0, buffer_meters)))
    sampled_pts = _sample_feature_corridor_points(features, float(radius_m))

    cache_key = ""
    if sampled_pts:
        sig_payload = json.dumps({"r": radius_m, "pts": sampled_pts}, separators=(",", ":"))
        cache_key = hashlib.sha256(sig_payload.encode("utf-8")).hexdigest()[:24]
        cached = _read_osm_cache(cache_key)
        if cached is not None:
            return cached

    # Strategi Utama: Overpass `around:` per chunk ~100 titik (lebih cepat & paralel)
    if sampled_pts:
        chunk_size = 100
        seen_ids = set()
        merged: List[Dict[str, Any]] = []
        success_chunks = 0

        chunks = [sampled_pts[i : i + chunk_size] for i in range(0, len(sampled_pts), chunk_size)]
        queries: List[str] = []
        for ch in chunks:
            coord_str = ",".join(f"{lat},{lon}" for lat, lon in ch)
            queries.append(
                f'[out:json][timeout:15];'
                f'(way["highway"](around:{radius_m},{coord_str});'
                f'way["waterway"](around:{radius_m},{coord_str}););'
                f'out body;>;out skel qt;'
            )

        with ThreadPoolExecutor(max_workers=4) as executor:
            futures = [executor.submit(_post_overpass_query, q) for q in queries]
            for fut in as_completed(futures):
                try:
                    for r in fut.result():
                        if r["id"] not in seen_ids:
                            seen_ids.add(r["id"])
                            merged.append(r)
                    success_chunks += 1
                except Exception:
                    continue

        if success_chunks > 0:
            if cache_key and merged:
                _write_osm_cache(cache_key, merged)
            return merged

    # Fallback ke koridor tile kecil pada OSM v0.6 API (~1.6 km per sel) bila Overpass down
    grid_step = 0.015
    pad_deg = max(35.0, buffer_meters) / 111320.0
    cell_keys = set()
    for lat, lon in sampled_pts:
        r0 = math.floor((lat - pad_deg) / grid_step)
        r1 = math.floor((lat + pad_deg) / grid_step)
        c0 = math.floor((lon - pad_deg) / grid_step)
        c1 = math.floor((lon + pad_deg) / grid_step)
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                cell_keys.add((r, c))

    overlap = 0.0002
    tiles = [
        [
            r * grid_step - overlap,
            c * grid_step - overlap,
            (r + 1) * grid_step + overlap,
            (c + 1) * grid_step + overlap,
        ]
        for (r, c) in sorted(cell_keys)
    ]
    if not tiles:
        return []

    seen_ids = set()
    merged = []
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(_fetch_osm_api_recursive, t): t for t in tiles}
        for fut in as_completed(futures):
            try:
                for r in fut.result():
                    if r["id"] not in seen_ids:
                        seen_ids.add(r["id"])
                        merged.append(r)
            except Exception:
                continue
    return merged


def fetch_osm_roads_checked(bounds: List[float]) -> Dict[str, Any]:
    south, west, north, east = bounds
    lat_span = north - south
    lon_span = east - west
    if lat_span > 0.6 or lon_span > 0.6:
        return {
            "ok": True,
            "roads": [],
            "roadWarning": "Area terlalu luas (>65 km) untuk mengambil jaringan jalan otomatis. Silakan zoom lebih dekat.",
        }
    try:
        # Tambah sedikit padding (~22m) agar jalan di batas kotak tetap ikut terdeteksi
        pad = 0.0002
        s = south - pad
        w = west - pad
        n = north + pad
        e = east + pad
        if (n - s) > 0.03 or (e - w) > 0.03:
            tile_step = 0.025
            n_rows = min(8, max(1, int(math.ceil((n - s) / tile_step))))
            n_cols = min(8, max(1, int(math.ceil((e - w) / tile_step))))
            d_lat = (n - s) / n_rows
            d_lon = (e - w) / n_cols
            tiles = [
                [
                    s + r * d_lat - 0.0001,
                    w + c * d_lon - 0.0001,
                    s + (r + 1) * d_lat + 0.0001,
                    w + (c + 1) * d_lon + 0.0001,
                ]
                for r in range(n_rows)
                for c in range(n_cols)
            ]
            roads = _fetch_tiles_parallel(tiles)
        else:
            roads = fetch_osm_roads([s, w, n, e])
        return {"ok": True, "roads": roads, "roadWarning": None}
    except Exception as exc:
        return {"ok": True, "roads": [], "roadWarning": f"Gagal mengambil data jalan OSM: {exc}"}


def offset_polyline(pts: List[Tuple[float, float]], offset: float) -> List[Tuple[float, float]]:
    if len(pts) < 2:
        return pts
    normals: List[Tuple[float, float]] = []
    for i in range(len(pts) - 1):
        dx = pts[i + 1][0] - pts[i][0]
        dy = pts[i + 1][1] - pts[i][1]
        length = math.hypot(dx, dy)
        if length == 0:
            normals.append((0.0, 0.0))
        else:
            normals.append((-dy / length, dx / length))

    result: List[Tuple[float, float]] = []
    for i, (x, y) in enumerate(pts):
        if i == 0:
            nx, ny = normals[0]
        elif i == len(pts) - 1:
            nx, ny = normals[-1]
        else:
            nx1, ny1 = normals[i - 1]
            nx2, ny2 = normals[i]
            ax, ay = nx1 + nx2, ny1 + ny2
            alen = math.hypot(ax, ay)
            if alen < 1e-6:
                nx, ny = nx1, ny1
            else:
                nx, ny = ax / alen, ay / alen
        result.append((x + nx * offset, y + ny * offset))
    return result


def dxf_to_dwg_oda(dxf_path: str, dwg_path: str, oda_exe: str) -> None:
    in_dir = os.path.dirname(os.path.abspath(dxf_path))
    out_dir = os.path.dirname(os.path.abspath(dwg_path))
    os.makedirs(out_dir, exist_ok=True)
    dxf_name = os.path.basename(dxf_path)
    proc = subprocess.run(
        [oda_exe, in_dir, out_dir, "ACAD2018", "DWG", "0", "1", dxf_name],
        capture_output=True,
        text=True,
        timeout=60,
    )
    expected_dwg = os.path.join(out_dir, os.path.splitext(dxf_name)[0] + ".dwg")
    if expected_dwg != os.path.abspath(dwg_path) and os.path.isfile(expected_dwg):
        shutil.move(expected_dwg, dwg_path)
    if not os.path.isfile(dwg_path):
        raise RuntimeError(f"ODA File Converter gagal membuat DWG (exit {proc.returncode}).")


def dwg_to_dxf_oda(dwg_path: str, dxf_path: str, oda_exe: str) -> None:
    in_dir = os.path.dirname(os.path.abspath(dwg_path))
    out_dir = os.path.dirname(os.path.abspath(dxf_path))
    os.makedirs(out_dir, exist_ok=True)
    dwg_name = os.path.basename(dwg_path)
    proc = subprocess.run(
        [oda_exe, in_dir, out_dir, "ACAD2018", "DXF", "0", "1", dwg_name],
        capture_output=True,
        text=True,
        timeout=60,
    )
    expected_dxf = os.path.join(out_dir, os.path.splitext(dwg_name)[0] + ".dxf")
    if expected_dxf != os.path.abspath(dxf_path) and os.path.isfile(expected_dxf):
        shutil.move(expected_dxf, dxf_path)
    if not os.path.isfile(dxf_path):
        raise RuntimeError(f"ODA File Converter gagal membaca DWG (exit {proc.returncode}).")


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
    include_point_names = bool(options.get("includePointNames", include_coord_labels))
    include_point_coords = bool(options.get("includePointCoords", include_coord_labels))
    include_desc_labels = bool(options.get("includeDescLabels", True))
    include_road_labels = bool(options.get("includeRoadLabels", True))
    include_frame = bool(options.get("includeFrame", False))
    road_style = str(options.get("roadStyle", "centerline")).lower()
    road_width = float(options.get("roadWidth", 6.0))
    if not math.isfinite(road_width) or road_width <= 0:
        road_width = 6.0
    road_thickness = float(options.get("roadThickness", 0.0))
    if not math.isfinite(road_thickness) or road_thickness < 0:
        road_thickness = 0.0
    road_color = int(options.get("roadColor", 7) or 7)
    road_linetype = str(options.get("roadLineType", "CONTINUOUS") or "CONTINUOUS").upper()
    if road_linetype not in {"CONTINUOUS", "DASHED", "DASHDOT", "DOTTED", "CENTER", "HIDDEN"}:
        road_linetype = "CONTINUOUS"
    symbol_scale = float(options.get("symbolScale", 1.0))
    if not math.isfinite(symbol_scale) or symbol_scale <= 0:
        symbol_scale = 1.0
    label_text_size = float(options.get("labelTextSize", 1.4))
    if not math.isfinite(label_text_size) or label_text_size <= 0:
        label_text_size = 1.4
    layer_symbols: Dict[str, str] = options.get("layerSymbols", {}) or {}
    layer_colors_opt: Dict[str, int] = options.get("layerColors", {}) or {}
    layer_line_widths: Dict[str, Any] = options.get("layerLineWidths", {}) or {}
    layer_symbol_scales: Dict[str, Any] = options.get("layerSymbolScales", {}) or {}
    feature_symbols: Dict[str, str] = options.get("featureSymbols", {}) or {}
    feature_colors: Dict[str, int] = options.get("featureColors", {}) or {}
    feature_line_widths: Dict[str, Any] = options.get("featureLineWidths", {}) or {}
    feature_symbol_scales: Dict[str, Any] = options.get("featureSymbolScales", {}) or {}
    template_config: Dict[str, Any] = options.get("templateConfig", {}) or {}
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
    doc.header["$PDMODE"] = 35
    doc.header["$PDSIZE"] = max(0.2, 0.8 * symbol_scale)
    setup_cad_symbols(doc)
    msp = doc.modelspace()
    utm_xs: List[float] = []
    utm_ys: List[float] = []
    placed_label_grid: Dict[Tuple[int, int], List[Tuple[float, float, float, float]]] = {}
    _LABEL_CELL = 60.0
    unit_scale_cache: Dict[str, float] = {}

    def get_unit_symbol_scale(block_name: str) -> float:
        """Hitung skala dasar agar nilai symbolScale=1 menghasilkan simbol sekitar ±1 meter."""
        if block_name in unit_scale_cache:
            return unit_scale_cache[block_name]
        if block_name == "TOWER":
            unit_scale_cache[block_name] = 0.2 / 3.0
            return unit_scale_cache[block_name]
        base = 1.0 / 3.0
        if block_name in doc.blocks:
            try:
                ext = ezdxf_bbox.extents(doc.blocks[block_name])
                if ext.has_data:
                    max_dim = max(float(ext.size.x), float(ext.size.y))
                    if max_dim > 0.05:
                        base = 1.0 / max_dim
            except Exception:
                pass
        unit_scale_cache[block_name] = base
        return base

    def place_non_overlapping_mtext(
        text_content: str,
        anchor_x: float,
        anchor_y: float,
        layer_name: str,
        char_height: float = 1.6,
        max_width: float = 45.0,
    ) -> None:
        lines = [ln for ln in text_content.splitlines() if ln.strip()]
        if not lines:
            return
        est_w = min(max_width, max(len(ln) for ln in lines) * char_height * 0.65)
        wrapped_lines = sum(max(1, math.ceil(len(ln) * char_height * 0.65 / max_width)) for ln in lines)
        est_h = max(char_height * 1.6, wrapped_lines * char_height * 1.55)

        x = anchor_x
        y = anchor_y
        chosen_box = (x, y - est_h, x + est_w, y)
        for _ in range(20):
            box = (x, y - est_h, x + est_w, y)
            cx0 = math.floor(box[0] / _LABEL_CELL)
            cx1 = math.floor(box[2] / _LABEL_CELL)
            cy0 = math.floor(box[1] / _LABEL_CELL)
            cy1 = math.floor(box[3] / _LABEL_CELL)
            overlaps = False
            for gx in range(cx0, cx1 + 1):
                for gy in range(cy0, cy1 + 1):
                    for b in placed_label_grid.get((gx, gy), ()):
                        if not (box[2] < b[0] or box[0] > b[2] or box[3] < b[1] or box[1] > b[3]):
                            overlaps = True
                            break
                    if overlaps:
                        break
                if overlaps:
                    break
            if not overlaps:
                chosen_box = box
                break
            y -= est_h + 1.5
        else:
            chosen_box = (x, y - est_h, x + est_w, y)

        for gx in range(math.floor(chosen_box[0] / _LABEL_CELL), math.floor(chosen_box[2] / _LABEL_CELL) + 1):
            for gy in range(math.floor(chosen_box[1] / _LABEL_CELL), math.floor(chosen_box[3] / _LABEL_CELL) + 1):
                placed_label_grid.setdefault((gx, gy), []).append(chosen_box)

        if len(lines) == 1:
            msp.add_text(
                lines[0],
                height=char_height,
                dxfattribs={
                    "layer": layer_name,
                    "insert": (round(x, 3), round(y - char_height, 3)),
                },
            )
            return

        mtext_str = "\\P".join(lines)
        mtext = msp.add_mtext(
            mtext_str,
            dxfattribs={
                "layer": layer_name,
                "char_height": char_height,
                "width": max_width,
            },
        )
        mtext.set_location((round(x, 3), round(y, 3)))

    # Standard road, river & label layers
    road_layers = {
        "JALAN_UTAMA": road_color,
        "JALAN_KOLEKTOR": road_color,
        "JALAN_LINGKUNGAN": road_color,
        "JALAN_GABUNGAN": road_color,
        "NAMA_JALAN": road_color,
        "SUNGAI": 4,
        "KML_LABEL": 7,
    }
    for lname, color in road_layers.items():
        if lname not in doc.layers:
            doc.layers.add(lname, color=color)

    # Draw roads
    major_hw = {"motorway", "trunk", "primary", "motorway_link", "trunk_link", "primary_link"}
    collector_hw = {"secondary", "tertiary", "secondary_link", "tertiary_link"}
    road_buffers: List[Any] = []
    placed_road_labels: Dict[str, List[Tuple[float, float]]] = {}
    half_width = road_width / 2.0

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
        for ux, uy in utm_pts:
            utm_xs.append(ux)
            utm_ys.append(uy)

        if hw.startswith("waterway:"):
            simple_ww = [
                (round(px, 3), round(py, 3))
                for px, py in ShapelyLineString(utm_pts).simplify(0.35).coords
            ]
            msp.add_lwpolyline(
                simple_ww,
                dxfattribs={"layer": "SUNGAI", "const_width": max(road_thickness, 0.35)},
            )
            if include_road_labels and road.get("name") and not road["name"].startswith("Sungai ("):
                mid_idx = len(utm_pts) // 2
                mx, my = utm_pts[mid_idx]
                place_non_overlapping_mtext(road["name"], mx, my, "SUNGAI", char_height=1.8, max_width=40.0)
            continue

        road_attribs: Dict[str, Any] = {"layer": lname, "linetype": road_linetype}
        if road_thickness > 0:
            road_attribs["const_width"] = road_thickness

        if road_style == "double-line":
            dedup_pts: List[Tuple[float, float]] = []
            for pt in utm_pts:
                if not dedup_pts or math.hypot(pt[0] - dedup_pts[-1][0], pt[1] - dedup_pts[-1][1]) > 1e-4:
                    dedup_pts.append(pt)
            if len(dedup_pts) >= 2:
                try:
                    buf = ShapelyLineString(dedup_pts).buffer(
                        half_width,
                        quad_segs=2,
                        cap_style="round",
                        join_style="round",
                    )
                    if not buf.is_valid:
                        buf = buf.buffer(0)
                    if not buf.is_empty:
                        road_buffers.append(buf)
                except Exception:
                    left_pts = offset_polyline(dedup_pts, half_width)
                    right_pts = offset_polyline(dedup_pts, -half_width)
                    msp.add_lwpolyline(left_pts, dxfattribs=road_attribs)
                    msp.add_lwpolyline(right_pts, dxfattribs=road_attribs)
        else:
            simple_pts = [
                (round(px, 3), round(py, 3))
                for px, py in ShapelyLineString(utm_pts).simplify(0.35).coords
            ]
            msp.add_lwpolyline(simple_pts, dxfattribs=road_attribs)

        if include_road_labels and road.get("name") and not road["name"].startswith("Jalan ("):
            mid_idx = len(utm_pts) // 2
            mx, my = utm_pts[mid_idx]
            prev_pts = placed_road_labels.get(road["name"], [])
            too_close = any(math.hypot(mx - px, my - py) < 80.0 for px, py in prev_pts)
            if not too_close:
                placed_road_labels.setdefault(road["name"], []).append((mx, my))
                p_prev = utm_pts[max(0, mid_idx - 1)]
                p_next = utm_pts[min(len(utm_pts) - 1, mid_idx + 1)]
                angle = math.degrees(math.atan2(p_next[1] - p_prev[1], p_next[0] - p_prev[0]))
                if angle > 90.0:
                    angle -= 180.0
                elif angle <= -90.0:
                    angle += 180.0
                msp.add_text(
                    road["name"],
                    height=2.0,
                    dxfattribs={
                        "layer": "NAMA_JALAN",
                        "rotation": round(angle, 2),
                        "insert": (round(mx, 3), round(my, 3)),
                    },
                )

    if road_style == "double-line" and road_buffers:
        try:
            if len(road_buffers) > 300:
                chunk_unions = [
                    unary_union(road_buffers[i : i + 250])
                    for i in range(0, len(road_buffers), 250)
                ]
                merged = unary_union(chunk_unions).simplify(0.45, preserve_topology=True)
            else:
                merged = unary_union(road_buffers).simplify(0.45, preserve_topology=True)
        except Exception:
            merged = None
        polys: List[Polygon] = []
        if merged is not None:
            if isinstance(merged, Polygon):
                polys = [merged]
            elif hasattr(merged, "geoms"):
                polys = [g for g in merged.geoms if isinstance(g, Polygon)]
        if not polys:
            for b in road_buffers:
                if isinstance(b, Polygon):
                    polys.append(b)
                elif hasattr(b, "geoms"):
                    polys.extend(g for g in b.geoms if isinstance(g, Polygon))

        merged_attribs: Dict[str, Any] = {"layer": "JALAN_GABUNGAN", "linetype": road_linetype}
        if road_thickness > 0:
            merged_attribs["const_width"] = road_thickness

        for poly in polys:
            ext_pts = [(round(px, 3), round(py, 3)) for px, py in poly.exterior.coords]
            if len(ext_pts) >= 3:
                msp.add_lwpolyline(ext_pts, close=True, dxfattribs=merged_attribs)
            for interior in poly.interiors:
                int_pts = [(round(px, 3), round(py, 3)) for px, py in interior.coords]
                if len(int_pts) >= 3:
                    msp.add_lwpolyline(int_pts, close=True, dxfattribs=merged_attribs)

    # Draw KML features grouped by layer
    layer_colors = [5, 6, 4, 2, 40, 140, 210]
    assigned_colors: Dict[str, int] = {}

    for feat in features:
        raw_layer = feat.get("layer", "Default")
        lname = sanitize_layer_name(f"KML_{raw_layer}")
        if lname not in assigned_colors:
            fallback_color = layer_colors[len(assigned_colors) % len(layer_colors)]
            chosen_color = int(layer_colors_opt.get(raw_layer, fallback_color))
            assigned_colors[lname] = chosen_color
            if lname not in doc.layers:
                doc.layers.add(lname, color=chosen_color)

        feat_id = str(feat.get("id") or "")
        coords = feat.get("coordinates", [])
        ftype = feat.get("type")
        fname = feat.get("name", "")
        fdesc = feat.get("description", "")
        if not coords:
            continue

        feat_color_override = feature_colors.get(feat_id)
        feat_symbol_override = feature_symbols.get(feat_id) or layer_symbols.get(raw_layer)

        utm_pts = [transformer.transform(lon, lat) for lat, lon in coords]
        for ux, uy in utm_pts:
            utm_xs.append(ux)
            utm_ys.append(uy)

        if ftype == "Point":
            px, py = utm_pts[0]
            lat0, lon0 = coords[0]
            block_name = (
                feat_symbol_override
                if feat_symbol_override
                and (feat_symbol_override.startswith("SYM_") or feat_symbol_override == "TOWER")
                else detect_point_block(raw_layer, fname, fdesc)
            )
            try:
                custom_sc = float(
                    feature_symbol_scales.get(feat_id)
                    or layer_symbol_scales.get(raw_layer)
                    or 0
                )
            except (TypeError, ValueError):
                custom_sc = 0.0
            eff_base_scale = custom_sc if custom_sc > 0 else symbol_scale
            eff_scale = eff_base_scale * get_unit_symbol_scale(block_name)
            blk_attribs: Dict[str, Any] = {
                "layer": lname,
                "xscale": eff_scale,
                "yscale": eff_scale,
            }
            if feat_color_override is not None:
                blk_attribs["color"] = int(feat_color_override)
            msp.add_blockref(block_name, (px, py), dxfattribs=blk_attribs)
            label_lines: List[str] = []
            if include_point_names and fname:
                label_lines.append(fname)
            if include_point_coords:
                label_lines.append(f"{lat0:.6f}, {lon0:.6f}")
            if include_desc_labels and fdesc:
                label_lines.append(fdesc)
            if label_lines:
                place_non_overlapping_mtext(
                    "\n".join(label_lines),
                    px + 0.9 * eff_base_scale,
                    py + 0.7 * eff_base_scale,
                    "KML_LABEL",
                    char_height=label_text_size,
                )
        elif ftype == "LineString" and len(utm_pts) >= 2:
            override = feat_symbol_override
            if override == "LINE_DASHED":
                ltype, lwidth = "DASHED", 0.35
            elif override == "LINE_DASHDOT":
                ltype, lwidth = "DASHDOT", 0.25
            elif override == "LINE_DOTTED":
                ltype, lwidth = "DOTTED", 0.25
            elif override == "LINE_CENTER":
                ltype, lwidth = "CENTER", 0.25
            elif override == "LINE_HIDDEN":
                ltype, lwidth = "HIDDEN", 0.25
            elif override == "LINE_CONTINUOUS":
                ltype, lwidth = "CONTINUOUS", 0.25
            else:
                ltype, lwidth = detect_line_style(raw_layer, fname, fdesc)
            try:
                custom_lw = float(
                    feature_line_widths.get(feat_id)
                    or layer_line_widths.get(raw_layer)
                    or 0
                )
            except (TypeError, ValueError):
                custom_lw = 0.0
            if custom_lw > 0:
                lwidth = custom_lw
            line_attribs: Dict[str, Any] = {
                "layer": lname,
                "linetype": ltype,
                "const_width": lwidth,
            }
            if feat_color_override is not None:
                line_attribs["color"] = int(feat_color_override)
            msp.add_lwpolyline(utm_pts, dxfattribs=line_attribs)
            label_lines = []
            if include_point_names and fname:
                label_lines.append(fname)
            if include_desc_labels and fdesc:
                label_lines.append(fdesc)
            if label_lines:
                mx, my = utm_pts[len(utm_pts) // 2]
                place_non_overlapping_mtext(
                    "\n".join(label_lines),
                    mx + 1.5,
                    my + 2.0,
                    "KML_LABEL",
                    char_height=label_text_size,
                )
        elif ftype == "Polygon" and len(utm_pts) >= 3:
            override = feat_symbol_override
            ltype = (
                override.replace("LINE_", "")
                if override and override.startswith("LINE_")
                else "CONTINUOUS"
            )
            try:
                custom_lw = float(
                    feature_line_widths.get(feat_id)
                    or layer_line_widths.get(raw_layer)
                    or 0
                )
            except (TypeError, ValueError):
                custom_lw = 0.0
            poly_attribs: Dict[str, Any] = {"layer": lname, "linetype": ltype}
            if custom_lw > 0:
                poly_attribs["const_width"] = custom_lw
            if feat_color_override is not None:
                poly_attribs["color"] = int(feat_color_override)
            msp.add_lwpolyline(utm_pts, close=True, dxfattribs=poly_attribs)
            label_lines = []
            if include_point_names and fname:
                label_lines.append(fname)
            if include_desc_labels and fdesc:
                label_lines.append(fdesc)
            if label_lines:
                cx_poly = sum(p[0] for p in utm_pts) / len(utm_pts)
                cy_poly = sum(p[1] for p in utm_pts) / len(utm_pts)
                place_non_overlapping_mtext(
                    "\n".join(label_lines),
                    cx_poly,
                    cy_poly,
                    "KML_LABEL",
                    char_height=label_text_size,
                )

    if utm_xs and utm_ys:
        min_x, max_x = min(utm_xs), max(utm_xs)
        min_y, max_y = min(utm_ys), max(utm_ys)
        cx = (min_x + max_x) / 2.0
        cy = (min_y + max_y) / 2.0
        span_x = max(max_x - min_x, 40.0)
        span_y = max(max_y - min_y, 30.0)

        if include_frame and "FRAME" in doc.blocks:
            frame_blk = doc.blocks["FRAME"]
            kop_pelaksana = str(template_config.get("kopPelaksana") or "PT Mitra Akses Insani").strip()
            kop_sto = str(template_config.get("kopSto") or "PANTON LABU").strip()
            kop_skala = str(template_config.get("kopSkala") or "1:1000").strip()
            kop_judul = str(template_config.get("kopJudul") or "").strip()
            kop_officer_role = str(
                template_config.get("kopOfficerRole") or "OFFICER 1 PROJECT DEPLOYMENT"
            ).strip()
            kop_officer_regional = str(
                template_config.get("kopOfficerRegional") or "REGIONAL I"
            ).strip()
            kop_officer_name = str(
                template_config.get("kopOfficerName") or "ISWANDI N SIREGAR"
            ).strip()
            kop_officer_nik = str(
                template_config.get("kopOfficerNik") or "NIK. 928718"
            ).strip()
            kop_mengetahui_title = str(
                template_config.get("kopMengetahuiTitle") or "MENGETAHUI/MENYETUJUI :"
            ).strip()
            kop_mengetahui_company = str(
                template_config.get("kopMengetahuiCompany") or "PT TELKOM INFRASTRUKTUR INDONESIA"
            ).strip()
            kop_mgr_role = str(
                template_config.get("kopMgrRole") or "MGR REG ENGINEERING & DEPLOYMENT"
            ).strip()
            kop_mgr_name = str(
                template_config.get("kopMgrName") or "SUNEDY ABDILA"
            ).strip()
            kop_mgr_nik = str(
                template_config.get("kopMgrNik") or "NIK. 850030"
            ).strip()

            def fit_kop_text(ent_obj: Any, new_val: str) -> None:
                ent_obj.dxf.text = new_val
                try:
                    ix = float(ent_obj.dxf.insert.x)
                    avail_w = max(18.0, -40.5 - ix)
                    cur_h = float(ent_obj.dxf.height or 2.5)
                    est_w = max(1.0, len(new_val) * cur_h * 0.85)
                    if est_w > avail_w:
                        ent_obj.dxf.height = max(1.3, cur_h * (avail_w / est_w))
                except Exception:
                    pass

            for ent in list(frame_blk):
                if ent.dxftype() == "TEXT":
                    txt = str(ent.dxf.text or "").strip()
                    if txt == "PT. TELKOM AKSES" and kop_pelaksana:
                        fit_kop_text(ent, kop_pelaksana)
                    elif txt == "OFFICER 1 PROJECT DEPLOYMENT" and kop_officer_role:
                        fit_kop_text(ent, kop_officer_role)
                    elif txt == "REGIONAL I" and kop_officer_regional:
                        fit_kop_text(ent, kop_officer_regional)
                    elif txt == "ISWANDI N SIREGAR" and kop_officer_name:
                        fit_kop_text(ent, kop_officer_name)
                    elif txt == "NIK. 928718" and kop_officer_nik:
                        fit_kop_text(ent, kop_officer_nik)
                    elif txt == "MENGETAHUI/MENYETUJUI :" and kop_mengetahui_title:
                        fit_kop_text(ent, kop_mengetahui_title)
                    elif txt == "PT. TELKOM INFRASTRUKTUR INDONESIA" and kop_mengetahui_company:
                        fit_kop_text(ent, kop_mengetahui_company)
                    elif txt == "MGR REG ENGINEERING & DEPLOYMENT" and kop_mgr_role:
                        fit_kop_text(ent, kop_mgr_role)
                    elif txt == "SUNEDY ABDILA" and kop_mgr_name:
                        fit_kop_text(ent, kop_mgr_name)
                    elif txt == "NIK. 850030" and kop_mgr_nik:
                        fit_kop_text(ent, kop_mgr_nik)
                    elif txt == "PANTON LABU" and kop_sto:
                        fit_kop_text(ent, kop_sto)
                    elif txt == "1:1000" and kop_skala:
                        fit_kop_text(ent, kop_skala)
                elif ent.dxftype() == "MTEXT" and kop_judul:
                    ins_y_m = float(ent.dxf.insert.y)
                    if 200.0 <= ins_y_m <= 230.0:
                        ent.text = kop_judul

            legend_mode = str(template_config.get("legendMode") or "default").lower()
            legend_items = template_config.get("legendItems") or []
            if legend_mode in {"from-layers", "custom"} and isinstance(legend_items, list):
                # Bersihkan isi legenda lama di area KETERANGAN (x: -148..-39, y: 238..455)
                for ent in list(frame_blk):
                    try:
                        if ent.dxftype() in {"TEXT", "MTEXT", "INSERT"}:
                            ex = float(ent.dxf.insert.x)
                            ey = float(ent.dxf.insert.y)
                            if -148.5 <= ex <= -39.0 and 238.5 <= ey <= 455.0:
                                frame_blk.delete_entity(ent)
                        elif ent.dxftype() == "LINE":
                            sx, sy = float(ent.dxf.start.x), float(ent.dxf.start.y)
                            if -148.5 <= sx <= -39.0 and 238.5 <= sy <= 455.0:
                                frame_blk.delete_entity(ent)
                        elif ent.dxftype() == "LWPOLYLINE":
                            pts = list(ent.get_points("xy"))
                            if pts and -148.5 <= pts[0][0] <= -39.0 and 238.5 <= pts[0][1] <= 455.0:
                                frame_blk.delete_entity(ent)
                    except Exception:
                        continue

                row_y = 446.0
                min_legend_y = 241.5
                for item in legend_items:
                    if row_y < min_legend_y:
                        break
                    if not isinstance(item, dict):
                        continue
                    item_name = str(item.get("name") or "").strip()
                    item_sym = str(item.get("symbol") or "SYM_DEFAULT").strip()
                    item_col = int(item.get("color") or 7)
                    if not item_name:
                        continue

                    wrapped_lines = textwrap.wrap(
                        item_name,
                        width=32,
                        break_long_words=True,
                        break_on_hyphens=True,
                    ) or [item_name[:32]]
                    wrapped_lines = wrapped_lines[:3]
                    block_height = max(9.5, 4.5 + len(wrapped_lines) * 3.1)
                    if row_y - (len(wrapped_lines) - 1) * 3.0 < min_legend_y:
                        break

                    if item_sym.startswith("LINE_"):
                        lt = item_sym.replace("LINE_", "")
                        if lt not in {"CONTINUOUS", "DASHED", "DASHDOT", "DOTTED", "CENTER", "HIDDEN"}:
                            lt = "CONTINUOUS"
                        frame_blk.add_lwpolyline(
                            [(-145.0, row_y), (-133.5, row_y)],
                            dxfattribs={"layer": "0", "color": item_col, "linetype": lt, "const_width": 0.4},
                        )
                    elif item_sym in doc.blocks:
                        sc = 1.45 * get_unit_symbol_scale(item_sym)
                        frame_blk.add_blockref(
                            item_sym,
                            (-139.0, row_y),
                            dxfattribs={"layer": "0", "color": item_col, "xscale": sc, "yscale": sc},
                        )
                    else:
                        frame_blk.add_circle((-139.0, row_y), radius=1.7, dxfattribs={"layer": "0", "color": item_col})

                    frame_blk.add_text(
                        "=",
                        height=2.0,
                        dxfattribs={"layer": "0", "color": 7, "insert": (-130.4, row_y - 0.8)},
                    )
                    for l_idx, line_txt in enumerate(wrapped_lines):
                        frame_blk.add_text(
                            line_txt,
                            height=2.0,
                            dxfattribs={
                                "layer": "0",
                                "color": 7,
                                "insert": (-123.7, row_y - 0.8 - l_idx * 3.0),
                            },
                        )
                    row_y -= block_height

            # FRAME block bounds: x=[-741.3, -30.04] (w=711.26), y=[13.28, 516.24] (h=502.96)
            # Left ~76% is the map viewport area
            map_w = 540.0
            map_h = 460.0
            scale = max(span_x / map_w, span_y / map_h) * 1.15
            frame_map_cx = -741.3 + (map_w * 0.5)
            frame_map_cy = 13.28 + (502.96 * 0.5)
            ins_x = cx - frame_map_cx * scale
            ins_y = cy - frame_map_cy * scale
            if "Frame" not in doc.layers:
                doc.layers.add("Frame", color=7)
            msp.add_blockref(
                "FRAME",
                (ins_x, ins_y),
                dxfattribs={"layer": "Frame", "xscale": scale, "yscale": scale},
            )
            min_x = min(min_x, ins_x - 741.3 * scale)
            max_x = max(max_x, ins_x - 30.04 * scale)
            min_y = min(min_y, ins_y + 13.28 * scale)
            max_y = max(max_y, ins_y + 516.24 * scale)
            cx = (min_x + max_x) / 2.0
            cy = (min_y + max_y) / 2.0

        view_h = max((max_y - min_y) * 1.15, (max_x - min_x) * 0.7, 50.0)
        doc.header["$EXTMIN"] = (min_x, min_y, 0.0)
        doc.header["$EXTMAX"] = (max_x, max_y, 0.0)
        doc.set_modelspace_vport(view_h, center=(cx, cy))

    os.makedirs(output_dir, exist_ok=True)
    dxf_path = os.path.join(output_dir, f"{basename}.dxf")
    doc.saveas(dxf_path)

    if target_format == "dwg":
        dwg_path = os.path.join(output_dir, f"{basename}.dwg")
        accore = find_accoreconsole()
        oda = find_oda_converter()
        dxf2dwg = shutil.which("dxf2dwg")

        if accore:
            dxf_to_dwg_autocad(dxf_path, dwg_path, accore)
            converter_name = os.path.basename(os.path.dirname(accore))
        elif oda:
            dxf_to_dwg_oda(dxf_path, dwg_path, oda)
            converter_name = "ODAFileConverter"
        elif dxf2dwg:
            subprocess.run([dxf2dwg, "-y", "-o", dwg_path, dxf_path], check=True, timeout=60)
            converter_name = "LibreDWG"
        else:
            raise RuntimeError(
                "Tidak ditemukan AutoCAD Core Console, ODA File Converter, atau LibreDWG untuk mengonversi DXF ke DWG."
            )

        return {
            "ok": True,
            "format": "dwg",
            "filePath": dwg_path,
            "epsg": epsg,
            "utmZone": utm_zone,
            "converter": converter_name,
            "featureCount": len(features),
            "roadCount": len(roads),
        }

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
        dxf_path = os.path.join(work_dir, "converted.dxf")
        accore = find_accoreconsole()
        oda = find_oda_converter()
        dwg2dxf = shutil.which("dwg2dxf")

        if accore:
            dwg_to_dxf_autocad(input_path, dxf_path, accore)
        elif oda:
            dwg_to_dxf_oda(input_path, dxf_path, oda)
        elif dwg2dxf:
            subprocess.run([dwg2dxf, "-y", "-o", dxf_path, input_path], check=True, timeout=60)
        else:
            raise RuntimeError(
                "AutoCAD Core Console, ODA File Converter, atau LibreDWG tidak ditemukan untuk membaca file .dwg."
            )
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
        elif etype == "INSERT":
            bname = entity.dxf.name
            if bname.upper() not in ("FRAME", "KOP", "PRAME A3", "SITE"):
                ins = entity.dxf.insert
                ll = to_latlon(float(ins.x), float(ins.y))
                if ll:
                    feat_counter += 1
                    features.append(
                        {
                            "id": f"cad-{feat_counter}",
                            "name": bname,
                            "description": f"Block: {bname} | Layer: {layer}",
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


def hex_to_kml_color(hex_str: Optional[str], alpha: str = "ff") -> Optional[str]:
    if not hex_str:
        return None
    clean = str(hex_str).strip().lstrip("#")
    if len(clean) != 6:
        return None
    r, g, b = clean[0:2], clean[2:4], clean[4:6]
    return f"{alpha}{b}{g}{r}".lower()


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

    style_registry: Dict[Tuple[str, str, str, float, bool], str] = {}

    def get_or_register_style(
        ftype: str,
        icon_url: str,
        color_hex: str,
        scale: float,
        tintable: bool,
    ) -> Optional[str]:
        if not icon_url and not color_hex:
            return None
        key = (ftype, icon_url, color_hex, round(scale, 2), tintable)
        if key in style_registry:
            return style_registry[key]
        style_id = f"sty-{len(style_registry) + 1}"
        style_registry[key] = style_id

        st_el = ET.SubElement(doc_el, "Style", id=style_id)
        kml_col = hex_to_kml_color(color_hex)

        if ftype == "Point":
            is_el = ET.SubElement(st_el, "IconStyle")
            if kml_col and (tintable or not icon_url):
                ET.SubElement(is_el, "color").text = kml_col
            ET.SubElement(is_el, "scale").text = f"{max(0.4, scale):.2f}"
            if icon_url:
                ic_el = ET.SubElement(is_el, "Icon")
                ET.SubElement(ic_el, "href").text = icon_url
                if "/pushpin/" in icon_url or "/paddle/" in icon_url:
                    ET.SubElement(is_el, "hotSpot", x="0.5", y="0.0", xunits="fraction", yunits="fraction")
                else:
                    ET.SubElement(is_el, "hotSpot", x="0.5", y="0.5", xunits="fraction", yunits="fraction")
        elif ftype == "LineString":
            ls_el = ET.SubElement(st_el, "LineStyle")
            if kml_col:
                ET.SubElement(ls_el, "color").text = kml_col
            ET.SubElement(ls_el, "width").text = "3"
        elif ftype == "Polygon":
            ls_el = ET.SubElement(st_el, "LineStyle")
            if kml_col:
                ET.SubElement(ls_el, "color").text = kml_col
            ET.SubElement(ls_el, "width").text = "2"
            ps_el = ET.SubElement(st_el, "PolyStyle")
            poly_col = hex_to_kml_color(color_hex, alpha="44")
            if poly_col:
                ET.SubElement(ps_el, "color").text = poly_col
        return style_id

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
            ftype = str(feat.get("type") or "")
            icon_url = str(feat.get("iconUrl") or "").strip()
            color_hex = str(feat.get("color") or "").strip()
            icon_scale = float(feat.get("iconScale") or 1.1)
            tintable = bool(feat.get("tintable", False))
            style_id = get_or_register_style(ftype, icon_url, color_hex, icon_scale, tintable)
            if style_id:
                ET.SubElement(pm, "styleUrl").text = f"#{style_id}"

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
            buffer_meters = 150.0
            if "--buffer" in sys.argv:
                idx = sys.argv.index("--buffer")
                if idx + 1 < len(sys.argv):
                    buffer_meters = float(sys.argv[idx + 1])
            result = parse_kml_file(file_path, fetch_roads=fetch_roads, buffer_meters=buffer_meters)
        elif cmd == "fetch-roads":
            south, west, north, east = (
                float(sys.argv[2]),
                float(sys.argv[3]),
                float(sys.argv[4]),
                float(sys.argv[5]),
            )
            result = fetch_osm_roads_checked([south, west, north, east])
        elif cmd == "fetch-roads-corridor":
            payload_path = sys.argv[2]
            with open(payload_path, "r", encoding="utf-8") as f:
                corridor_payload = json.load(f)
            c_features = corridor_payload.get("features", [])
            c_buffer = float(corridor_payload.get("bufferMeters", 150.0) or 150.0)
            roads = fetch_osm_roads_for_features(c_features, c_buffer)
            result = {"ok": True, "roads": roads, "roadWarning": None}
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
