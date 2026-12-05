#!/usr/bin/env python3
"""
Slice Craft — 100-Level Heterogeneous Multi-Polygon Campaign Generator
Enforces:
- Exact 6 Benchmark levels (Lv.1, 4, 7, 10, 14, 19) with verified physics clearances
- Exact 100-level schedule distribution (71 Normal / 10 Hard / 9 Super Hard / 10 Bonus;
  25 hopper / 20 squeeze / 20 avalanche / 15 asmr / 20 contraption)
- Rich convex polygon vocabulary: trapezoid, hexagon, octagon, triangle, diamond, pentagon
- Left<->Right mirroring & asymmetric spatial layouts so zero nearby levels share silhouettes!
"""
import json
import math
import re
from collections import Counter

PAL = ["#FF9FF3", "#FECA57", "#48DBFB", "#1DD1A1"]
THEMES = ["jelly", "macaron", "cake", "watermelon"]


# --- Convex Polygon Vertex Helpers (centered on bounding box, clockwise in Y-down) ---
def poly_trapezoid(w_top: float, w_bot: float, h: float):
    ht, hb, hh = w_top * 0.5, w_bot * 0.5, h * 0.5
    return [
        {"x": round(-ht, 2), "y": round(-hh, 2)},
        {"x": round(ht, 2), "y": round(-hh, 2)},
        {"x": round(hb, 2), "y": round(hh, 2)},
        {"x": round(-hb, 2), "y": round(hh, 2)},
    ]


def poly_hexagon(w: float, h: float):
    hw, hh = w * 0.5, h * 0.5
    inset = w * 0.24
    return [
        {"x": round(-hw + inset, 2), "y": round(-hh, 2)},
        {"x": round(hw - inset, 2), "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": 0},
        {"x": round(hw - inset, 2), "y": round(hh, 2)},
        {"x": round(-hw + inset, 2), "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": 0},
    ]


def poly_octagon(w: float, h: float):
    hw, hh = w * 0.5, h * 0.5
    cx, cy = w * 0.24, h * 0.24
    return [
        {"x": round(-hw + cx, 2), "y": round(-hh, 2)},
        {"x": round(hw - cx, 2), "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": round(-hh + cy, 2)},
        {"x": round(hw, 2), "y": round(hh - cy, 2)},
        {"x": round(hw - cx, 2), "y": round(hh, 2)},
        {"x": round(-hw + cx, 2), "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": round(hh - cy, 2)},
        {"x": round(-hw, 2), "y": round(-hh + cy, 2)},
    ]


def poly_triangle(w: float, h: float, pointing="up"):
    hw, hh = w * 0.5, h * 0.5
    if pointing == "down":
        return [
            {"x": round(-hw, 2), "y": round(-hh, 2)},
            {"x": round(hw, 2), "y": round(-hh, 2)},
            {"x": 0, "y": round(hh, 2)},
        ]
    return [
        {"x": 0, "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": round(hh, 2)},
    ]


def poly_diamond(w: float, h: float):
    hw, hh = w * 0.5, h * 0.5
    return [
        {"x": 0, "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": 0},
        {"x": 0, "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": 0},
    ]


def poly_pentagon(w: float, h: float):
    hw, hh = w * 0.5, h * 0.5
    return [
        {"x": 0, "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": round(-hh * 0.15, 2)},
        {"x": round(hw * 0.72, 2), "y": round(hh, 2)},
        {"x": round(-hw * 0.72, 2), "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": round(-hh * 0.15, 2)},
    ]


def poly_round(w: float, h: float, sides: int = 14):
    """Smooth 14-vertex rolling fruit/jelly ellipse with tiny flat top/bottom contact edge for 0px idle stack drift."""
    rx = w * 0.5
    ry = h * 0.5
    # Offset by half-step so top & bottom edges are horizontal flats (stable stacking, instant marble roll on cut!)
    step = (2.0 * math.pi) / sides
    y_scale = 1.0 / math.cos(step * 0.5)
    verts = []
    for k in range(sides):
        # Clockwise in Y-down coordinates starting near top-right
        a = -math.pi * 0.5 + (k + 0.5) * step
        verts.append({
            "x": round(math.cos(a) * rx, 2),
            "y": round(math.sin(a) * ry * y_scale, 2),
        })
    return verts


def poly_chamfer_rect(w: float, h: float, cut: float = 9.0):
    """8-vertex beveled slab: rock-solid flat stacking base with zero sharp 90° snagging corners."""
    hw, hh = w * 0.5, h * 0.5
    cx = min(cut, w * 0.22)
    cy = min(cut, h * 0.28)
    return [
        {"x": round(-hw + cx, 2), "y": round(-hh, 2)},
        {"x": round(hw - cx, 2), "y": round(-hh, 2)},
        {"x": round(hw, 2), "y": round(-hh + cy, 2)},
        {"x": round(hw, 2), "y": round(hh - cy, 2)},
        {"x": round(hw - cx, 2), "y": round(hh, 2)},
        {"x": round(-hw + cx, 2), "y": round(hh, 2)},
        {"x": round(-hw, 2), "y": round(hh - cy, 2)},
        {"x": round(-hw, 2), "y": round(-hh + cy, 2)},
    ]


def make_obj(
    oid: str,
    x: float,
    y: float,
    w: float,
    h: float,
    otype="sliceable",
    shape="rect",
    vertices=None,
    angle_deg=0.0,
    color_idx=0,
    theme=None,
    friction=0.25,
    density=None,
    r=0,
    is_target=True,
):
    c = PAL[color_idx % len(PAL)]
    if theme is None:
        theme = otype if otype in ("hard_shell", "frozen_shell", "iron_core") else THEMES[color_idx % len(THEMES)]
    if otype == "multi_layer":
        layers = [c, "#FFFFFF"] if color_idx % 2 == 0 else ["#2ECC71", "#FF5E7E"]
    elif otype == "iron_core":
        layers = ["#576574", "#222F3E"]
    else:
        layers = [c]
    if density is None:
        density = 0.022 if otype == "iron_core" else (0.0024 if otype in ("hard_shell", "frozen_shell") else 0.002)

    obj = {
        "id": oid,
        "type": otype,
        "shape": shape,
        "x": round(x, 2),
        "y": round(y, 2),
        "w": round(w, 2),
        "h": round(h, 2),
        "r": r,
        "angleDeg": angle_deg,
        "density": density,
        "friction": friction,
        "restitution": 0.015 if otype != "iron_core" else 0.05,
        "isTarget": is_target,
        "theme": theme,
        "layers": layers,
    }
    if vertices is not None:
        obj["vertices"] = vertices
    return obj


def make_poly_grid(
    prefix,
    cols,
    rows_n,
    center_x,
    bottom_y,
    bw,
    bh,
    gap=1.0,
    start_color=0,
    friction=0.24,
    type_fn=None,
    shape_fn=None,
):
    objs = []
    total_w = cols * bw + (cols - 1) * gap
    left_x = center_x - total_w / 2.0 + bw / 2.0
    for r in range(rows_n):
        cy = bottom_y - bh / 2.0 - r * (bh + gap)
        for c in range(cols):
            cx = left_x + c * (bw + gap)
            otype = type_fn(r, c) if type_fn else ("jelly" if (r + c) % 2 == 0 else "sliceable")
            sh = shape_fn(r, c) if shape_fn else "rect"
            verts = None
            shape_name = "rect"
            if sh == "hex":
                shape_name = "polygon"
                verts = poly_hexagon(bw, bh)
            elif sh == "oct":
                shape_name = "polygon"
                verts = poly_octagon(bw, bh)
            elif sh == "trap":
                shape_name = "polygon"
                verts = poly_trapezoid(bw * 0.72, bw, bh)
            elif sh == "tri":
                shape_name = "polygon"
                verts = poly_triangle(bw, bh, "up")
            elif sh == "diamond":
                shape_name = "polygon"
                verts = poly_diamond(bw, bh)
            elif sh == "pent":
                shape_name = "polygon"
                verts = poly_pentagon(bw, bh)
            objs.append(
                make_obj(
                    f"{prefix}_{r}_{c}",
                    cx,
                    cy,
                    bw,
                    bh,
                    otype=otype,
                    shape=shape_name,
                    vertices=verts,
                    color_idx=r + c + start_color,
                    friction=friction,
                )
            )
    return objs


def mirror_level(lv):
    """Exact horizontal mirror across X = 210 (flips walls, pegs, glass, steel, hydraulics, windmills, objects, tutorial)."""
    W = 420.0
    for w in lv["staticWalls"]:
        w["x"] = round(W - w["x"], 2)
        w["angleDeg"] = -w["angleDeg"]
    for s in lv["steelPlates"]:
        s["x"] = round(W - s["x"], 2)
        s["angleDeg"] = -s["angleDeg"]
    for g in lv["glassWalls"]:
        g["x"] = round(W - g["x"], 2)
        g["angleDeg"] = -g["angleDeg"]
    for p in lv["pegs"]:
        p["x"] = round(W - p["x"], 2)
    for ss in lv["seesaws"]:
        ss["x"] = round(W - ss["x"], 2)
        ss["angleDeg"] = -(ss.get("angleDeg", 0))
    for wm in lv.get("windmills", []):
        wm["x"] = round(W - wm["x"], 2)
        wm["angularSpeed"] = -wm["angularSpeed"]
        wm["initialAngleDeg"] = -(wm.get("initialAngleDeg", 0))
    for sw in lv["squeezeWalls"]:
        sw["x"] = round(W - sw["x"], 2)
        sw["targetX"] = round(W - sw["targetX"], 2)
        sw["angleDeg"] = -sw["angleDeg"]
        sw["side"] = "left" if sw["side"] == "right" else "right"
    for obj in lv["objects"]:
        obj["x"] = round(W - obj["x"], 2)
        obj["angleDeg"] = -obj["angleDeg"]
        if "vertices" in obj and obj["vertices"]:
            mirrored = [{"x": round(-v["x"], 2), "y": v["y"]} for v in obj["vertices"]]
            mirrored.reverse()
            obj["vertices"] = mirrored
    if "tutorialGuide" in lv and lv["tutorialGuide"]:
        tg = lv["tutorialGuide"]
        tg["from"]["x"] = round(W - tg["from"]["x"], 2)
        tg["to"]["x"] = round(W - tg["to"]["x"], 2)
        if "calloutPos" in tg and tg["calloutPos"]:
            tg["calloutPos"]["x"] = round(W - tg["calloutPos"]["x"], 2)
    return lv


