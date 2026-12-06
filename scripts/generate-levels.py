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
    is_golden_core=False,
    blast_radius=None,
    detonate_speed=None,
):
    c = PAL[color_idx % len(PAL)]
    if theme is None:
        theme = otype if otype in ("hard_shell", "frozen_shell", "iron_core", "hazard", "tnt") else THEMES[color_idx % len(THEMES)]
    if otype == "multi_layer":
        layers = [c, "#FFFFFF"] if color_idx % 2 == 0 else ["#2ECC71", "#FF5E7E"]
    elif otype == "iron_core":
        layers = ["#576574", "#222F3E"]
    elif otype == "hazard":
        layers = ["#1E1B2E", "#FF2E54"]
    elif otype == "tnt":
        layers = ["#FF2E4C", "#FFE047"]
    else:
        layers = [c]
    if density is None:
        if otype == "iron_core":
            density = 0.022
        elif otype == "tnt":
            density = 0.014
        elif otype == "hazard":
            density = 0.010
        elif otype in ("hard_shell", "frozen_shell"):
            density = 0.0024
        else:
            density = 0.002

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
        "restitution": 0.015 if otype not in ("iron_core", "tnt") else 0.06,
        "isTarget": is_target,
        "theme": theme,
        "layers": layers,
    }
    if is_golden_core:
        obj["isGoldenCore"] = True
    if blast_radius is not None:
        obj["blastRadius"] = blast_radius
    if detonate_speed is not None:
        obj["detonateSpeed"] = detonate_speed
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