# 1. Load existing verified 6 Benchmarks from current levels.json
with open("src/levels/levels.json", "r", encoding="utf-8") as f:
    existing = {lv["id"]: lv for lv in json.load(f)}

BENCHMARKS = {lid: existing[lid] for lid in (1, 4, 7, 10, 14, 19)}

# 2. Parse ALL 100 rows from the design document
with open("/tmp/level_design.md.clean", "r", encoding="utf-8") as f:
    doc = f.read()

rows = {}
for line in doc.splitlines():
    m = re.match(
        r"^\|\s*Lv\.(\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*(\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|",
        line,
    )
    if not m:
        continue
    lid = int(m.group(1))
    diff_raw = m.group(2).replace("*", "").strip().lower().replace(" ", "_")
    arch = m.group(3).replace("\\_", "_").strip()
    theme_cell = m.group(4).strip()
    cuts = int(m.group(5))
    tm = re.match(r"\*\*([^*]+)\*\*[：:]?\s*(.*)", theme_cell)
    title_zh = tm.group(1).strip() if tm else theme_cell
    desc_zh = (tm.group(2).strip() or title_zh) if tm else theme_cell
    rows[lid] = {
        "id": lid,
        "difficulty": diff_raw,
        "archetype": arch,
        "name": title_zh,
        "desc": desc_zh,
        "maxCuts": cuts,
        "chapter": (lid - 1) // 20 + 1,
    }

assert len(rows) == 100