BENCHMARKS = {lid: existing[lid] for lid in (1, 4, 7, 10, 19)}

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

    # --- Lv.11 (HARD): 🪢 Rope Pendulum Wrecking Ball + Hydraulic Glass Vault ---
    if lid == 11:
        objs = [
            make_obj("iron11", 74, 318, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01),
        ]
        objs += make_poly_grid(
            "v11", 2, 7, 318, 452, 46, 46, gap=2.0, start_color=1, friction=0.10,
            shape_fn=lambda r_i, c_i: "oct",
        )
        return {
            "id": 11, "chapter": 1, "name": "绳索摆锤破玻璃", "nameEn": "Rope Pendulum Smash",
            "difficulty": "hard", "archetype": "active_squeeze", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "剪断左侧拉绳！重铁球借摆锤荡起高速砸碎玻璃，右侧液压全仓挤出！",
            "hintTextEn": "HARD! Snip the left tether rope so the iron pendulum smashes the glass vault!",
            "tutorialGuide": {
                "from": {"x": 40, "y": 272}, "to": {"x": 58, "y": 342},
                "calloutTextEn": "Snip the left rope — let the pendulum smash the glass!",
                "calloutTextZh": "划断左侧拉绳，摆锤铁球直接砸碎玻璃仓！",
                "calloutPos": {"x": 156, "y": 96},
            },
            "staticWalls": [
                {"x": 240, "y": 135, "w": 12, "h": 410, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 402, "y": 195, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 330, "y": 506, "w": 150, "h": 14, "angleDeg": -28, "friction": 0.01, "role": "ramp"},
                {"x": 36, "y": 620, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            ],
            "steelPlates": [],
            "glassWalls": [{"id": "g11", "x": 252, "y": 424, "w": 14, "h": 172, "angleDeg": -10, "breakSpeed": 1.5}],
            "pegs": [], "seesaws": [], "windmills": [],
            "squeezeWalls": [
                {"side": "right", "x": 384, "y": 240, "w": 18, "h": 240, "angleDeg": 0, "targetX": 334, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}
            ],
            "ropes": [
                {"id": "r11_tether", "anchorX": 22, "anchorY": 294, "targetId": "iron11", "color": "#FF9F1C"},
                {"id": "r11_swing", "anchorX": 198, "anchorY": 220, "targetId": "iron11", "color": "#F59E0B"},
            ],
            "buttons": [], "gates": [],
            "objects": objs,
        }

    # --- Lv.12: 👑 Golden Crown Watermelon Express (winRule: 'golden_core') ---
    if lid == 12:
        objs = [
            # Crowned Golden Core Watermelon perched at top-center!
            make_obj("gold12", 210, 228, 68, 68, "sliceable", "polygon", poly_round(68, 68, 12), color_idx=0, friction=0.10, is_golden_core=True),
            make_obj("gold_bridge12", 210, 280, 178, 34, "multi_layer", "polygon", poly_chamfer_rect(178, 34, 7), color_idx=1, friction=0.22),
            # Middle guard bridge + decoy fruits
            make_obj("mid_plug12", 210, 462, 178, 34, "multi_layer", "polygon", poly_chamfer_rect(178, 34, 7), color_idx=2, friction=0.22),
            make_obj("mid_fL", 168, 420, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=3, friction=0.14),
            make_obj("mid_fR", 252, 420, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=1, friction=0.14),
            # Scenic left & right flank towers (don't even need to clear these in Golden Core mode!)
            make_obj("fl12_l1", 58, 474, 52, 46, "jelly", "polygon", poly_hexagon(52, 46), color_idx=2, friction=0.24),
            make_obj("fl12_l2", 58, 426, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=0, friction=0.20),
            make_obj("fl12_l3", 58, 376, 46, 48, "jelly", "polygon", poly_triangle(46, 48, "up"), color_idx=3, friction=0.24),
            make_obj("fl12_r1", 362, 474, 52, 46, "jelly", "polygon", poly_hexagon(52, 46), color_idx=1, friction=0.24),
            make_obj("fl12_r2", 362, 426, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=2, friction=0.20),
            make_obj("fl12_r3", 362, 376, 46, 48, "jelly", "polygon", poly_triangle(46, 48, "up"), color_idx=0, friction=0.24),
        ]
        return {
            "id": 12, "chapter": 1, "name": "皇冠金果速降通道", "nameEn": "Golden Crown Express",
            "difficulty": "normal", "archetype": "avalanche", "maxCuts": 3, "winPercent": 100, "winRule": "golden_core", "hopperHeight": 0,
            "hintText": "皇冠速降模式！无需全清，只需劈开中路通道送戴皇冠的金果入机即刻通关！",
            "hintTextEn": "KING MODE! Ignore the flanks — drop the Crowned Golden Fruit for instant WIN!",
            "tutorialGuide": {
                "from": {"x": 208, "y": 254}, "to": {"x": 212, "y": 496},
                "calloutTextEn": "Deliver ONLY the Crowned Golden Fruit to WIN!",
                "calloutTextZh": "只需切落戴皇冠的金色大西瓜，立刻通关！",
                "calloutPos": {"x": 210, "y": 120},
            },
            "staticWalls": [
                {"x": 58, "y": 506, "w": 46, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 362, "y": 506, "w": 46, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 28, "y": 626, "w": 84, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 392, "y": 626, "w": 84, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [
                {"x": 144, "y": 309, "r": 10}, {"x": 276, "y": 309, "r": 10},
                {"x": 144, "y": 491, "r": 10}, {"x": 276, "y": 491, "r": 10},
            ],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "ropes": [], "buttons": [], "gates": [],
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

    # --- Lv.14 (HARD): 🧨 Honest Ramp-Roll Direct-Hit TNT Blasts Hard-Shell Stone Dam ---
    if lid == 14:
        objs = [
            make_obj("tnt14", 60, 174, 40, 40, "tnt", "circle", r=20, is_target=False, friction=0.008, blast_radius=96, detonate_speed=1.35),
            make_obj("tnt_hold14", 60, 212, 108, 28, "multi_layer", "polygon", poly_chamfer_rect(108, 28, 6), color_idx=0, friction=0.22),
            # Twin unsliceable hard_shell stone plugs side-by-side within honest 96px open-air blast range!
            make_obj("stone14_L", 268, 456, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=1, is_target=False, friction=0.32),
            make_obj("stone14_R", 338, 456, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=2, is_target=False, friction=0.32),
        ]
        objs += make_poly_grid(
            "hf14", 3, 10, 308, 435, 42, 46, gap=2.0, start_color=1, friction=0.08,
            shape_fn=lambda r_i, c_i: "oct",
        )
        return {
            "id": 14, "chapter": 1, "name": "TNT顺坡贴脸爆石闸", "nameEn": "TNT Direct-Hit Dam Breacher",
            "difficulty": "hard", "archetype": "hopper_overflow", "maxCuts": 3, "winPercent": 90, "hopperHeight": 580,
            "hintText": "切落TNT顺斜坡一路滚下，正面贴脸撞爆防切硬石闸门！",
            "hintTextEn": "HARD! Roll the TNT all the way down the ramp for a direct hit on the stone dam!",
            "tutorialGuide": {
                "from": {"x": 28, "y": 192}, "to": {"x": 92, "y": 238},
                "calloutTextEn": "Roll TNT down the ramp to smash the stone blocks!",
                "calloutTextZh": "切落TNT顺坡滚落，直接撞爆防切石块！",
                "calloutPos": {"x": 118, "y": 96},
            },
            "staticWalls": [
                # Inner hopper wall ends at y=402 (well above stone14_L at y=456) so TNT rolls UNDER it and hits stone14_L head-on!
                {"x": 226, "y": -238, "w": 14, "h": 1280, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 392, "y": -180, "w": 14, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 116, "y": 398, "w": 192, "h": 14, "angleDeg": 28, "friction": 0.005, "role": "ramp"},
                {"x": 36, "y": 626, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
                {"x": 384, "y": 594, "w": 92, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [
                {"x": 20, "y": 238, "r": 8}, {"x": 100, "y": 238, "r": 8},
                {"x": 246, "y": 486, "r": 9}, {"x": 362, "y": 486, "r": 9},
            ],
            "seesaws": [], "windmills": [], "squeezeWalls": [],
            "ropes": [], "buttons": [], "gates": [],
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

    # --- Lv.16: 💣 + ⚖️ + 🪢 Entangled Seesaw + Counterweight Bomb Sorter (winRule: 'avoid_hazard') ---
    # Seesaw has 6 juicy fruits on LEFT (heavier than bomb!) resting on sliceable prop16_L, and haz16 on RIGHT.
    # Heavy iron counterweight hangs above the RIGHT end on rope r16_wt!
    # - Naive Cut on prop16_L FIRST -> 6 fruits > bomb -> seesaw slams LEFT -> fruits AND bomb roll into shredder (FAIL!).
    # - Smart Cut 1 snips r16_wt -> iron ball slams RIGHT end down -> dumps iron + haz16 into Right Safety Pocket -> 6 fruits snap seesaw back onto prop16_L!
    # - Smart Cut 2 slices prop16_L -> seesaw tips LEFT -> 100% of fruits pour into shredder (100% WIN)!
    if lid == 16:
        objs = [
            # Left sliceable support prop resting on a single round peg (122, 524) so slicing it collapses BOTH halves cleanly with ZERO stump!
            make_obj("prop16_L", 122, 488, 36, 58, "multi_layer", "polygon", poly_chamfer_rect(36, 58, 6), color_idx=2, friction=0.35, is_target=False),
            # Right side of seesaw: Bomb at x=270 (2x3 fruits at x=126 outweigh it -> Naive tips LEFT into shredder!)
            make_obj("haz16", 270, 422, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.005),
            # Hanging heavy iron counterweight suspended at x=238 (LEFT of haz16 -> tips right AND shoves haz16 straight into Right Safety Pocket!)
            make_obj("iron16", 238, 248, 42, 42, "iron_core", "circle", r=21, is_target=False, friction=0.008),
        ]
        # Left side of seesaw: 4 large juicy target fruits (2x2) with low CG tucked at x=126 so ZERO spill right during Cut 1 -> 100% WIN!
        objs += make_poly_grid(
            "gf16", 2, 2, 126, 442, 42, 42, gap=2.0, start_color=0, friction=0.03,
            shape_fn=lambda ri, ci: "oct",
        )
        return {
            "id": 16, "chapter": 1, "name": "天平重锤·先排雷再放果", "nameEn": "Seesaw Counterweight Sorter",
            "difficulty": "normal", "archetype": "contraption_hybrid", "maxCuts": 3, "winPercent": 90, "winRule": "avoid_hazard", "hopperHeight": 0,
            "hintText": "禁落排雷！直接切左柱会把炸弹一起倾倒进粉碎机！先剪右绳砸下铁球把炸弹送进右侧安全兜，再切左柱放水果！",
            "hintTextEn": "NO BOMB! Drop the hanging iron ball FIRST to tip the bomb into the right safe bin, THEN cut the left prop!",
            "tutorialGuide": {
                "from": {"x": 208, "y": 176}, "to": {"x": 268, "y": 176},
                "calloutTextEn": "Snip the iron ball rope FIRST to tip the bomb into the right bin!",
                "calloutTextZh": "先剪右绳砸下铁球，把炸弹送进右侧安全兜！",
                "calloutPos": {"x": 204, "y": 98},
            },
            "staticWalls": [
                # Right Safety Pocket cleanly positioned at x=324..408 (catches iron-shoved haz16, unreachable on naive left tip!)
                {"x": 366, "y": 584, "w": 86, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
                {"x": 408, "y": 506, "w": 14, "h": 168, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
                {"x": 324, "y": 562, "w": 14, "h": 56, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
                # Left bottom funnel
                {"x": 26, "y": 620, "w": 84, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            # Single round peg under prop16_L: steady at t=0, collapses 100% cleanly on diagonal/vertical slice!
            "pegs": [{"x": 122, "y": 524, "r": 7}],
            "seesaws": [
                {"id": "ss16", "x": 210, "y": 452, "w": 226, "h": 14, "angleDeg": 0, "friction": 0.01},
            ],
            "windmills": [], "squeezeWalls": [],
            "ropes": [
                {"id": "r16_wt", "anchorX": 238, "anchorY": 116, "targetId": "iron16", "color": "#FF9F1C"},
            ],
            "buttons": [], "gates": [],
            "objects": objs,
        }

    # --- Lv.17: 🔘 Pressure Button + Sliding Mechanical Gate + Hydraulic Press ---
    if lid == 17:
        objs = [
            make_obj("iron17", 76, 206, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
            make_obj("hold17", 76, 242, 112, 28, "multi_layer", "polygon", poly_chamfer_rect(112, 28, 6), color_idx=1, friction=0.22, is_target=False),
        ]
        objs += make_poly_grid(
            "v17", 2, 7, 306, 440, 48, 48, gap=2.0, start_color=2, friction=0.08,
            shape_fn=lambda ri, ci: "oct",
        )
        return {
            "id": 17, "chapter": 1, "name": "压感机关·电路闸门", "nameEn": "Pressure Button Gate",
            "difficulty": "normal", "archetype": "active_squeeze", "maxCuts": 3, "winPercent": 90, "hopperHeight": 0,
            "hintText": "切开左托盘让重铁球砸中红色压感按钮，点亮电路滑开机械闸门！",
            "hintTextEn": "Drop the iron ball onto the red button to slide open the mechanical gate!",
            "tutorialGuide": {
                "from": {"x": 42, "y": 218}, "to": {"x": 110, "y": 266},
                "calloutTextEn": "Drop the weight onto the red button to open the gate!",
                "calloutTextZh": "切开托块压下红按钮，自动滑开右侧机械闸门！",
                "calloutPos": {"x": 190, "y": 96},
            },
            "staticWalls": [
                {"x": 76, "y": 518, "w": 82, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
                {"x": 216, "y": 190, "w": 12, "h": 524, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 402, "y": 195, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 38, "y": 622, "w": 90, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
                {"x": 376, "y": 588, "w": 100, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            ],
            "steelPlates": [], "glassWalls": [],
            "pegs": [{"x": 32, "y": 266, "r": 8}, {"x": 120, "y": 266, "r": 8}],
            "seesaws": [], "windmills": [],
            "squeezeWalls": [
                {"side": "right", "x": 384, "y": 240, "w": 18, "h": 250, "angleDeg": 0, "targetX": 324, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}
            ],
            "ropes": [],
            "buttons": [
                {"id": "btn17", "x": 76, "y": 506, "w": 68, "h": 12, "gateIds": ["gate17"], "color": "#FF2E54"}
            ],
            "gates": [
                {"id": "gate17", "x": 309, "y": 452, "w": 172, "h": 18, "angleDeg": 0, "openDx": 182, "openDy": 0, "speed": 2.8, "color": "#FF2E54"}
            ],
            "objects": objs,
        }

    # --- Lv.18: 🪢 + 🔘 Staggered V-Wing Tilted Twin Vaults + Dual Rope-Button Gates (Non-Box Architectural Silhouette!) ---
    if lid == 18:
        objs = [
            make_obj("w18L", 34, 232, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.04),
            make_obj("w18R", 386, 232, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.04),
        ]
        # 3x2 tilted fruits per wing cleanly inside the 34° staggered chutes (vertical stagger eliminates center arching -> 100% flow!)
        for k in range(3):
            lx = 136 - k * 31
            ly = 288 - k * 21
            objs.append(make_obj(f"vwL_a_{k}", lx, ly, 36, 36, "sliceable", "polygon", poly_octagon(36, 36), color_idx=k, friction=0.01))
            objs.append(make_obj(f"vwL_b_{k}", lx + 18, ly - 32, 36, 36, "jelly", "polygon", poly_octagon(36, 36), color_idx=k + 1, friction=0.01))
            rx = 284 + k * 31
            ry = 352 - k * 21
            objs.append(make_obj(f"vwR_a_{k}", rx, ry, 36, 36, "sliceable", "polygon", poly_octagon(36, 36), color_idx=k + 2, friction=0.01))
            objs.append(make_obj(f"vwR_b_{k}", rx - 18, ry - 32, 36, 36, "jelly", "polygon", poly_octagon(36, 36), color_idx=k + 3, friction=0.01))
        return {
            "id": 18, "chapter": 1, "name": "V翼错层双斜仓·双绳开双闸", "nameEn": "Staggered V-Wing Dual Gates",
            "difficulty": "normal", "archetype": "hopper_overflow", "maxCuts": 4, "winPercent": 90, "hopperHeight": 0,
            "hintText": "错层V翼斜仓！剪断左右吊绳压下双按钮，同时滑开双斜闸让两翼鲜果错峰倾泻！",
            "hintTextEn": "Staggered V-Wing vaults! Snip both ropes to slide open both angled gates!",
            "staticWalls": [
                # Upper-Left tilted chute floor (34°, right tip at x=171) + roof
                {"x": 118, "y": 302, "w": 128, "h": 14, "angleDeg": 34, "friction": 0.005, "role": "ramp"},
                {"x": 120, "y": 178, "w": 92, "h": 12, "angleDeg": 34, "friction": 0.006, "role": "hopper_wall"},
                # Lower-Right tilted chute floor (-34°, left tip at x=249) + roof
                {"x": 302, "y": 366, "w": 128, "h": 14, "angleDeg": -34, "friction": 0.005, "role": "ramp"},
                {"x": 300, "y": 242, "w": 92, "h": 12, "angleDeg": -34, "friction": 0.006, "role": "hopper_wall"},
                # Left & Right button pedestals cleanly below the hanging weights
                {"x": 34, "y": 532, "w": 58, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
                {"x": 386, "y": 532, "w": 58, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            ],
            "steelPlates": [], "glassWalls": [], "pegs": [], "seesaws": [], "windmills": [], "squeezeWalls": [],
            "ropes": [
                {"id": "r18L", "anchorX": 34, "anchorY": 112, "targetId": "w18L", "color": "#FF9F1C"},
                {"id": "r18R", "anchorX": 386, "anchorY": 112, "targetId": "w18R", "color": "#FF9F1C"},
            ],
            "buttons": [
                {"id": "btn18L", "x": 34, "y": 520, "w": 52, "h": 12, "gateIds": ["gate18L"], "color": "#FF2E54"},
                {"id": "btn18R", "x": 386, "y": 520, "w": 52, "h": 12, "gateIds": ["gate18R"], "color": "#00D4FF"},
            ],
            "gates": [
                {"id": "gate18L", "x": 170, "y": 302, "w": 16, "h": 112, "angleDeg": 34, "openDx": 0, "openDy": -160, "speed": 3.2, "color": "#FF2E54"},
                {"id": "gate18R", "x": 250, "y": 366, "w": 16, "h": 112, "angleDeg": -34, "openDx": 0, "openDy": -160, "speed": 3.2, "color": "#00D4FF"},
            ],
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
        "ropes": [],
        "buttons": [],
        "gates": [],
        "objects": [],
    }

    # =========================================================================
    # 0. CHAPTER 2 NEW-MECHANIC SHOWCASE PACK (Lv.22, 23, 24, 27, 32, 34)
    # =========================================================================

    # 💣 + 🔘 + 🗜️ Lv.22: Entangled Drop-Shield Bomb Trap + Hydraulic Vault (winRule: 'avoid_hazard')
    # Naive cut on bottom plug -> top fruit drops away -> upper ramp bomb rolls straight into shredder (FAIL!).
    # Smart 2-cut: Cut 1 snips left rope onto button -> drops vertical Safety Blast Door locking bomb on ramp -> Cut 2 opens vault!
    if lid == 22:
        base["name"] = "先落盾门再泄洪"
        base["nameEn"] = "Drop-Shield Bomb Trap"
        base["winRule"] = "avoid_hazard"
        base["hintText"] = "禁落排雷！直接切底塞右上斜坡炸弹会滚进粉碎机！先剪左绳压按钮落下盾门锁雷，再切底塞！"
        base["hintTextEn"] = "NO BOMB! Snip the left rope FIRST to drop the safety shield in front of the bomb, THEN cut the bottom plug!"
        base["staticWalls"] = [
            {"x": 46, "y": 500, "w": 68, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            # Upper-right bomb ramp (-28° aiming straight into the central fruit shaft!)
            {"x": 344, "y": 244, "w": 116, "h": 14, "angleDeg": -28, "friction": 0.008, "role": "ramp"},
            {"x": 384, "y": 594, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ]
        base["pegs"] = [
            {"x": 142, "y": 524, "r": 9}, {"x": 298, "y": 524, "r": 9},
        ]
        base["ropes"] = [
            {"id": "r22_btn", "anchorX": 46, "anchorY": 112, "targetId": "w22_btn", "color": "#FF9F1C"},
        ]
        base["buttons"] = [
            {"id": "btn22", "x": 46, "y": 488, "w": 62, "h": 12, "gateIds": ["gate22_shield"], "color": "#FF2E54"},
        ]
        # Vertical Blast Shield starts parked above (x=306, y=126) and drops down (+100px) right in front of haz22!
        base["gates"] = [
            {"id": "gate22_shield", "x": 304, "y": 126, "w": 16, "h": 84, "angleDeg": 0, "openDx": 0, "openDy": 100, "speed": 4.0, "color": "#00E676"},
        ]
        base["squeezeWalls"] = [
            # Right-only hydraulic squeeze keeps the entire left lane (x=46) 100% unobstructed for w22_btn -> btn22!
            {"side": "right", "x": 342, "y": 400, "w": 18, "h": 176, "angleDeg": 0, "targetX": 292, "speed": 0.42, "maxPressure": 18, "trigger": "after_second_cut"},
        ]
        base["objects"] = [
            make_obj("w22_btn", 46, 224, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.04),
            # Danger Mine rests against hv22_guard on the -28° ramp so draining hv22 immediately wakes & rolls haz22 down!
            make_obj("haz22", 336, 206, 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.01),
            make_obj("plug22", 220, 496, 196, 34, "multi_layer", "polygon", poly_chamfer_rect(196, 34, 7), color_idx=1, friction=0.20),
        ]
        base["objects"] += make_poly_grid(
            "hv22", 3, 4, 220, 476, 48, 48, gap=2.0, start_color=0, friction=0.08,
            shape_fn=lambda r_i, c_i: "oct",
        )
        # Top-right blocker fruit sitting directly on col 2 right in front of haz22!
        base["objects"].append(
            make_obj("hv22_guard", 278, 250, 48, 48, "sliceable", "polygon", poly_octagon(48, 48), color_idx=2, friction=0.06)
        )
        return base

    # 🪢 + 🧨 Lv.23: Honest Pendulum Direct-Hit TNT Breacher (2-Screen Flood!)
    if lid == 23:
        base["name"] = "摆锤TNT贴脸轰石闸"
        base["nameEn"] = "Pendulum Direct-Hit TNT"
        base["hopperHeight"] = 580
        base["hintText"] = "剪断左绳！TNT摆锤直接贴脸撞爆2屏硬石闸门，满仓鲜果倾泻！"
        base["hintTextEn"] = "Snip the left tether! The swinging TNT hits the stone blocks head-on!"
        base["staticWalls"] = [
            # Inner hopper wall ends at y=392 (above st23_L at y=436) so TNT impacts cleanly with ZERO wall occlusion!
            {"x": 224, "y": -248, "w": 14, "h": 1280, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 394, "y": -180, "w": 14, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 36, "y": 626, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 384, "y": 592, "w": 92, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ]
        base["pegs"] = [
            {"x": 248, "y": 466, "r": 9},
            {"x": 364, "y": 466, "r": 9},
        ]
        base["ropes"] = [
            {"id": "r23_tether", "anchorX": 18, "anchorY": 322, "targetId": "tnt23", "color": "#FF9F1C"},
            {"id": "r23_swing", "anchorX": 200, "anchorY": 266, "targetId": "tnt23", "color": "#F59E0B"},
        ]
        base["objects"] = [
            make_obj("tnt23", 66, 344, 40, 40, "tnt", "circle", r=20, is_target=False, friction=0.01, blast_radius=96, detonate_speed=1.35),
            make_obj("st23_L", 268, 436, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=1, is_target=False, friction=0.32),
            make_obj("st23_R", 338, 436, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=2, is_target=False, friction=0.32),
        ]
        base["objects"] += make_poly_grid(
            "hf23", 3, 10, 308, 415, 42, 46, gap=2.0, start_color=2, friction=0.08,
            shape_fn=lambda r_i, c_i: "oct",
        )
        return base

    # 👑 + 🔘 + Steel Lv.24 (HARD): Rescue the Golden King
    if lid == 24:
        base["name"] = "铁盾按钮救金王"
        base["nameEn"] = "Rescue the Golden King"
        base["winRule"] = "golden_core"
        base["winPercent"] = 100
        base["hintText"] = "皇冠速降！绕开防切斜铁板放落铁球压下红按钮，开闸送金色果王入机！"
        base["hintTextEn"] = "KING MODE! Cut below the steel shield to hit the button and release the Golden King!"
        base["staticWalls"] = [
            {"x": 86, "y": 506, "w": 84, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 220, "y": 190, "w": 12, "h": 520, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 402, "y": 195, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 38, "y": 622, "w": 90, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 376, "y": 588, "w": 100, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ]
        base["steelPlates"] = [
            {"x": 150, "y": 180, "w": 92, "h": 14, "angleDeg": -28},
        ]
        base["pegs"] = [{"x": 42, "y": 286, "r": 8}, {"x": 130, "y": 286, "r": 8}]
        base["buttons"] = [
            {"id": "btn24", "x": 86, "y": 494, "w": 68, "h": 12, "gateIds": ["gate24"], "color": "#FF2E54"}
        ]
        base["gates"] = [
            {"id": "gate24", "x": 311, "y": 450, "w": 170, "h": 18, "angleDeg": 0, "openDx": 178, "openDy": 0, "speed": 2.8, "color": "#FF2E54"}
        ]
        base["squeezeWalls"] = [
            {"side": "right", "x": 384, "y": 250, "w": 18, "h": 240, "angleDeg": 0, "targetX": 328, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}
        ]
        base["objects"] = [
            make_obj("iron24", 86, 224, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
            make_obj("hold24", 86, 260, 112, 28, "multi_layer", "polygon", poly_chamfer_rect(112, 28, 6), color_idx=0, friction=0.22, is_target=False),
            # Golden Fruit King locked at bottom-center of the royal vault!
            make_obj("gold24", 304, 405, 66, 66, "sliceable", "polygon", poly_round(66, 66, 12), color_idx=1, friction=0.08, is_golden_core=True),
            make_obj("dec24_1", 276, 339, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=2, friction=0.10),
            make_obj("dec24_2", 332, 339, 48, 48, "sliceable", "polygon", poly_round(48, 48, 12), color_idx=3, friction=0.10),
            make_obj("dec24_3", 276, 287, 48, 48, "jelly", "polygon", poly_round(48, 48, 12), color_idx=0, friction=0.10),
            make_obj("dec24_4", 332, 287, 48, 48, "jelly", "polygon", poly_round(48, 48, 12), color_idx=2, friction=0.10),
        ]
        return base

    # 💣 + 🔀 + 🔘 Lv.27: Entangled Z-Chute + Pocket Button Auto-Bridge (Drop Mid-Track Bomb Into Button Pocket FIRST!)
    # Naive cut on upper fruit plug -> fruits bounce off right wall & bowl bomb LEFT down Tier 2 straight into shredder (FAIL!).
    # Smart 2-cut: Cut 1 slices bomb's trapdoor -> bomb drops into Right Pocket & presses btn27 -> Red Bridge glides over the gap completing Tier 2 -> Cut 2 releases 100% fruit wave!
    if lid == 27:
        base["name"] = "Z字滑道·压雷合桥"
        base["nameEn"] = "Z-Chute Bomb-Button Bridge"
        base["winRule"] = "avoid_hazard"
        base["hopperHeight"] = 0
        base["hintText"] = "Z字机关排雷！先竖切活板把炸弹排进底部红按钮兜，自动合上红色滑桥，再切放上方鲜果！"
        base["hintTextEn"] = "Z-Chute NO BOMB! Drop the bomb onto the red pocket button FIRST to close the bridge, then release the fruits!"
        base["staticWalls"] = [
            # Tier 1: Long top-left launch chute (26° down-right, right tip at x=279, y=244 — drops fruits squarely onto the right bounce ramp!)
            {"x": 156, "y": 184, "w": 274, "h": 14, "angleDeg": 26, "friction": 0.003, "role": "ramp"},
            {"x": 22, "y": 78, "w": 14, "h": 120, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Right vertical backstop + equator-level -26° bounce ramp shooting Tier 1 fruits straight into haz27's right side!
            {"x": 406, "y": 262, "w": 14, "h": 168, "angleDeg": 0, "friction": 0.004, "role": "hopper_wall"},
            {"x": 380, "y": 344, "w": 72, "h": 14, "angleDeg": -26, "friction": 0.003, "role": "ramp"},
            # Tier 2: Mid catching chute (-26° down-left toward shredder, wide 98px exit mouth clear of left wall!)
            {"x": 194, "y": 458, "w": 196, "h": 14, "angleDeg": -26, "friction": 0.004, "role": "ramp"},
            # Right Safety Pocket with Pressure Button directly beneath trap27_door (x=296..392)!
            {"x": 344, "y": 566, "w": 98, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            {"x": 394, "y": 518, "w": 14, "h": 102, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            {"x": 294, "y": 538, "w": 14, "h": 62, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            # Left catch bumper + bottom funnel (keeps fast Tier 2 fruits & naive-bowled haz27 inside the shredder!)
            {"x": 10, "y": 524, "w": 14, "h": 176, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 42, "y": 608, "w": 108, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ]
        # Pegs: (302, 408) & (386, 408) hold wide trap27_door firmly when intact and collapse cleanly inward when sliced!
        base["pegs"] = [
            {"x": 302, "y": 408, "r": 7},
            {"x": 386, "y": 408, "r": 7},
        ]
        base["ropes"] = [
            {"id": "r27_top", "anchorX": 260, "anchorY": 76, "targetId": "gate27_top", "color": "#00D4FF"},
        ]
        base["buttons"] = [
            {"id": "btn27", "x": 344, "y": 554, "w": 78, "h": 12, "gateIds": ["gate27_bridge"], "color": "#FF2E54"},
        ]
        base["gates"] = [
            # Retracted off right edge at start; glides smoothly into (344, 386, -26°) when bomb presses btn27!
            {"id": "gate27_bridge", "x": 484, "y": 334, "w": 134, "h": 16, "angleDeg": -26, "openDx": -140, "openDy": 52, "speed": 3.5, "color": "#FF2E54"},
        ]
        base["objects"] = [
            # Compact upper retaining plug held cleanly by cyan rope r27_top — snip the rope OR slice the block to release fruits!
            make_obj("gate27_top", 260, 206, 24, 58, "multi_layer", "polygon", poly_chamfer_rect(24, 58, 5), angle_deg=26, color_idx=2, friction=0.04, is_target=False),
            # Mid-track bomb centered at x=344 on wide sliceable trapdoor directly above btn27!
            make_obj("trap27_door", 344, 386, 114, 24, "multi_layer", "polygon", poly_chamfer_rect(114, 24, 6), color_idx=3, friction=0.01, is_target=False),
            make_obj("haz27", 344, 352, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.01),
        ]
        # 8 juicy rolling fruits packed along Tier 1 ramp!
        for k in range(4):
            fx = 82 + k * 40
            fy = 114 + k * 20
            base["objects"].append(make_obj(f"z27_a_{k}", fx, fy, 36, 36, "sliceable", "polygon", poly_octagon(36, 36), color_idx=k, friction=0.01))
            base["objects"].append(make_obj(f"z27_b_{k}", fx + 12, fy - 38, 36, 36, "jelly", "polygon", poly_octagon(36, 36), color_idx=k + 2, friction=0.01))
        return base

    # 🪢 + 🧨 + ❄️ Lv.32: Honest TRIPLE-TNT Chain-Reaction Twin Ice-Vault Demolisher (ZERO Wall-Piercing!)
    if lid == 32:
        base["name"] = "三连TNT链爆双冰仓"
        base["nameEn"] = "Triple-TNT Chain Ice Vaults"
        base["hopperHeight"] = 580
        base["hintText"] = "剪断中轴吊绳！主TNT砸中红引爆砧，隔空连锁引爆两侧双TNT炸穿双2屏冰仓！"
        base["hintTextEn"] = "Snip the center rope! Drop TNT onto the red striker to chain-detonate BOTH flank TNTs!"
        base["staticWalls"] = [
            {"x": 22, "y": -160, "w": 14, "h": 1300, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Inner walls stop at y=396 (above the chain-TNT & ice gates) so blast line-of-sight is 100% unobstructed!
            {"x": 146, "y": -254, "w": 12, "h": 1300, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 274, "y": -254, "w": 12, "h": 1300, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 398, "y": -160, "w": 14, "h": 1300, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Dedicated crimson TNT Striker Anvil right between both flank TNTs!
            {"x": 210, "y": 484, "w": 46, "h": 14, "angleDeg": 0, "friction": 0.15, "role": "striker"},
            {"x": 30, "y": 626, "w": 86, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 390, "y": 626, "w": 86, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ]
        base["pegs"] = [
            {"x": 34, "y": 490, "r": 7}, {"x": 136, "y": 490, "r": 7},
            {"x": 284, "y": 490, "r": 7}, {"x": 386, "y": 490, "r": 7},
        ]
        base["ropes"] = [
            {"id": "r32_mid", "anchorX": 210, "anchorY": 82, "targetId": "tnt32_mid", "color": "#FF9F1C"},
            # Flank TNTs suspended cleanly by short ropes (ZERO pegs protruding into fruit drop path!)
            {"id": "r32_L", "anchorX": 162, "anchorY": 382, "targetId": "tnt32_L", "color": "#F59E0B"},
            {"id": "r32_R", "anchorX": 258, "anchorY": 382, "targetId": "tnt32_R", "color": "#F59E0B"},
        ]
        base["objects"] = [
            make_obj("tnt32_mid", 210, 188, 42, 42, "tnt", "circle", r=21, is_target=False, friction=0.02, blast_radius=92, detonate_speed=1.4),
            make_obj("tnt32_L", 162, 434, 34, 34, "tnt", "circle", r=17, is_target=False, friction=0.10, blast_radius=92, detonate_speed=1.4),
            make_obj("tnt32_R", 258, 434, 34, 34, "tnt", "circle", r=17, is_target=False, friction=0.10, blast_radius=92, detonate_speed=1.4),
            make_obj("ice32L", 85, 462, 110, 34, "frozen_shell", "polygon", poly_chamfer_rect(110, 34, 6), color_idx=2, is_target=False, friction=0.28),
            make_obj("ice32R", 335, 462, 110, 34, "frozen_shell", "polygon", poly_chamfer_rect(110, 34, 6), color_idx=2, is_target=False, friction=0.28),
        ]
        base["objects"] += make_poly_grid("v32L", 2, 9, 85, 443, 40, 44, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r_i, c_i: "oct")
        base["objects"] += make_poly_grid("v32R", 2, 9, 335, 443, 40, 44, gap=2.0, start_color=3, friction=0.06, shape_fn=lambda r_i, c_i: "oct")
        return base

    # 🪢 + 💣 Lv.34 (HARD): Zero-Wall Aerial Stage — Pendulum Knockout Bomb Into Safe Bin BEFORE Dropping Hanging Fruit Basket!
    # Naive cut on fruit basket rope -> fruits smash into center bomb on narrow perch & knock it straight into shredder (FAIL!).
    # Smart 2-cut: Cut 1 snips pendulum iron ball to punch bomb cleanly into Right Safety Pocket -> Cut 2 releases aerial fruit basket!
    if lid == 34:
        base["name"] = "摆锤击雷·空中悬篮"
        base["nameEn"] = "Aerial Pendulum Bomb-Knockout"
        base["winRule"] = "avoid_hazard"
        base["hopperHeight"] = 0
        base["hintText"] = "悬空排雷！直接放水果会把中间炸弹砸进粉碎机！先剪左绳用铁摆锤把炸弹击进右侧安全兜，再剪悬篮！"
        base["hintTextEn"] = "HARD NO BOMB! Swing the iron ball FIRST to knock the bomb into the right safe bin, THEN drop the fruits!"
        base["staticWalls"] = [
            # Tiny narrow perch holding the bomb right in the fruit drop path (naive drop knocks it straight off!)
            {"x": 210, "y": 414, "w": 24, "h": 12, "angleDeg": 0, "friction": 0.04, "role": "pedestal"},
            # Deep baseball-mitt Right Safety Pocket (low inner lip at x=276 catches the punched bomb cleanly!)
            {"x": 344, "y": 544, "w": 124, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            {"x": 404, "y": 448, "w": 14, "h": 204, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            {"x": 284, "y": 524, "w": 14, "h": 48, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            # Left bottom funnel
            {"x": 36, "y": 620, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ]
        base["pegs"] = [
            # Right pivot peg supporting the hanging fruit basket so snipping the LEFT cyan rope flips it cleanly DOWN-LEFT away from the right pocket!
            {"x": 220, "y": 276, "r": 7},
        ]
        base["ropes"] = [
            # Left iron wrecking pendulum aimed straight at haz34 (210, 386) with crisp horizontal punch!
            {"id": "r34_tether", "anchorX": 18, "anchorY": 264, "targetId": "iron34", "color": "#FF9F1C"},
            {"id": "r34_swing", "anchorX": 196, "anchorY": 218, "targetId": "iron34", "color": "#F59E0B"},
            # Single cyan release rope on LEFT end of aerial fruit basket!
            {"id": "r34_basket", "anchorX": 116, "anchorY": 72, "targetId": "basket34", "offsetX": -56, "offsetY": 0, "color": "#00D4FF"},
        ]
        base["objects"] = [
            make_obj("iron34", 58, 286, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.01),
            make_obj("haz34", 210, 386, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.03),
            make_obj("basket34", 172, 256, 138, 26, "multi_layer", "polygon", poly_chamfer_rect(138, 26, 6), color_idx=1, friction=0.03, is_target=False),
        ]
        base["objects"] += make_poly_grid(
            "ab34", 3, 2, 172, 241, 42, 42, gap=2.0, start_color=0, friction=0.02,
            shape_fn=lambda r_i, c_i: "oct",
        )
        return base

    # =========================================================================
    # 1. ASMR CARVE — 5 Sculptural Silhouette Showpieces (Spiral Cake / Sundae / Twin Spires / Royal Trio / Diamond Pagoda)
    # =========================================================================
    if arch == "asmr_carve":
        asmr_variant_map = {
            28: 2,  # Staggered Twin Spires (contrasts Lv.31 single-trunk Tree)
            35: 0,  # Spiral Wedding Cake
            45: 4,  # Sculpted Diamond Pagoda (contrasts Lv.47 Royal Crown!)
            50: 3,  # Triple Pedestal Royal Fruit Cake (Mid-Campaign Celebration!)
            55: 2,  # Staggered Twin Spires (contrasts Lv.52 Tree!)
            65: 1,  # Giant Fruit Sundae
            70: 3,  # Triple Pedestal Royal Cake (contrasts Lv.72 single-trunk Tree)
            78: 1,  # Giant Fruit Sundae
            85: 2,  # Staggered Twin Spires
            90: 4,  # Sculpted Diamond Pagoda
            95: 1,  # Giant Fruit Sundae
        }
        variant = asmr_variant_map.get(lid, lid % 5)
        base["staticWalls"] = [
            {"x": 26, "y": 632, "w": 80, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 394, "y": 632, "w": 80, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]
        if variant == 0:
            # 🍰 Asymmetric Spiral Zigzag Wedding Cake (S-curve silhouette!)
            base["nameEn"] = f"Lv.{lid} Spiral Wedding Cake"
            base["hintText"] = "S型错层千层蛋糕塔！找准斜角一刀贯穿整条脊柱！"
            base["hintTextEn"] = "Zigzag S-curve cake spire — slice diagonally down the spine!"
            base["staticWalls"].append({"x": 210, "y": 556, "w": 54, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            offsets = [0, -18, 16, -16, 14, -10, 0]
            for i, ox in enumerate(offsets):
                w = 216 - i * 16
                bh = 44 if i < 6 else 54
                y = 547 - 22 - i * 45 - (5 if i == 6 else 0)
                verts = poly_triangle(max(82, w), bh, "up") if i == 6 else (poly_chamfer_rect(w, bh, 8) if i % 2 == 0 else poly_trapezoid(w - 18, w, bh))
                otype = "frozen_shell" if (has_ice and i == 4) else ("multi_layer" if i % 2 == 0 else "jelly")
                base["objects"].append(make_obj(f"spw_{i}", 210 + ox, y, w, bh, otype, "polygon", verts, color_idx=i + lid))
        elif variant == 1:
            # 🍧 Giant Ice Cream Sundae Carve (Inverted waffle cone + stacked giant round fruit scoops!)
            base["nameEn"] = f"Lv.{lid} Giant Fruit Sundae"
            base["hintText"] = "巨型水果冰淇淋圣代！劈开华夫甜筒释放满杯圆果球！"
            base["hintTextEn"] = "Giant fruit sundae — cleave the waffle cone and fruit scoops!"
            base["staticWalls"].append({"x": 210, "y": 556, "w": 26, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            base["objects"] += [
                make_obj("cone_b", 210, 520, 152, 54, "multi_layer", "polygon", poly_trapezoid(152, 74, 54), color_idx=1),
                make_obj("cone_t", 210, 464, 218, 54, "multi_layer", "polygon", poly_trapezoid(218, 152, 54), color_idx=0),
                make_obj("sc_l", 142, 397, 74, 74, "sliceable", "polygon", poly_round(74, 74, 12), color_idx=2),
                make_obj("sc_m", 218, 397, 74, 74, "jelly", "polygon", poly_round(74, 74, 12), color_idx=3),
                make_obj("sc_r", 294, 397, 74, 74, "sliceable", "polygon", poly_round(74, 74, 12), color_idx=0),
                make_obj("sc_u1", 176, 321, 72, 72, "jelly", "polygon", poly_round(72, 72, 12), color_idx=1),
                make_obj("sc_u2", 252, 321, 72, 72, "sliceable", "polygon", poly_round(72, 72, 12), color_idx=3),
                make_obj("cherry", 214, 250, 62, 62, "jelly", "polygon", poly_round(62, 62, 12), color_idx=2),
            ]
        elif variant == 2:
            # 🏯 Staggered Twin Meme-Jelly Spires
            base["staticWalls"] += [
                {"x": 124, "y": 554, "w": 36, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 296, "y": 508, "w": 36, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            ]
            for col_i, (cx, py) in enumerate([(124, 545), (296, 499)]):
                for i in range(6):
                    w = 132 - i * 8
                    y = py - 23 - i * 47
                    verts = poly_hexagon(w, 46) if (i + col_i) % 2 == 0 else poly_trapezoid(w - 16, w, 46)
                    base["objects"].append(make_obj(f"as2_{col_i}_{i}", cx, y, w, 46, "multi_layer" if i % 2 == 0 else "jelly", "polygon", verts, color_idx=i + lid + col_i * 2))
        elif variant == 3:
            # 👑 Triple Pedestal Royal Fruit Cake
            base["staticWalls"] += [
                {"x": 86, "y": 532, "w": 28, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 210, "y": 554, "w": 34, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
                {"x": 334, "y": 532, "w": 28, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            ]
            for ti, (cx, py, n) in enumerate([(86, 524, 4), (210, 545, 6), (334, 524, 4)]):
                for i in range(n):
                    w = (128 if ti == 1 else 84) - i * 8
                    y = py - 22 - i * 45
                    is_fruit_cap = (i == n - 1 and ti != 1)
                    if is_fruit_cap:
                        verts, bw, bh, yy = poly_round(62, 62, 12), 62, 62, y - 9
                    elif i == n - 1:
                        verts, bw, bh, yy = poly_triangle(w, 44, "up"), w, 44, y
                    else:
                        verts = poly_hexagon(w, 44) if i % 2 == 0 else poly_trapezoid(w - 12, w, 44)
                        bw, bh, yy = w, 44, y
                    base["objects"].append(make_obj(f"ast_{ti}_{i}", cx, yy, bw, bh, "multi_layer" if i % 2 == 0 else "jelly", "polygon", verts, color_idx=i + ti + lid))
        else:
            # 💎 Sculpted Giant Diamond & Pagoda Carve
            base["staticWalls"].append({"x": 210, "y": 556, "w": 36, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            layers_n = 7 if lid >= 60 else 6
            for i in range(layers_n):
                w = 244 - i * 18
                bh = 46 if i < layers_n - 1 else 62
                y = 547 - 23 - i * 47 - (8 if i == layers_n - 1 else 0)
                if i == layers_n - 1:
                    verts = poly_diamond(max(84, w), bh)
                elif i % 2 == 0:
                    verts = poly_trapezoid(w - 22, w, bh)
                else:
                    verts = poly_hexagon(w, bh)
                otype = "frozen_shell" if (has_ice and i == layers_n - 2) else ("multi_layer" if i % 2 == 0 else "jelly")
                base["objects"].append(make_obj(f"asp_{i}", 210, y, w, bh, otype, "polygon", verts, color_idx=i + lid))
        return base

    # =========================================================================
    # 2. AVALANCHE — 6 Iconic Sculptures (Castle Bridge / Sundae Trio / Fruit Tree / Rocket / Crown / Twin Seesaw)
    # =========================================================================
    if arch == "avalanche":
        base["staticWalls"] = [
            {"x": 28, "y": 626, "w": 84, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 392, "y": 626, "w": 84, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]

        # ⚖️ Seesaw Balance Avalanche (Lv.61, Lv.66, Lv.87)
        if has_seesaw:
            base["seesaws"].append({"id": "ss1", "x": 210, "y": 510, "w": 268, "h": 14, "angleDeg": 0, "friction": 0.04})
            def tf(r_i, c_i):
                if has_ice and r_i == 0: return "frozen_shell"
                if has_hard and r_i == 3: return "hard_shell"
                return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
            base["objects"] += make_poly_grid("ssl", 2, 4, 134, 502, 48, 44, gap=1.0, start_color=lid, friction=0.24, type_fn=tf, shape_fn=lambda r_i, c_i: "oct" if r_i % 2 == 0 else shA)
            base["objects"] += make_poly_grid("ssr", 2, 4, 286, 502, 48, 44, gap=1.0, start_color=lid + 2, friction=0.24, type_fn=tf, shape_fn=lambda r_i, c_i: shB if r_i % 2 == 0 else "oct")
            return base

        # 🏰 Castle Twin-Gate Drawbridge (Lv.21, Lv.37, Lv.57, Lv.75)
        if lid in (21, 37, 57, 75):
            base["nameEn"] = f"Lv.{lid} Fruit Castle Bridge"
            base["hintText"] = "双塔吊桥城堡！劈断中间彩虹吊桥，整座城堡向心坍塌！"
            base["hintTextEn"] = "Twin-tower castle! Cut the center drawbridge to collapse both spires!"
            base["pegs"] = [{"x": 96, "y": 518, "r": 11}, {"x": 324, "y": 518, "r": 11}]
            base["objects"] += [
                make_obj("bridge_main", 210, 484, 294, 38, "multi_layer", "polygon", poly_chamfer_rect(294, 38, 8), color_idx=lid, friction=0.30),
                make_obj("lt_1", 104, 439, 64, 48, "frozen_shell" if has_ice else "jelly", "polygon", poly_hexagon(64, 48), color_idx=0),
                make_obj("lt_2", 104, 389, 58, 48, "sliceable", "polygon", poly_round(58, 48, 12), color_idx=1),
                make_obj("lt_3", 104, 338, 62, 50, "hard_shell" if has_hard else "multi_layer", "polygon", poly_triangle(62, 50, "up"), color_idx=2),
                make_obj("rt_1", 316, 439, 64, 48, "frozen_shell" if has_ice else "jelly", "polygon", poly_hexagon(64, 48), color_idx=2),
                make_obj("rt_2", 316, 389, 58, 48, "sliceable", "polygon", poly_round(58, 48, 12), color_idx=3),
                make_obj("cm_1", 178, 434, 58, 58, "sliceable", "polygon", poly_round(58, 58, 12), color_idx=3),
                make_obj("cm_2", 242, 434, 58, 58, "sliceable", "polygon", poly_round(58, 58, 12), color_idx=0),
                make_obj("cm_3", 210, 374, 68, 60, "hard_shell" if (has_hard and lid == 21) else "jelly", "polygon", poly_trapezoid(52, 68, 56) if (has_hard and lid == 21) else poly_round(68, 60, 12), color_idx=1),
            ]
            if lid == 75:
                # Asymmetric fairytale fortress keep on left spire (contrasts Lv.72 symmetric Christmas Tree!)
                base["objects"].append(make_obj("lt_4", 104, 286, 54, 50, "jelly", "polygon", poly_diamond(54, 50), color_idx=3))
            else:
                base["objects"].append(make_obj("rt_3", 316, 338, 62, 50, "hard_shell" if has_hard else "multi_layer", "polygon", poly_triangle(62, 50, "up"), color_idx=0))
            if has_windmill:
                base["windmills"].append({"id": "wm_cas", "x": 210, "y": 582, "bladeLength": 112, "bladeWidth": 12, "angularSpeed": 1.65, "initialAngleDeg": 15})
            return base

        # 🍧 Triple Ice Cream Sundae Dominoes (Lv.25, Lv.82)
        if lid in (25, 82):
            base["nameEn"] = f"Lv.{lid} Triple Sundae Cones"
            base["hintText"] = "三连冰淇淋果球塔！斜切甜筒底座，三塔连锁倾倒滚进粉碎机！"
            base["hintTextEn"] = "Triple fruit sundae towers — slice the cones diagonally to topple all scoops!"
            for ti, (cx, py, scoops) in enumerate([(92, 540, 3), (210, 512, 4), (328, 484, 4)]):
                base["staticWalls"].append({"x": cx, "y": py, "w": 20, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
                base["objects"].append(make_obj(f"ic_c_{ti}", cx, py - 33, 88, 50, "multi_layer", "polygon", poly_trapezoid(88, 46, 50), color_idx=ti + 1, friction=0.22))
                cur_y = py - 59.5
                for si in range(scoops):
                    sz = 54 - si * 4
                    sy = cur_y - sz * 0.5
                    cur_y -= sz + 1.5
                    otype = "frozen_shell" if (lid == 82 and si == 1 and ti == 1) else ("sliceable" if si % 2 == 0 else "jelly")
                    base["objects"].append(make_obj(f"ic_s_{ti}_{si}", cx, sy, sz, sz, otype, "polygon", poly_round(sz, sz, 12), color_idx=ti + si + lid))
            if lid == 82:
                mirror_level(base)
            return base

        # 🎄 Tiered Fruit Christmas Tree (Lv.31, Lv.52, Lv.72, Lv.91)
        if lid in (31, 52, 72, 91):
            base["nameEn"] = f"Lv.{lid} Fruit Ornament Tree"
            base["hintText"] = "水果圣诞树！劈开底部礼盒底座，整棵果树与圆果装饰一起坍塌！"
            base["hintTextEn"] = "Fruit Christmas Tree! Split the base gift beam to collapse the entire tree!"
            base["pegs"] = [{"x": 124, "y": 548, "r": 10}, {"x": 296, "y": 548, "r": 10}]
            base["objects"] += [
                make_obj("tree_base", 210, 518, 212, 36, "multi_layer", "polygon", poly_chamfer_rect(212, 36, 7), color_idx=1, friction=0.20),
                make_obj("bough1", 210, 476, 246, 38, "multi_layer", "polygon", poly_trapezoid(202, 246, 38), color_idx=3, friction=0.14),
                make_obj("bough2", 210, 388, 184, 38, "frozen_shell" if (has_ice and lid == 31) else "multi_layer", "polygon", poly_trapezoid(142, 184, 38), color_idx=3, friction=0.14),
                make_obj("bough3", 210, 302, 122, 38, "hard_shell" if has_hard else "jelly", "polygon", poly_trapezoid(80, 122, 38), color_idx=2, friction=0.14),
                make_obj("tree_top", 210, 250, 76, 58, "jelly", "polygon", poly_triangle(76, 58, "up"), color_idx=1, friction=0.14),
                make_obj("orn1", 126, 432, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=0, friction=0.10),
                make_obj("orn2", 210, 432, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=2, friction=0.10),
                make_obj("orn3", 294, 432, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=1, friction=0.10),
                make_obj("orn4", 162, 346, 44, 44, "sliceable", "polygon", poly_round(44, 44, 12), color_idx=3, friction=0.10),
                make_obj("orn5", 258, 346, 44, 44, "sliceable", "polygon", poly_round(44, 44, 12), color_idx=0, friction=0.10),
            ]
            return base

        # 🚀 Fruit Rocket Launchpad (Lv.41, Lv.97)
        if lid in (41, 97):
            base["nameEn"] = f"Lv.{lid} Fruit Rocket Launchpad"
            base["hintText"] = "水果火箭发射台！切开底座释放梁，火箭三箭齐发冲进粉碎机！"
            base["hintTextEn"] = "Fruit Rocket Launchpad! Slice the base clamp in half to launch all boosters!"
            base["pegs"] = [
                {"x": 108, "y": 546, "r": 10},
                {"x": 312, "y": 546, "r": 10},
            ]
            base["objects"] += [
                make_obj("r_clamp", 210, 514, 244, 40, "multi_layer", "polygon", poly_chamfer_rect(244, 40, 8), color_idx=0, friction=0.26),
                make_obj("r_core1", 210, 467, 76, 50, "jelly", "polygon", poly_chamfer_rect(76, 50, 7), color_idx=2),
                make_obj("r_core2", 210, 415, 62, 50, "sliceable", "polygon", poly_round(62, 50, 12), color_idx=3),
                make_obj("r_core3", 210, 363, 76, 50, "jelly", "polygon", poly_hexagon(76, 50), color_idx=1),
                make_obj("r_nose", 210, 303, 80, 68, "multi_layer", "polygon", poly_triangle(80, 68, "up"), color_idx=0),
                make_obj("r_bl1", 126, 467, 52, 50, "sliceable", "polygon", poly_round(52, 50, 12), color_idx=1),
                make_obj("r_bl2", 126, 415, 50, 48, "jelly", "polygon", poly_triangle(50, 48, "up"), color_idx=3),
                make_obj("r_br1", 294, 467, 52, 50, "sliceable", "polygon", poly_round(52, 50, 12), color_idx=2),
                make_obj("r_br2", 294, 415, 50, 48, "jelly", "polygon", poly_triangle(50, 48, "up"), color_idx=0),
            ]
            return base

        # 👑 Royal Fruit Crown Trio (Lv.47 & fallback avalanches)
        base["nameEn"] = f"Lv.{lid} Royal Fruit Crown"
        base["hintText"] = "皇冠水果宝石座！劈开底座头箍，三叉宝石与圆果一起滚落！"
        base["hintTextEn"] = "Royal Fruit Crown! Cleave the headband to tumble all jewels and fruits!"
        base["staticWalls"].append({"x": 210, "y": 546, "w": 60, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
        base["objects"] += [
            make_obj("cr_band", 210, 515, 286, 42, "multi_layer", "polygon", poly_trapezoid(266, 286, 42), color_idx=1, friction=0.30),
            make_obj("cr_pL", 96, 460, 48, 66, "jelly", "polygon", poly_trapezoid(32, 48, 66), color_idx=0),
            make_obj("cr_f1", 148, 469, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=3),
            make_obj("cr_pM", 210, 451, 62, 82, "multi_layer", "polygon", poly_hexagon(62, 82), color_idx=2),
            make_obj("cr_f2", 272, 469, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=0),
            make_obj("cr_pR", 324, 460, 48, 66, "jelly", "polygon", poly_trapezoid(32, 48, 66), color_idx=3),
            make_obj("cr_f3", 210, 380, 56, 56, "sliceable", "polygon", poly_round(56, 56, 12), color_idx=1),
        ]
        if lid % 2 == 0:
            mirror_level(base)
        return base

    # =========================================================================
    # 3. ACTIVE SQUEEZE — 4 Truly Distinct Press Geometries (V-Juicer / Center Jack / Bumper Cliff / Angled Steel Guard)
    # =========================================================================
    if arch == "active_squeeze":
        trig = "after_second_cut" if has_delayed else "on_start"

        # Center Bidirectional Hydraulic Jack (Lv.81, Lv.86, Lv.92)
        if has_center_hyd:
            base["staticWalls"] = [
                {"x": 22, "y": 290, "w": 14, "h": 460, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 398, "y": 290, "w": 14, "h": 460, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 46, "y": 592, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 374, "y": 592, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ]
            base["pegs"] = [
                {"x": 42, "y": 484, "r": 9}, {"x": 182, "y": 484, "r": 9},
                {"x": 238, "y": 484, "r": 9}, {"x": 378, "y": 484, "r": 9},
            ]
            base["squeezeWalls"] = [
                {"side": "right", "x": 198, "y": 310, "w": 16, "h": 270, "angleDeg": 0, "targetX": 170, "speed": 0.36, "maxPressure": 18, "trigger": trig, "centerMounted": True},
                {"side": "left", "x": 222, "y": 310, "w": 16, "h": 270, "angleDeg": 0, "targetX": 250, "speed": 0.36, "maxPressure": 18, "trigger": trig, "centerMounted": True},
            ]
            if has_steel:
                base["steelPlates"] = [
                    {"x": 112, "y": 135, "w": 72, "h": 12, "angleDeg": -16},
                    {"x": 308, "y": 135, "w": 72, "h": 12, "angleDeg": 16},
                ]
            base["objects"].append(make_obj("ckL", 112, 452, 148, 38, "multi_layer", "polygon", poly_trapezoid(134, 148, 38), color_idx=3, friction=0.22))
            base["objects"].append(make_obj("ckR", 308, 452, 148, 38, "multi_layer", "polygon", poly_trapezoid(134, 148, 38), color_idx=1, friction=0.22))
            tf = lambda r_i, c_i: "frozen_shell" if (has_ice and r_i == 1) else "jelly"
            base["objects"] += make_poly_grid("cl", 2, 4, 112, 430, 46, 46, gap=2.0, start_color=lid, friction=0.12, type_fn=tf, shape_fn=lambda r_i, c_i: "hex" if r_i % 2 == 0 else "pent")
            base["objects"] += make_poly_grid("cr", 2, 4, 308, 430, 46, 46, gap=2.0, start_color=lid + 2, friction=0.12, type_fn=tf, shape_fn=lambda r_i, c_i: "pent" if r_i % 2 == 0 else "hex")
            return base

        # 🗜️ Diagonal V-Press Fruit Juicer (Lv.22, Lv.30, Lv.40, Lv.58, Lv.77, Lv.94)
        if lid in (22, 30, 40, 58, 77, 94):
            base["nameEn"] = f"Lv.{lid} Diagonal V-Press Juicer"
            base["hintText"] = "V型斜压榨汁机！切开底塞，双斜液压把整舱圆果挤成喷泉！"
            base["hintTextEn"] = "V-Shaped Hydraulic Juicer! Cut the plug to blast rolling fruits out!"
            base["staticWalls"] = [
                {"x": 44, "y": 584, "w": 116, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
                {"x": 376, "y": 584, "w": 116, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
            ]
            spd = 0.56 if diff == "bonus" else 0.44
            base["squeezeWalls"] = [
                {"side": "left", "x": 58, "y": 310, "w": 22, "h": 290, "angleDeg": -12, "targetX": 122, "speed": spd, "maxPressure": 18, "trigger": trig},
                {"side": "right", "x": 362, "y": 310, "w": 22, "h": 290, "angleDeg": 12, "targetX": 298, "speed": spd, "maxPressure": 18, "trigger": trig},
            ]
            base["pegs"] = [{"x": 136, "y": 484, "r": 11}, {"x": 284, "y": 484, "r": 11}]
            if has_steel:
                base["steelPlates"] = [{"x": 210, "y": 145, "w": 106, "h": 12, "angleDeg": 0}]
            base["objects"].append(make_obj("vj_plug", 210, 452, 186, 40, "multi_layer", "polygon", poly_trapezoid(166, 186, 40), color_idx=lid, friction=0.30))
            rows_n = 5 if diff == "bonus" else 4
            base["objects"] += make_poly_grid(
                "vjf", 3, rows_n, 210, 430, 52, 52, gap=1.0, start_color=lid, friction=0.18,
                type_fn=lambda r_i, c_i: "frozen_shell" if (has_ice and r_i == 1 and c_i == 1) else "jelly",
                shape_fn=lambda r_i, c_i: "oct",
            )
            return base

        # Asymmetric Single Mega-Piston against Right Bumper/Wall (also Lv.24 to contrast Lv.22 V-Press!)
        if has_bumper or "单侧" in txt or lid % 3 == 1 or lid == 24:
            base["staticWalls"] = [
                {"x": 348, "y": 295, "w": 20, "h": 340, "angleDeg": 4, "friction": 0.02, "restitution": 0.9 if has_bumper else 0.05, "role": "bumper" if has_bumper else "hopper_wall"},
                {"x": 62, "y": 570, "w": 150, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
                {"x": 358, "y": 570, "w": 150, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
            ]
            base["squeezeWalls"] = [
                {"side": "left", "x": 76, "y": 305, "w": 26, "h": 300, "angleDeg": -4, "targetX": 172, "speed": 0.52, "maxPressure": 18, "trigger": trig}
            ]
            base["pegs"] = [{"x": 144, "y": 476, "r": 11}, {"x": 302, "y": 476, "r": 11}]
            base["objects"].append(make_obj("ks_s", 224, 442, 198, 44, "multi_layer", "polygon", poly_trapezoid(182, 198, 44), color_idx=lid, friction=0.32))
            base["objects"] += make_poly_grid("sqs", 3, 5 if diff == "bonus" else 4, 224, 419, 58, 46, gap=1.0, start_color=lid, friction=0.22,
                type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i == 2 and c_i == 1) else ("frozen_shell" if (has_ice and r_i == 1) else "jelly"),
                shape_fn=lambda r_i, c_i: shA if r_i % 2 == 0 else ("hex" if lid == 24 else "oct"))
            if has_steel:
                base["steelPlates"] = [{"x": 224, "y": 172, "w": 96, "h": 12, "angleDeg": -18}]
            if has_windmill:
                base["windmills"].append({"id": "wm_s", "x": 210, "y": 568, "bladeLength": 110, "bladeWidth": 12, "angularSpeed": 1.8, "initialAngleDeg": 0})
            if lid % 2 == 0:
                mirror_level(base)
            return base

        # Dual Hydraulic Press with Outer Angled Steel Guards (never inside block drop zone!)
        base["staticWalls"] = [
            {"x": 58, "y": 570, "w": 150, "h": 14, "angleDeg": 30, "friction": 0.02, "role": "funnel"},
            {"x": 362, "y": 570, "w": 150, "h": 14, "angleDeg": -30, "friction": 0.02, "role": "funnel"},
        ]
        stagger = 24 if ("错位" in txt or lid == 69) else 0
        spd = 0.56 if diff == "bonus" else 0.46
        base["squeezeWalls"] = [
            {"side": "left", "x": 64, "y": 305 - stagger, "w": 24, "h": 290, "angleDeg": -5, "targetX": 148, "speed": spd, "maxPressure": 18, "trigger": trig},
            {"side": "right", "x": 356, "y": 305 + stagger, "w": 24, "h": 290, "angleDeg": 5, "targetX": 272, "speed": spd, "maxPressure": 18, "trigger": trig},
        ]
        base["pegs"] = [{"x": 115, "y": 472, "r": 11}, {"x": 305, "y": 472, "r": 11}]
        if has_windmill:
            base["windmills"].append({"id": "wm_sq", "x": 210, "y": 568, "bladeLength": 110, "bladeWidth": 12, "angularSpeed": 1.8, "initialAngleDeg": 0})
        if has_steel:
            base["steelPlates"] = [
                {"x": 138, "y": 176, "w": 78, "h": 12, "angleDeg": -22},
                {"x": 282, "y": 176, "w": 78, "h": 12, "angleDeg": 22},
            ]
        base["objects"].append(make_obj("ks1", 210, 437, 232, 46, "multi_layer", "polygon", poly_trapezoid(212, 232, 46), color_idx=3, friction=0.34))
        rows_n = 6 if diff == "bonus" else 4
        base["objects"] += make_poly_grid("sq", 4, rows_n, 210, 413, 52, 44, gap=1.0, start_color=lid, friction=0.22,
            type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i == 2 and c_i in (1, 2)) else ("frozen_shell" if (has_ice and r_i == 1 and c_i in (1, 2)) else "jelly"),
            shape_fn=lambda r_i, c_i: "oct" if r_i % 2 == 0 else shB)
        return base

    # =========================================================================
    # 4. HOPPER OVERFLOW — 4 Radically Distinct Chute Architectures (Hourglass / 3-Tier Waterfall / Staggered Dual / Centennial Flood)
    # =========================================================================
    if arch == "hopper_overflow":
        is_25 = ("2.5屏" in txt or diff in ("hard", "super_hard") or lid >= 60)
        is_3 = (lid == 100 or "3屏" in txt)
        base["hopperHeight"] = 1480 if is_3 else (1060 if is_25 else 700)

        # ⏳ Hourglass Twin-Funnel Hopper (Lv.23, Lv.32, Lv.53, Lv.76, Lv.96)
        if lid in (23, 32, 53, 76, 96):
            base["nameEn"] = f"Lv.{lid} Hourglass Fruit Funnel"
            base["hintText"] = "沙漏双锥料仓！切开细腰底塞，上仓圆果高速冲破下层障碍！"
            base["hintTextEn"] = "Hourglass Fruit Funnel! Slice the narrow waist plug to unleash the flood!"
            base["staticWalls"] = [
                {"x": 42, "y": -220, "w": 16, "h": 1120, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 378, "y": -220, "w": 16, "h": 1120, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
                {"x": 74, "y": 392, "w": 106, "h": 14, "angleDeg": 36, "friction": 0.01, "role": "funnel"},
                {"x": 346, "y": 392, "w": 106, "h": 14, "angleDeg": -36, "friction": 0.01, "role": "funnel"},
                {"x": 36, "y": 608, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
                {"x": 384, "y": 608, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            ]
            base["pegs"] = [{"x": 118, "y": 364, "r": 9}, {"x": 302, "y": 364, "r": 9}]
            base["objects"].append(make_obj("hg_plug", 210, 332, 206, 38, "multi_layer", "polygon", poly_trapezoid(190, 206, 38), color_idx=lid, friction=0.22))
            rows_n = 11 if is_25 else 8
            base["objects"] += make_poly_grid(
                "hgf", 3, rows_n, 210, 310, 56, 56, gap=2.0, start_color=lid, friction=0.08,
                type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i in (2, 5) and c_i == 1) else ("frozen_shell" if (has_ice and r_i in (1, 4) and c_i == 2) else "jelly"),
                shape_fn=lambda r_i, c_i: "hex" if (lid == 32 and r_i % 2 == 1) else "oct",
            )
            base["staticWalls"].append({"x": 210, "y": 548, "w": 26, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"})
            base["objects"] += [
                make_obj("hg_low1", 210, 518, 138, 36, "multi_layer", "polygon", poly_chamfer_rect(138, 36, 7), color_idx=2),
                make_obj("hg_low2", 176, 476, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=0),
                make_obj("hg_low3", 244, 476, 46, 46, "sliceable", "polygon", poly_round(46, 46, 12), color_idx=3),
            ]
            return base

        # 🌊 3-Tier Cascade Waterfall Hopper (Lv.27, Lv.43, Lv.60, Lv.80)
        if lid in (27, 43, 60, 80):
            base["nameEn"] = f"Lv.{lid} Cascade Fruit Waterfall"
            base["hintText"] = "阶梯瀑布水果河！切开高台水闸，圆果沿之字滑道一路狂奔！"
            base["hintTextEn"] = "Zigzag Fruit Waterfall! Slice the upper dam to surf the stepped ramps!"
            base["staticWalls"] = [
                {"x": 26, "y": -260, "w": 16, "h": 1160, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 244, "y": -260, "w": 16, "h": 1060, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 112, "y": 438, "w": 182, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "ramp"},
                {"x": 318, "y": 538, "w": 176, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "ramp"},
                {"x": 42, "y": 620, "w": 104, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            ]
            base["pegs"] = [{"x": 46, "y": 356, "r": 9}, {"x": 224, "y": 356, "r": 9}]
            base["objects"].append(make_obj("wf_plug", 135, 326, 192, 36, "multi_layer", "polygon", poly_trapezoid(176, 192, 36), color_idx=lid, friction=0.20))
            rows_n = 11 if is_25 else 8
            base["objects"] += make_poly_grid(
                "wff", 2, rows_n, 135, 304, 58, 58, gap=2.0, start_color=lid, friction=0.06,
                shape_fn=lambda r_i, c_i: "oct",
            )
            base["objects"] += [
                make_obj("wfr_1", 330, 472, 52, 52, "sliceable", "polygon", poly_round(52, 52, 12), color_idx=0),
                make_obj("wfr_2", 330, 418, 52, 52, "jelly", "polygon", poly_round(52, 52, 12), color_idx=2),
            ]
            if lid in (43, 80):
                mirror_level(base)
            return base

        if has_dual and not is_3:
            offL = 396 if lid % 2 == 0 else 458
            offR = 458 if lid % 2 == 0 else 396
            base["staticWalls"] = [
                {"x": 24, "y": -200, "w": 14, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 210, "y": -200, "w": 14, "h": 1240, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 396, "y": -200, "w": 14, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
                {"x": 50, "y": 566, "w": 106, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
                {"x": 370, "y": 566, "w": 106, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            ]
            base["pegs"] = [
                {"x": 44, "y": offL + 33, "r": 9}, {"x": 190, "y": offL + 33, "r": 9},
                {"x": 230, "y": offR + 33, "r": 9}, {"x": 376, "y": offR + 33, "r": 9},
            ]
            if has_center_hyd or has_delayed:
                base["squeezeWalls"] = [
                    {"side": "right", "x": 196, "y": 240, "w": 14, "h": 240, "angleDeg": 0, "targetX": 174, "speed": 0.35, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
                    {"side": "left", "x": 224, "y": 240, "w": 14, "h": 240, "angleDeg": 0, "targetX": 246, "speed": 0.35, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
                ]
            base["objects"].append(make_obj("dpL", 117, offL, 152, 40, "multi_layer", "polygon", poly_trapezoid(138, 152, 40), color_idx=3, friction=0.22))
            base["objects"].append(make_obj("dpR", 303, offR, 152, 40, "multi_layer", "polygon", poly_trapezoid(138, 152, 40), color_idx=1, friction=0.22))
            rows_n = 10 if is_25 else 8
            def hp_t(r_i, c_i):
                if has_hard and r_i in (2, 5) and c_i == 0: return "hard_shell"
                if has_ice and r_i in (1, 4): return "frozen_shell"
                return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
            base["objects"] += make_poly_grid("dhl", 2, rows_n, 117, offL - 22, 48, 52, gap=2.0, start_color=lid, friction=0.08, type_fn=hp_t, shape_fn=lambda r_i, c_i: "oct")
            base["objects"] += make_poly_grid("dhr", 2, rows_n, 303, offR - 22, 48, 52, gap=2.0, start_color=lid + 2, friction=0.08, type_fn=hp_t, shape_fn=lambda r_i, c_i: shB if r_i % 3 == 0 else "oct")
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
            base["objects"].append(make_obj("hplug", 210, 398, 220, 38, "multi_layer", "polygon", poly_trapezoid(202, 220, 38), color_idx=1, friction=0.28))
            cur_y = 378
            for wave in range(3):
                base["objects"] += make_poly_grid(
                    f"hw{wave}", 3, 4, 210, cur_y, 58, 62, gap=1.0, start_color=lid + wave, friction=0.18,
                    type_fn=lambda r_i, c_i, wv=wave: "frozen_shell" if (has_ice and r_i == 2 and c_i == 1) else ("hard_shell" if (has_hard and r_i == 1 and c_i == 0) else "jelly"),
                    shape_fn=lambda r_i, c_i: "oct" if (r_i + c_i) % 2 == 0 else shB,
                )
                cur_y -= 4 * 63
                jam_w = 186 - wave * 6
                base["objects"].append(make_obj(f"jam_{wave}", 210, cur_y - 30, jam_w, 58, "frozen_shell" if (has_ice and wave == 1) else "multi_layer", "polygon", poly_chamfer_rect(jam_w, 58, 9), color_idx=wave + 2, friction=0.26))
                cur_y -= 59
            if has_delayed:
                base["squeezeWalls"] = [
                    {"side": "right", "x": 366, "y": 210, "w": 18, "h": 240, "angleDeg": 0, "targetX": 324, "speed": 0.4, "maxPressure": 18, "trigger": "after_second_cut"}
                ]
            return base

        # Wide Floodgate Dam (Bonus / Lv.100 3-Screen 61-block Centennial Flood!)
        base["staticWalls"] = [
            {"x": 44, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 376, "y": wall_cy, "w": 16, "h": wall_h, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 72, "y": 512, "w": 102, "h": 16, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 348, "y": 512, "w": 102, "h": 16, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ]
        base["pegs"] = [{"x": 104, "y": 452, "r": 10}, {"x": 316, "y": 452, "r": 10}]
        base["objects"].append(make_obj("plug1", 210, 417, 236, 46, "multi_layer", "polygon", poly_chamfer_rect(236, 46, 9), color_idx=3, friction=0.28))
        rows_n = 20 if is_3 else (15 if diff == "bonus" else 11)
        base["objects"] += make_poly_grid(
            "wf", 3, rows_n, 210, 393, 72, 70, gap=1.0, start_color=lid, friction=0.16,
            type_fn=lambda r_i, c_i: "hard_shell" if (has_hard and r_i in (2, 6) and c_i == 1) else ("frozen_shell" if (has_ice and r_i in (1, 5) and c_i == 1) else ("jelly" if (r_i + c_i) % 2 == 0 else "sliceable")),
            shape_fn=lambda r_i, c_i: "oct" if (r_i + c_i) % 3 != 0 else shA,
        )
        if has_delayed:
            base["squeezeWalls"] = [
                {"side": "left", "x": 62, "y": 230, "w": 18, "h": 240, "angleDeg": 0, "targetX": 106, "speed": 0.42, "maxPressure": 18, "trigger": "after_second_cut"}
            ]
        return base

    # =========================================================================
    # 5. CONTRAPTION HYBRID — 4 Radically Distinct Blueprints (ZERO Lv.19 clones, ZERO chute-blocking steel!)
    # =========================================================================

    # 🚪 A. Twin-Ball Direct-Drop Dual Glass Vault (NEW Lv.29, Lv.59, Lv.99 — 100% Solvable in 1 cut, ZERO tools!)
    if lid in (29, 59, 89, 99):
        base["nameEn"] = f"Lv.{lid} Twin-Glass Fruit Vault"
        base["hintText"] = "劈开双铁板之间的悬臂梁！左右重铁球直落同时砸碎双斜玻璃水果仓！"
        base["hintTextEn"] = "Split the beam between steel shields — twin iron wrecking balls smash BOTH glass vaults!"
        base["hopperHeight"] = 680 if lid in (29, 59) else 820
        # Outer walls seal down to y=528; inner vault walls seal down to y=362 (touching slanted glass tops!)
        outer_h = 1240 if lid in (29, 59) else 1420
        outer_cy = 528 - outer_h * 0.5
        inner_h = 1060 if lid in (29, 59) else 1240
        inner_cy = 362 - inner_h * 0.5
        base["staticWalls"] = [
            {"x": 16, "y": outer_cy, "w": 14, "h": outer_h, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 404, "y": outer_cy, "w": 14, "h": outer_h, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 110, "y": inner_cy, "w": 12, "h": inner_h, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 310, "y": inner_cy, "w": 12, "h": inner_h, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Slick 33° vault floor ramps pouring BOTH shattered vaults straight into the central shredder!
            {"x": 74, "y": 514, "w": 152, "h": 14, "angleDeg": 33, "friction": 0.01, "role": "ramp"},
            {"x": 346, "y": 514, "w": 152, "h": 14, "angleDeg": -33, "friction": 0.01, "role": "ramp"},
        ]
        # Slanted crystal vault gates (top meets inner wall at x=110/310, bottom angles out into ironL/ironR drop path x=140/280!)
        base["glassWalls"] = [
            {"id": f"gL_{lid}", "x": 130, "y": 448, "w": 14, "h": 176, "angleDeg": -16, "breakSpeed": 1.6},
            {"id": f"gR_{lid}", "x": 290, "y": 448, "w": 14, "h": 176, "angleDeg": 16, "breakSpeed": 1.6},
        ]
        # Inner pegs at x=196 / x=224 leave wide open shafts so twin_hold halves flip away and ironL/ironR free-fall into gL/gR!
        base["pegs"] = [
            {"x": 196, "y": 190, "r": 7},
            {"x": 224, "y": 190, "r": 7},
        ]
        # Steel shields frame the cutting window cleanly without ever touching falling balls or fruits!
        base["steelPlates"] = [
            {"x": 154, "y": 88, "w": 44, "h": 10, "angleDeg": -18},
            {"x": 266, "y": 88, "w": 44, "h": 10, "angleDeg": 18},
        ]
        if has_windmill or lid == 99:
            base["windmills"].append({"id": f"wm_{lid}", "x": 210, "y": 606, "bladeLength": 52, "bladeWidth": 8, "angularSpeed": 1.8, "initialAngleDeg": 10})

        base["objects"] = [
            make_obj("ironL", 174, 130, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.01),
            make_obj("ironR", 246, 130, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.01),
            make_obj("twin_hold", 210, 166, 98, 28, "multi_layer", "polygon", poly_chamfer_rect(98, 28, 6), color_idx=1, friction=0.14),
        ]
        rows_n = 9 if lid in (29, 59) else 11
        def vt(r_i, c_i):
            if has_ice and r_i in (1, 4): return "frozen_shell"
            return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
        base["objects"] += make_poly_grid("vL", 2, rows_n, 63, 462, 38, 44, gap=1.5, start_color=lid, friction=0.08, type_fn=vt, shape_fn=lambda r_i, c_i: "oct")
        base["objects"] += make_poly_grid("vR", 2, rows_n, 357, 462, 38, 44, gap=1.5, start_color=lid + 2, friction=0.08, type_fn=vt, shape_fn=lambda r_i, c_i: "oct")
        return base

    # ⚖️ B. Twin Stacked Seesaw Iron-Ball Relay (Lv.26, Lv.73, Lv.79)
    if lid in (26, 73, 79):
        base["nameEn"] = f"Lv.{lid} Seesaw Iron-Ball Relay"
        base["hintText"] = "跷跷板铁球接力！切开左配重，跷跷板右倾送重铁球撞碎右侧玻璃仓！"
        base["hintTextEn"] = "Seesaw Iron-Ball Relay! Slice the left counterweight to tip the iron ball into the glass!"
        base["staticWalls"] = [
            {"x": 158, "y": 334, "w": 114, "h": 14, "angleDeg": 30, "friction": 0.01, "role": "ramp"},
            {"x": 274, "y": 140, "w": 14, "h": 420, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 402, "y": 200, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 340, "y": 496, "w": 140, "h": 14, "angleDeg": -28, "friction": 0.01, "role": "ramp"},
            {"x": 36, "y": 616, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ]
        # Left stopper peg holds seesaw level at idle; slicing left counterweight tips seesaw clockwise to launch iron ball!
        base["pegs"] = [{"x": 44, "y": 224, "r": 7}]
        base["seesaws"] = [
            {"id": f"ss_{lid}", "x": 110, "y": 210, "w": 146, "h": 12, "angleDeg": 0, "friction": 0.02}
        ]
        base["glassWalls"] = [
            {"id": f"g_{lid}", "x": 284, "y": 444, "w": 14, "h": 168, "angleDeg": -10, "breakSpeed": 1.8}
        ]
        if has_windmill:
            base["windmills"].append({"id": f"wm_{lid}", "x": 152, "y": 546, "bladeLength": 96, "bladeWidth": 10, "angularSpeed": 1.65, "initialAngleDeg": 20})
        base["objects"] = [
            make_obj("iron_ss", 154, 184, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.01, density=0.020),
            make_obj("cw_ss1", 56, 178, 56, 46, "multi_layer", "polygon", poly_chamfer_rect(56, 46, 7), color_idx=1, friction=0.22, density=0.0055),
            make_obj("cw_ss2", 56, 130, 44, 44, "sliceable", "polygon", poly_round(44, 44, 12), color_idx=2, friction=0.18, density=0.0032),
        ]
        base["objects"] += make_poly_grid(
            "ssv", 2, 7, 338, 456, 48, 50, gap=1.5, start_color=lid, friction=0.08,
            type_fn=lambda r_i, c_i: "frozen_shell" if (has_ice and r_i == 2) else ("jelly" if (r_i + c_i) % 2 == 0 else "sliceable"),
            shape_fn=lambda r_i, c_i: "oct",
        )
        if lid == 73:
            mirror_level(base)
        return base

    # 🎯 C. Pinball Elastic Bumper Bank-Shot (Lv.42, Lv.48, Lv.67, Lv.83)
    if lid in (42, 48, 67, 83):
        base["nameEn"] = f"Lv.{lid} Pinball Bumper Bank-Shot"
        base["hintText"] = "青色弹性反弹垫！切开上方托块，让重铁球高速弹射撞碎侧仓玻璃！"
        base["hintTextEn"] = "Elastic Bumper Bank-Shot! Drop the iron ball onto the cyan pad to smash the glass!"
        base["staticWalls"] = [
            {"x": 96, "y": 374, "w": 124, "h": 16, "angleDeg": 34, "friction": 0.01, "restitution": 0.94, "role": "bumper"},
            {"x": 244, "y": 140, "w": 14, "h": 420, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 402, "y": 200, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 332, "y": 496, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.02, "role": "ramp"},
            {"x": 36, "y": 616, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
        ]
        base["glassWalls"] = [
            {"id": f"gb_{lid}", "x": 258, "y": 444, "w": 14, "h": 168, "angleDeg": -10, "breakSpeed": 2.0}
        ]
        base["pegs"] = [{"x": 52, "y": 196, "r": 10}, {"x": 134, "y": 196, "r": 10}]
        if has_windmill:
            base["windmills"].append({"id": f"wm_{lid}", "x": 146, "y": 544, "bladeLength": 96, "bladeWidth": 10, "angularSpeed": 1.6, "initialAngleDeg": 15})
        if has_seesaw:
            base["seesaws"].append({"id": f"ss_{lid}", "x": 126, "y": 542, "w": 130, "h": 12, "angleDeg": 10, "friction": 0.03})
        base["objects"] = [
            make_obj("iron_bp", 93, 122, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.01),
            make_obj("bp_hold", 93, 163, 112, 42, "multi_layer", "polygon", poly_chamfer_rect(112, 42, 7), color_idx=2, friction=0.34),
        ]
        base["objects"] += make_poly_grid(
            "bpv", 2, 7, 326, 456, 52, 52, gap=1.0, start_color=lid, friction=0.14,
            shape_fn=lambda r_i, c_i: "oct" if r_i % 2 == 0 else shA,
        )
        if lid in (48, 83):
            mirror_level(base)
        return base

    # 🎡 D. Central Windmill Plinko & Twin-Cradle Drop (Lv.33, Lv.39, Lv.54, Lv.62, Lv.88, Lv.93)
    base["nameEn"] = f"Lv.{lid} Windmill Fruit Plinko"
    base["hintText"] = "旋转风车双吊篮！切开高空双水果吊篮，看圆果经风车弹射倾泻！"
    base["hintTextEn"] = "Windmill Plinko! Slice both upper fruit cradles to rain fruits across the blades!"
    base["staticWalls"] = [
        {"x": 40, "y": 584, "w": 116, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
        {"x": 380, "y": 584, "w": 116, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
    ]
    base["windmills"] = [
        {"id": f"wmC_{lid}", "x": 210, "y": 484 if lid in (54, 62) else 462, "bladeLength": 124, "bladeWidth": 12, "angularSpeed": 1.65 if lid % 2 == 1 else -1.65, "initialAngleDeg": 15}
    ]
    base["pegs"] = [
        {"x": 48, "y": 334, "r": 10}, {"x": 168, "y": 334, "r": 10},
        {"x": 252, "y": 334, "r": 10}, {"x": 372, "y": 334, "r": 10},
    ]
    if has_steel:
        base["steelPlates"] = [
            {"x": 108, "y": 112, "w": 76, "h": 12, "angleDeg": -16},
            {"x": 312, "y": 112, "w": 76, "h": 12, "angleDeg": 16},
        ]
    base["objects"] = [
        make_obj("crL_b", 108, 302, 150, 38, "multi_layer", "polygon", poly_chamfer_rect(150, 38, 8), color_idx=0, friction=0.30),
        make_obj("crR_b", 312, 302, 150, 38, "multi_layer", "polygon", poly_chamfer_rect(150, 38, 8), color_idx=2, friction=0.30),
    ]
    def pl_t(r_i, c_i):
        if has_hard and r_i == 2 and c_i == 0: return "hard_shell"
        if has_ice and r_i == 1: return "frozen_shell"
        return "jelly" if (r_i + c_i) % 2 == 0 else "sliceable"
    base["objects"] += make_poly_grid("plL", 2, 3, 108, 280, 54, 52, gap=1.0, start_color=lid, friction=0.16, type_fn=pl_t, shape_fn=lambda r_i, c_i: "oct")
    base["objects"] += make_poly_grid("plR", 2, 3, 312, 280, 54, 52, gap=1.0, start_color=lid + 2, friction=0.16, type_fn=pl_t, shape_fn=lambda r_i, c_i: shA if r_i == 2 else "oct")
    if lid in (54, 62):
        # Central glass skylight directly beneath iron ball & ABOVE the windmill — guaranteed 1-cut shatter before blades!
        base["glassWalls"] = [
            {"id": f"gC_{lid}", "x": 210, "y": 388, "w": 176, "h": 14, "angleDeg": 0, "breakSpeed": 1.6},
        ]
        base["objects"].append(make_obj("ir_pl", 210, 198, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.02))
        base["pegs"].append({"x": 210, "y": 252, "r": 9})
        base["objects"].append(make_obj("ir_pl_h", 210, 230, 52, 24, "multi_layer", "polygon", poly_chamfer_rect(52, 24, 5), color_idx=1, friction=0.22))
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
        if otype in ("iron_core", "hard_shell", "frozen_shell", "hazard", "tnt"):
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
            or oid.startswith(("plug", "cant_beam", "arch", "melon_hold", "c_base", "base", "db_", "v12_0", "wm_", "beam", "hold", "top_cap", "gold_bridge", "mid_plug", "tnt_hold"))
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

            if o.get("isGoldenCore"):
                fkind = "watermelon" if lid == 12 else "orange"
                o["layers"] = FRUIT_BASE_COLORS[fkind]
            else:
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