# =====================================================================
# HANDCRAFTED CHAPTER 1 COMPANION LEVELS (ZERO DUPLICATE SILHOUETTES!)
# =====================================================================
def build_ch1_unique(lid: int):
    r = rows[lid]
    if lid in BENCHMARKS:
        return BENCHMARKS[lid]

    # --- Lv.2: Left-Offset Pentagon & Slab Cantilever Cliff ---
    if lid == 2:
        objs = [
            make_obj("cant_beam", 172, 504, 210, 34, "multi_layer", "rect", color_idx=1, friction=0.34),
            # Left anchor stack over pedestal x=116
            make_obj("anc_1", 116, 462, 56, 48, "sliceable", "polygon", poly_pentagon(56, 48), color_idx=0, friction=0.30),
            make_obj("anc_2", 116, 413, 56, 48, "jelly", "polygon", poly_pentagon(56, 48), color_idx=2, friction=0.30),
            make_obj("anc_3", 116, 364, 56, 48, "sliceable", "polygon", poly_pentagon(56, 48), color_idx=3, friction=0.30),
            # Right overhanging counterweight wing
            make_obj("rw_1", 192, 462, 56, 48, "jelly", "rect", color_idx=2, friction=0.26),
            make_obj("rw_2", 250, 462, 56, 48, "sliceable", "rect", color_idx=3, friction=0.26),
            make_obj("rw_3", 221, 413, 108, 48, "multi_layer", "polygon", poly_trapezoid(74, 108, 48), color_idx=0, friction=0.26),
            make_obj("rw_4", 221, 364, 62, 48, "jelly", "polygon", poly_pentagon(62, 48), color_idx=1, friction=0.26),
        ]
        return {
            "id": 2, "chapter": 1, "name": r["name"], "nameEn": "Left-Cliff Cantilever",
            "difficulty": "normal", "archetype": "avalanche", "maxCuts": 2, "winPercent": 90, "hopperHeight": 0,
            "hintText": "左侧悬崖悬臂！斜切右侧伸出的五角配重，整座崖塔倾覆！",
            "hintTextEn": "Slice the overhanging right wing to tip the left cliff!",
            "tutorialGuide": {
                "from": {"x": 154, "y": 462}, "to": {"x": 178, "y": 538},
                "calloutTextEn": "Slice the cantilever beam to break balance!",
                "calloutTextZh": "切开偏心悬臂梁，释放整座崖塔！",
                "calloutPos": {"x": 220, "y": 245},
            },
            "staticWalls": [
                {"x": 122, "y": 530, "w": 64, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 34, "y": 620, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 386, "y": 620, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.3: High-Suspended Twin-Peg Hex & Triangle Sky-Bridge ---
    if lid == 3:
        objs = [
            make_obj("arch_beam", 210, 356, 252, 42, "multi_layer", "polygon", poly_trapezoid(232, 252, 42), color_idx=3, friction=0.28),
            make_obj("hx_1", 140, 308, 64, 52, "jelly", "polygon", poly_hexagon(64, 52), color_idx=0, friction=0.24),
            make_obj("hx_2", 210, 308, 64, 52, "sliceable", "polygon", poly_hexagon(64, 52), color_idx=1, friction=0.24),
            make_obj("hx_3", 280, 308, 64, 52, "jelly", "polygon", poly_hexagon(64, 52), color_idx=2, friction=0.24),
            make_obj("hx_4", 175, 255, 66, 52, "sliceable", "polygon", poly_octagon(66, 52), color_idx=3, friction=0.24),
            make_obj("hx_5", 245, 255, 66, 52, "jelly", "polygon", poly_octagon(66, 52), color_idx=0, friction=0.24),
            make_obj("crown_tri", 210, 194, 128, 68, "multi_layer", "polygon", poly_triangle(128, 68, "up"), color_idx=1, friction=0.24),
        ]
        return {
            "id": 3, "chapter": 1, "name": r["name"], "nameEn": "Sky-Bridge Hex Arch",
            "difficulty": "normal", "archetype": "contraption_hybrid", "maxCuts": 2, "winPercent": 90, "hopperHeight": 0,
            "hintText": "高空双圆钉托住拱桥！从中间一刀劈开释放六角蜂巢！",
            "hintTextEn": "High twin pegs hold the sky-bridge — split the center!",
            "tutorialGuide": {
                "from": {"x": 202, "y": 152}, "to": {"x": 218, "y": 398},
                "calloutTextEn": "Pegs hold from outside — slice right between them!",
                "calloutTextZh": "圆钉在外部托举！从中间一刀劈开高空拱桥！",
                "calloutPos": {"x": 210, "y": 115},
            },
            "staticWalls": [
                {"x": 40, "y": 605, "w": 110, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 380, "y": 605, "w": 110, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [{"x": 114, "y": 389, "r": 11}, {"x": 306, "y": 389, "r": 11}],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.5: Asymmetric Right-Side Overflow Hopper + Octagonal Gems (Distinct from Lv.9 & Lv.10!) ---
    if lid == 5:
        objs = [
            make_obj("plug5", 268, 412, 206, 42, "multi_layer", "polygon", poly_trapezoid(194, 206, 42), color_idx=1, friction=0.28),
        ]
        objs += make_poly_grid(
            "oct5", 3, 7, 268, 390, 58, 62, gap=1.0, start_color=0, friction=0.20,
            shape_fn=lambda ri, ci: "oct" if (ri + ci) % 2 == 0 else "hex",
        )
        return {
            "id": 5, "chapter": 1, "name": r["name"], "nameEn": "Right-Chute Gem Flood",
            "difficulty": "normal", "archetype": "hopper_overflow", "maxCuts": 3, "winPercent": 90, "hopperHeight": 420,
            "hintText": "右侧偏置料仓满载八角软糖！切开底塞顺斜坡泄洪！",
            "hintTextEn": "Off-center right hopper! Cut the plug to pour gems down the chute!",
            "tutorialGuide": {
                "from": {"x": 262, "y": 366}, "to": {"x": 274, "y": 452},
                "calloutTextEn": "Blocks above screen! Cut the right chute plug!",
                "calloutTextZh": "顶部 ▼ 显示屏外余量！切开右侧底塞泄洪！",
                "calloutPos": {"x": 195, "y": 145},
            },
            "staticWalls": [
                {"x": 148, "y": -60, "w": 16, "h": 1000, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 388, "y": -60, "w": 16, "h": 1040, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 348, "y": 540, "w": 124, "h": 16, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
                {"x": 64, "y": 585, "w": 140, "h": 16, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [{"x": 182, "y": 445, "r": 10}, {"x": 354, "y": 445, "r": 10}],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.6: Left->Right Iron Ball Smash (Hexagonal/Octagonal stack + verified 85px launch clearance!) ---
    if lid == 6:
        objs = [
            make_obj("iron1", 76, 119, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
            make_obj("melon_hold", 76, 161, 112, 44, "multi_layer", "rect", color_idx=3, friction=0.34, theme="watermelon"),
            make_obj("c_base", 321.8, 445.8, 96, 36, "multi_layer", "rect", angle_deg=-28, color_idx=1, friction=0.06, theme="cake"),
        ]
        objs += make_poly_grid(
            "g6", 2, 6, 314, 405, 52, 52, gap=1.0, start_color=0, friction=0.18,
            shape_fn=lambda ri, ci: "hex" if ri % 2 == 0 else "oct",
        )
        return {
            "id": 6, "chapter": 1, "name": r["name"], "nameEn": "Iron Ball Smash",
            "difficulty": "normal", "archetype": "contraption_hybrid", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "切开托块释放重铁球，沿32°斜坡撞碎玻璃放行六角果冻！",
            "hintTextEn": "Slice the holder to roll the iron ball through the glass gate!",
            "tutorialGuide": {
                "from": {"x": 40, "y": 136}, "to": {"x": 112, "y": 188},
                "calloutTextEn": "Drop the iron ball to smash the glass!",
                "calloutTextZh": "切开托块放铁球，撞碎玻璃放行果冻！",
                "calloutPos": {"x": 235, "y": 95},
            },
            "staticWalls": [
                {"x": 88, "y": 324, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "ramp"},
                {"x": 220, "y": 102, "w": 14, "h": 460, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
                {"x": 402, "y": 190, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
                {"x": 328, "y": 472, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.02, "role": "ramp"},
                {"x": 32, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [],
            "glassWalls": [{"id": "g1", "x": 248, "y": 424, "w": 14, "h": 166, "angleDeg": -12, "breakSpeed": 2.4}],
            "pegs": [{"x": 34, "y": 195, "r": 11}, {"x": 118, "y": 195, "r": 11}],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.8: Three-Step Ascending Domino Staircase (Distinct 3-pedestal diagonal silhouette!) ---
    if lid == 8:
        objs = []
        peds = [
            {"x": 92, "y": 542, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            {"x": 210, "y": 512, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            {"x": 328, "y": 482, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
        ]
        for ti, (cx, py, rows_h) in enumerate([(92, 534, 4), (210, 504, 5), (328, 474, 6)]):
            objs.append(make_obj(f"db_{ti}", cx, py - 18, 92, 34, "multi_layer", "polygon", poly_trapezoid(82, 92, 34), color_idx=ti, friction=0.30))
            objs += make_poly_grid(
                f"dt_{ti}", 2, rows_h - 1, cx, py - 36, 42, 38, gap=1.0, start_color=ti + 1, friction=0.25,
                shape_fn=lambda ri, ci, mh=rows_h - 2: "tri" if ri == mh else "rect",
            )
        return {
            "id": 8, "chapter": 1, "name": r["name"], "nameEn": "Ascending Domino Staircase",
            "difficulty": "normal", "archetype": "avalanche", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "阶梯三连塔！斜切高塔引发多米诺雪崩推倒全场！",
            "hintTextEn": "3 stepped domino towers — topple one into the others!",
            "staticWalls": peds + [
                {"x": 26, "y": 626, "w": 80, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 394, "y": 626, "w": 80, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.9: Left-Offset Pentagon & Hexagon Waterfall (Contrasts sharply with Lv.10 Centered Dam!) ---
    if lid == 9:
        objs = [
            make_obj("plug9", 152, 422, 204, 42, "multi_layer", "polygon", poly_trapezoid(190, 204, 42), color_idx=2, friction=0.26),
        ]
        objs += make_poly_grid(
            "wf9", 3, 9, 152, 400, 58, 62, gap=1.0, start_color=1, friction=0.18,
            shape_fn=lambda ri, ci: "pent" if ri % 2 == 0 else "hex",
        )
        return {
            "id": 9, "chapter": 1, "name": r["name"], "nameEn": "Left-Chute Crystal Waterfall",
            "difficulty": "normal", "archetype": "hopper_overflow", "maxCuts": 4, "winPercent": 90, "hopperHeight": 540,
            "hintText": "左侧悬崖瀑布料仓！切开梯形底塞畅享五角与六角糖果倾泻！",
            "hintTextEn": "Left-side crystal hopper — slice the plug to cascade across the funnel!",
            "staticWalls": [
                {"x": 32, "y": -110, "w": 16, "h": 1060, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 272, "y": -110, "w": 16, "h": 1000, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 72, "y": 540, "w": 124, "h": 16, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 356, "y": 585, "w": 140, "h": 16, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [{"x": 66, "y": 455, "r": 10}, {"x": 238, "y": 455, "r": 10}],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.11 (HARD): Asymmetric Left Mega-Piston + Right Angled Cliff Wall (100% distinct from Lv.7!) ---
    if lid == 11:
        objs = [
            make_obj("arch11_bot", 224, 444, 198, 44, "multi_layer", "polygon", poly_trapezoid(186, 198, 44), color_idx=3, friction=0.34),
            make_obj("arch11_mid", 224, 304, 194, 44, "multi_layer", "polygon", poly_trapezoid(194, 182, 44), color_idx=0, friction=0.34),
        ]
        objs += make_poly_grid("s11a", 3, 2, 224, 421, 58, 46, gap=1.0, start_color=1, friction=0.26, shape_fn=lambda r_i, c_i: "oct")
        objs += make_poly_grid("s11b", 3, 3, 224, 281, 58, 46, gap=1.0, start_color=2, friction=0.26, shape_fn=lambda r_i, c_i: "hex")
        return {
            "id": 11, "chapter": 1, "name": r["name"], "nameEn": "Single Mega-Piston Throat",
            "difficulty": "hard", "archetype": "active_squeeze", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "困难关！左侧强力单液压死顶右崖壁，陡斜破开双层拱心石！",
            "hintTextEn": "HARD! Left mega-piston pins dual arches against the right cliff!",
            "tutorialGuide": {
                "from": {"x": 168, "y": 270}, "to": {"x": 282, "y": 475},
                "calloutTextEn": "Slice steeply through both pinned arches!",
                "calloutTextZh": "陡斜切穿双层高压拱心石！",
                "calloutPos": {"x": 210, "y": 115},
            },
            "staticWalls": [
                {"x": 346, "y": 285, "w": 22, "h": 350, "angleDeg": 4, "friction": 0.04, "role": "hopper_wall"},
                {"x": 66, "y": 566, "w": 152, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 358, "y": 566, "w": 152, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [{"x": 148, "y": 478, "r": 11}, {"x": 304, "y": 478, "r": 11}],
            "seesaws": [], "windmills": [],
            "squeezeWalls": [
                {"side": "left", "x": 86, "y": 295, "w": 26, "h": 310, "angleDeg": -4, "targetX": 178, "speed": 0.55, "maxPressure": 18, "trigger": "on_start"}
            ],
            "objects": objs,
        }

    # --- Lv.12: V-Valley Twin-Slope Pyramid Collapse ---
    if lid == 12:
        objs = [
            make_obj("v12_0", 210, 494, 210, 42, "multi_layer", "polygon", poly_trapezoid(170, 210, 42), color_idx=1, friction=0.28),
            make_obj("v12_1", 210, 450, 170, 44, "jelly", "polygon", poly_trapezoid(136, 170, 44), color_idx=2, friction=0.25),
            make_obj("v12_2", 162, 405, 62, 44, "sliceable", "polygon", poly_hexagon(62, 44), color_idx=0, friction=0.25),
            make_obj("v12_3", 258, 405, 62, 44, "sliceable", "polygon", poly_hexagon(62, 44), color_idx=3, friction=0.25),
            make_obj("v12_4", 210, 358, 134, 48, "multi_layer", "polygon", poly_trapezoid(86, 134, 48), color_idx=0, friction=0.25),
            make_obj("v12_5", 210, 304, 86, 58, "jelly", "polygon", poly_triangle(86, 58, "up"), color_idx=1, friction=0.25),
        ]
        # Add twin elevated flank octagons on left & right ramps
        objs += [
            make_obj("fl_l1", 72, 426, 50, 50, "sliceable", "polygon", poly_octagon(50, 50), color_idx=2, friction=0.24),
            make_obj("fl_l2", 72, 375, 48, 48, "jelly", "polygon", poly_triangle(48, 48, "up"), color_idx=3, friction=0.24),
            make_obj("fl_r1", 348, 426, 50, 50, "sliceable", "polygon", poly_octagon(50, 50), color_idx=3, friction=0.24),
            make_obj("fl_r2", 348, 375, 48, 48, "jelly", "polygon", poly_triangle(48, 48, "up"), color_idx=0, friction=0.24),
        ]
        return {
            "id": 12, "chapter": 1, "name": r["name"], "nameEn": "Grand Trapezoid Pyramid",
            "difficulty": "normal", "archetype": "avalanche", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "阶梯梯形金字塔配双侧哨塔！一刀劈开中塔横扫全场！",
            "hintTextEn": "Trapezoid pyramid with twin flank spires — cleave the center!",
            "staticWalls": [
                {"x": 210, "y": 524, "w": 62, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 72, "y": 460, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 348, "y": 460, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 30, "y": 622, "w": 90, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 390, "y": 622, "w": 90, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.13: Giant Watermelon Polygon Platter (Massive Trapezoids + Octagon + Giant Triangle Wedge!) ---
    if lid == 13:
        objs = [
            make_obj("wm_0", 210, 506, 260, 62, "multi_layer", "polygon", poly_trapezoid(224, 260, 62), color_idx=3, theme="watermelon", friction=0.28),
            make_obj("wm_1", 210, 443, 218, 62, "multi_layer", "polygon", poly_octagon(218, 62), color_idx=1, theme="watermelon", friction=0.28),
            make_obj("wm_2", 210, 380, 190, 62, "multi_layer", "polygon", poly_hexagon(190, 62), color_idx=3, theme="watermelon", friction=0.28),
            make_obj("wm_3", 210, 317, 162, 62, "multi_layer", "polygon", poly_trapezoid(104, 162, 62), color_idx=0, theme="watermelon", friction=0.28),
            make_obj("wm_4", 210, 248, 128, 74, "multi_layer", "polygon", poly_triangle(128, 74, "up"), color_idx=3, theme="watermelon", friction=0.28),
        ]
        return {
            "id": 13, "chapter": 1, "name": r["name"], "nameEn": "Giant Melon Wedge Stack",
            "difficulty": "normal", "archetype": "asmr_carve", "maxCuts": 4, "winPercent": 90, "hopperHeight": 0,
            "hintText": "巨型西瓜多边形大餐！从顶角一刀贯穿全部夹心西瓜！",
            "hintTextEn": "Giant melon wedges & octagons — slice straight through the core!",
            "staticWalls": [
                {"x": 210, "y": 546, "w": 52, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 26, "y": 630, "w": 80, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 394, "y": 630, "w": 80, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.15: Staggered Twin Diagonal Jelly Towers (X-Cross Double Slash — Zero resemblance to Lv.4/Lv.13!) ---
    if lid == 15:
        objs = []
        # Left tall hexagonal tower at x=122, Right elevated octagon tower at x=298
        for i in range(6):
            w = 132 - i * 8
            y = 524 - i * 47
            sh = poly_hexagon(w, 46) if i % 2 == 0 else poly_trapezoid(w - 14, w, 46)
            objs.append(make_obj(f"jl_{i}", 122, y, w, 46, "jelly", "polygon", sh, color_idx=i, friction=0.22))
        for i in range(6):
            w = 132 - i * 8
            y = 474 - i * 47
            sh = poly_octagon(w, 46) if i % 2 == 0 else poly_hexagon(w, 46)
            objs.append(make_obj(f"jr_{i}", 298, y, w, 46, "multi_layer" if i % 2 == 1 else "jelly", "polygon", sh, color_idx=i + 2, friction=0.22))
        return {
            "id": 15, "chapter": 1, "name": r["name"], "nameEn": "Twin Staggered Jelly Spires",
            "difficulty": "normal", "archetype": "asmr_carve", "maxCuts": 4, "winPercent": 90, "hopperHeight": 0,
            "hintText": "左右错层双果冻塔！两道交叉长斩爽听五声音阶爆裂！",
            "hintTextEn": "Twin staggered jelly spires — unleash two big criss-cross slashes!",
            "staticWalls": [
                {"x": 122, "y": 556, "w": 42, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 298, "y": 506, "w": 42, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 26, "y": 632, "w": 80, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 394, "y": 632, "w": 80, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.16: Dual Angled Steel Shield Diamond Cage (+Free Laser Gift!) ---
    if lid == 16:
        objs = [
            make_obj("base16", 210, 468, 224, 44, "multi_layer", "polygon", poly_trapezoid(204, 224, 44), color_idx=3, friction=0.28),
        ]
        objs += make_poly_grid(
            "st16", 3, 4, 210, 445, 64, 46, gap=1.0, start_color=1, friction=0.24,
            shape_fn=lambda ri, ci: "hex" if ri % 2 == 0 else "oct",
        )
        return {
            "id": 16, "chapter": 1, "name": r["name"], "nameEn": "Angled Steel Chevron Shield",
            "difficulty": "normal", "archetype": "contraption_hybrid", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "V 形斜置防切铁板护盾！从缝隙绕切或直接开启激光穿透刀！",
            "hintTextEn": "Angled steel shields! Cut beneath them or activate your free Laser!",
            "tutorialGuide": {
                "from": {"x": 152, "y": 442}, "to": {"x": 268, "y": 498},
                "calloutTextEn": "Steel blocks blades! Cut below or use Laser ⚡",
                "calloutTextZh": "斜铁板会弹刀！绕开铁板或点激光刀 ⚡",
                "calloutPos": {"x": 210, "y": 135},
            },
            "staticWalls": [
                {"x": 36, "y": 605, "w": 106, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 384, "y": 605, "w": 106, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [
                {"x": 140, "y": 218, "w": 110, "h": 16, "angleDeg": -22},
                {"x": 280, "y": 218, "w": 110, "h": 16, "angleDeg": 22},
            ],
            "glassWalls": [],
            "pegs": [{"x": 124, "y": 502, "r": 11}, {"x": 296, "y": 502, "r": 11}],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.17: MIRRORED Right->Left Iron Ball + Left Hydraulic + Left Glass Gate! ---
    if lid == 17:
        objs = [
            make_obj("iron17", 104, 262, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
            make_obj("wedge17", 104, 304, 108, 44, "multi_layer", "polygon", poly_trapezoid(92, 108, 44), color_idx=1, friction=0.34),
            make_obj("base17", 322, 446, 96, 36, "multi_layer", "rect", angle_deg=-28, color_idx=3, friction=0.08),
        ]
        objs += make_poly_grid(
            "s17", 2, 6, 314, 405, 50, 50, gap=1.0, start_color=2, friction=0.22,
            shape_fn=lambda ri, ci: "oct" if ri % 2 == 0 else "rect",
        )
        lv17 = {
            "id": 17, "chapter": 1, "name": r["name"], "nameEn": "Mirrored Hydraulic Glass Gate",
            "difficulty": "normal", "archetype": "active_squeeze", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "镜像反攻！切开右楔放铁球击碎左侧玻璃，左液压全仓挤出！",
            "hintTextEn": "Mirrored right-to-left drop! Smash the left glass while the left piston blasts!",
            "staticWalls": [
                {"x": 104, "y": 414, "w": 132, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "ramp"},
                {"x": 220, "y": 115, "w": 14, "h": 450, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
                {"x": 402, "y": 190, "w": 14, "h": 560, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
                {"x": 328, "y": 472, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.03, "role": "ramp"},
                {"x": 32, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [],
            "glassWalls": [{"id": "g17", "x": 246, "y": 438, "w": 14, "h": 150, "angleDeg": -12, "breakSpeed": 2.2}],
            "pegs": [{"x": 64, "y": 338, "r": 11}, {"x": 144, "y": 338, "r": 11}],
            "seesaws": [], "windmills": [],
            "squeezeWalls": [
                {"side": "right", "x": 382, "y": 230, "w": 20, "h": 270, "angleDeg": 0, "targetX": 324, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}
            ],
            "objects": objs,
        }
        return mirror_level(lv17)  # Mirror to Right->Left so Lv.17 looks completely fresh vs Lv.6 & Lv.19!

    # --- Lv.18: Staggered High-Low Dual Hopper with Trapezoids & Octagons ---
    if lid == 18:
        objs = [
            make_obj("plugL", 120, 396, 132, 42, "multi_layer", "polygon", poly_trapezoid(118, 132, 42), color_idx=3, friction=0.28),
            make_obj("plugR", 300, 462, 132, 42, "multi_layer", "polygon", poly_trapezoid(118, 132, 42), color_idx=1, friction=0.28),
        ]
        objs += make_poly_grid("dl", 2, 9, 120, 374, 56, 66, gap=1.0, start_color=0, friction=0.22, shape_fn=lambda r_i, c_i: "oct" if r_i % 2 == 0 else "rect")
        objs += make_poly_grid("dr", 2, 9, 300, 440, 56, 66, gap=1.0, start_color=2, friction=0.22, shape_fn=lambda r_i, c_i: "hex" if r_i % 2 == 0 else "rect")
        return {
            "id": 18, "chapter": 1, "name": r["name"], "nameEn": "Staggered Twin-Level Hoppers",
            "difficulty": "normal", "archetype": "hopper_overflow", "maxCuts": 4, "winPercent": 90, "hopperHeight": 580,
            "hintText": "高低错层双料仓！交替切开左右底塞防中口对冲！",
            "hintTextEn": "High-low twin hoppers — slice both plugs in rhythm!",
            "staticWalls": [
                {"x": 34, "y": -100, "w": 16, "h": 1140, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 210, "y": -100, "w": 16, "h": 1060, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 386, "y": -100, "w": 16, "h": 1140, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 62, "y": 546, "w": 130, "h": 14, "angleDeg": 29, "friction": 0.02, "role": "funnel"},
                {"x": 358, "y": 546, "w": 130, "h": 14, "angleDeg": -29, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [
                {"x": 66, "y": 429, "r": 10}, {"x": 174, "y": 429, "r": 10},
                {"x": 246, "y": 495, "r": 10}, {"x": 354, "y": 495, "r": 10},
            ],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    # --- Lv.20 (BONUS): Triple-Pedestal Grand Party Cake + Giant Octagon & Triangle Crowns! ---
    if lid == 20:
        objs = [
            # Center grand 5-tier trapezoid + giant octagon crown
            make_obj("pc_0", 210, 520, 170, 44, "multi_layer", "polygon", poly_trapezoid(146, 170, 44), color_idx=0),
            make_obj("pc_1", 210, 475, 148, 44, "jelly", "polygon", poly_trapezoid(126, 148, 44), color_idx=1),
            make_obj("pc_2", 210, 430, 128, 44, "multi_layer", "polygon", poly_trapezoid(108, 128, 44), color_idx=2),
            make_obj("pc_3", 210, 380, 114, 54, "jelly", "polygon", poly_octagon(114, 54), color_idx=3),
            make_obj("pc_4", 210, 318, 96, 68, "multi_layer", "polygon", poly_triangle(96, 68, "up"), color_idx=0),
            # Left cupcake pedestal (x=76)
            make_obj("pl_0", 76, 488, 76, 46, "jelly", "polygon", poly_hexagon(76, 46), color_idx=2),
            make_obj("pl_1", 76, 441, 70, 46, "multi_layer", "polygon", poly_octagon(70, 46), color_idx=3),
            make_obj("pl_2", 76, 392, 64, 50, "jelly", "polygon", poly_triangle(64, 50, "up"), color_idx=1),
            # Right cupcake pedestal (x=344)
            make_obj("pr_0", 344, 488, 76, 46, "jelly", "polygon", poly_hexagon(76, 46), color_idx=1),
            make_obj("pr_1", 344, 441, 70, 46, "multi_layer", "polygon", poly_octagon(70, 46), color_idx=0),
            make_obj("pr_2", 344, 392, 64, 50, "jelly", "polygon", poly_triangle(64, 50, "up"), color_idx=2),
        ]
        return {
            "id": 20, "chapter": 1, "name": r["name"], "nameEn": "Grand Party Cake Finale",
            "difficulty": "bonus", "archetype": "asmr_carve", "maxCuts": 7, "winPercent": 90, "hopperHeight": 0,
            "hintText": "第1章派对盛典奖励关！三座花式蛋糕塔，7刀尽情狂切！",
            "hintTextEn": "CHAPTER 1 FINALE BONUS! 3 sculpted polygon cakes & 7 wild cuts!",
            "staticWalls": [
                {"x": 210, "y": 551, "w": 48, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 76, "y": 520, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 344, "y": 520, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 26, "y": 632, "w": 78, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 394, "y": 632, "w": 78, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "objects": objs,
        }

    raise ValueError(f"Unhandled Ch1 level {lid}")


# =====================================================================
# CHAPTER 2-5 HETEROGENEOUS MULTI-POLYGON GENERATOR (Lv.21 - Lv.100)
# =====================================================================
def make_en_name(r):
    lid, arch, ch = r["id"], r["archetype"], r["chapter"]
    ch_tags = {2: "Tropical", 3: "Aurora", 4: "Armory", 5: "Master"}
    arch_tags = {
        "avalanche": "Avalanche",
        "asmr_carve": "Polygon Carve",
        "active_squeeze": "Hydraulic Press",
        "hopper_overflow": "Overflow Hopper",
        "contraption_hybrid": "Contraption",
    }
    if r["difficulty"] == "bonus":
        return f"Lv.{lid} {ch_tags[ch]} Bonus Frenzy"
    if r["difficulty"] == "super_hard":
        return f"Lv.{lid} {ch_tags[ch]} Boss"
    if r["difficulty"] == "hard":
        return f"Lv.{lid} Hard {arch_tags[arch]}"
    return f"{ch_tags[ch]} {arch_tags[arch]} #{lid}"


def make_en_hint(r):
    txt = r["name"] + r["desc"]
    if "铁板" in txt:
        return "Angle past the steel shields or activate Laser Blade!"
    if "硬壳" in txt:
        return "Hard shells resist cuts — carve the soft blocks underneath!"
    if "冰" in txt:
        return "Frozen crusts crack on Cut 1 and shatter on Cut 2!"
    if "风车" in txt:
        return "Time your drop past the spinning windmill blades!"
    if "反弹" in txt:
        return "Bounce the heavy iron ball off the cyan pad into the glass!"
    if "跷跷板" in txt:
        return "Unbalance the seesaw lever to launch the stack!"
    if "中置" in txt or "双向" in txt:
        return "Center bidirectional jacks! Break both outer arches!"
    if "延迟" in txt:
        return "Delayed pistons trigger on Cut 2 — carve your wedge early!"
    if r["difficulty"] == "bonus":
        return "BONUS FRENZY! Slash wildly for huge combo coins!"
    return "Find the weak geometric support and unleash the cascade!"


def chapter_shape_palette(ch: int, lid: int):
    """Returns rotating convex polygon shapes distinct per chapter & level parity."""
    palettes = {
        2: [("oct", "trap"), ("hex", "tri"), ("trap", "rect"), ("oct", "hex")],
        3: [("hex", "pent"), ("oct", "tri"), ("trap", "hex"), ("pent", "oct")],
        4: [("trap", "oct"), ("hex", "rect"), ("oct", "tri"), ("trap", "hex")],
        5: [("oct", "hex"), ("pent", "trap"), ("hex", "tri"), ("oct", "pent")],
    }
    return palettes[ch][lid % len(palettes[ch])]


def build_ch2_to_5(r):
    lid = r["id"]
    arch = r["archetype"]
    diff = r["difficulty"]
    txt = r["name"] + " " + r["desc"]
    ch = r["chapter"]
    shA, shB = chapter_shape_palette(ch, lid)

    has_hard = "硬壳" in txt
    has_ice = "冰" in txt
    has_steel = "铁板" in txt
    has_windmill = "风车" in txt
    has_bumper = ("反弹" in txt) or ("弹性" in txt)
    has_seesaw = "跷跷板" in txt
    has_delayed = "延迟" in txt
    has_center_hyd = ("中置" in txt) or ("双向" in txt)
    has_dual = any(k in txt for k in ("双通道", "双仓", "双闸", "分流", "双球"))

    base = {
        "id": lid,
        "name": r["name"],
        "nameEn": make_en_name(r),
        "chapter": ch,
        "difficulty": diff,
        "archetype": arch,
        "maxCuts": r["maxCuts"],
        "winPercent": 90,
        "hopperHeight": 0,
        "hintText": r["desc"][:44],
        "hintTextEn": make_en_hint(r),
        "staticWalls": [],
        "steelPlates": [],
        "glassWalls": [],
        "pegs": [],
        "seesaws": [],
        "windmills": [],
        "squeezeWalls": [],
        "objects": [],
    }

    # --- 1. ASMR CARVE (4 distinct rotating silhouettes: Twin Spires / Polygon Wedge / Triple Cake / Grand Pagoda) ---
    if arch == "asmr_carve":
        variant = (lid // 5) % 4
        base["staticWalls"] = [
            {"x": 26, "y": 632, "w": 80, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 394, "y": 632, "w": 80, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]
        if variant == 0 or lid == 50 or "双柱" in txt or "三座" in txt:
            # Staggered Twin Polygon Spires
            base["staticWalls"] += [
                {"x": 124, "y": 554, "w": 42, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 296, "y": 508, "w": 42, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            ]
            for col_i, (cx, py) in enumerate([(124, 545), (296, 499)]):
                for i in range(6):
                    w = 134 - i * 8
                    y = py - 23 - i * 47
                    verts = poly_hexagon(w, 46) if (i + col_i) % 2 == 0 else poly_trapezoid(w - 16, w, 46)
                    base["objects"].append(make_obj(f"as2_{col_i}_{i}", cx, y, w, 46, "multi_layer" if i % 2 == 0 else "jelly", "polygon", verts, color_idx=i + lid + col_i * 2))
        elif variant == 1:
            # Sculpted Giant Octagon & Trapezoid Pagoda with Triangle Crown
            base["staticWalls"].append({"x": 210, "y": 556, "w": 50, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            layers_n = 7 if lid >= 60 else 6
            for i in range(layers_n):
                w = 248 - i * 16
                bh = 48 if i < layers_n - 1 else 62
                y = 547 - 24 - i * 49 - (7 if i == layers_n - 1 else 0)
                if i == layers_n - 1:
                    verts = poly_triangle(max(86, w), bh, "up")
                elif i % 2 == 0:
                    verts = poly_trapezoid(w - 22, w, bh)
                else:
                    verts = poly_octagon(w, bh)
                otype = "frozen_shell" if (has_ice and i == layers_n - 2) else ("multi_layer" if i % 2 == 0 else "jelly")
                base["objects"].append(make_obj(f"asp_{i}", 210, y, w, bh, otype, "polygon", verts, color_idx=i + lid))
        elif variant == 2:
            # Triple Pedestal Celebration Cake
            base["staticWalls"] += [
                {"x": 86, "y": 532, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 210, "y": 554, "w": 46, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 334, "y": 532, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            ]
            for ti, (cx, py, n) in enumerate([(86, 524, 4), (210, 545, 6), (334, 524, 4)]):
                for i in range(n):
                    w = (128 if ti == 1 else 84) - i * 8
                    y = py - 22 - i * 45
                    verts = poly_triangle(w, 44, "up") if i == n - 1 else (poly_hexagon(w, 44) if i % 2 == 0 else poly_octagon(w, 44))
                    base["objects"].append(make_obj(f"ast_{ti}_{i}", cx, y, w, 44, "multi_layer" if i % 2 == 0 else "jelly", "polygon", verts, color_idx=i + ti + lid))
        else:
            # Off-center Leaning Giant Polygon Stack (mirrored on odd/even)
            base["staticWalls"].append({"x": 168, "y": 556, "w": 48, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            for i in range(7):
                w = 224 - i * 14
                y = 547 - 22 - i * 45
                verts = poly_pentagon(w, 44) if i == 6 else (poly_trapezoid(w - 18, w, 44) if i % 2 == 0 else poly_hexagon(w, 44))
                base["objects"].append(make_obj(f"asl_{i}", 168 + i * 5, y, w, 44, "multi_layer" if i % 2 == 0 else "jelly", "polygon", verts, color_idx=i + lid))
            if lid % 2 == 1:
                mirror_level(base)
        return base

    # --- 2. AVALANCHE (6 distinct silhouettes: Seesaw / 3-Domino Stair / Split Ridge / Pyramid / Cantilever Cliff / Mixed Fortress) ---
    if arch == "avalanche":
        base["staticWalls"] = [
            {"x": 28, "y": 626, "w": 84, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 392, "y": 626, "w": 84, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]
        if has_seesaw:
            base["seesaws"].append({"id": "ss1", "x": 210, "y": 510, "w": 264, "h": 14, "angleDeg": 0, "friction": 0.04})
            def tf(r_i, c_i):
                if has_ice and r_i == 0: return "frozen_shell"
                if has_hard and r_i == 3: return "hard_shell"
                return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
            base["objects"] += make_poly_grid("ssl", 2, 4, 134, 502, 46, 40, gap=1.0, start_color=lid, friction=0.28, type_fn=tf, shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else shB)
            base["objects"] += make_poly_grid("ssr", 2, 4, 286, 502, 46, 40, gap=1.0, start_color=lid + 2, friction=0.28, type_fn=tf, shape_fn=lambda r_i, c_i: shB if r_i % 2 == 0 else shA)
            return base

        if any(k in txt for k in ("三连", "四座", "多米诺")):
            for ti, (cx, py, rh) in enumerate([(94, 542, 4), (210, 514, 5), (326, 486, 5)]):
                base["staticWalls"].append({"x": cx, "y": py, "w": 36, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
                base["objects"].append(make_obj(f"db_{ti}", cx, py - 24, 94, 34, "multi_layer", "polygon", poly_trapezoid(82, 94, 34), color_idx=ti + lid, friction=0.30))
                base["objects"] += make_poly_grid(f"dom_{ti}", 2, rh - 1, cx, py - 42, 44, 38, gap=1.0, start_color=ti + lid, friction=0.26, shape_fn=lambda r_i, c_i, top=rh - 2: "tri" if r_i == top else shA)
            if lid % 2 == 0:
                mirror_level(base)
            return base

        if "分流" in txt:
            base["staticWalls"] += [
                {"x": 182, "y": 566, "w": 76, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "ramp"},
                {"x": 238, "y": 566, "w": 76, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "ramp"},
                {"x": 210, "y": 510, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            ]
            base["objects"].append(make_obj("sp_base", 210, 482, 222, 40, "multi_layer", "polygon", poly_trapezoid(200, 222, 40), color_idx=3, friction=0.30))
            base["objects"] += make_poly_grid("spg", 4, 4, 210, 461, 50, 40, gap=1.0, start_color=lid, friction=0.26, shape_fn=lambda r_i, c_i: shA if (r_i + c_i) % 2 == 0 else shB)
            return base

        if "金字塔" in txt or "悬挑" in txt:
            # Asymmetric Cantilever or Grand Polygon Pyramid
            if "悬挑" in txt:
                base["staticWalls"].append({"x": 148, "y": 532, "w": 60, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
                base["objects"].append(make_obj("cant_b", 210, 502, 246, 40, "multi_layer", "polygon", poly_trapezoid(226, 246, 40), color_idx=lid, friction=0.32))
                base["objects"] += make_poly_grid("cl", 2, 3, 142, 481, 52, 42, gap=1.0, start_color=lid, friction=0.28,
                    type_fn=lambda r_i, c_i: "frozen_shell" if (has_ice and r_i == 0) else "sliceable",
                    shape_fn=lambda r_i, c_i: shA)
                base["objects"] += make_poly_grid("cr", 2, 4, 268, 481, 52, 42, gap=1.0, start_color=lid + 2, friction=0.26,
                    type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i == 3) else "jelly",
                    shape_fn=lambda r_i, c_i: shB)
                if has_windmill:
                    base["windmills"].append({"id": "wm_c", "x": 220, "y": 600, "bladeLength": 112, "bladeWidth": 12, "angularSpeed": 1.65, "initialAngleDeg": 15})
                if lid % 2 == 1:
                    mirror_level(base)
                return base
            else:
                base["staticWalls"].append({"x": 210, "y": 544, "w": 64, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
                base["objects"].append(make_obj("pyr_b", 210, 514, 232, 42, "multi_layer", "polygon", poly_trapezoid(212, 232, 42), color_idx=lid, friction=0.32))
                for r_i, cols_n in enumerate([5, 4, 3, 2, 1]):
                    by = 492 - r_i * 41
                    base["objects"] += make_poly_grid(
                        f"pyr_{r_i}", cols_n, 1, 210, by, 44, 40, gap=1.0, start_color=r_i + lid, friction=0.28,
                        type_fn=lambda _r, c_i, ri=r_i: "hard_shell" if (has_hard and ri >= 2 and c_i == 0) else "sliceable",
                        shape_fn=lambda _r, _c, ri=r_i: "tri" if ri == 4 else (shA if ri % 2 == 0 else shB),
                    )
                return base

        # Material-Rich Polygon Fortress Avalanche (alternating shifted pedestal left/right/center!)
        cx = 186 if lid % 3 == 1 else (234 if lid % 3 == 2 else 210)
        base["staticWalls"].append({"x": cx, "y": 544, "w": 62, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
        base["objects"].append(make_obj("av_b", cx, 514, 224, 42, "multi_layer", "polygon", poly_trapezoid(204, 224, 42), color_idx=lid, friction=0.32))
        if has_windmill:
            base["windmills"].append({"id": "wm_av", "x": cx, "y": 606, "bladeLength": 116, "bladeWidth": 12, "angularSpeed": 1.6, "initialAngleDeg": 15})
        def av_type(r_i, c_i):
            if "全材质" in txt: return ["sliceable", "jelly", "frozen_shell", "hard_shell"][(r_i + c_i) % 4]
            if has_hard and r_i >= 3: return "hard_shell"
            if has_ice and r_i in (1, 3): return "frozen_shell"
            return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
        base["objects"] += make_poly_grid("av", 4, 5, cx, 492, 50, 40, gap=1.0, start_color=lid, friction=0.28, type_fn=av_type, shape_fn=lambda r_i, c_i: "tri" if r_i == 4 else (shA if r_i % 2 == 0 else shB))
        return base

    # --- 3. ACTIVE SQUEEZE (5 distinct layouts: Center Bidirectional / Bumper Single / Asymmetric Single Cliff / Staggered Dual / Steel Maze) ---
    if arch == "active_squeeze":
        trig = "after_second_cut" if has_delayed else "on_start"
        if has_center_hyd:
            base["staticWalls"] = [
                {"x": 28, "y": 290, "w": 16, "h": 460, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 392, "y": 290, "w": 16, "h": 460, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 58, "y": 585, "w": 124, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 362, "y": 585, "w": 124, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ]
            base["pegs"] = [
                {"x": 62, "y": 482, "r": 10}, {"x": 164, "y": 482, "r": 10},
                {"x": 256, "y": 482, "r": 10}, {"x": 358, "y": 482, "r": 10},
            ]
            base["squeezeWalls"] = [
                {"side": "right", "x": 198, "y": 310, "w": 18, "h": 270, "angleDeg": 0, "targetX": 158, "speed": 0.42, "maxPressure": 18, "trigger": trig, "centerMounted": True},
                {"side": "left", "x": 222, "y": 310, "w": 18, "h": 270, "angleDeg": 0, "targetX": 262, "speed": 0.42, "maxPressure": 18, "trigger": trig, "centerMounted": True},
            ]
            if has_steel:
                base["steelPlates"] = [
                    {"x": 114, "y": 220, "w": 78, "h": 14, "angleDeg": 0},
                    {"x": 306, "y": 220, "w": 78, "h": 14, "angleDeg": 0},
                ]
            base["objects"].append(make_obj("ckL", 113, 450, 136, 42, "multi_layer", "polygon", poly_trapezoid(120, 136, 42), color_idx=3, friction=0.34))
            base["objects"].append(make_obj("ckR", 307, 450, 136, 42, "multi_layer", "polygon", poly_trapezoid(120, 136, 42), color_idx=1, friction=0.34))
            tf = lambda r_i, c_i: "frozen_shell" if (has_ice and r_i == 1) else "jelly"
            base["objects"] += make_poly_grid("cl", 2, 4, 113, 428, 56, 44, gap=1.0, start_color=lid, friction=0.24, type_fn=tf, shape_fn=lambda r_i, c_i: shA)
            base["objects"] += make_poly_grid("cr", 2, 4, 307, 428, 56, 44, gap=1.0, start_color=lid + 2, friction=0.24, type_fn=tf, shape_fn=lambda r_i, c_i: shB)
            return base

        if has_bumper or "单侧" in txt or lid % 3 == 1:
            # Asymmetric Single-Side Mega-Piston against Right Bumper/Wall (alternates Left/Right!)
            base["staticWalls"] = [
                {"x": 348, "y": 295, "w": 20, "h": 340, "angleDeg": 4, "friction": 0.02, "restitution": 0.9 if has_bumper else 0.05, "role": "bumper" if has_bumper else "hopper_wall"},
                {"x": 62, "y": 570, "w": 150, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 358, "y": 570, "w": 150, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ]
            base["squeezeWalls"] = [
                {"side": "left", "x": 76, "y": 305, "w": 26, "h": 300, "angleDeg": -4, "targetX": 172, "speed": 0.52, "maxPressure": 18, "trigger": trig}
            ]
            base["pegs"] = [{"x": 144, "y": 476, "r": 11}, {"x": 302, "y": 476, "r": 11}]
            base["objects"].append(make_obj("ks_s", 224, 442, 198, 44, "multi_layer", "polygon", poly_trapezoid(182, 198, 44), color_idx=lid, friction=0.34))
            base["objects"] += make_poly_grid("sqs", 3, 5 if diff == "bonus" else 4, 224, 419, 58, 44, gap=1.0, start_color=lid, friction=0.25,
                type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i == 2 and c_i == 1) else ("frozen_shell" if (has_ice and r_i == 1) else "jelly"),
                shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else shB)
            if has_steel:
                base["steelPlates"] = [{"x": 224, "y": 260, "w": 96, "h": 14, "angleDeg": -16}]
            if has_windmill:
                base["windmills"].append({"id": "wm_s", "x": 210, "y": 568, "bladeLength": 110, "bladeWidth": 12, "angularSpeed": 1.8, "initialAngleDeg": 0})
            if lid % 2 == 0:
                mirror_level(base)
            return base

        # Dual Hydraulic Squeeze (Staggered or Steel Maze) with Polygon Blocks
        base["staticWalls"] = [
            {"x": 58, "y": 570, "w": 150, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
            {"x": 362, "y": 570, "w": 150, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
        ]
        stagger = 28 if ("错位" in txt or lid in (22, 69)) else 0
        spd = 0.6 if diff == "bonus" else 0.48
        base["squeezeWalls"] = [
            {"side": "left", "x": 64, "y": 305 - stagger, "w": 24, "h": 290, "angleDeg": -5, "targetX": 148, "speed": spd, "maxPressure": 18, "trigger": trig},
            {"side": "right", "x": 356, "y": 305 + stagger, "w": 24, "h": 290, "angleDeg": 5, "targetX": 272, "speed": spd, "maxPressure": 18, "trigger": trig},
        ]
        base["pegs"] = [{"x": 115, "y": 472, "r": 11}, {"x": 305, "y": 472, "r": 11}]
        if has_windmill:
            base["windmills"].append({"id": "wm_sq", "x": 210, "y": 568, "bladeLength": 110, "bladeWidth": 12, "angularSpeed": 1.8, "initialAngleDeg": 0})
        if has_steel:
            if "铁板阵" in txt or lid == 74:
                base["steelPlates"] = [
                    {"x": 154, "y": 245, "w": 92, "h": 14, "angleDeg": -10},
                    {"x": 266, "y": 335, "w": 92, "h": 14, "angleDeg": 10},
                    {"x": 154, "y": 405, "w": 84, "h": 14, "angleDeg": -10},
                ]
            else:
                base["steelPlates"] = [
                    {"x": 145, "y": 282, "w": 86, "h": 14, "angleDeg": -12},
                    {"x": 275, "y": 362, "w": 86, "h": 14, "angleDeg": 12},
                ]
        base["objects"].append(make_obj("ks1", 210, 437, 232, 46, "multi_layer", "polygon", poly_trapezoid(212, 232, 46), color_idx=3, friction=0.36))
        rows_n = 6 if diff == "bonus" else 4
        base["objects"] += make_poly_grid("sq", 4, rows_n, 210, 413, 52, 42, gap=1.0, start_color=lid, friction=0.25,
            type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i == 2 and c_i in (1, 2)) else ("frozen_shell" if (has_ice and r_i == 1 and c_i in (1, 2)) else "jelly"),
            shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else shB)
        return base

    # --- 4. HOPPER OVERFLOW (4 distinct silhouettes: Staggered Twin Chute / Off-Center Chute / Stepped Narrow Throat / Wide V-Polygon Dam) ---
    if arch == "hopper_overflow":
        is_25 = ("2.5屏" in txt or diff in ("hard", "super_hard") or lid >= 60)
        is_3 = (lid == 100 or "3屏" in txt)
        base["hopperHeight"] = 1480 if is_3 else (1060 if is_25 else 700)

        if has_dual and not is_3:
            # Staggered High-Low Dual Hopper
            offL = 396 if lid % 2 == 0 else 458
            offR = 458 if lid % 2 == 0 else 396
            base["staticWalls"] = [
                {"x": 34, "y": -200, "w": 16, "h": 1340, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 210, "y": -200, "w": 16, "h": 1240, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 386, "y": -200, "w": 16, "h": 1340, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 62, "y": 546, "w": 130, "h": 14, "angleDeg": 29, "friction": 0.02, "role": "funnel"},
                {"x": 358, "y": 546, "w": 130, "h": 14, "angleDeg": -29, "friction": 0.02, "role": "funnel"},
            ]
            base["pegs"] = [
                {"x": 66, "y": offL + 33, "r": 10}, {"x": 174, "y": offL + 33, "r": 10},
                {"x": 246, "y": offR + 33, "r": 10}, {"x": 354, "y": offR + 33, "r": 10},
            ]
            if has_center_hyd or has_delayed:
                base["squeezeWalls"] = [
                    {"side": "right", "x": 196, "y": 240, "w": 16, "h": 240, "angleDeg": 0, "targetX": 168, "speed": 0.4, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
                    {"side": "left", "x": 224, "y": 240, "w": 16, "h": 240, "angleDeg": 0, "targetX": 252, "speed": 0.4, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
                ]
            base["objects"].append(make_obj("dpL", 120, offL, 132, 42, "multi_layer", "polygon", poly_trapezoid(118, 132, 42), color_idx=3, friction=0.28))
            base["objects"].append(make_obj("dpR", 300, offR, 132, 42, "multi_layer", "polygon", poly_trapezoid(118, 132, 42), color_idx=1, friction=0.28))
            rows_n = 11 if is_25 else 8
            def hp_t(r_i, c_i):
                if has_hard and r_i in (2, 5) and c_i == 0: return "hard_shell"
                if has_ice and r_i in (1, 4): return "frozen_shell"
                return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
            base["objects"] += make_poly_grid("dhl", 2, rows_n, 120, offL - 22, 54, 66, gap=1.0, start_color=lid, friction=0.22, type_fn=hp_t, shape_fn=lambda r_i, c_i: shA)
            base["objects"] += make_poly_grid("dhr", 2, rows_n, 300, offR - 22, 54, 66, gap=1.0, start_color=lid + 2, friction=0.22, type_fn=hp_t, shape_fn=lambda r_i, c_i: shB)
            return base

        is_narrow = (diff in ("hard", "super_hard") or "卡喉" in txt or "窄喉" in txt)
        wall_h = 2000 if is_3 else (1560 if is_25 else 1340)
        wall_cy = -520 if is_3 else (-360 if is_25 else -185)

        if is_narrow:
            base["staticWalls"] = [
                {"x": 34, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 386, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 92, "y": 456, "w": 134, "h": 16, "angleDeg": 29, "friction": 0.02, "role": "funnel"},
                {"x": 328, "y": 456, "w": 134, "h": 16, "angleDeg": -29, "friction": 0.02, "role": "funnel"},
            ]
            base["pegs"] = [{"x": 114, "y": 429, "r": 10}, {"x": 306, "y": 429, "r": 10}]
            base["objects"].append(make_obj("hplug", 210, 398, 220, 38, "multi_layer", "polygon", poly_trapezoid(202, 220, 38), color_idx=1, friction=0.30))
            cur_y = 378
            for wave in range(3):
                base["objects"] += make_poly_grid(
                    f"hw{wave}", 3, 4, 210, cur_y, 56, 66, gap=1.0, start_color=lid + wave, friction=0.22,
                    type_fn=lambda r_i, c_i, wv=wave: "frozen_shell" if (has_ice and r_i == 2 and c_i == 1) else ("hard_shell" if (has_hard and r_i == 1 and c_i == 0) else "jelly"),
                    shape_fn=lambda r_i, c_i: shA if (r_i + c_i) % 2 == 0 else shB,
                )
                cur_y -= 4 * 67
                jam_w = 192 - wave * 6
                base["objects"].append(make_obj(f"jam_{wave}", 210, cur_y - 36, jam_w, 72, "frozen_shell" if (has_ice and wave == 1) else "multi_layer", "polygon", poly_octagon(jam_w, 72), color_idx=wave + 2, friction=0.32))
                cur_y -= 73
            if has_delayed:
                base["squeezeWalls"] = [
                    {"side": "right", "x": 366, "y": 210, "w": 18, "h": 240, "angleDeg": 0, "targetX": 324, "speed": 0.4, "maxPressure": 18, "trigger": "after_second_cut"}
                ]
            return base

        # Off-center Right/Left Chute Hopper for Normal levels; Giant Wide Floodgate for Bonus / Lv.100!
        if diff == "normal" and (lid % 2 == 1 or lid == 32):
            base["staticWalls"] = [
                {"x": 144, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 388, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 348, "y": 540, "w": 124, "h": 16, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
                {"x": 64, "y": 585, "w": 140, "h": 16, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
            ]
            base["pegs"] = [{"x": 182, "y": 445, "r": 10}, {"x": 354, "y": 445, "r": 10}]
            base["objects"].append(make_obj("plug_oc", 268, 412, 206, 42, "multi_layer", "polygon", poly_trapezoid(190, 206, 42), color_idx=lid, friction=0.28))
            base["objects"] += make_poly_grid("woc", 3, 10, 268, 390, 58, 64, gap=1.0, start_color=lid, friction=0.20,
                type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i in (2, 5) and c_i == 1) else ("frozen_shell" if (has_ice and r_i in (1, 4) and c_i == 1) else "jelly"),
                shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else shB)
            if lid % 4 == 3 or lid == 32:
                mirror_level(base)
            return base

        # Wide Floodgate Dam (Bonus Lv.60, Lv.100 3-screen 61-block Centennial Bonus, etc.)
        base["staticWalls"] = [
            {"x": 44, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 376, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 72, "y": 512, "w": 102, "h": 16, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 348, "y": 512, "w": 102, "h": 16, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]
        base["pegs"] = [{"x": 104, "y": 452, "r": 10}, {"x": 316, "y": 452, "r": 10}]
        base["objects"].append(make_obj("plug1", 210, 417, 236, 46, "multi_layer", "rect", color_idx=3, friction=0.30))
        rows_n = 20 if is_3 else (15 if diff == "bonus" else 11)
        base["objects"] += make_poly_grid(
            "wf", 3, rows_n, 210, 393, 72, 70, gap=1.0, start_color=lid, friction=0.22,
            type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i in (2, 6) and c_i == 1) else ("frozen_shell" if (has_ice and r_i in (1, 5) and c_i == 1) else ("jelly" if (r_i + c_i) % 2 == 0 else "sliceable")),
            shape_fn=lambda r_i, c_i: shA if (r_i + c_i) % 2 == 0 else ("rect" if is_3 and r_i % 3 == 0 else shB),
        )
        if has_delayed:
            base["squeezeWalls"] = [
                {"side": "left", "x": 62, "y": 230, "w": 18, "h": 240, "angleDeg": 0, "targetX": 106, "speed": 0.42, "maxPressure": 18, "trigger": "after_second_cut"}
            ]
        return base

    # --- 5. CONTRAPTION HYBRID (Alternates Left->Right vs Right->Left Mirror + Symmetrical Dual-Ball!) ---
    if has_dual and not has_windmill and not has_steel and lid == 62:
        base["staticWalls"] = [
            {"x": 60, "y": 310, "w": 88, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "ramp"},
            {"x": 360, "y": 310, "w": 88, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "ramp"},
            {"x": 152, "y": 486, "w": 116, "h": 14, "angleDeg": 28, "friction": 0.02, "role": "ramp"},
            {"x": 268, "y": 486, "w": 116, "h": 14, "angleDeg": -28, "friction": 0.02, "role": "ramp"},
        ]
        base["glassWalls"] = [
            {"id": "gL", "x": 168, "y": 398, "w": 12, "h": 120, "angleDeg": 0, "breakSpeed": 2.2},
            {"id": "gR", "x": 252, "y": 398, "w": 12, "h": 120, "angleDeg": 0, "breakSpeed": 2.2},
        ]
        base["pegs"] = [
            {"x": 38, "y": 195, "r": 10}, {"x": 114, "y": 195, "r": 10},
            {"x": 306, "y": 195, "r": 10}, {"x": 382, "y": 195, "r": 10},
        ]
        base["objects"] = [
            make_obj("irL", 76, 122, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.02),
            make_obj("irR", 344, 122, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.02),
            make_obj("hlL", 76, 162, 102, 42, "multi_layer", "rect", color_idx=3, friction=0.34),
            make_obj("hlR", 344, 162, 102, 42, "multi_layer", "rect", color_idx=1, friction=0.34),
        ]
        base["objects"] += make_poly_grid("mid", 1, 5, 210, 452, 62, 48, gap=1.0, start_color=lid, friction=0.18, shape_fn=lambda r_i, c_i: shA)
        return base

    # Full Iron-Ball Contraption / Chapter Boss (verified >= 2.2x diameter launch clearance + alternating Left<->Right mirror!)
    has_overflow = (diff == "super_hard" or "溢出" in txt or "料仓" in txt)
    base["hopperHeight"] = 740 if has_overflow else 0
    wall_h = 1060 if has_overflow else 460
    wall_cy = -198 if has_overflow else 102
    rwall_h = 1210 if has_overflow else 560
    rwall_cy = -165 if has_overflow else 190

    base["staticWalls"] = [
        {"x": 88, "y": 324, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.02, "restitution": 0.85 if has_bumper else 0.04, "role": "bumper" if has_bumper else "ramp"},
        {"x": 220, "y": wall_cy, "w": 14, "h": wall_h, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
        {"x": 402, "y": rwall_cy, "w": 14, "h": rwall_h, "angleDeg": 0, "friction": 0.03, "role": "hopper_wall"},
        {"x": 328, "y": 472, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.03, "role": "ramp"},
        {"x": 32, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
    ]
    base["glassWalls"] = [{"id": f"g_{lid}", "x": 248, "y": 424, "w": 14, "h": 166, "angleDeg": -12, "breakSpeed": 2.4}]
    base["pegs"] = [{"x": 34, "y": 195, "r": 11}, {"x": 118, "y": 195, "r": 11}]
    if has_steel or diff == "super_hard":
        base["steelPlates"].append({"x": 196, "y": 160, "w": 12, "h": 104, "angleDeg": 0})
        if diff == "super_hard" or "双铁板" in txt:
            base["steelPlates"].append({"x": 314, "y": 248, "w": 92, "h": 12, "angleDeg": 0})
    if has_windmill:
        base["windmills"].append({"id": f"wm_{lid}", "x": 142, "y": 548, "bladeLength": 104, "bladeWidth": 12, "angularSpeed": 1.75, "initialAngleDeg": 20})
    if has_seesaw:
        base["seesaws"].append({"id": f"ss_{lid}", "x": 124, "y": 524, "w": 140, "h": 12, "angleDeg": 12, "friction": 0.03})
    if diff == "super_hard" or "液压" in txt:
        trig = "after_second_cut" if has_delayed else "after_first_cut"
        base["squeezeWalls"].append({"side": "right", "x": 382, "y": 170, "w": 20, "h": 280, "angleDeg": 0, "targetX": 330, "speed": 0.42, "maxPressure": 18, "trigger": trig})

    base["objects"] = [
        make_obj("iron1", 76, 119, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
        make_obj("melon_hold", 76, 161, 112, 44, "multi_layer", "rect", color_idx=3, friction=0.34, theme="watermelon"),
        make_obj("c_base", 321.8, 445.8, 96, 36, "multi_layer", "rect", angle_deg=-28, color_idx=1, friction=0.06, theme="cake"),
    ]
    rows_n = 14 if has_overflow else 6
    base["objects"] += make_poly_grid(
        "ch", 2, rows_n, 314, 405, 50, 52, gap=1.0, start_color=lid, friction=0.20,
        type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i in (2, 6) and c_i == 0) else ("frozen_shell" if (has_ice and r_i in (1, 5) and c_i == 1) else ("jelly" if (r_i + c_i) % 2 == 0 else "sliceable")),
        shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else shB,
    )
    # Mirror half of all Chapter 2-5 contraptions so Left->Right & Right->Left alternate cleanly!
    if lid % 2 == 0 and lid != 99:
        mirror_level(base)
    return base


ROUND_FRUITS = ["watermelon", "orange", "kiwi", "dragonfruit", "lemon"]
FRUIT_BASE_COLORS = {
    "watermelon": ["#1FA84F", "#FF385C"],
    "orange": ["#FF6B1A", "#FFA11C"],
    "lemon": ["#F2BE00", "#FFE84D"],
    "kiwi": ["#8CE619", "#E8FAB9"],
    "dragonfruit": ["#FF1E8E", "#FFF9FC"],
    "berry": ["#9B51FF", "#C89BFF"],
    "jelly": ["#00D4FF", "#A7F3FF"],
    "cake": ["#FF7A45", "#FF4D8D"],
    "squishy": ["#FF5E8A", "#FFC2D4"],
}

# Vivid Voodoo Scheme 4 chapter-distinct gummy/cake/squishy palettes (Ch.1 -> Ch.5)
CHAPTER_GUMMY_PALETTES = {
    1: [
        ["#FF6B2B", "#FFE047"],
        ["#FF1E8E", "#FFB8DC"],
        ["#00D4FF", "#B8F4FF"],
        ["#8CE619", "#E2FF9E"],
        ["#9B51FF", "#DAC2FF"],
        ["#FFB800", "#FFF0A6"],
    ],
    2: [
        ["#FF5E57", "#FFD08A"],
        ["#00D2D3", "#B4FFFF"],
        ["#FF9F1A", "#FFF1A8"],
        ["#A3CB38", "#E6FF99"],
        ["#F368E0", "#FFD6FA"],
        ["#1DD1A1", "#B8FFE9"],
    ],
    3: [
        ["#00D4FF", "#D4FAFF"],
        ["#9B51FF", "#E0CCFF"],
        ["#00F5A0", "#C4FFE9"],
        ["#FF1E8E", "#FFB8DC"],
        ["#38BDF8", "#BAE6FD"],
        ["#A855F7", "#E9D5FF"],
    ],
    4: [
        ["#FF6B2B", "#FFD0A8"],
        ["#FF2E63", "#FFB3C6"],
        ["#08D9D6", "#B8FFFD"],
        ["#F9CA24", "#FFF5B8"],
        ["#6C5CE7", "#D0CAFF"],
        ["#2ED573", "#C2FFDA"],
    ],
    5: [
        ["#FF1E8E", "#FFE047"],
        ["#00D4FF", "#8CE619"],
        ["#FF6B2B", "#FFF0A6"],
        ["#9B51FF", "#FF85C0"],
        ["#8CE619", "#00F5A0"],
        ["#FFD000", "#FF6B2B"],
    ],
}

# Designated emotional release beats across all 100 levels (~1 every 4-5 levels)
EXTRA_JUICY_AVALANCHE_IDS = {25, 75}


def upgrade_all_levels_to_fruits_and_jellies(lv: dict) -> dict:
    """
    Full 100-Level Reality-Consistent Visual & Rolling-Physics Upgrade:
    1. STRICT REALISM: ONLY smooth 12-vertex round objects (aspect 0.72..1.45) become real fruits
       (watermelon, orange, kiwi, dragonfruit, lemon). NEVER rectangular/triangular watermelons!
    2. All near-circular / boxy filler blocks (rect & oct with aspect 0.72..1.45) convert to smooth
       12-vertex rolling round fruits with low rolling friction so hoppers pour like liquid marbles.
    3. All non-round exotic polygons (triangle, trapezoid, pentagon, hexagon, diamond) become
       expressive kawaii meme-face gummies ('squishy') or translucent 'jelly' (rendered with soft
       rounded gummy corners when intact!).
    4. All wide slabs/plugs/beams (aspect >= 1.55) get 45° chamfered non-snagging corners and
       render as layered patisserie 'cake' or glossy 'jelly' slabs (never fruit rinds!).
    5. Designated 'juicyRelease' beats (all bonus + asmr_carve + Lv.25/75 = 23 levels) unlock
       sweeping sequential cuts, background wall juice splats, and 0.42x micro slow-mo!
    """
    import copy
    lv = copy.deepcopy(lv)
    lid = lv["id"]
    ch = lv.get("chapter") or ((lid - 1) // 20 + 1)
    arch = lv.get("archetype", "avalanche")
    diff = lv.get("difficulty", "normal")

    is_juicy = (diff == "bonus") or (arch == "asmr_carve") or (lid in EXTRA_JUICY_AVALANCHE_IDS)
    if is_juicy:
        lv["juicyRelease"] = True
    else:
        lv.pop("juicyRelease", None)

    is_chute_or_hopper = (
        lv.get("hopperHeight", 0) > 0
        or arch in ("hopper_overflow", "active_squeeze", "contraption_hybrid")
    )
    ch_palette = CHAPTER_GUMMY_PALETTES.get(ch, CHAPTER_GUMMY_PALETTES[1])

    # Chapter-weighted fruit rotation so each chapter has its own fresh orchard flavor
    ch_fruit_offset = (ch - 1) * 2

    for idx, o in enumerate(lv["objects"]):
        otype = o.get("type", "sliceable")
        if otype in ("iron_core", "hard_shell", "frozen_shell"):
            o.pop("fruitKind", None)
            continue

        oid = o.get("id", "")
        w = float(o["w"])
        h = float(o["h"])
        aspect = w / max(1.0, h)
        verts = o.get("vertices")
        vc = len(verts) if verts else 0

        is_slab = (
            aspect >= 1.55
            or oid in ("b1", "k1")
            or oid.startswith(("plug", "cant_beam", "arch", "melon_hold", "c_base", "base", "db_", "v12_0", "wm_"))
            or (lid == 4 and oid.startswith("l"))
            or (lid == 20 and oid in ("pc_0", "pc_1", "pc_2"))
        )

        # Near-circular / boxy filler blocks become smooth 12-vertex rolling round fruits!
        # Keep distinct silhouette polygons (tri=3, trap/diamond=4, pent=5, hex=6) as rounded meme-jellies!
        can_be_round = (
            (not is_slab)
            and (0.72 <= aspect <= 1.45)
            and (o["shape"] == "rect" or vc in (8, 12, 14))
        )

        if can_be_round:
            o["shape"] = "polygon"
            o["vertices"] = poly_round(w, h, sides=12)
            if is_chute_or_hopper:
                o["friction"] = min(float(o.get("friction", 0.2)), 0.16)

            # Mix ~78% authentic round fruits + ~22% glossy berry/jelly spheres for crisp color contrast
            slot = (lid * 3 + idx + ch_fruit_offset) % 7
            if slot < 5:
                fkind = ROUND_FRUITS[slot]
                o["layers"] = FRUIT_BASE_COLORS[fkind]
            elif slot == 5:
                fkind = "berry"
                o["layers"] = ch_palette[(lid + idx) % len(ch_palette)]
            else:
                fkind = "jelly"
                o["layers"] = ch_palette[(lid + idx + 2) % len(ch_palette)]
            o["fruitKind"] = fkind
        elif is_slab:
            # Physically chamfer any plain rect slab so ZERO sharp 90° snagging corners remain!
            if o["shape"] == "rect":
                o["shape"] = "polygon"
                o["vertices"] = poly_chamfer_rect(w, h, cut=min(9.0, h * 0.25))

            # Wide flat slabs are ALWAYS realistic layered cakes or glossy jellies — NEVER flat watermelons!
            pal_pair = ch_palette[(lid + idx) % len(ch_palette)]
            if lid == 4:
                # Lv.4 Rainbow 6-Layer Mille-Crepe & Jelly Stack!
                fkind = "cake" if idx % 2 == 0 else "jelly"
                o["layers"] = ch_palette[idx % len(ch_palette)]
            elif arch == "asmr_carve" and idx % 2 == 1:
                fkind = "jelly"
                o["layers"] = pal_pair
            else:
                fkind = "cake"
                o["layers"] = pal_pair
            o["fruitKind"] = fkind
        else:
            # Exotic non-round polygons (triangle, trapezoid, pentagon, hexagon, diamond, tall pillar):
            # Physically chamfer if rect, visually rendered with soft 7.5px rounded gummy corners!
            if o["shape"] == "rect":
                o["shape"] = "polygon"
                o["vertices"] = poly_chamfer_rect(w, h, cut=min(7.0, min(w, h) * 0.22))

            pal_pair = ch_palette[(lid + idx) % len(ch_palette)]
            # Non-round shapes become expressive meme-face gummies ('squishy') or glossy 'jelly'!
            fkind = "squishy" if (idx + lid) % 3 != 0 else "jelly"
            o["fruitKind"] = fkind
            o["layers"] = pal_pair

        # Keep ASMR audio material theme aligned cleanly with visual material
        fk = o["fruitKind"]
        if fk in ("watermelon", "orange", "lemon", "kiwi", "dragonfruit"):
            o["theme"] = "watermelon" if fk == "watermelon" else "macaron"
        elif fk == "cake":
            o["theme"] = "cake"
        else:
            o["theme"] = "jelly"

    return lv


all_levels = []
for lid in range(1, 101):
    raw_lv = build_ch1_unique(lid) if lid <= 20 else build_ch2_to_5(rows[lid])
    all_levels.append(upgrade_all_levels_to_fruits_and_jellies(raw_lv))

print("Difficulty:", dict(Counter(l["difficulty"] for l in all_levels)))
print("Archetype:", dict(Counter(l["archetype"] for l in all_levels)))
poly_levels = sum(1 for l in all_levels if any(o["shape"] == "polygon" for o in l["objects"]))
plain_rects = sum(
    1
    for l in all_levels
    for o in l["objects"]
    if o["shape"] == "rect" and o["type"] not in ("iron_core", "hard_shell", "frozen_shell")
)
non_round_fruits = sum(
    1
    for l in all_levels
    for o in l["objects"]
    if o.get("fruitKind") in ROUND_FRUITS and len(o.get("vertices") or []) < 12
)
juicy_ids = [l["id"] for l in all_levels if l.get("juicyRelease")]
print(f"Levels featuring non-rectangular convex polygons: {poly_levels}/100")
print(f"Remaining sharp plain sliceable rects: {plain_rects} (target 0)")
print(f"Unrealistic non-round fruits: {non_round_fruits} (target 0)")
print(f"Designated Juicy Release levels ({len(juicy_ids)}): {juicy_ids}")

with open("src/levels/levels.json", "w", encoding="utf-8") as f:
    json.dump(all_levels, f, ensure_ascii=False, indent=2)
print("Saved reality-consistent 100-level campaign to src/levels/levels.json!")
