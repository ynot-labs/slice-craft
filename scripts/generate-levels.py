#!/usr/bin/env python3
"""
Slice Craft — 50-Level Handcrafted Zero-Duplicate Placement-Art Campaign Generator
- 5 Chapters × 10 Levels = 50 100%-individually handcrafted levels (ZERO template clones!)
- 10 Juicy Release / Bonus cadence beats (Lv.4, 10, 15, 20, 25, 30, 35, 40, 45, 50)
- 6 Physically-Entangled NO BOMB contraptions (Lv.16, 22, 27, 34, 42, 48)
- 4 Distinct Golden Crown Express architectures (Lv.12, 24, 36, 46)
- Honest TNT physics (ZERO sliceable planks under TNT on Lv.14; open-air direct hits & striker anvils)
- Faceless realistic round fruits + universal soft rounded geometry + zero sharp plain rects
"""
import copy
import json
import math
from collections import Counter

PAL = ["#FF9FF3", "#FECA57", "#48DBFB", "#1DD1A1"]
THEMES = ["jelly", "macaron", "cake", "watermelon"]

ROUND_FRUITS = ("watermelon", "orange", "lemon", "kiwi", "dragonfruit")
FRUIT_BASE_COLORS = {
    "watermelon": ["#FF3B5C", "#22C55E"],
    "orange": ["#FF8800", "#FFD480"],
    "lemon": ["#FFE047", "#FFF6B8"],
    "kiwi": ["#8CE619", "#65A30D"],
    "dragonfruit": ["#FF1E8E", "#FFF5FA"],
}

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
    6: [
        ["#FF2E63", "#FFD166"],
        ["#06D6A0", "#D9FFF5"],
        ["#118AB2", "#B8ECFF"],
        ["#FF7F11", "#FFE5B4"],
        ["#8338EC", "#E2CFFF"],
        ["#FF006E", "#FFC2DC"],
    ],
    7: [
        ["#FF6B2B", "#FFE047"],
        ["#8CE619", "#E8FFA6"],
        ["#FF1E8E", "#FFC2E2"],
        ["#00D4FF", "#C2F5FF"],
        ["#9B51FF", "#E2CEFF"],
        ["#FF9F1A", "#FFF0B3"],
    ],
}

JUICY_LEVEL_IDS = {4, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65}
STRICT_CUT_IDS = {14, 19, 24, 29, 34, 39, 44, 49, 51, 52, 53, 54, 56, 57, 58, 59, 61, 62, 63, 64}
BENCHMARK_IDS = {1, 4, 10, 14, 19, 24, 29, 34, 39, 44, 49, 54, 59, 64, 65}


# --- Convex Polygon Vertex Helpers ---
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


def poly_round(w: float, h: float, sides: int = 12):
    rx, ry = w * 0.5, h * 0.5
    step = (2.0 * math.pi) / sides
    y_scale = 1.0 / math.cos(step * 0.5)
    verts = []
    for k in range(sides):
        a = -math.pi * 0.5 + (k + 0.5) * step
        verts.append({
            "x": round(math.cos(a) * rx, 2),
            "y": round(math.sin(a) * ry * y_scale, 2),
        })
    return verts


def poly_chamfer_rect(w: float, h: float, cut: float = 8.0):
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
    friction=0.22,
    is_target=True,
    r=None,
    theme=None,
    is_golden_core=False,
    blast_radius=None,
    detonate_speed=None,
    density=None,
):
    c1 = PAL[color_idx % len(PAL)]
    c2 = PAL[(color_idx + 1) % len(PAL)]
    if theme is None:
        theme = THEMES[color_idx % len(THEMES)]
    if density is None:
        if otype == "iron_core":
            density = 0.015
        elif otype in ("hard_shell", "frozen_shell"):
            density = 0.004
        elif otype == "tnt":
            density = 0.0055
        elif otype == "hazard":
            density = 0.005
        else:
            density = 0.0022

    if otype == "iron_core":
        layers = ["#323A46", "#5E6B7E"]
    elif otype == "hard_shell":
        layers = ["#6B7280", "#9CA3AF"]
    elif otype == "frozen_shell":
        layers = ["#7DD3FC", "#E0F2FE"]
    elif otype == "tnt":
        layers = ["#EF4444", "#FDE047"]
    elif otype == "hazard":
        layers = ["#1F2937", "#EF4444"]
    else:
        layers = [c1, c2]

    obj = {
        "id": oid,
        "type": otype,
        "shape": shape,
        "x": round(x, 2),
        "y": round(y, 2),
        "w": round(w, 2),
        "h": round(h, 2),
        "r": r,
        "angleDeg": round(angle_deg, 2),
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


def make_fruit(oid: str, x: float, y: float, d: float = 42, color_idx=0, friction=0.06, is_golden=False, otype="sliceable", is_target=True):
    return make_obj(
        oid, x, y, d, d, otype=otype, shape="polygon", vertices=poly_round(d, d, 12),
        color_idx=color_idx, friction=friction, is_golden_core=is_golden, is_target=is_target
    )


def make_slab(oid: str, x: float, y: float, w: float, h: float, angle_deg=0.0, color_idx=0, friction=0.22, otype="multi_layer", is_target=True, density=None):
    kw = {"density": density} if density is not None else {}
    return make_obj(
        oid, x, y, w, h, otype=otype, shape="polygon", vertices=poly_chamfer_rect(w, h, min(8.0, h * 0.25)),
        angle_deg=angle_deg, color_idx=color_idx, friction=friction, is_target=is_target, **kw
    )


def make_poly_grid(
    prefix,
    cols,
    rows_n,
    center_x,
    bottom_y,
    bw,
    bh,
    gap=1.5,
    start_color=0,
    friction=0.14,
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
            sh = shape_fn(r, c) if shape_fn else "round"
            if sh == "hex":
                verts, shape_name = poly_hexagon(bw, bh), "polygon"
            elif sh == "oct":
                verts, shape_name = poly_octagon(bw, bh), "polygon"
            elif sh == "trap":
                verts, shape_name = poly_trapezoid(bw * 0.72, bw, bh), "polygon"
            elif sh == "tri":
                verts, shape_name = poly_triangle(bw, bh, "up"), "polygon"
            elif sh == "diamond":
                verts, shape_name = poly_diamond(bw, bh), "polygon"
            elif sh == "pent":
                verts, shape_name = poly_pentagon(bw, bh), "polygon"
            else:
                verts, shape_name = poly_round(bw, bh, 12), "polygon"
            objs.append(
                make_obj(
                    f"{prefix}_{r}_{c}", cx, cy, bw, bh, otype=otype, shape=shape_name,
                    vertices=verts, color_idx=r + c + start_color, friction=friction
                )
            )
    return objs


def make_level_shell(
    lid: int,
    name: str,
    name_en: str,
    difficulty: str,
    archetype: str,
    max_cuts: int,
    hint: str,
    hint_en: str,
    *,
    win_percent: int = 90,
    win_rule: str = "percent",
    hopper_height: int = 0,
    static_walls=None,
    steel_plates=None,
    glass_walls=None,
    pegs=None,
    seesaws=None,
    windmills=None,
    squeeze_walls=None,
    ropes=None,
    buttons=None,
    gates=None,
    objects=None,
    tutorial_guide=None,
    strict_cuts: bool = False,
):
    lv = {
        "id": lid,
        "chapter": (lid - 1) // 10 + 1,
        "name": name,
        "nameEn": name_en,
        "difficulty": difficulty,
        "archetype": archetype,
        "maxCuts": max_cuts,
        "winPercent": win_percent,
        "winRule": win_rule,
        "hopperHeight": hopper_height,
        "isBenchmark": lid in BENCHMARK_IDS,
        "hintText": hint,
        "hintTextEn": hint_en,
        "staticWalls": static_walls or [],
        "steelPlates": steel_plates or [],
        "glassWalls": glass_walls or [],
        "pegs": pegs or [],
        "seesaws": seesaws or [],
        "windmills": windmills or [],
        "squeezeWalls": squeeze_walls or [],
        "ropes": ropes or [],
        "buttons": buttons or [],
        "gates": gates or [],
        "objects": objects or [],
    }
    if strict_cuts:
        lv["strictCuts"] = True
    if tutorial_guide:
        lv["tutorialGuide"] = tutorial_guide
    return lv


def std_funnels(y=624):
    return [
        {"x": 34, "y": y, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        {"x": 386, "y": y, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
    ]


# =====================================================================
# CHAPTER 1 (Lv.1 - Lv.10): SWEET ATELIER — SCULPTURAL FOUNDATIONS
# =====================================================================

def lv_01():
    objs = [make_slab("b1", 210, 509, 220, 44, color_idx=0, friction=0.30)]
    objs += make_poly_grid("b", 4, 4, 210, 486, 48, 38, gap=1.5, start_color=1, friction=0.16, shape_fn=lambda r, c: "round")
    return make_level_shell(
        1, "甜蜜高塔初体验", "Sweet Tower Intro", "normal", "avalanche", 3,
        "斜切居中底座，整座鲜果塔瞬间坍塌入机！", "Slice the base cake to drop the fruit stack!",
        static_walls=[{"x": 210, "y": 540, "w": 76, "h": 16, "angleDeg": 0, "friction": 0.04, "role": "pedestal"}] + std_funnels(620),
        objects=objs,
        tutorial_guide={
            "from": {"x": 148, "y": 476}, "to": {"x": 272, "y": 536},
            "calloutTextEn": "Swipe across the base cake!",
            "calloutTextZh": "划动切开底座蛋糕，让鲜果滑入粉碎机！",
            "calloutPos": {"x": 210, "y": 210},
        },
    )


def lv_02():
    objs = [
        make_slab("cant_beam", 172, 504, 210, 34, color_idx=1, friction=0.34),
        make_obj("anc_1", 116, 462, 56, 48, "sliceable", "polygon", poly_pentagon(56, 48), color_idx=0, friction=0.30),
        make_obj("anc_2", 116, 413, 56, 48, "jelly", "polygon", poly_pentagon(56, 48), color_idx=2, friction=0.30),
        make_obj("anc_3", 116, 364, 56, 48, "sliceable", "polygon", poly_pentagon(56, 48), color_idx=3, friction=0.30),
        make_fruit("rw_1", 192, 462, 46, color_idx=2, friction=0.18),
        make_fruit("rw_2", 248, 462, 46, color_idx=3, friction=0.18),
        make_obj("rw_3", 220, 414, 104, 46, "multi_layer", "polygon", poly_trapezoid(74, 104, 46), color_idx=0, friction=0.22),
        make_obj("rw_4", 220, 366, 60, 46, "jelly", "polygon", poly_pentagon(60, 46), color_idx=1, friction=0.22),
    ]
    return make_level_shell(
        2, "左崖悬臂挑台", "Left-Cliff Cantilever", "normal", "avalanche", 3,
        "左崖不对称悬臂！切开悬空长梁打破力矩平衡！", "Left-cliff cantilever! Slice the overhanging beam!",
        static_walls=[
            {"x": 112, "y": 530, "w": 42, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            {"x": 36, "y": 620, "w": 110, "h": 14, "angleDeg": 32, "friction": 0.02, "role": "funnel"},
            {"x": 384, "y": 620, "w": 110, "h": 14, "angleDeg": -32, "friction": 0.02, "role": "funnel"},
        ],
        objects=objs,
    )


def lv_03():
    objs = [
        make_obj("arch_L", 122, 476, 84, 44, "multi_layer", "polygon", poly_trapezoid(68, 84, 44), color_idx=0, friction=0.30),
        make_obj("arch_R", 298, 476, 84, 44, "multi_layer", "polygon", poly_trapezoid(68, 84, 44), color_idx=2, friction=0.30),
        make_slab("arch_bridge", 210, 434, 240, 36, color_idx=1, friction=0.28),
        make_obj("hex_L", 150, 392, 58, 44, "jelly", "polygon", poly_hexagon(58, 44), color_idx=2, friction=0.22),
        make_obj("hex_C", 210, 392, 58, 44, "sliceable", "polygon", poly_hexagon(58, 44), color_idx=3, friction=0.22),
        make_obj("hex_R", 270, 392, 58, 44, "jelly", "polygon", poly_hexagon(58, 44), color_idx=0, friction=0.22),
        make_obj("top_C", 210, 344, 108, 48, "multi_layer", "polygon", poly_trapezoid(62, 108, 48), color_idx=1, friction=0.22),
    ]
    return make_level_shell(
        3, "罗马拱门拱心石", "Roman Keystone Arch", "normal", "avalanche", 3,
        "跨谷拱门！竖切中轴拱桥，双侧墩台同步塌方！", "Spanning arch bridge! Split the center beam!",
        static_walls=[
            {"x": 116, "y": 506, "w": 56, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            {"x": 304, "y": 506, "w": 56, "h": 16, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
        ] + std_funnels(624),
        objects=objs,
    )


def lv_04():
    objs = [
        make_slab("l1", 210, 517, 220, 48, color_idx=0, friction=0.26),
        make_slab("l2", 210, 468, 210, 48, color_idx=1, friction=0.26, otype="jelly"),
        make_slab("l3", 210, 419, 200, 48, color_idx=2, friction=0.26),
        make_slab("l4", 210, 370, 190, 48, color_idx=3, friction=0.26, otype="jelly"),
        make_slab("l5", 210, 321, 180, 48, color_idx=0, friction=0.26),
        make_slab("l6", 210, 272, 170, 48, color_idx=1, friction=0.26, otype="jelly"),
    ]
    return make_level_shell(
        4, "六层彩虹软陶斩", "Rainbow 6-Layer Carve", "normal", "asmr_carve", 4,
        "爆汁爽切！从顶到底一刀连穿6层彩虹软陶！", "JUICY CARVE! Slice straight top-to-bottom through all 6 layers!",
        static_walls=[{"x": 210, "y": 550, "w": 50, "h": 16, "angleDeg": 0, "friction": 0.04, "role": "pedestal"}] + std_funnels(630),
        objects=objs,
        tutorial_guide={
            "from": {"x": 210, "y": 230}, "to": {"x": 210, "y": 552},
            "calloutTextEn": "One straight vertical slash through all 6!",
            "calloutTextZh": "一刀从顶到底连穿 6 层彩虹塔！",
            "calloutPos": {"x": 210, "y": 170},
        },
    )


def lv_05():
    objs = [make_obj("plug5", 268, 412, 206, 42, "multi_layer", "polygon", poly_trapezoid(194, 206, 42), color_idx=1, friction=0.28)]
    objs += make_poly_grid("oct5", 3, 7, 268, 390, 56, 56, gap=2.0, start_color=0, friction=0.14, shape_fn=lambda r, c: "round")
    return make_level_shell(
        5, "右侧偏置鲜果仓", "Right-Chute Fruit Flood", "normal", "hopper_overflow", 3,
        "顶部 ▼ 显示屏外余量！切开右侧底塞顺斜坡泄洪！", "Off-center right hopper! Cut the bottom plug!",
        hopper_height=420,
        static_walls=[
            {"x": 148, "y": -60, "w": 16, "h": 1000, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 388, "y": -60, "w": 16, "h": 1040, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 348, "y": 540, "w": 124, "h": 16, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            {"x": 64, "y": 585, "w": 140, "h": 16, "angleDeg": 30, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 182, "y": 445, "r": 10}, {"x": 354, "y": 445, "r": 10}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 262, "y": 366}, "to": {"x": 274, "y": 452},
            "calloutTextEn": "Blocks above screen! Cut the right chute plug!",
            "calloutTextZh": "顶部 ▼ 显示屏外余量！切开右侧底塞泄洪！",
            "calloutPos": {"x": 210, "y": 145},
        },
    )


def lv_06():
    objs = [
        make_obj("iron1", 76, 119, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
        make_slab("melon_hold", 76, 161, 112, 44, color_idx=3, friction=0.34),
        make_slab("c_base", 321.8, 445.8, 96, 36, angle_deg=-28, color_idx=1, friction=0.06),
    ]
    objs += make_poly_grid("g6", 2, 6, 314, 405, 50, 50, gap=2.0, start_color=0, friction=0.12, shape_fn=lambda r, c: "round")
    return make_level_shell(
        6, "斜坡铁球破玻璃", "Iron Ball Glass Smash", "normal", "contraption_hybrid", 3,
        "切开托块释放重铁球，沿32°斜坡撞碎玻璃放行鲜果！", "Slice the holder to roll the iron ball through the glass gate!",
        static_walls=[
            {"x": 88, "y": 324, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "ramp"},
            {"x": 220, "y": 102, "w": 14, "h": 460, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 402, "y": 190, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 328, "y": 472, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.01, "role": "ramp"},
            {"x": 32, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[{"id": "g1", "x": 248, "y": 424, "w": 14, "h": 166, "angleDeg": -12, "breakSpeed": 2.4}],
        pegs=[{"x": 34, "y": 195, "r": 11}, {"x": 118, "y": 195, "r": 11}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 40, "y": 136}, "to": {"x": 112, "y": 188},
            "calloutTextEn": "Drop the iron ball to smash the glass!",
            "calloutTextZh": "切开托块放铁球，撞碎玻璃放行鲜果！",
            "calloutPos": {"x": 220, "y": 95},
        },
    )


def lv_07():
    objs = [make_slab("k1", 210, 437, 234, 46, color_idx=1, friction=0.26)]
    objs += make_poly_grid("s", 4, 4, 210, 412, 50, 46, gap=2.0, start_color=0, friction=0.14, shape_fn=lambda r, c: "round")
    return make_level_shell(
        7, "双向液压挤牙膏", "Hydraulic Squeeze Press", "normal", "active_squeeze", 3,
        "两侧液压板正在夹紧！切开底部软塞让鲜果高速挤出！", "Twin pistons are squeezing! Cut the bottom plug to launch!",
        static_walls=[
            {"x": 58, "y": 570, "w": 150, "h": 14, "angleDeg": 30, "friction": 0.01, "role": "funnel"},
            {"x": 362, "y": 570, "w": 150, "h": 14, "angleDeg": -30, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 115, "y": 472, "r": 11}, {"x": 305, "y": 472, "r": 11}],
        squeeze_walls=[
            {"side": "left", "x": 64, "y": 305, "w": 24, "h": 300, "angleDeg": -5, "targetX": 148, "speed": 0.45, "maxPressure": 18, "trigger": "on_start"},
            {"side": "right", "x": 356, "y": 305, "w": 24, "h": 300, "angleDeg": 5, "targetX": 272, "speed": 0.45, "maxPressure": 18, "trigger": "on_start"},
        ],
        objects=objs,
    )


def lv_08():
    # JUICY DOMINO SKY-AVALANCHE (55 fruits/blocks, towers overflow above top of screen!):
    # Three stepped domino bases aligned along a clean diagonal so 1 sweeping cut unleashes all 3 sky towers!
    objs = []
    peds = [
        {"x": 86, "y": 536, "w": 24, "h": 12, "angleDeg": 0, "friction": 0.02, "role": "pedestal"},
        {"x": 210, "y": 496, "w": 24, "h": 12, "angleDeg": 0, "friction": 0.02, "role": "pedestal"},
        {"x": 334, "y": 456, "w": 24, "h": 12, "angleDeg": 0, "friction": 0.02, "role": "pedestal"},
    ]
    for ti, (cx, py, rows_n) in enumerate([(86, 529, 7), (210, 489, 10), (334, 449, 12)]):
        objs.append(make_obj(f"db_{ti}", cx, py - 16, 98, 30, "multi_layer", "polygon", poly_trapezoid(90, 98, 30), color_idx=ti, friction=0.22))
        objs += make_poly_grid(
            f"dt_{ti}", 2, rows_n, cx, py - 32, 46, 46, gap=1.5, start_color=ti + 1, friction=0.10,
            shape_fn=lambda ri, ci: "round",
        )
    return make_level_shell(
        8, "多米诺天降三塔", "61-Fruit Sky Domino Avalanche", "bonus", "avalanche", 6,
        "爆汁多米诺！一刀斜切三塔，屏外鲜果连环雪崩！", "JUICY DOMINO! Diagonal-slice all 3 sky-high fruit towers!",
        hopper_height=420,
        static_walls=peds + [
            {"x": 12, "y": -90, "w": 12, "h": 920, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 408, "y": -90, "w": 12, "h": 920, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        ] + std_funnels(626),
        objects=objs,
    )


def lv_09():
    # Brand-new Lv.9: Steel Roof Umbrella & Twin Soft Pillars (ZERO resemblance to Lv.5!)
    objs = [
        make_slab("umb_L", 136, 488, 38, 66, color_idx=0, friction=0.22, otype="jelly"),
        make_slab("umb_R", 284, 488, 38, 66, color_idx=2, friction=0.22, otype="jelly"),
        make_slab("umb_deckL", 162, 438, 96, 28, color_idx=1, friction=0.20),
        make_slab("umb_deckR", 258, 438, 96, 28, color_idx=3, friction=0.20),
    ]
    for idx, x in enumerate([138, 186, 234, 282]):
        objs.append(make_fruit(f"uf0_{idx}", x, 398, 44, color_idx=idx, friction=0.06))
    for idx, x in enumerate([162, 210, 258]):
        objs.append(make_fruit(f"uf1_{idx}", x, 354, 44, color_idx=idx + 1, friction=0.06))
    for idx, x in enumerate([186, 234]):
        objs.append(make_fruit(f"uf2_{idx}", x, 310, 44, color_idx=idx + 2, friction=0.06))
    return make_level_shell(
        9, "防切铁伞·绕底切柱", "Steel Umbrella Pillars", "hard", "contraption_hybrid", 3,
        "顶部防切铁伞会弹开刀光！从铁伞下方横切两根软柱放倒果堆！", "Steel umbrella blocks top cuts! Slice the two jelly legs underneath!",
        static_walls=std_funnels(624),
        steel_plates=[
            {"x": 148, "y": 244, "w": 138, "h": 14, "angleDeg": -24},
            {"x": 272, "y": 244, "w": 138, "h": 14, "angleDeg": 24},
        ],
        pegs=[{"x": 136, "y": 530, "r": 9}, {"x": 284, "y": 530, "r": 9}],
        objects=objs,
    )


def lv_10():
    objs = [make_slab("plug1", 210, 417, 236, 46, color_idx=1, friction=0.24)]
    objs += make_poly_grid("h10", 3, 12, 210, 392, 68, 68, gap=2.0, start_color=0, friction=0.10, shape_fn=lambda r, c: "round")
    return make_level_shell(
        10, "甜蜜大坝狂欢泄洪", "Grand Floodgate Bonus", "bonus", "hopper_overflow", 5,
        "章节狂欢！一刀切开大坝闸板，36颗巨型鲜果两屏泄洪！", "BONUS FLOOD! Cut the dam plug to unleash 36 giant fruits!",
        hopper_height=740,
        static_walls=[
            {"x": 44, "y": -185, "w": 16, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 376, "y": -185, "w": 16, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 72, "y": 512, "w": 102, "h": 16, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 348, "y": 512, "w": 102, "h": 16, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 104, "y": 452, "r": 10}, {"x": 316, "y": 452, "r": 10}],
        objects=objs,
    )


# =====================================================================
# CHAPTER 2 (Lv.11 - Lv.20): CONTRAPTION WORKSHOP
# =====================================================================

def lv_11():
    objs = [make_obj("iron11", 74, 318, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01)]
    objs += make_poly_grid("v11", 2, 7, 318, 452, 46, 46, gap=2.0, start_color=1, friction=0.10, shape_fn=lambda r, c: "round")
    return make_level_shell(
        11, "绳索摆锤破玻璃", "Rope Pendulum Smash", "hard", "active_squeeze", 3,
        "剪断左侧拉绳！重铁摆锤荡起撞碎玻璃墙，液压推进满仓鲜果！", "Snip the left tether! The iron pendulum smashes the glass wall!",
        static_walls=[
            {"x": 224, "y": 110, "w": 14, "h": 420, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 400, "y": 180, "w": 14, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 328, "y": 496, "w": 152, "h": 14, "angleDeg": -28, "friction": 0.01, "role": "ramp"},
            {"x": 34, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[{"id": "g11", "x": 248, "y": 414, "w": 14, "h": 168, "angleDeg": -8, "breakSpeed": 2.2}],
        squeeze_walls=[{"side": "right", "x": 382, "y": 300, "w": 18, "h": 260, "angleDeg": 0, "targetX": 322, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}],
        ropes=[
            {"id": "r11_tether", "anchorX": 20, "anchorY": 318, "targetId": "iron11", "color": "#FF9F1C"},
            {"id": "r11_swing", "anchorX": 202, "anchorY": 236, "targetId": "iron11", "color": "#F59E0B"},
        ],
        objects=objs,
        tutorial_guide={
            "from": {"x": 42, "y": 274}, "to": {"x": 42, "y": 362},
            "calloutTextEn": "Snip the left rope to swing the wrecking ball!",
            "calloutTextZh": "剪断左绳放摆锤，荡碎右侧玻璃门！",
            "calloutPos": {"x": 195, "y": 145},
        },
    )


def lv_12():
    objs = [
        make_slab("v12_0", 296, 412, 26, 76, angle_deg=24, color_idx=0, friction=0.12),
        make_fruit("gold12", 142, 316, 48, color_idx=0, friction=0.04, is_golden=True),
        make_fruit("dec12_1", 196, 342, 46, color_idx=1, friction=0.06),
        make_fruit("dec12_2", 248, 368, 46, color_idx=2, friction=0.06),
        make_fruit("dec12_3", 92, 290, 44, color_idx=3, friction=0.06),
    ]
    return make_level_shell(
        12, "皇冠金果速降通道", "Golden Crown Express", "normal", "avalanche", 3,
        "皇冠模式！只需将带皇冠的金色大果送进粉碎机即可秒胜！", "KING MODE! Drop the Golden Crown fruit into the shredder to win!",
        win_percent=100, win_rule="golden_core",
        static_walls=[
            {"x": 176, "y": 374, "w": 286, "h": 14, "angleDeg": 24, "friction": 0.008, "role": "ramp"},
            {"x": 204, "y": 282, "w": 240, "h": 12, "angleDeg": 24, "friction": 0.008, "role": "hopper_wall"},
            {"x": 388, "y": 546, "w": 110, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            {"x": 32, "y": 622, "w": 90, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 318, "y": 438, "r": 9}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 266, "y": 396}, "to": {"x": 326, "y": 424},
            "calloutTextEn": "Cut the stopper to drop the Golden King!",
            "calloutTextZh": "切开挡块，把皇冠金果送进粉碎机即可秒胜！",
            "calloutPos": {"x": 210, "y": 155},
        },
    )


def lv_13():
    # Center Spinning 4-Blade Windmill Pinwheel Cradle!
    objs = [
        make_slab("wm13_plug", 210, 292, 168, 30, color_idx=2, friction=0.22),
    ]
    objs += make_poly_grid("f13", 3, 4, 210, 274, 44, 44, gap=2.0, start_color=1, friction=0.06, shape_fn=lambda r, c: "round")
    return make_level_shell(
        13, "风车拨果大转盘", "Center Pinwheel Mill", "normal", "contraption_hybrid", 3,
        "中央旋转风车会自动拨果入机！切开上方横板让鲜果落进风车叶！", "Cut the top tray to shower fruits into the spinning windmill!",
        static_walls=[
            {"x": 92, "y": 216, "w": 14, "h": 180, "angleDeg": -20, "friction": 0.01, "role": "hopper_wall"},
            {"x": 328, "y": 216, "w": 14, "h": 180, "angleDeg": 20, "friction": 0.01, "role": "hopper_wall"},
            {"x": 42, "y": 592, "w": 124, "h": 14, "angleDeg": 34, "friction": 0.01, "role": "funnel"},
            {"x": 378, "y": 592, "w": 124, "h": 14, "angleDeg": -34, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 132, "y": 318, "r": 8}, {"x": 288, "y": 318, "r": 8}],
        windmills=[{"id": "wm13_1", "x": 210, "y": 456, "bladeLength": 168, "bladeWidth": 14, "angularSpeed": 1.7, "initialAngleDeg": 15}],
        objects=objs,
    )


def lv_14():
    # REDESIGNED Lv.14! Hanging-Rope TNT directly above an Open V-Bowl Stone Dam (ZERO sliceable plank under TNT!)
    # Snip the single orange rope -> TNT free-falls cleanly onto twin hard_shell stone plugs -> honest direct-hit boom -> 100% V-bowl pour!
    objs = [
        make_obj("tnt14", 210, 174, 42, 42, "tnt", "circle", r=21, is_target=False, friction=0.01, blast_radius=106, detonate_speed=1.3),
        make_obj("stone14_L", 174, 468, 66, 36, "hard_shell", "polygon", poly_chamfer_rect(66, 36, 7), color_idx=1, is_target=False, friction=0.30),
        make_obj("stone14_R", 246, 468, 66, 36, "hard_shell", "polygon", poly_chamfer_rect(66, 36, 7), color_idx=2, is_target=False, friction=0.30),
    ]
    # Left & Right wing fruit cascades cleanly aligned along the 34° V-Bowl ramps (zero overlaps, open center drop lane!)
    aL = math.radians(34)
    for i, (s, n) in enumerate([(-58, 30), (-12, 30), (34, 30), (-35, 74), (11, 74), (-12, 118)]):
        fx = 82 + s * math.cos(aL) + n * math.sin(aL)
        fy = 408 + s * math.sin(aL) - n * math.cos(aL)
        objs.append(make_fruit(f"vf14L_{i}", fx, fy, 40, color_idx=i, friction=0.05))
    aR = math.radians(-34)
    for i, (s, n) in enumerate([(58, 30), (12, 30), (-34, 30), (35, 74), (-11, 74), (12, 118)]):
        fx = 338 + s * math.cos(aR) + n * math.sin(aR)
        fy = 408 + s * math.sin(aR) - n * math.cos(aR)
        objs.append(make_fruit(f"vf14R_{i}", fx, fy, 40, color_idx=i + 2, friction=0.05))
    return make_level_shell(
        14, "悬绳TNT·V碗爆石闸", "Rope TNT V-Bowl Dam", "hard", "contraption_hybrid", 3,
        "剪断中轴吊绳！TNT高空直落砸爆V碗底部双石闸，左右鲜果汇流入机！", "Snip the rope! Drop TNT straight onto the twin stone plugs at the V-bowl base!",
        static_walls=[
            {"x": 82, "y": 408, "w": 168, "h": 14, "angleDeg": 34, "friction": 0.008, "role": "ramp"},
            {"x": 338, "y": 408, "w": 168, "h": 14, "angleDeg": -34, "friction": 0.008, "role": "ramp"},
            {"x": 34, "y": 620, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 386, "y": 620, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 152, "y": 496, "r": 9}, {"x": 268, "y": 496, "r": 9}],
        ropes=[{"id": "r14_tnt", "anchorX": 210, "anchorY": 96, "targetId": "tnt14", "color": "#FF6B2B"}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 168, "y": 134}, "to": {"x": 252, "y": 134},
            "calloutTextEn": "Snip the rope to drop TNT onto the stone plugs!",
            "calloutTextZh": "剪断吊绳，让TNT高空直砸V碗石闸！",
            "calloutPos": {"x": 210, "y": 244},
        },
    )


def lv_15():
    # JUICY RELEASE #1 (right after Lv.14 Giant Fruit Spike): Twin Sky-Spires (40 fruits pouring from off-screen!)
    objs = [
        make_slab("tray15_L", 114, 386, 114, 20, color_idx=0, friction=0.12, is_target=False),
        make_slab("tray15_R", 306, 346, 114, 20, color_idx=2, friction=0.12, is_target=False),
    ]
    # 2 cols × 10 rows × 44px = 458px tall -> top 4 rows sit HIDDEN above screen (y = -85..0) and pour nonstop!
    objs += make_poly_grid("j15L", 2, 10, 114, 372, 44, 44, gap=2.0, start_color=0, friction=0.02, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("j15R", 2, 10, 306, 332, 44, 44, gap=2.0, start_color=2, friction=0.02, shape_fn=lambda r, c: "round")
    return make_level_shell(
        15, "通天双子鲜果塔", "Twin 40-Fruit Sky Spires", "normal", "hopper_overflow", 5,
        "爆汁泄洪！双塔40颗鲜果藏于屏外，一斩倾天而降！", "JUICY FLOOD! 40 fruits packed off-screen in twin spires — slash both loose!",
        hopper_height=420,
        static_walls=[
            # Twin tall vertical chutes extending way above top of screen (stop above trays for zero snag!)
            {"x": 42, "y": -5, "w": 12, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 186, "y": -5, "w": 12, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 234, "y": -45, "w": 12, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 378, "y": -45, "w": 12, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 66, "y": 406, "r": 5}, {"x": 162, "y": 406, "r": 5},
            {"x": 258, "y": 366, "r": 5}, {"x": 354, "y": 366, "r": 5},
        ],
        objects=objs,
    )


def lv_16():
    # VERIFIED ENTANGLED NO BOMB: Seesaw Counterweight Bomb Sorter!
    objs = [
        make_obj("iron16", 238, 250, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
        make_obj("haz16", 270, 412, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.015),
        make_obj("prop16_L", 126, 476, 36, 52, "sliceable", "polygon", poly_chamfer_rect(36, 52, 6), color_idx=0, friction=0.32, is_target=False),
        make_fruit("sf16_0", 104, 412, 42, color_idx=1, friction=0.06),
        make_fruit("sf16_1", 148, 412, 42, color_idx=2, friction=0.06),
        make_fruit("sf16_2", 104, 368, 42, color_idx=3, friction=0.06),
        make_fruit("sf16_3", 148, 368, 42, color_idx=0, friction=0.06),
    ]
    return make_level_shell(
        16, "天平重锤·先排雷再放果", "Seesaw Counterweight Sorter", "hard", "contraption_hybrid", 3,
        "禁落排雷！先将炸弹送入右侧安全兜，再放鲜果",
        "NO BOMB! Tip the bomb into the right safety pocket before releasing fruits!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 366, "y": 564, "w": 84, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 324, "y": 544, "w": 12, "h": 44, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 408, "y": 494, "w": 12, "h": 144, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 34, "y": 622, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 126, "y": 510, "r": 10}],
        seesaws=[{"id": "ss16_1", "x": 210, "y": 442, "w": 224, "h": 14, "angleDeg": 0, "friction": 0.01}],
        ropes=[{"id": "r16_iron", "anchorX": 238, "anchorY": 136, "targetId": "iron16", "color": "#FF9F1C"}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 204, "y": 192}, "to": {"x": 272, "y": 192},
            "calloutTextEn": "Snip rope FIRST to roll the bomb into the pocket!",
            "calloutTextZh": "先剪右绳砸下铁球，把炸弹送进右侧安全兜！",
            "calloutPos": {"x": 210, "y": 116},
        },
    )


def lv_17():
    objs = [
        make_obj("iron17", 86, 224, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.02),
        make_slab("hold17", 86, 260, 112, 28, color_idx=0, friction=0.22, is_target=False),
    ]
    objs += make_poly_grid("v17", 3, 6, 311, 434, 48, 48, gap=2.0, start_color=1, friction=0.08, shape_fn=lambda r, c: "round")
    return make_level_shell(
        17, "压感机关·电路闸门", "Pressure Button Gate", "normal", "contraption_hybrid", 3,
        "铁球压下红色按钮即可滑开右侧闸门", "Drop the iron ball onto the red button to open the right vault!",
        static_walls=[
            {"x": 86, "y": 506, "w": 84, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 220, "y": 180, "w": 12, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 402, "y": 185, "w": 14, "h": 560, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 38, "y": 622, "w": 90, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 376, "y": 588, "w": 100, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 42, "y": 286, "r": 8}, {"x": 130, "y": 286, "r": 8}],
        buttons=[{"id": "btn17", "x": 86, "y": 494, "w": 68, "h": 12, "gateIds": ["gate17"], "color": "#FF2E54"}],
        gates=[{"id": "gate17", "x": 311, "y": 450, "w": 170, "h": 18, "angleDeg": 0, "openDx": 178, "openDy": 0, "speed": 2.8, "color": "#FF2E54"}],
        objects=objs,
        tutorial_guide={
            "from": {"x": 54, "y": 236}, "to": {"x": 118, "y": 286},
            "calloutTextEn": "Drop the iron ball onto the red button!",
            "calloutTextZh": "放落铁球压下红色按钮，自动滑开右侧闸门！",
            "calloutPos": {"x": 210, "y": 120},
        },
    )


def lv_18():
    # VERIFIED Staggered Asymmetric V-Wing Twin Vaults!
    objs = [
        make_obj("w18_L", 48, 240, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02),
        make_obj("w18_R", 372, 240, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02),
    ]
    aL = math.radians(34)
    for idx, (s, n) in enumerate([(-28, 28), (12, 28), (-46, 66), (-6, 66), (-26, 104)]):
        fx = 122 + s * math.cos(aL) + n * math.sin(aL)
        fy = 302 + s * math.sin(aL) - n * math.cos(aL)
        objs.append(make_fruit(f"vf18L_{idx}", fx, fy, 38, color_idx=idx, friction=0.04))
    aR = math.radians(-34)
    for idx, (s, n) in enumerate([(28, 28), (-12, 28), (46, 66), (6, 66), (26, 104)]):
        fx = 298 + s * math.cos(aR) + n * math.sin(aR)
        fy = 366 + s * math.sin(aR) - n * math.cos(aR)
        objs.append(make_fruit(f"vf18R_{idx}", fx, fy, 38, color_idx=idx + 2, friction=0.04))
    return make_level_shell(
        18, "V翼错层双斜仓·双绳开双闸", "Staggered V-Wing Dual Gates", "normal", "contraption_hybrid", 3,
        "双色电路封锁错层V翼，开启双闸", "Staggered V-wings locked by dual color gates.",
        static_walls=[
            {"x": 48, "y": 514, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 372, "y": 514, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 122, "y": 302, "w": 120, "h": 14, "angleDeg": 34, "friction": 0.008, "role": "ramp"},
            {"x": 124, "y": 196, "w": 92, "h": 12, "angleDeg": 34, "friction": 0.008, "role": "hopper_wall"},
            {"x": 298, "y": 366, "w": 120, "h": 14, "angleDeg": -34, "friction": 0.008, "role": "ramp"},
            {"x": 296, "y": 260, "w": 92, "h": 12, "angleDeg": -34, "friction": 0.008, "role": "hopper_wall"},
        ],
        ropes=[
            {"id": "r18_L", "anchorX": 48, "anchorY": 134, "targetId": "w18_L", "color": "#FF9F1C"},
            {"id": "r18_R", "anchorX": 372, "anchorY": 134, "targetId": "w18_R", "color": "#FF9F1C"},
        ],
        buttons=[
            {"id": "btn18_L", "x": 48, "y": 502, "w": 56, "h": 12, "gateIds": ["gate18_L"], "color": "#FF2E54"},
            {"id": "btn18_R", "x": 372, "y": 502, "w": 56, "h": 12, "gateIds": ["gate18_R"], "color": "#00D4FF"},
        ],
        gates=[
            {"id": "gate18_L", "x": 176, "y": 286, "w": 16, "h": 92, "angleDeg": 34, "openDx": -64, "openDy": -96, "speed": 3.4, "color": "#FF2E54"},
            {"id": "gate18_R", "x": 244, "y": 350, "w": 16, "h": 92, "angleDeg": -34, "openDx": 64, "openDy": -96, "speed": 3.4, "color": "#00D4FF"},
        ],
        objects=objs,
    )


def lv_19():
    # Frozen-Shell Ice Vault inside Slanted Hourglass (introduces double-hit frozen_shell!)
    objs = [
        make_obj("ice19_L", 164, 434, 88, 36, "frozen_shell", "polygon", poly_chamfer_rect(88, 36, 7), color_idx=2, is_target=False, friction=0.14),
        make_obj("ice19_R", 256, 434, 88, 36, "frozen_shell", "polygon", poly_chamfer_rect(88, 36, 7), color_idx=2, is_target=False, friction=0.14),
    ]
    objs += make_poly_grid("f19", 3, 5, 210, 412, 48, 48, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r, c: "round")
    return make_level_shell(
        19, "冰封沙漏·双刀破冰", "Frozen Hourglass Vault", "hard", "contraption_hybrid", 4,
        "冰封脆壳需连切两刀才能斩断！", "Frozen ice blocks crack on Cut 1 and split on Cut 2!",
        static_walls=[
            {"x": 96, "y": 310, "w": 14, "h": 260, "angleDeg": -16, "friction": 0.01, "role": "hopper_wall"},
            {"x": 324, "y": 310, "w": 14, "h": 260, "angleDeg": 16, "friction": 0.01, "role": "hopper_wall"},
            {"x": 58, "y": 582, "w": 134, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 362, "y": 582, "w": 134, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            {"x": 86, "y": 434, "w": 14, "h": 54, "angleDeg": -16},
            {"x": 334, "y": 434, "w": 14, "h": 54, "angleDeg": 16},
        ],
        pegs=[{"x": 124, "y": 462, "r": 8}, {"x": 296, "y": 462, "r": 8}],
        objects=objs,
    )


def lv_20():
    # GRAND JUICY RELEASE #2 (right after Lv.19 Hell Trial #1): 3-Tier Hanging 26-Fruit Ballroom Chandelier!
    # 1 sweeping slash across y=155 snips ALL 6 chandelier ropes -> 26 rainbow fruits erupt into the shredder!
    objs = [
        make_slab("tray20_L", 86, 466, 114, 18, color_idx=0, friction=0.14, is_target=False),
        make_slab("tray20_C", 210, 294, 148, 18, color_idx=2, friction=0.14, is_target=False),
        make_slab("tray20_R", 334, 466, 114, 18, color_idx=1, friction=0.14, is_target=False),
    ]
    objs += make_poly_grid("cf20L", 3, 3, 86, 452, 32, 32, gap=1.5, start_color=0, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("cf20C", 4, 2, 210, 280, 32, 32, gap=1.5, start_color=2, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("cf20R", 3, 3, 334, 452, 32, 32, gap=1.5, start_color=1, friction=0.03, shape_fn=lambda r, c: "round")
    return make_level_shell(
        20, "三层吊灯百果狂欢", "26-Fruit Grand Chandelier", "bonus", "asmr_carve", 6,
        "爆汁狂欢！一刀横扫彩绳，26颗鲜果漫天倾泻！", "JUICY BONUS! Sweep the ropes to rain 26 chandelier fruits!",
        static_walls=[
            {"x": 46, "y": 594, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 374, "y": 594, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        ropes=[
            {"id": "rp20_LL", "anchorX": 42, "anchorY": 100, "targetId": "tray20_L", "color": "#FF6B2B"},
            {"id": "rp20_LR", "anchorX": 130, "anchorY": 100, "targetId": "tray20_L", "color": "#FF6B2B"},
            {"id": "rp20_CL", "anchorX": 152, "anchorY": 82, "targetId": "tray20_C", "color": "#00D4FF"},
            {"id": "rp20_CR", "anchorX": 268, "anchorY": 82, "targetId": "tray20_C", "color": "#00D4FF"},
            {"id": "rp20_RL", "anchorX": 290, "anchorY": 100, "targetId": "tray20_R", "color": "#FF1E8E"},
            {"id": "rp20_RR", "anchorX": 378, "anchorY": 100, "targetId": "tray20_R", "color": "#FF1E8E"},
        ],
        objects=objs,
    )


# =====================================================================
# CHAPTER 3 (Lv.21 - Lv.30): KINETIC PHYSICS LAB
# =====================================================================

def lv_21():
    # Floating Diamond Fruit Mosaic on Narrow Pedestal + Twin Inner Deflector Ramps
    objs = [
        make_slab("d21_base", 210, 496, 110, 32, color_idx=0, friction=0.24),
        make_fruit("d21_1", 188, 456, 42, color_idx=1, friction=0.06),
        make_fruit("d21_2", 232, 456, 42, color_idx=2, friction=0.06),
        make_fruit("d21_3", 166, 414, 42, color_idx=3, friction=0.06),
        make_fruit("d21_4", 210, 414, 42, color_idx=0, friction=0.06),
        make_fruit("d21_5", 254, 414, 42, color_idx=1, friction=0.06),
        make_fruit("d21_6", 188, 372, 42, color_idx=2, friction=0.06),
        make_fruit("d21_7", 232, 372, 42, color_idx=3, friction=0.06),
        make_obj("d21_top", 210, 328, 52, 44, "jelly", "polygon", poly_diamond(52, 44), color_idx=1, friction=0.14),
    ]
    return make_level_shell(
        21, "菱形果阵·双翼滑落", "Diamond Fruit Mosaic", "normal", "avalanche", 3,
        "竖切底部核心软糕，璀璨菱形果阵一分为二沿双翼滚入粉碎机！", "Split the bottom base to split the diamond fruit mosaic!",
        static_walls=[
            {"x": 210, "y": 520, "w": 42, "h": 14, "angleDeg": 0, "friction": 0.03, "role": "pedestal"},
            {"x": 76, "y": 564, "w": 136, "h": 14, "angleDeg": 28, "friction": 0.01, "role": "ramp"},
            {"x": 344, "y": 564, "w": 136, "h": 14, "angleDeg": -28, "friction": 0.01, "role": "ramp"},
        ],
        objects=objs,
    )


def lv_22():
    # FIXED FAST-SHIELD NO BOMB!
    # Root cause fix: button raised to y=300 (64px drop = 0.21s!) + turbo shield speed=14 (0.07s close -> 0.28s total!)
    # Even if player cuts plug22 just 5 frames (0.08s) after snipping the left rope, green shield locks bomb 100%!
    # While naive cut (plug22 without rope) STILL rolls haz22 straight into shredder (hazShred=true)!
    objs = [
        make_obj("w22_btn", 46, 218, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.04),
        make_obj("haz22", 336, 206, 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.01),
        make_slab("plug22", 220, 496, 196, 34, color_idx=1, friction=0.20),
    ]
    objs += make_poly_grid("hv22", 3, 4, 220, 476, 48, 48, gap=2.0, start_color=0, friction=0.08, shape_fn=lambda r, c: "round")
    objs.append(make_fruit("hv22_guard", 278, 250, 48, color_idx=2, friction=0.06))
    return make_level_shell(
        22, "先落盾门再泄洪", "Fast Drop-Shield Trap", "hard", "active_squeeze", 3,
        "禁落排雷！直接切底塞右上炸弹会滚入粉碎机！先剪左绳秒落绿盾锁雷，再切底塞！",
        "NO BOMB! Snip the left rope FIRST to slam the green shield in front of the bomb, THEN cut the plug!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 46, "y": 312, "w": 68, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 344, "y": 244, "w": 116, "h": 14, "angleDeg": -28, "friction": 0.008, "role": "ramp"},
            {"x": 384, "y": 594, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 142, "y": 524, "r": 9}, {"x": 298, "y": 524, "r": 9}],
        ropes=[{"id": "r22_btn", "anchorX": 46, "anchorY": 122, "targetId": "w22_btn", "color": "#FF9F1C"}],
        buttons=[{"id": "btn22", "x": 46, "y": 300, "w": 62, "h": 12, "gateIds": ["gate22_shield"], "color": "#FF2E54"}],
        gates=[{"id": "gate22_shield", "x": 304, "y": 126, "w": 16, "h": 84, "angleDeg": 0, "openDx": 0, "openDy": 100, "speed": 14.0, "color": "#00E676"}],
        squeeze_walls=[{"side": "right", "x": 342, "y": 400, "w": 18, "h": 176, "angleDeg": 0, "targetX": 292, "speed": 0.42, "maxPressure": 18, "trigger": "after_second_cut"}],
        objects=objs,
    )


def lv_23():
    # Pendulum Battering-Ram TNT smashing Elevated Stone Fortress
    objs = [
        make_obj("tnt23", 66, 344, 40, 40, "tnt", "circle", r=20, is_target=False, friction=0.01, blast_radius=98, detonate_speed=1.35),
        make_obj("st23_L", 268, 436, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=1, is_target=False, friction=0.32),
        make_obj("st23_R", 338, 436, 66, 38, "hard_shell", "polygon", poly_chamfer_rect(66, 38, 6), color_idx=2, is_target=False, friction=0.32),
    ]
    objs += make_poly_grid("hf23", 3, 10, 308, 415, 42, 46, gap=2.0, start_color=2, friction=0.08, shape_fn=lambda r, c: "round")
    return make_level_shell(
        23, "摆锤TNT贴脸轰石闸", "Pendulum Direct-Hit TNT", "normal", "hopper_overflow", 3,
        "剪断左绳！TNT摆锤直接贴脸撞爆2屏硬石闸门，满仓鲜果倾泻！", "Snip the left tether! The swinging TNT smashes the stone dam head-on!",
        hopper_height=580,
        static_walls=[
            {"x": 224, "y": -248, "w": 14, "h": 1280, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 394, "y": -180, "w": 14, "h": 1340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 36, "y": 626, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 384, "y": 592, "w": 92, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 248, "y": 466, "r": 9}, {"x": 364, "y": 466, "r": 9}],
        ropes=[
            {"id": "r23_tether", "anchorX": 18, "anchorY": 322, "targetId": "tnt23", "color": "#FF9F1C"},
            {"id": "r23_swing", "anchorX": 200, "anchorY": 266, "targetId": "tnt23", "color": "#F59E0B"},
        ],
        objects=objs,
    )


def lv_24():
    # COMPLETELY REDESIGNED Lv.24! Twin Counter-Rotating Windmills + Steel Canopy · Golden Crown (ZERO resemblance to Lv.17!)
    objs = [
        make_slab("throne24", 210, 294, 128, 30, color_idx=1, friction=0.22, is_target=False),
        make_fruit("king24", 210, 250, 48, color_idx=0, friction=0.04, is_golden=True),
        make_fruit("gr24_L", 162, 254, 40, color_idx=2, friction=0.06, is_target=False),
        make_fruit("gr24_R", 258, 254, 40, color_idx=3, friction=0.06, is_target=False),
    ]
    return make_level_shell(
        24, "双风车铁伞·皇冠星核", "Twin-Windmill Crown Canopy", "hard", "contraption_hybrid", 3,
        "皇冠速降！避开上方钢伞，从下方切开王座软板，让金王穿过双风车落入粉碎机！",
        "KING MODE! Slice beneath the steel umbrella to send the Golden King through the twin windmills!",
        win_percent=100, win_rule="golden_core",
        static_walls=[
            {"x": 32, "y": 606, "w": 116, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 388, "y": 606, "w": 116, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            {"x": 210, "y": 190, "w": 196, "h": 14, "angleDeg": 0},
        ],
        pegs=[{"x": 156, "y": 320, "r": 9}, {"x": 264, "y": 320, "r": 9}],
        windmills=[
            {"id": "wm24_L", "x": 118, "y": 462, "bladeLength": 124, "bladeWidth": 14, "angularSpeed": 1.6, "initialAngleDeg": 20},
            {"id": "wm24_R", "x": 302, "y": 462, "bladeLength": 124, "bladeWidth": 14, "angularSpeed": -1.6, "initialAngleDeg": -20},
        ],
        objects=objs,
    )


def lv_25():
    # ICONIC PACHINKO / PLINKO PEG MATRIX CASCADE (Juicy Release #3: 24 Explosive Fruits!)
    objs = [make_slab("plinko_bar", 210, 260, 232, 20, color_idx=0, friction=0.14, is_target=False)]
    objs += make_poly_grid("pk25", 6, 4, 210, 246, 32, 32, gap=1.5, start_color=1, friction=0.025, shape_fn=lambda r, c: "round")
    plinko_pegs = [
        # Row 1 (3 pegs, 96px pitch -> 78px clear gap for 32px fruits = ZERO jam!)
        {"x": 114, "y": 374, "r": 9}, {"x": 210, "y": 374, "r": 9}, {"x": 306, "y": 374, "r": 9},
        # Row 2 (4 pegs staggered, 96px pitch)
        {"x": 66, "y": 448, "r": 9}, {"x": 162, "y": 448, "r": 9}, {"x": 258, "y": 448, "r": 9}, {"x": 354, "y": 448, "r": 9},
        # Row 3 (3 pegs staggered)
        {"x": 114, "y": 522, "r": 9}, {"x": 210, "y": 522, "r": 9}, {"x": 306, "y": 522, "r": 9},
    ]
    return make_level_shell(
        25, "弹珠台钉阵·满屏滚果", "Pachinko 24-Fruit Cascade", "normal", "avalanche", 5,
        "爆汁弹珠台！剪断吊绳，24颗鲜果满屏弹跳倾泻！", "JUICY PLINKO! Snip the tray rope to rain 24 bouncing fruits!",
        static_walls=[
            {"x": 20, "y": 410, "w": 14, "h": 380, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 400, "y": 410, "w": 14, "h": 380, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 58, "y": 604, "w": 144, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 362, "y": 604, "w": 144, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=plinko_pegs,
        ropes=[
            {"id": "rp25_L", "anchorX": 110, "anchorY": 86, "targetId": "plinko_bar", "color": "#FF6B2B"},
            {"id": "rp25_R", "anchorX": 310, "anchorY": 86, "targetId": "plinko_bar", "color": "#FF6B2B"},
        ],
        objects=objs,
    )


def lv_26():
    # Catapult / Trebuchet Lever Launch! Drop heavy iron ball onto left arm of seesaw -> flings right-side fruits UP & OVER center divider!
    objs = [
        make_obj("iron26", 84, 180, 44, 44, "iron_core", "circle", r=22, is_target=False, friction=0.02, density=0.028),
        make_fruit("cat26_0", 268, 434, 40, color_idx=0, friction=0.04),
        make_fruit("cat26_1", 308, 434, 40, color_idx=1, friction=0.04),
        make_fruit("cat26_2", 288, 392, 40, color_idx=2, friction=0.04),
        make_fruit("cat26_3", 248, 392, 40, color_idx=3, friction=0.04),
        make_fruit("cat26_4", 268, 350, 40, color_idx=1, friction=0.04),
    ]
    return make_level_shell(
        26, "投石机杠杆弹射", "Trebuchet Seesaw Launch", "normal", "contraption_hybrid", 3,
        "剪断左绳！重铁球砸下左臂翘起杠杆，把右侧鲜果全部倾倒入中轴漏斗！", "Snip the rope! The heavy iron counterweight tips the giant lever to launch fruits into center!",
        static_walls=[
            # Right outer bumper so launched fruits bounce INWARD toward center shredder!
            {"x": 388, "y": 320, "w": 14, "h": 340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 36, "y": 620, "w": 110, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 384, "y": 592, "w": 110, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 308, "y": 484, "r": 9}],
        seesaws=[{"id": "ss26_1", "x": 200, "y": 466, "w": 268, "h": 14, "angleDeg": 0, "friction": 0.01}],
        ropes=[{"id": "r26_iron", "anchorX": 84, "anchorY": 96, "targetId": "iron26", "color": "#FF9F1C"}],
        objects=objs,
    )


def lv_27():
    # USER FAVORITE! Z-Chute Bomb-Button Auto-Bridge (Exact verified coordinates!)
    objs = [
        make_slab("gate27_top", 260, 206, 24, 58, angle_deg=26, color_idx=2, friction=0.04, is_target=False),
        make_slab("trap27_door", 344, 386, 114, 24, color_idx=3, friction=0.01, is_target=False),
        make_obj("haz27", 344, 352, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.01),
    ]
    for k in range(4):
        fx = 92 + k * 38
        fy = 126 + k * 18.5
        objs.append(make_fruit(f"zf27_b{k}", fx, fy, 42, color_idx=k, friction=0.008))
    for k in range(4):
        fx = 110 + k * 38
        fy = 86 + k * 18.5
        objs.append(make_fruit(f"zf27_t{k}", fx, fy, 42, color_idx=k + 2, friction=0.008))
    return make_level_shell(
        27, "Z字滑道·压雷合桥", "Z-Chute Bomb-Button Bridge", "hard", "contraption_hybrid", 4,
        "Z字机关排雷！先竖切活板把炸弹排进底部红按钮兜，自动合上红色滑桥，再剪顶部青绳放果！",
        "NO BOMB! Slice the trapdoor FIRST so the bomb presses the button & builds the bridge, THEN snip the top rope!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 156, "y": 184, "w": 274, "h": 14, "angleDeg": 26, "friction": 0.003, "role": "ramp"},
            {"x": 22, "y": 78, "w": 14, "h": 120, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 406, "y": 262, "w": 14, "h": 168, "angleDeg": 0, "friction": 0.004, "role": "hopper_wall"},
            {"x": 380, "y": 344, "w": 72, "h": 14, "angleDeg": -26, "friction": 0.003, "role": "ramp"},
            {"x": 194, "y": 458, "w": 196, "h": 14, "angleDeg": -26, "friction": 0.004, "role": "ramp"},
            {"x": 344, "y": 566, "w": 98, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            {"x": 394, "y": 518, "w": 14, "h": 102, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            {"x": 294, "y": 538, "w": 14, "h": 62, "angleDeg": 0, "friction": 0.35, "role": "pedestal"},
            {"x": 10, "y": 524, "w": 14, "h": 176, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 42, "y": 608, "w": 108, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 302, "y": 408, "r": 7}, {"x": 386, "y": 408, "r": 7}],
        ropes=[{"id": "r27_top", "anchorX": 260, "anchorY": 76, "targetId": "gate27_top", "color": "#00D4FF"}],
        buttons=[{"id": "btn27", "x": 344, "y": 554, "w": 78, "h": 12, "gateIds": ["gate27_bridge"], "color": "#FF2E54"}],
        gates=[{"id": "gate27_bridge", "x": 484, "y": 334, "w": 134, "h": 16, "angleDeg": -26, "openDx": -140, "openDy": 52, "speed": 3.5, "color": "#FF2E54"}],
        objects=objs,
    )


def lv_28():
    # Center-Mounted Bidirectional Hydraulic Jack splitting Left & Right Columns outward onto funnels!
    objs = [
        make_slab("p28_L", 104, 444, 108, 30, color_idx=0, friction=0.22),
        make_slab("p28_R", 316, 444, 108, 30, color_idx=2, friction=0.22),
    ]
    objs += make_poly_grid("c28L", 2, 5, 104, 424, 46, 46, gap=2.0, start_color=0, friction=0.08, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("c28R", 2, 5, 316, 424, 46, 46, gap=2.0, start_color=2, friction=0.08, shape_fn=lambda r, c: "round")
    return make_level_shell(
        28, "中轴双向液压顶出", "Center Bidirectional Jack", "normal", "active_squeeze", 4,
        "中轴双头液压千斤顶向两侧推压！切开左右底塞让双列鲜果同步滑入！", "Center hydraulic jack pushes both columns outward! Cut both plugs!",
        static_walls=[
            {"x": 210, "y": 290, "w": 16, "h": 310, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 44, "y": 566, "w": 134, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 376, "y": 566, "w": 134, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 62, "y": 470, "r": 9}, {"x": 146, "y": 470, "r": 9},
            {"x": 274, "y": 470, "r": 9}, {"x": 358, "y": 470, "r": 9},
        ],
        squeeze_walls=[
            {"side": "right", "x": 182, "y": 310, "w": 18, "h": 210, "angleDeg": 0, "targetX": 136, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
            {"side": "left", "x": 238, "y": 310, "w": 18, "h": 210, "angleDeg": 0, "targetX": 284, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut", "centerMounted": True},
        ],
        objects=objs,
    )


def lv_29():
    # VERIFIED Twin-Ball Direct-Drop Dual Glass Bunker (100% solvable in 1 sweeping cut, ZERO tools!)
    objs = [
        make_obj("iron29_L", 142, 168, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01, density=0.022),
        make_obj("iron29_R", 278, 168, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01, density=0.022),
    ]
    # Left & Right fruit vaults resting cleanly on 28° ramps behind exposed angled glass doors!
    aL = math.radians(28)
    for idx, (s, n) in enumerate([(-42, 28), (2, 28), (-42, 70), (2, 70), (-20, 112)]):
        fx = 88 + s * math.cos(aL) + n * math.sin(aL)
        fy = 414 + s * math.sin(aL) - n * math.cos(aL)
        objs.append(make_fruit(f"v29L_{idx}", fx, fy, 40, color_idx=idx, friction=0.04))
    aR = math.radians(-28)
    for idx, (s, n) in enumerate([(42, 28), (-2, 28), (42, 70), (-2, 70), (20, 112)]):
        fx = 332 + s * math.cos(aR) + n * math.sin(aR)
        fy = 414 + s * math.sin(aR) - n * math.cos(aR)
        objs.append(make_fruit(f"v29R_{idx}", fx, fy, 40, color_idx=idx + 2, friction=0.04))
    return make_level_shell(
        29, "双球破双玻·双斜仓", "Twin-Ball Dual Glass", "super_hard", "contraption_hybrid", 3,
        "高难BOSS！一刀横剪双绳，左右双铁球直坠同时击碎两道斜置玻璃仓门！",
        "SUPER HARD! One sweep across both ropes drops twin iron balls straight through BOTH angled glass doors!",
        static_walls=[
            {"x": 88, "y": 414, "w": 134, "h": 14, "angleDeg": 28, "friction": 0.008, "role": "ramp"},
            {"x": 332, "y": 414, "w": 134, "h": 14, "angleDeg": -28, "friction": 0.008, "role": "ramp"},
            {"x": 22, "y": 310, "w": 12, "h": 200, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 398, "y": 310, "w": 12, "h": 200, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 58, "y": 592, "w": 140, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 362, "y": 592, "w": 140, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[
            {"id": "g29_L", "x": 142, "y": 388, "w": 14, "h": 122, "angleDeg": 28, "breakSpeed": 2.0},
            {"id": "g29_R", "x": 278, "y": 388, "w": 14, "h": 122, "angleDeg": -28, "breakSpeed": 2.0},
        ],
        ropes=[
            {"id": "r29_L", "anchorX": 142, "anchorY": 92, "targetId": "iron29_L", "color": "#FF6B2B"},
            {"id": "r29_R", "anchorX": 278, "anchorY": 92, "targetId": "iron29_R", "color": "#FF6B2B"},
        ],
        objects=objs,
    )


def lv_30():
    # BONUS JUICY RELEASE #4: 44-Fruit 3-Windmill Sky-Chute Waterfall (20+ fruits hidden above top of screen!)
    objs = [make_slab("sp30_plug", 136, 240, 174, 22, color_idx=2, friction=0.14, is_target=False)]
    objs += make_poly_grid("sp30", 4, 11, 136, 224, 38, 38, gap=1.5, start_color=0, friction=0.025, shape_fn=lambda r, c: "round")
    return make_level_shell(
        30, "螺旋三风车天降瀑布", "44-Fruit 3-Windmill Sky Waterfall", "bonus", "contraption_hybrid", 6,
        "爆汁天瀑！切开顶闸，44颗鲜果从屏外倾泻冲刷三风车！", "JUICY FLOOD! Release 44 sky-stacked fruits down 3 spinning windmills!",
        hopper_height=460,
        static_walls=[
            {"x": 36, "y": -55, "w": 14, "h": 630, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 236, "y": -55, "w": 14, "h": 630, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 28, "y": 440, "w": 14, "h": 320, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 392, "y": 440, "w": 14, "h": 320, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 64, "y": 602, "w": 140, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 356, "y": 602, "w": 140, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 54, "y": 262, "r": 7}, {"x": 218, "y": 262, "r": 7}],
        windmills=[
            {"id": "wm30_1", "x": 146, "y": 344, "bladeLength": 118, "bladeWidth": 13, "angularSpeed": 1.85, "initialAngleDeg": 0},
            {"id": "wm30_2", "x": 274, "y": 440, "bladeLength": 118, "bladeWidth": 13, "angularSpeed": -1.85, "initialAngleDeg": 30},
            {"id": "wm30_3", "x": 168, "y": 534, "bladeLength": 112, "bladeWidth": 13, "angularSpeed": 1.95, "initialAngleDeg": 15},
        ],
        objects=objs,
    )


# =====================================================================
# CHAPTER 4 (Lv.31 - Lv.40): GRAND CONTRAPTION ARMORY
# =====================================================================

def lv_31():
    # 3-Rope Hanging Aerial Fruit Hammock (Zero hopper walls! Snip asymmetric ropes to tilt & dump!)
    objs = [
        make_slab("ham31", 210, 360, 210, 24, color_idx=1, friction=0.14, is_target=False),
    ]
    objs += make_poly_grid("hf31", 4, 2, 210, 344, 44, 44, gap=2.0, start_color=0, friction=0.05, shape_fn=lambda r, c: "round")
    return make_level_shell(
        31, "三绳悬空果篮", "3-Rope Aerial Hammock", "normal", "contraption_hybrid", 3,
        "全开放空域！连续剪断左侧两根吊绳，悬空果篮大幅倾翻把鲜果倒进粉碎机！", "Zero walls! Snip two ropes on one side to tilt the hanging fruit hammock!",
        static_walls=std_funnels(612),
        ropes=[
            {"id": "r31_L", "anchorX": 118, "anchorY": 122, "targetId": "ham31", "color": "#FF6B2B"},
            {"id": "r31_C", "anchorX": 210, "anchorY": 112, "targetId": "ham31", "color": "#00D4FF"},
            {"id": "r31_R", "anchorX": 302, "anchorY": 122, "targetId": "ham31", "color": "#FF6B2B"},
        ],
        objects=objs,
    )


def lv_32():
    # VERIFIED Open-Air 3-TNT Striker-Anvil Chain Reaction Twin Ice-Vaults!
    objs = [
        make_obj("tnt32_C", 210, 274, 40, 40, "tnt", "circle", r=20, is_target=False, friction=0.01, blast_radius=102, detonate_speed=1.3),
        make_obj("tnt32_L", 162, 434, 34, 34, "tnt", "circle", r=17, is_target=False, friction=0.01, blast_radius=96, detonate_speed=1.2),
        make_obj("tnt32_R", 258, 434, 34, 34, "tnt", "circle", r=17, is_target=False, friction=0.01, blast_radius=96, detonate_speed=1.2),
        make_obj("ice32_L", 92, 456, 102, 34, "frozen_shell", "polygon", poly_chamfer_rect(102, 34, 6), color_idx=2, is_target=False, friction=0.14),
        make_obj("ice32_R", 328, 456, 102, 34, "frozen_shell", "polygon", poly_chamfer_rect(102, 34, 6), color_idx=2, is_target=False, friction=0.14),
    ]
    objs += make_poly_grid("v32L", 2, 9, 92, 436, 40, 42, gap=2.0, start_color=0, friction=0.08, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("v32R", 2, 9, 328, 436, 40, 42, gap=2.0, start_color=2, friction=0.08, shape_fn=lambda r, c: "round")
    return make_level_shell(
        32, "三连TNT链爆双冰仓", "3-TNT Striker Chain", "hard", "contraption_hybrid", 4,
        "剪断中轴吊绳！主TNT砸中红引爆砧，隔空连锁引爆两侧TNT同时炸开双冰封仓！",
        "Snip the center rope! Main TNT hits the crimson anvil, chaining both flank TNTs to shatter twin ice gates!",
        static_walls=[
            {"x": 34, "y": 244, "w": 12, "h": 468, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 150, "y": 200, "w": 12, "h": 392, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 270, "y": 200, "w": 12, "h": 392, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 386, "y": 244, "w": 12, "h": 468, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 210, "y": 476, "w": 42, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "striker"},
        ] + std_funnels(612),
        pegs=[
            {"x": 44, "y": 484, "r": 9}, {"x": 142, "y": 484, "r": 9},
            {"x": 278, "y": 484, "r": 9}, {"x": 376, "y": 484, "r": 9},
        ],
        ropes=[
            {"id": "r32_C", "anchorX": 210, "anchorY": 168, "targetId": "tnt32_C", "color": "#FF6B2B"},
            {"id": "r32_L", "anchorX": 162, "anchorY": 388, "targetId": "tnt32_L", "color": "#FF9F1C"},
            {"id": "r32_R", "anchorX": 258, "anchorY": 388, "targetId": "tnt32_R", "color": "#FF9F1C"},
        ],
        objects=objs,
    )


def lv_33():
    # Tandem Double-Seesaw Waterfall Relay! Upper seesaw tips fruits RIGHT onto lower seesaw, which tips LEFT into shredder!
    objs = [
        make_obj("prop33_top", 224, 304, 32, 46, "sliceable", "polygon", poly_chamfer_rect(32, 46, 6), color_idx=0, friction=0.30, is_target=False),
        make_fruit("ts33_0", 184, 244, 40, color_idx=1, friction=0.04),
        make_fruit("ts33_1", 226, 244, 40, color_idx=2, friction=0.04),
        make_fruit("ts33_2", 205, 202, 40, color_idx=3, friction=0.04),
        make_fruit("ts33_3", 246, 202, 40, color_idx=0, friction=0.04),
        make_fruit("ts33_4", 268, 412, 40, color_idx=2, friction=0.04),
        make_fruit("ts33_5", 226, 412, 40, color_idx=1, friction=0.04),
        make_fruit("ts33_6", 247, 370, 40, color_idx=3, friction=0.04),
    ]
    return make_level_shell(
        33, "双联跷跷板接力", "Tandem Seesaw Relay", "normal", "contraption_hybrid", 3,
        "双层跷跷板接力！切开上层右撑柱，上层鲜果倾泻砸翻下层跷跷板连环入机！", "Slice the upper prop so the top seesaw dumps onto the lower seesaw in a 2-tier relay!",
        static_walls=[
            {"x": 224, "y": 334, "w": 34, "h": 12, "angleDeg": 0, "friction": 0.20, "role": "pedestal"},
            {"x": 374, "y": 400, "w": 14, "h": 240, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        ] + std_funnels(612),
        pegs=[{"x": 168, "y": 462, "r": 9}],
        seesaws=[
            {"id": "ss33_1", "x": 160, "y": 272, "w": 204, "h": 14, "angleDeg": 0, "friction": 0.01},
            {"id": "ss33_2", "x": 258, "y": 442, "w": 204, "h": 14, "angleDeg": 0, "friction": 0.01},
        ],
        objects=objs,
    )


def lv_34():
    # VERIFIED ENTANGLED NO BOMB: Zero-Wall Aerial Pendulum Bomb-Knockout!
    objs = [
        make_obj("iron34", 66, 314, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.01),
        make_obj("haz34", 210, 418, 42, 42, "hazard", "circle", r=21, is_target=False, friction=0.01),
        make_slab("basket34", 172, 256, 134, 22, color_idx=1, friction=0.14, is_target=False),
    ]
    objs += make_poly_grid("af34", 3, 2, 172, 240, 42, 42, gap=2.0, start_color=0, friction=0.05, shape_fn=lambda r, c: "round")
    return make_level_shell(
        34, "摆锤击雷·空中悬篮", "Aerial Pendulum Knockout", "hard", "contraption_hybrid", 3,
        "悬空排雷！直接放水果会把中间炸弹砸进粉碎机！先剪左绳荡锤击雷入右兜，再剪悬篮左绳倒果！",
        "NO BOMB! Snip the left pendulum tether FIRST to punch the bomb into the right pocket, THEN cut the basket rope!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 210, "y": 446, "w": 24, "h": 12, "angleDeg": 0, "friction": 0.02, "role": "pedestal"},
            {"x": 342, "y": 546, "w": 116, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 284, "y": 524, "w": 12, "h": 48, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 400, "y": 466, "w": 12, "h": 164, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 38, "y": 620, "w": 92, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 220, "y": 276, "r": 10}],
        ropes=[
            {"id": "r34_hold", "anchorX": 24, "anchorY": 298, "targetId": "iron34", "color": "#FF9F1C"},
            {"id": "r34_swing", "anchorX": 208, "anchorY": 252, "targetId": "iron34", "color": "#F59E0B"},
            {"id": "r34_basket", "anchorX": 116, "anchorY": 128, "targetId": "basket34", "color": "#00D4FF"},
        ],
        objects=objs,
    )


def lv_35():
    # JUICY RELEASE #5 (right after Lv.34 Hard Spike): 4-Pod Diamond Hanging 24-Fruit Pinata Cluster!
    objs = [
        make_slab("pin_T", 210, 198, 114, 18, color_idx=0, friction=0.14, is_target=False),
        make_slab("pin_L", 92, 342, 114, 18, color_idx=1, friction=0.14, is_target=False),
        make_slab("pin_R", 328, 342, 114, 18, color_idx=2, friction=0.14, is_target=False),
        make_slab("pin_B", 210, 486, 114, 18, color_idx=3, friction=0.14, is_target=False),
    ]
    objs += make_poly_grid("pf_T", 3, 2, 210, 185, 31, 31, gap=1.5, start_color=0, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("pf_L", 3, 2, 92, 329, 31, 31, gap=1.5, start_color=1, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("pf_R", 3, 2, 328, 329, 31, 31, gap=1.5, start_color=2, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("pf_B", 3, 2, 210, 473, 31, 31, gap=1.5, start_color=3, friction=0.03, shape_fn=lambda r, c: "round")
    return make_level_shell(
        35, "高空水果皮纳塔", "24-Fruit Diamond Pinatas", "normal", "asmr_carve", 6,
        "爆汁皮纳塔！四座悬空果盘24颗鲜果连剪爆落！", "JUICY PINATAS! Burst all 4 hanging pods to rain 24 fruits!",
        static_walls=[
            {"x": 46, "y": 594, "w": 136, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 374, "y": 594, "w": 136, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        ropes=[
            {"id": "rp_T", "anchorX": 210, "anchorY": 64, "targetId": "pin_T", "color": "#FF6B2B"},
            {"id": "rp_L", "anchorX": 92, "anchorY": 208, "targetId": "pin_L", "color": "#00D4FF"},
            {"id": "rp_R", "anchorX": 328, "anchorY": 208, "targetId": "pin_R", "color": "#00D4FF"},
            {"id": "rp_B", "anchorX": 210, "anchorY": 352, "targetId": "pin_B", "color": "#FF9F1C"},
        ],
        objects=objs,
    )


def lv_36():
    # Golden Core: Drawbridge Button Rescue!
    # Drop right iron ball onto cyan button -> red drawbridge glides across gap -> THEN snip Golden King stopper so it rolls across bridge into center!
    objs = [
        make_obj("iron36", 358, 224, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.02),
        make_fruit("king36", 74, 212, 46, color_idx=0, friction=0.02, is_golden=True),
        make_slab("stop36", 136, 266, 24, 54, angle_deg=26, color_idx=1, friction=0.14, is_target=False),
    ]
    return make_level_shell(
        36, "按钮滑桥渡金王", "Drawbridge Golden King", "hard", "contraption_hybrid", 3,
        "皇冠速降！先剪右绳落铁球压下青钮滑出斜桥，再剪左绳送皇冠金王过桥入机！",
        "KING MODE! Snip the right rope FIRST to extend the cyan drawbridge, THEN release the Golden King!",
        win_percent=100, win_rule="golden_core",
        static_walls=[
            # Left launch ramp for Golden King
            {"x": 96, "y": 264, "w": 132, "h": 14, "angleDeg": 26, "friction": 0.008, "role": "ramp"},
            # Right receiving funnel ramp leading to center shredder
            {"x": 318, "y": 438, "w": 124, "h": 14, "angleDeg": -28, "friction": 0.008, "role": "ramp"},
            # Right button pedestal
            {"x": 358, "y": 334, "w": 68, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            # Catch wall on far left so if you don't build bridge, King misses or falls into left trap pocket!
            {"x": 58, "y": 530, "w": 90, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 102, "y": 502, "w": 12, "h": 64, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
        ],
        ropes=[
            {"id": "r36_btn", "anchorX": 358, "anchorY": 124, "targetId": "iron36", "color": "#FF9F1C"},
            {"id": "r36_king", "anchorX": 136, "anchorY": 150, "targetId": "stop36", "color": "#00D4FF"},
        ],
        buttons=[{"id": "btn36", "x": 358, "y": 322, "w": 60, "h": 12, "gateIds": ["gate36_bridge"], "color": "#00D4FF"}],
        gates=[{"id": "gate36_bridge", "x": -64, "y": 344, "w": 152, "h": 14, "angleDeg": 26, "openDx": 274, "openDy": 0, "speed": 5.0, "color": "#00D4FF"}],
        objects=objs,
    )


def lv_37():
    # Bowling Alley Double-Glass Strike! 1 heavy iron bowling ball rolls down long 28° alley smashing TWO sequential glass walls & sweeping all 6 pins!
    objs = [
        make_obj("bowl37", 46, 152, 44, 44, "iron_core", "circle", r=22, is_target=False, friction=0.001, density=0.065),
    ]
    a = math.radians(28)
    for i, (s, n) in enumerate([(82, 28), (124, 28), (166, 28), (103, 68), (145, 68), (124, 108)]):
        fx = 188 + s * math.cos(a) + n * math.sin(a)
        fy = 310 + s * math.sin(a) - n * math.cos(a)
        objs.append(make_fruit(f"pin37_{i}", fx, fy, 40, color_idx=i, friction=0.01))
    return make_level_shell(
        37, "保龄球连穿双玻墙", "Bowling Double-Glass Strike", "normal", "contraption_hybrid", 3,
        "剪断球绳！重铁保龄球沿28°长斜道全速冲刺，一球连穿两道玻璃墙横扫瓶阵！", "Snip the rope! Launch the iron bowling ball down the 28° alley through BOTH glass walls!",
        static_walls=[
            {"x": 188, "y": 310, "w": 336, "h": 14, "angleDeg": 28, "friction": 0.001, "role": "ramp"},
            {"x": 392, "y": 440, "w": 14, "h": 220, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 342, "y": 546, "w": 124, "h": 14, "angleDeg": -30, "friction": 0.01, "role": "funnel"},
            {"x": 42, "y": 616, "w": 110, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[
            {"id": "g37_1", "x": 152, "y": 232, "w": 12, "h": 122, "angleDeg": 0, "breakSpeed": 1.4},
            {"id": "g37_2", "x": 224, "y": 270, "w": 12, "h": 122, "angleDeg": 0, "breakSpeed": 1.2},
        ],
        ropes=[{"id": "r37_bowl", "anchorX": 46, "anchorY": 76, "targetId": "bowl37", "color": "#FF9F1C"}],
        objects=objs,
    )


def lv_38():
    # X-Steel Cross Fortress! Twin outward-angled steel ribs shield the side approaches; slice the soft jelly pillars underneath!
    objs = [
        make_slab("x38_legL", 122, 492, 38, 62, color_idx=0, friction=0.22, otype="jelly"),
        make_slab("x38_legR", 298, 492, 38, 62, color_idx=2, friction=0.22, otype="jelly"),
        make_slab("x38_floorL", 156, 446, 104, 26, color_idx=1, friction=0.18),
        make_slab("x38_floorR", 264, 446, 104, 26, color_idx=3, friction=0.18),
    ]
    objs += make_poly_grid("xf38", 3, 4, 210, 428, 44, 44, gap=2.0, start_color=1, friction=0.05, shape_fn=lambda r, c: "round")
    return make_level_shell(
        38, "双斜铁甲堡", "Steel Ribbed Fortress", "normal", "contraption_hybrid", 3,
        "双侧斜钢甲挡住高空斜切！从底部横切两根外露软糖支柱放空铁甲堡！", "Side steel armor blocks diagonal cuts! Slice the exposed jelly legs underneath!",
        static_walls=std_funnels(622),
        steel_plates=[
            {"x": 106, "y": 334, "w": 124, "h": 12, "angleDeg": -56},
            {"x": 314, "y": 334, "w": 124, "h": 12, "angleDeg": 56},
        ],
        pegs=[{"x": 122, "y": 532, "r": 8}, {"x": 298, "y": 532, "r": 8}],
        objects=objs,
    )


def lv_39():
    # Sequential A -> B Double-Lock Relay!
    # Cut 1 drops Iron A onto Red Button -> opens Red Gate A dropping Iron B onto Cyan Button -> opens Cyan Gate B releasing center vault!
    objs = [
        make_obj("iron39_A", 54, 170, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02),
        make_obj("iron39_B", 366, 224, 36, 36, "iron_core", "circle", r=18, is_target=False, friction=0.02),
    ]
    objs += make_poly_grid("v39", 3, 5, 210, 434, 46, 46, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r, c: "round")
    return make_level_shell(
        39, "双钮接力·连环开闸", "Double-Lock A→B Relay", "super_hard", "contraption_hybrid", 2,
        "高难机关！仅需1剪左绳：铁球A压红钮→开红闸落铁球B→压青钮开中仓大闸！",
        "SUPER HARD! One rope snip triggers a 2-stage button relay: Ball A → Red Gate → Ball B → Cyan Vault!",
        static_walls=[
            {"x": 54, "y": 318, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 366, "y": 468, "w": 68, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 128, "y": 290, "w": 12, "h": 310, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 292, "y": 290, "w": 12, "h": 310, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        ] + std_funnels(612),
        ropes=[{"id": "r39_A", "anchorX": 54, "anchorY": 96, "targetId": "iron39_A", "color": "#FF6B2B"}],
        buttons=[
            {"id": "btn39_A", "x": 54, "y": 306, "w": 56, "h": 12, "gateIds": ["gate39_A"], "color": "#FF2E54"},
            {"id": "btn39_B", "x": 366, "y": 456, "w": 58, "h": 12, "gateIds": ["gate39_B"], "color": "#00D4FF"},
        ],
        gates=[
            {"id": "gate39_A", "x": 366, "y": 252, "w": 72, "h": 14, "angleDeg": 0, "openDx": 82, "openDy": 0, "speed": 4.2, "color": "#FF2E54"},
            {"id": "gate39_B", "x": 210, "y": 452, "w": 154, "h": 16, "angleDeg": 0, "openDx": 168, "openDy": 0, "speed": 3.4, "color": "#00D4FF"},
        ],
        objects=objs,
    )


def lv_40():
    # BONUS JUICY RELEASE #6: Grand 50-Fruit Sky-Hopper Plinko + Twin-Windmill Carnival!
    objs = [make_slab("carn40_bar", 210, 268, 274, 22, color_idx=1, friction=0.14, is_target=False)]
    objs += make_poly_grid("cf40", 5, 10, 210, 252, 38, 38, gap=1.5, start_color=0, friction=0.025, shape_fn=lambda r, c: "round")
    return make_level_shell(
        40, "风车弹珠百果嘉年华", "50-Fruit Sky Windmill Carnival", "bonus", "avalanche", 6,
        "爆汁嘉年华！50颗鲜果自屏外倾盆而下，冲爆双风车！", "JUICY FLOOD! 50 sky-stacked fruits rain through pegs & twin windmills!",
        hopper_height=420,
        static_walls=[
            {"x": 96, "y": -50, "w": 12, "h": 600, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 324, "y": -50, "w": 12, "h": 600, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 24, "y": 420, "w": 14, "h": 360, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 396, "y": 420, "w": 14, "h": 360, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 58, "y": 608, "w": 144, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 362, "y": 608, "w": 144, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 96, "y": 290, "r": 8}, {"x": 324, "y": 290, "r": 8},
            {"x": 140, "y": 362, "r": 9}, {"x": 210, "y": 362, "r": 9}, {"x": 280, "y": 362, "r": 9},
        ],
        windmills=[
            {"id": "wm40_L", "x": 124, "y": 486, "bladeLength": 116, "bladeWidth": 13, "angularSpeed": 1.85, "initialAngleDeg": 10},
            {"id": "wm40_R", "x": 296, "y": 486, "bladeLength": 116, "bladeWidth": 13, "angularSpeed": -1.85, "initialAngleDeg": -10},
        ],
        objects=objs,
    )


# =====================================================================
# CHAPTER 5 (Lv.41 - Lv.50): MASTER ARCHITECTURE HALL
# =====================================================================

def lv_41():
    # Twin-Stage TNT Cascade (Right-to-Left into Left Stone Vault — 100% distinct silhouette from Lv.49!)
    objs = [
        make_obj("tnt41_1", 270, 148, 36, 36, "tnt", "circle", r=18, is_target=False, friction=0.01, blast_radius=68, detonate_speed=1.3),
        make_obj("ice41", 278, 338, 32, 54, "frozen_shell", "polygon", poly_chamfer_rect(32, 54, 6), angle_deg=-26, color_idx=2, is_target=False, friction=0.18),
        make_obj("tnt41_2", 342, 324, 38, 38, "tnt", "circle", r=19, is_target=False, friction=0.008, blast_radius=108, detonate_speed=1.3),
        make_obj("st41_L", 74, 464, 62, 36, "hard_shell", "polygon", poly_chamfer_rect(62, 36, 6), color_idx=1, is_target=False, friction=0.28),
        make_obj("st41_R", 138, 464, 62, 36, "hard_shell", "polygon", poly_chamfer_rect(62, 36, 6), color_idx=2, is_target=False, friction=0.28),
    ]
    objs += make_poly_grid("f41", 3, 6, 106, 442, 42, 42, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r, c: "round")
    return make_level_shell(
        41, "二级TNT接力爆破", "Twin-Stage TNT Cascade", "normal", "contraption_hybrid", 3,
        "剪断右上顶绳！1号TNT砸红砧震碎冰障，放行2号TNT顺坡向左滚落正面炸开左侧硬石仓！",
        "Snip the top-right rope! TNT #1 clears the ice blocker so TNT #2 rolls LEFT into the stone dam!",
        static_walls=[
            {"x": 270, "y": 286, "w": 38, "h": 12, "angleDeg": 0, "friction": 0.25, "role": "striker"},
            {"x": 286, "y": 384, "w": 188, "h": 14, "angleDeg": -26, "friction": 0.005, "role": "ramp"},
            {"x": 184, "y": 200, "w": 12, "h": 400, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 28, "y": 260, "w": 12, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        ] + std_funnels(614),
        pegs=[{"x": 50, "y": 492, "r": 9}, {"x": 162, "y": 492, "r": 9}],
        ropes=[{"id": "r41_1", "anchorX": 270, "anchorY": 76, "targetId": "tnt41_1", "color": "#FF6B2B"}],
        objects=objs,
    )


def lv_42():
    # ENTANGLED NO BOMB: Windmill-Diverted Bomb Cage!
    objs = [
        make_obj("iron42", 52, 184, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02),
        make_obj("haz42", 316, 204, 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.006),
        make_slab("plug42", 216, 404, 152, 28, color_idx=1, friction=0.20),
    ]
    objs += make_poly_grid("f42", 3, 3, 216, 386, 44, 44, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r, c: "round")
    objs.append(make_fruit("guard42", 274, 224, 46, color_idx=2, friction=0.05))
    return make_level_shell(
        42, "风车分流·先封雷笼", "Windmill Bomb Quarantine", "hard", "contraption_hybrid", 3,
        "禁落排雷！直接放果会让右上炸弹滚入风车扫进粉碎机！先剪左绳落闸封死雷道，再切果仓底板！",
        "NO BOMB! Snip the left rope FIRST to lock the cyan gate over the bomb chute, THEN cut the fruit floor!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 52, "y": 276, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 346, "y": 228, "w": 116, "h": 14, "angleDeg": -28, "friction": 0.005, "role": "ramp"},
            {"x": 112, "y": 310, "w": 12, "h": 196, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 24, "y": 470, "w": 12, "h": 240, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 396, "y": 470, "w": 12, "h": 240, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 54, "y": 604, "w": 144, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 604, "w": 144, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[{"x": 152, "y": 430, "r": 9}, {"x": 280, "y": 430, "r": 9}],
        windmills=[{"id": "wm42_1", "x": 224, "y": 526, "bladeLength": 118, "bladeWidth": 13, "angularSpeed": -1.4, "initialAngleDeg": 15}],
        ropes=[{"id": "r42_btn", "anchorX": 52, "anchorY": 100, "targetId": "iron42", "color": "#00D4FF"}],
        buttons=[{"id": "btn42", "x": 52, "y": 264, "w": 56, "h": 12, "gateIds": ["gate42_lock"], "color": "#00D4FF"}],
        gates=[{"id": "gate42_lock", "x": 292, "y": 116, "w": 16, "h": 84, "angleDeg": 0, "openDx": 0, "openDy": 104, "speed": 14.0, "color": "#00D4FF"}],
        objects=objs,
    )


def lv_43():
    # Inverted Giant Fruit Pyramid (widening UPWARD balanced on 1 soft stem — 1 vertical split peels both halves outward!)
    objs = [
        make_slab("stem43", 210, 504, 48, 56, color_idx=0, friction=0.28, otype="jelly"),
        make_slab("tray43_1", 210, 460, 128, 24, color_idx=1, friction=0.20),
        make_slab("tray43_2", 210, 396, 208, 24, color_idx=2, friction=0.20),
        make_slab("tray43_3", 210, 332, 286, 24, color_idx=3, friction=0.20),
    ]
    for i, x in enumerate([178, 242]):
        objs.append(make_fruit(f"ip43_a{i}", x, 428, 40, color_idx=i))
    for i, x in enumerate([138, 186, 234, 282]):
        objs.append(make_fruit(f"ip43_b{i}", x, 364, 40, color_idx=i + 1))
    for i, x in enumerate([102, 145, 188, 232, 275, 318]):
        objs.append(make_fruit(f"ip43_c{i}", x, 298, 40, color_idx=i + 2))
    return make_level_shell(
        43, "倒金字塔·一刀中分", "Inverted Lotus Pyramid", "normal", "avalanche", 3,
        "头重脚轻的倒金字塔！从顶到底一刀中分整座倒塔，左右盛开倾泻入机！", "Slice straight down the center spine to split the entire inverted pyramid wide open!",
        static_walls=std_funnels(624),
        pegs=[{"x": 210, "y": 542, "r": 9}],
        objects=objs,
    )


def lv_44():
    # Right-to-Left Pendulum smashing Left Slanted Glass-Ice Balcony (ZERO silhouette overlap with Lv.11!)
    objs = [
        make_obj("iron44", 352, 246, 42, 42, "iron_core", "circle", r=21, is_target=False, friction=0.01, density=0.025),
        make_obj("ice44", 122, 412, 92, 30, "frozen_shell", "polygon", poly_chamfer_rect(92, 30, 6), angle_deg=26, color_idx=2, is_target=False, friction=0.14),
    ]
    a = math.radians(26)
    for i, (s, n) in enumerate([(-42, 28), (2, 28), (46, 28), (-20, 70), (24, 70), (2, 112)]):
        fx = 104 + s * math.cos(a) + n * math.sin(a)
        fy = 354 + s * math.sin(a) - n * math.cos(a)
        objs.append(make_fruit(f"f44_{i}", fx, fy, 40, color_idx=i, friction=0.05))
    return make_level_shell(
        44, "右摆锤破斜冰台", "Right-Pendulum Ice Balcony", "hard", "active_squeeze", 4,
        "剪断右绳荡起左摆重锤击碎斜玻墙，再双刀斩开斜冰托盘，左侧液压将鲜果全部推入！",
        "Snip the right tether to swing the hammer LEFT through the glass, then double-slice the slanted ice!",
        static_walls=[
            {"x": 22, "y": 240, "w": 12, "h": 220, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 104, "y": 354, "w": 148, "h": 14, "angleDeg": 26, "friction": 0.008, "role": "ramp"},
            {"x": 46, "y": 612, "w": 128, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 374, "y": 612, "w": 128, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[{"id": "g44", "x": 182, "y": 334, "w": 14, "h": 136, "angleDeg": 26, "breakSpeed": 2.0}],
        pegs=[{"x": 100, "y": 438, "r": 8}, {"x": 146, "y": 460, "r": 8}],
        squeeze_walls=[{"side": "left", "x": 36, "y": 240, "w": 18, "h": 168, "angleDeg": 0, "targetX": 94, "speed": 0.45, "maxPressure": 18, "trigger": "after_first_cut"}],
        ropes=[
            {"id": "r44_hold", "anchorX": 400, "anchorY": 246, "targetId": "iron44", "color": "#FF9F1C"},
            {"id": "r44_swing", "anchorX": 222, "anchorY": 170, "targetId": "iron44", "color": "#F59E0B"},
        ],
        objects=objs,
    )


def lv_45():
    # JUICY RELEASE #7: 50-Fruit 5-Column Sky-Pipe Organ Arpeggio (hidden sky reservoirs pouring nonstop!)
    objs = []
    ropes = []
    walls = [
        {"x": 42, "y": 594, "w": 136, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        {"x": 378, "y": 594, "w": 136, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
    ]
    xs = [82, 146, 210, 274, 338]
    counts = [8, 9, 10, 11, 12]
    rope_colors = ["#FF6B2B", "#FF1E8E", "#00D4FF", "#8CE619", "#9B51FF"]
    for dx in [50, 114, 178, 242, 306, 370]:
        walls.append({"x": dx, "y": 55, "w": 8, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"})
    for ci, (cx, cnt) in enumerate(zip(xs, counts)):
        plug_y = 448 - ci * 14
        objs.append(make_slab(f"org45_{ci}", cx, plug_y, 50, 18, color_idx=ci, friction=0.14, is_target=False))
        ropes.append({"id": f"ro45_{ci}", "anchorX": cx, "anchorY": 62, "targetId": f"org45_{ci}", "color": rope_colors[ci]})
        for r in range(cnt):
            objs.append(make_fruit(f"po45_{ci}_{r}", cx, plug_y - 31 - r * 42, 38, color_idx=ci + r, friction=0.025))
    return make_level_shell(
        45, "五管风琴·通天果瀑", "50-Fruit Sky Pipe Organ", "normal", "hopper_overflow", 5,
        "爆汁管风琴！横扫五闸，50颗鲜果自屏外倾泻奏响乐章！", "JUICY ARPEGGIO! Swipe all 5 pipes to unleash 50 sky-stacked fruits!",
        hopper_height=440,
        static_walls=walls,
        ropes=ropes,
        objects=objs,
    )


def lv_46():
    # Golden Core: Under-Roof Pendulum Button Vault!
    # Steel canopy blocks vertical cuts above the red button; snip left tether so iron pendulum swings UNDER the roof to slam the red button and free the Golden King!
    objs = [
        make_obj("iron46", 54, 380, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01),
        make_fruit("king46", 318, 250, 48, color_idx=0, friction=0.03, is_golden=True),
        make_fruit("dec46_1", 282, 206, 40, color_idx=1, friction=0.05, is_target=False),
        make_fruit("dec46_2", 354, 206, 40, color_idx=2, friction=0.05, is_target=False),
    ]
    return make_level_shell(
        46, "摆锤撞钮·开启王座", "Under-Roof Pendulum Button", "hard", "contraption_hybrid", 3,
        "皇冠速降！红按钮被钢顶封死无法直砸！剪断左绳让铁摆锤从钢顶下方荡入压钮，开闸释放金王！",
        "KING MODE! Swing the iron pendulum UNDER the steel roof to trigger the red button & release the Golden King!",
        win_percent=100, win_rule="golden_core",
        static_walls=[
            {"x": 210, "y": 496, "w": 78, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 254, "y": 196, "w": 12, "h": 210, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 382, "y": 196, "w": 12, "h": 210, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 344, "y": 546, "w": 140, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
            {"x": 36, "y": 620, "w": 100, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[{"x": 210, "y": 370, "w": 116, "h": 14, "angleDeg": 0}],
        ropes=[
            {"id": "r46_hold", "anchorX": 14, "anchorY": 372, "targetId": "iron46", "color": "#FF9F1C"},
            {"id": "r46_swing", "anchorX": 182, "anchorY": 308, "targetId": "iron46", "color": "#F59E0B"},
        ],
        buttons=[{"id": "btn46", "x": 210, "y": 484, "w": 66, "h": 12, "gateIds": ["gate46"], "color": "#FF2E54"}],
        gates=[{"id": "gate46", "x": 318, "y": 292, "w": 120, "h": 16, "angleDeg": 0, "openDx": 134, "openDy": 0, "speed": 4.0, "color": "#FF2E54"}],
        objects=objs,
    )


def lv_47():
    # Criss-Cross Double Zigzag Rails! Left convoy rolls R→L and Right convoy rolls L→R down opposing 28° zigzag ramps!
    objs = [
        make_slab("st47_L", 184, 240, 22, 50, angle_deg=28, color_idx=0, friction=0.04, is_target=False),
        make_slab("st47_R", 236, 312, 22, 50, angle_deg=-28, color_idx=2, friction=0.04, is_target=False),
    ]
    aL = math.radians(28)
    for i, s in enumerate([-58, -19, 20, -38, 1]):
        n = 27 if i < 3 else 66
        fx = 104 + s * math.cos(aL) + n * math.sin(aL)
        fy = 204 + s * math.sin(aL) - n * math.cos(aL)
        objs.append(make_fruit(f"zz47L_{i}", fx, fy, 40, color_idx=i, friction=0.005))
    aR = math.radians(-28)
    for i, s in enumerate([58, 19, -20, 38, -1]):
        n = 27 if i < 3 else 66
        fx = 316 + s * math.cos(aR) + n * math.sin(aR)
        fy = 276 + s * math.sin(aR) - n * math.cos(aR)
        objs.append(make_fruit(f"zz47R_{i}", fx, fy, 40, color_idx=i + 2, friction=0.005))
    return make_level_shell(
        47, "双轨交叉之字滑道", "Criss-Cross Zigzag Rails", "normal", "avalanche", 3,
        "双轨交错！剪断左右双色止挡绳，两列鲜果沿交叉Z字滑道交汇入机！", "Snip both stopper ropes to send twin fruit convoys racing down criss-cross zigzag rails!",
        static_walls=[
            {"x": 104, "y": 204, "w": 162, "h": 14, "angleDeg": 28, "friction": 0.002, "role": "ramp"},
            {"x": 316, "y": 276, "w": 162, "h": 14, "angleDeg": -28, "friction": 0.002, "role": "ramp"},
            {"x": 112, "y": 448, "w": 168, "h": 14, "angleDeg": 28, "friction": 0.002, "role": "ramp"},
            {"x": 308, "y": 512, "w": 168, "h": 14, "angleDeg": -28, "friction": 0.002, "role": "ramp"},
            {"x": 20, "y": 350, "w": 12, "h": 260, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 400, "y": 390, "w": 12, "h": 280, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        ],
        ropes=[
            {"id": "r47_L", "anchorX": 184, "anchorY": 118, "targetId": "st47_L", "color": "#FF6B2B"},
            {"id": "r47_R", "anchorX": 236, "anchorY": 190, "targetId": "st47_R", "color": "#00D4FF"},
        ],
        objects=objs,
    )


def lv_48():
    # ENTANGLED NO BOMB: Dual-Seesaw Bomb Quarantine!
    # Left seesaw pours RIGHT onto Right seesaw's inner arm -> Naive cut tips haz48 LEFT into shredder (hazShred=true)!
    # Smart Cut 1 snips right iron rope -> iron slams far-right arm of Right seesaw FIRST, dumping iron+haz48 into Right Pit!
    # Smart Cut 2 slices left prop -> all 5 fruits tip left seesaw RIGHT, bouncing off center cleanly into shredder (100% WIN)!
    objs = [
        make_obj("iron48", 326, 224, 38, 38, "iron_core", "circle", r=19, is_target=False, friction=0.01),
        make_obj("haz48", 254, 424, 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.008),
        make_obj("prop48_L", 64, 424, 32, 48, "sliceable", "polygon", poly_chamfer_rect(32, 48, 6), color_idx=0, friction=0.30, is_target=False),
        make_fruit("df48_0", 112, 356, 38, color_idx=1, friction=0.03),
        make_fruit("df48_1", 152, 356, 38, color_idx=2, friction=0.03),
        make_fruit("df48_2", 132, 316, 38, color_idx=3, friction=0.03),
        make_fruit("df48_3", 172, 316, 38, color_idx=0, friction=0.03),
        make_fruit("df48_4", 152, 276, 38, color_idx=1, friction=0.03),
    ]
    return make_level_shell(
        48, "双天平隔离排雷", "Dual-Seesaw Quarantine", "super_hard", "contraption_hybrid", 3,
        "高难排雷！直接放左天平鲜果会砸翻右天平把炸弹撞入粉碎机！先剪右绳砸翻右天平排雷入右坑，再切左柱！",
        "NO BOMB! Snip the right rope FIRST to tip the bomb into the right pit, THEN slice the left seesaw prop!",
        win_rule="avoid_hazard",
        static_walls=[
            {"x": 64, "y": 456, "w": 36, "h": 12, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 374, "y": 566, "w": 72, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 338, "y": 530, "w": 12, "h": 76, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 410, "y": 490, "w": 12, "h": 156, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            {"x": 38, "y": 616, "w": 110, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[],
        seesaws=[
            {"id": "ss48_1", "x": 120, "y": 388, "w": 152, "h": 14, "angleDeg": 0, "friction": 0.01},
            {"id": "ss48_2", "x": 276, "y": 454, "w": 136, "h": 14, "angleDeg": 0, "friction": 0.01},
        ],
        ropes=[{"id": "r48_iron", "anchorX": 326, "anchorY": 116, "targetId": "iron48", "color": "#FF9F1C"}],
        objects=objs,
    )


def lv_49():
    # Master Rube Goldberg Citadel!
    # Cut 1 snips left rope -> heavy Iron Ball drops straight through Glass -> slams Red Button -> slides Red Gate dropping TNT onto crimson Striker Anvil -> blows twin stone plugs holding 18-fruit citadel!
    objs = [
        make_obj("iron49", 116, 174, 40, 40, "iron_core", "circle", r=20, is_target=False, friction=0.01, density=0.026),
        make_obj("tnt49", 212, 228, 38, 38, "tnt", "circle", r=19, is_target=False, friction=0.01, blast_radius=154, detonate_speed=1.3),
        make_obj("st49_L", 276, 464, 62, 36, "hard_shell", "polygon", poly_chamfer_rect(62, 36, 6), color_idx=1, is_target=False, friction=0.28),
        make_obj("st49_R", 340, 464, 62, 36, "hard_shell", "polygon", poly_chamfer_rect(62, 36, 6), color_idx=2, is_target=False, friction=0.28),
    ]
    objs += make_poly_grid("f49", 3, 6, 308, 442, 42, 42, gap=2.0, start_color=0, friction=0.06, shape_fn=lambda r, c: "round")
    return make_level_shell(
        49, "大师机关城堡", "Master Rube Goldberg Citadel", "super_hard", "contraption_hybrid", 3,
        "终极鲁布·戈德堡机关！一剪左绳：铁球碎玻→压红钮→开闸放TNT砸红砧→轰爆石闸全仓泄洪！",
        "MASTERPIECE! One snip triggers Iron Ball → Glass → Red Button → Gate → TNT Striker → Fruit Flood!",
        static_walls=[
            {"x": 116, "y": 466, "w": 72, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 212, "y": 464, "w": 44, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "striker"},
            {"x": 238, "y": 196, "w": 12, "h": 400, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 382, "y": 250, "w": 12, "h": 540, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 36, "y": 620, "w": 96, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 384, "y": 594, "w": 96, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[{"id": "g49", "x": 116, "y": 334, "w": 84, "h": 14, "angleDeg": 0, "breakSpeed": 2.0}],
        pegs=[{"x": 252, "y": 492, "r": 8}, {"x": 364, "y": 492, "r": 8}],
        ropes=[{"id": "r49_hold", "anchorX": 116, "anchorY": 96, "targetId": "iron49", "color": "#FF9F1C"}],
        buttons=[{"id": "btn49", "x": 116, "y": 454, "w": 62, "h": 12, "gateIds": ["gate49"], "color": "#FF2E54"}],
        gates=[{"id": "gate49", "x": 212, "y": 256, "w": 76, "h": 14, "angleDeg": 0, "openDx": -88, "openDy": 0, "speed": 4.4, "color": "#FF2E54"}],
        objects=objs,
    )


def lv_50():
    # GRAND FINALE (Lv.50 BONUS JUICY): 46-Fruit Sky-Pool Amphitheater Festival!
    # Twin sky-pools extend ABOVE the screen -> 1 rope snip blasts both ice arches -> 46 fruits pour from off-screen across balconies & twin windmills!
    objs = [
        make_obj("tnt50", 210, 148, 42, 42, "tnt", "circle", r=21, is_target=False, friction=0.01, blast_radius=136, detonate_speed=1.3),
        make_obj("ice50_L", 136, 294, 96, 30, "frozen_shell", "polygon", poly_chamfer_rect(96, 30, 7), color_idx=2, is_target=False, friction=0.14),
        make_obj("ice50_R", 284, 294, 96, 30, "frozen_shell", "polygon", poly_chamfer_rect(96, 30, 7), color_idx=2, is_target=False, friction=0.14),
    ]
    # Left & Right elevated Sky-Pools (2x10 = 20 fruits per wing = 40 sky fruits, top 4 rows hidden off-screen!)
    objs += make_poly_grid("sky50L", 2, 10, 118, 274, 42, 42, gap=2.0, start_color=0, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("sky50R", 2, 10, 302, 274, 42, 42, gap=2.0, start_color=2, friction=0.03, shape_fn=lambda r, c: "round")
    # Mid-tier Balcony Fruit Choirs (3 per side resting on 32° outer terraces!)
    aL = math.radians(32)
    for i, s in enumerate([-32, 6, 44]):
        objs.append(make_fruit(f"bal50L_{i}", 66 + s * math.cos(aL) + 27 * math.sin(aL), 406 + s * math.sin(aL) - 27 * math.cos(aL), 36, color_idx=i, friction=0.04))
    aR = math.radians(-32)
    for i, s in enumerate([32, -6, -44]):
        objs.append(make_fruit(f"bal50R_{i}", 354 + s * math.cos(aR) + 27 * math.sin(aR), 406 + s * math.sin(aR) - 27 * math.cos(aR), 36, color_idx=i + 2, friction=0.04))
    return make_level_shell(
        50, "50关大师盛典·天瀑剧场", "Lv.50 Grand 46-Fruit Sky Amphitheater", "bonus", "contraption_hybrid", 6,
        "50关大师盛典！剪绳引爆双冰门，46颗屏外天果倾泻剧场！",
        "LV.50 FINALE! Snip the firework TNT rope to shower 46 sky-stacked fruits through twin windmills!",
        hopper_height=460,
        static_walls=[
            # Outer amphitheater walls extending above screen
            {"x": 20, "y": 50, "w": 14, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 400, "y": 50, "w": 14, "h": 720, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Inner sky-chute retainers keeping both off-screen wing columns cleanly stacked above ice gates
            {"x": 178, "y": -80, "w": 10, "h": 600, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 242, "y": -80, "w": 10, "h": 600, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Center striker anvil right between the two ice gates!
            {"x": 210, "y": 294, "w": 42, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "striker"},
            # Twin angled amphitheater balconies (wide open center chute for 46 sky-fruits!)
            {"x": 66, "y": 406, "w": 114, "h": 14, "angleDeg": 32, "friction": 0.006, "role": "ramp"},
            {"x": 354, "y": 406, "w": 114, "h": 14, "angleDeg": -32, "friction": 0.006, "role": "ramp"},
            {"x": 54, "y": 606, "w": 142, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 606, "w": 142, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 96, "y": 320, "r": 7}, {"x": 176, "y": 320, "r": 7},
            {"x": 244, "y": 320, "r": 7}, {"x": 324, "y": 320, "r": 7},
        ],
        windmills=[
            {"id": "wm50_L", "x": 116, "y": 524, "bladeLength": 112, "bladeWidth": 13, "angularSpeed": 1.9, "initialAngleDeg": 15},
            {"id": "wm50_R", "x": 304, "y": 524, "bladeLength": 112, "bladeWidth": 13, "angularSpeed": -1.9, "initialAngleDeg": -15},
        ],
        ropes=[{"id": "r50_tnt", "anchorX": 210, "anchorY": 62, "targetId": "tnt50", "color": "#FF6B2B"}],
        objects=objs,
    )


# =====================================================================
# CHAPTER 6 (Lv.51 - Lv.60): HELL TRIALS (Lv.51-55) & MASTER LAB (Lv.56-60)
# =====================================================================

def lv_51():
    # TRIAL 1 — THE CARVED-DEFLECTOR CATAPULT (斜切导炮 · 飞王越墙) [GOLDEN KING, STRICT 2 CUTS]:
    # Golden King sits cradled in the LEFT cup of a hinged seesaw inside a CLOSED dead-end pit behind a TALL WALL!
    # Massive Iron Ball hangs on a rope HIGH ON THE RIGHT above a flat jelly monolith (carve51).
    # - Naive (snip rope first / flat cut / down-right cut): Iron Ball never reaches seesaw -> 0% FAIL!
    # - Smart 2-Cut:
    #   1. Carve a steep DOWN-LEFT (~36°) deflector ramp out of carve51!
    #   2. Snip r51_iron -> Iron Ball drops onto your carved ramp, rockets LEFT onto the seesaw's RIGHT TIP,
    #      and FLINGS the Golden King off the angled sky-baffle cleanly UNDER the upper shelf & OVER the tall wall into the shredder!
    objs = [
        make_slab("carve51", 322, 188, 98, 72, color_idx=1, friction=0.001, otype="jelly", is_target=False, density=0.0008),
        make_obj("iron51", 342, 108, 44, 44, "iron_core", "circle", r=22, is_target=False, friction=0.001, density=0.16),
        make_fruit("king51", 108, 446, 44, color_idx=0, friction=0.002, is_golden=True),
    ]
    return make_level_shell(
        51, "斜切导炮 · 飞王越墙", "The Deflector Catapult", "super_hard", "contraption_hybrid", 2,
        "高墙死坑困金王，唯有借刀造坡",
        "King trapped behind a tall wall — redirect the ball!",
        win_percent=100, win_rule="golden_core", strict_cuts=True,
        static_walls=[
            {"x": 16, "y": 380, "w": 14, "h": 350, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 152, "y": 552, "w": 272, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            # Dividing wall separating seesaw arena from right shredder chute (top y = 396)
            {"x": 284, "y": 475, "w": 16, "h": 158, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            # Angled sky-deflector canopy (-30° at y=282) reflects soaring King cleanly RIGHT into the open chute (y=260..396)!
            {"x": 148, "y": 282, "w": 148, "h": 14, "angleDeg": -30, "friction": 0.001, "role": "ramp"},
            {"x": 324, "y": 232, "w": 102, "h": 14, "angleDeg": 0, "friction": 0.50, "role": "pedestal"},
            {"x": 382, "y": 166, "w": 12, "h": 144, "angleDeg": 0, "friction": 0.05, "role": "hopper_wall"},
            {"x": 406, "y": 410, "w": 14, "h": 310, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 354, "y": 608, "w": 128, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            {"x": 324, "y": 246, "w": 106, "h": 12, "angleDeg": 0},
        ],
        pegs=[
            {"x": 108, "y": 492, "r": 7},
            {"x": 76, "y": 446, "r": 7},
        ],
        seesaws=[
            {"id": "ss51", "x": 168, "y": 476, "w": 182, "h": 14, "angleDeg": 0, "friction": 0.02},
        ],
        ropes=[
            {"id": "r51_iron", "anchorX": 342, "anchorY": 48, "targetId": "iron51"},
        ],
        objects=objs,
    )


def lv_52():
    # TRIAL 2 — MID-AIR PENDULUM THROW (绝命钟摆 · 空中松绳) [REAL-TIME TIMING, STRICT 2 CUTS]:
    objs = [
        make_obj("iron52", 54, 182, 44, 44, "iron_core", "circle", r=22, is_target=False, friction=0.004, density=0.055),
    ]
    for i, (fx, fy) in enumerate([
        (338, 286), (374, 266),
        (338, 248), (374, 228),
        (338, 210), (374, 190),
        (338, 172), (374, 152),
    ]):
        objs.append(make_fruit(f"f52_{i}", fx, fy, 32, color_idx=i, friction=0.006))
    return make_level_shell(
        52, "绝命钟摆 · 空中松绳", "Mid-Air Pendulum Throw", "super_hard", "contraption_hybrid", 2,
        "高墙隔断玻璃穹顶，松绳只在刹那",
        "High glass vault across the wall — release mid-swing!",
        win_percent=95, strict_cuts=True,
        static_walls=[
            {"x": 12, "y": 350, "w": 12, "h": 400, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
            {"x": 124, "y": 546, "w": 224, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            {"x": 234, "y": 428, "w": 16, "h": 248, "angleDeg": 0, "friction": 0.05, "role": "hopper_wall"},
            {"x": 364, "y": 312, "w": 100, "h": 14, "angleDeg": -28, "friction": 0.004, "role": "ramp"},
            {"x": 404, "y": 360, "w": 14, "h": 420, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 358, "y": 608, "w": 118, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            {"x": 356, "y": 126, "w": 112, "h": 14, "angleDeg": 0},
        ],
        glass_walls=[
            {"id": "g52_wall", "x": 314, "y": 236, "w": 14, "h": 152, "angleDeg": 0, "breakSpeed": 5.2},
        ],
        ropes=[
            {"id": "r52_main", "anchorX": 166, "anchorY": 82, "targetId": "iron52"},
            {"id": "r52_hold", "anchorX": 18, "anchorY": 182, "targetId": "iron52"},
        ],
        objects=objs,
    )


def lv_53():
    # TRIAL 3 — 4-BEAM 3-CUT OVER-STACK KEYSTONE GAUNTLET (四闸三刀 · 密堆死锁) [STRICT 3 CUTS, 95%]:
    # FOUR blocking cross-beams (jam53_L, jam53_R, staggered jam53_mid & jam53_bot) with ONLY 3 STRICT CUTS!
    # - Central vertical steel spine (x=210) blocks ALL cross-silo 1-swipes (0% FAIL)!
    # - jam53_mid (x=176, y=444) and jam53_bot (x=252, y=514) are staggered:
    #   * Cutting L + R + bot (skipping mid): all 12 over-stacked fruits JAM SOLID on jam53_mid (~14% FAIL)!
    #   * Cutting vertically through x=176 misses jam53_bot (0% FAIL)!
    #   * ONLY threading a crisp diagonal collinear slash through BOTH jam53_mid & jam53_bot (plus 1 cut each for L & R)
    #     decompresses the entire over-stacked Y-choke to 100% WIN!
    objs = [
        # Staggered bottom choke gate (x=252, y=514, w=146 -> left=179, right=325)
        make_slab("jam53_bot", 252, 514, 146, 18, color_idx=0, friction=0.04, is_target=False),
        make_fruit("j53_c0", 230, 486, 34, color_idx=0, friction=0.012),
        make_fruit("j53_c2", 272, 486, 34, color_idx=2, friction=0.012),
        # Staggered mid keystone gate (x=176, y=444, w=144 -> left=104, right=248) bridging the upper Y-choke!
        make_slab("jam53_mid", 176, 444, 144, 18, color_idx=3, friction=0.04, is_target=False),
        # Upper-Left Silo beam + 6 fruits (x=104, y=282)
        make_slab("jam53_L", 104, 282, 132, 18, color_idx=1, friction=0.04, is_target=False),
        # Upper-Right Silo beam + 6 fruits (x=316, y=318)
        make_slab("jam53_R", 316, 318, 132, 18, color_idx=2, friction=0.04, is_target=False),
    ]
    objs += make_poly_grid("j53_L", 3, 2, 104, 271, 34, 34, gap=2.0, start_color=0, friction=0.006, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("j53_R", 3, 2, 316, 307, 34, 34, gap=2.0, start_color=2, friction=0.006, shape_fn=lambda r, c: "round")
    return make_level_shell(
        53, "四闸三刀 · 密堆死锁", "Four-Gate Over-Stack Jam", "super_hard", "hopper_overflow", 3,
        "四道重闸只给三刀，少破一闸必堵",
        "4 gates, 3 strict cuts — miss one and it jams!",
        win_percent=95, strict_cuts=True,
        static_walls=[
            {"x": 24, "y": 240, "w": 14, "h": 260, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 396, "y": 260, "w": 14, "h": 280, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Right converging chute (left chute is steel-armored in steel_plates below!)
            {"x": 324, "y": 402, "w": 168, "h": 14, "angleDeg": -30, "friction": 0.002, "role": "ramp"},
            # Lower left deflector sealed flush to jam53_bot left lip so ZERO fruits bypass jam53_bot!
            {"x": 114, "y": 494, "w": 146, "h": 14, "angleDeg": 34, "friction": 0.002, "role": "ramp"},
            {"x": 334, "y": 484, "w": 14, "h": 92, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            # Shredder funnels
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            # Central vertical steel spine blocks cross-silo 1-swipes & vertical center swipes!
            {"x": 210, "y": 292, "w": 14, "h": 144, "angleDeg": 0},
            # Flush steel-armored left chute ramp blocks 1-swipe vertical cheese through BOTH jam53_L and jam53_mid!
            {"x": 76, "y": 396, "w": 144, "h": 14, "angleDeg": 34},
            # Outer-right steel baffle blocks grazing vertical cuts on jam53_mid's right tip
            {"x": 284, "y": 444, "w": 54, "h": 12, "angleDeg": 0},
        ],
        pegs=[
            {"x": 44, "y": 300, "r": 5}, {"x": 164, "y": 300, "r": 5},
            {"x": 256, "y": 336, "r": 5}, {"x": 376, "y": 336, "r": 5},
            {"x": 112, "y": 462, "r": 6}, {"x": 240, "y": 462, "r": 6},
            {"x": 188, "y": 532, "r": 6}, {"x": 316, "y": 532, "r": 6},
        ],
        objects=objs,
    )


def lv_54():
    # TRIAL 4 — THE GUILLOTINE BOMB-SANDWICH (断头截雷 · 毫秒关闸) [NO BOMB, REAL-TIME TIMING, STRICT 2 CUTS]:
    objs = [
        make_slab("floor54", 210, 504, 134, 22, color_idx=0, friction=0.14, is_target=False),
        make_slab("spacer54", 210, 344, 24, 52, color_idx=2, friction=0.04, is_target=False),
        make_obj("div54", 210, 308, 94, 16, "hard_shell", "polygon", poly_chamfer_rect(94, 16, 4), color_idx=1, is_target=False, friction=0.14),
        make_obj("haz54_L", 186, 278, 38, 38, "hazard", "circle", r=19, is_target=False, friction=0.06),
        make_obj("haz54_R", 234, 278, 38, 38, "hazard", "circle", r=19, is_target=False, friction=0.06),
        make_obj("iron54", 62, 198, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02, density=0.028),
    ]
    objs += make_poly_grid("f54", 3, 3, 210, 491, 38, 38, gap=2.0, start_color=0, friction=0.012, shape_fn=lambda r, c: "round")
    return make_level_shell(
        54, "断头截雷 · 毫秒关闸", "Guillotine Bomb-Sandwich", "super_hard", "contraption_hybrid", 2,
        "双雷压顶同仓坠，毫秒关闸定生死",
        "NO BOMB! Slam the gate between fruits and bombs!",
        win_percent=92, win_rule="avoid_hazard", strict_cuts=True,
        static_walls=[
            {"x": 62, "y": 262, "w": 68, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 138, "y": 300, "w": 14, "h": 328, "angleDeg": 0, "friction": 0.005, "role": "hopper_wall"},
            {"x": 282, "y": 334, "w": 14, "h": 394, "angleDeg": 0, "friction": 0.005, "role": "hopper_wall"},
            {"x": 138, "y": 496, "w": 14, "h": 48, "angleDeg": 0, "friction": 0.005, "role": "hopper_wall"},
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 150, "y": 526, "r": 6},
            {"x": 270, "y": 526, "r": 6},
        ],
        ropes=[
            {"id": "r54_trig", "anchorX": 62, "anchorY": 116, "targetId": "iron54"},
        ],
        buttons=[
            {"id": "btn54", "x": 62, "y": 250, "w": 56, "h": 12, "gateIds": ["gate54"], "color": "#00D4FF"},
        ],
        gates=[
            {"id": "gate54", "x": 62, "y": 456, "w": 134, "h": 16, "angleDeg": 0, "openDx": 148, "openDy": 0, "speed": 20.0, "color": "#00D4FF"},
        ],
        objects=objs,
    )


def lv_55():
    # TRIAL 5 — 4-STAGE REVERSE RUBE-GOLDBERG VAULT (翻桥借火 · 四段连锁) [STRICT 3 CUTS, 95%]:
    # HONEST 4-STAGE CHAIN — ZERO 2-CUT OR IRON-FIRST CHEESE!
    # - stone55 (mass ~45 < 100) is mechanically socket-locked between Top Pin (162,302), Bottom Pin (162,384), & Seat Pin (144,392):
    #   iron55 CANNOT budge stone55 even after 10,000 ticks!
    # - Cut 1 (r55_cw): Drops stone cw55 onto ss55's left end -> flips bridge from +14° to -22°; cw55 lands HARMLESSLY on top of steel roof!
    # - Cut 2 (r55_tnt): Drops tnt55 onto the flipped -22° bridge -> rockets LEFT and hits stone55 directly -> VAPORIZES stone55, opening a 54px clear lane!
    # - Cut 3 (r55_iron): Snips left tether holding heavy iron55 -> rockets down 26° ramp straight through the open lane onto BARE g55_floor -> 100% WIN!
    objs = [
        make_obj("tnt55", 352, 134, 36, 36, "tnt", "circle", r=18, is_target=False, friction=0.001, blast_radius=88, detonate_speed=1.6),
        make_obj("cw55", 256, 132, 34, 34, "hard_shell", "polygon", poly_chamfer_rect(34, 34, 8), color_idx=2, is_target=False, friction=0.85, density=0.036),
        make_obj("iron55", 58, 300, 42, 42, "iron_core", "circle", r=21, is_target=False, friction=0.001, density=0.055),
        make_obj("stone55", 144, 344, 24, 86, "hard_shell", "polygon", poly_chamfer_rect(24, 86, 5), angle_deg=0, color_idx=1, is_target=False, friction=0.90, density=0.022),
    ]
    # 2 cols x 3 rows (6 fruits) neatly inside x=228..300 (< right wall inner face 305), leaving x=145..228 100% bare glass!
    objs += make_poly_grid("f55", 2, 3, 264, 524, 34, 34, gap=2.0, start_color=0, friction=0.02, shape_fn=lambda r, c: "round")
    return make_level_shell(
        55, "翻桥借火 · 四段连锁", "Reverse Rube-Goldberg Vault", "super_hard", "contraption_hybrid", 3,
        "反倾斜桥、锁门重石、四环相扣",
        "Reversed bridge, locked iron, glass vault — chain all 4!",
        win_percent=95, strict_cuts=True,
        static_walls=[
            # Right dead-end trap pocket for naive TNT-first cut
            {"x": 408, "y": 250, "w": 14, "h": 210, "angleDeg": 0, "friction": 0.05, "role": "hopper_wall"},
            {"x": 384, "y": 350, "w": 56, "h": 14, "angleDeg": 0, "friction": 0.45, "role": "pedestal"},
            {"x": 356, "y": 324, "w": 12, "h": 54, "angleDeg": 0, "friction": 0.25, "role": "hopper_wall"},
            # Mid-left iron ball chamber + 26° launch ramp terminating right at stone55's socket!
            {"x": 22, "y": 290, "w": 14, "h": 148, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 76, "y": 342, "w": 120, "h": 14, "angleDeg": 26, "friction": 0.001, "role": "ramp"},
            # Bottom glass vault (wide bare-glass drop lane x=145..216; steel roof covers x=216..320!)
            {"x": 138, "y": 480, "w": 14, "h": 112, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 312, "y": 466, "w": 14, "h": 140, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            # Steel roof covers x=216..320 so cw55 lands HARMLESSLY on top while iron55 gets 54px clear gap past peg (162,380)!
            {"x": 268, "y": 388, "w": 104, "h": 14, "angleDeg": 0},
        ],
        glass_walls=[
            {"id": "g55_floor", "x": 225, "y": 536, "w": 160, "h": 14, "angleDeg": 0, "breakSpeed": 1.6},
        ],
        pegs=[
            # 3-pin mechanical door-frame socket locking stone55 vertically (zero creep forever; clear exit lane once TNT destroys stone55!)
            {"x": 162, "y": 302, "r": 5},
            {"x": 162, "y": 384, "r": 5},
            {"x": 144, "y": 392, "r": 5},
            # Right rest peg holds ss55 at +14°; left rest peg catches flipped ss55 at -22°
            {"x": 362, "y": 276, "r": 7},
            {"x": 216, "y": 294, "r": 7},
        ],
        seesaws=[
            {"id": "ss55", "x": 294, "y": 244, "w": 188, "h": 14, "angleDeg": 14, "friction": 0.001},
        ],
        ropes=[
            {"id": "r55_cw", "anchorX": 256, "anchorY": 64, "targetId": "cw55"},
            {"id": "r55_tnt", "anchorX": 352, "anchorY": 64, "targetId": "tnt55"},
            {"id": "r55_iron", "anchorX": 26, "anchorY": 290, "targetId": "iron55"},
        ],
        objects=objs,
    )


def lv_56():
    # MASS-PRESERVING BLOCK HAMMER (留重破玻·少切为王):
    objs = [
        make_slab("hammer56", 210, 174, 192, 74, color_idx=0, friction=0.04, density=0.0132, is_target=False),
    ]
    objs += make_poly_grid("f56L", 2, 3, 122, 448, 38, 38, gap=2.0, start_color=0, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("f56R", 2, 3, 298, 448, 38, 38, gap=2.0, start_color=2, friction=0.03, shape_fn=lambda r, c: "round")
    return make_level_shell(
        56, "留重破玻·少切为王", "Mass-Hammer Glass Vault", "hard", "contraption_hybrid", 2,
        "全场无铁球，下方防弹玻璃纹丝不动——唯有重器方可破局。",
        "No iron ball in sight — only sheer intact mass can shatter the vault glass below.",
        strict_cuts=True,
        static_walls=[
            {"x": 76, "y": 376, "w": 14, "h": 196, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 344, "y": 376, "w": 14, "h": 196, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        glass_walls=[
            {"id": "g56_floor", "x": 210, "y": 466, "w": 254, "h": 14, "angleDeg": 0, "breakSpeed": 3.6},
        ],
        pegs=[
            {"x": 132, "y": 222, "r": 9},
            {"x": 288, "y": 222, "r": 9},
        ],
        objects=objs,
    )


def lv_57():
    # CROSSROADS DELAY-SHIELD (借桥排雷·十字时序) [NO BOMB]:
    ang = math.radians(14)
    ca, sa = math.cos(ang), math.sin(ang)
    hx = 174 + (-62) * ca + 33 * sa
    hy = 264 + (-62) * sa - 33 * ca
    sx = 174 + (-16) * ca + 40 * sa
    sy = 264 + (-16) * sa - 40 * ca
    p1x = 174 + (-66) * ca - 22 * sa
    p1y = 264 + (-66) * sa + 22 * ca
    p2x = 174 + (66) * ca - 22 * sa
    p2y = 264 + (66) * sa + 22 * ca
    objs = [
        make_slab("shield57", 174, 264, 210, 22, color_idx=1, friction=0.008, angle_deg=14, is_target=False),
        make_obj("haz57", round(hx, 1), round(hy, 1), 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.005),
        make_slab("stop57", round(sx, 1), round(sy, 1), 22, 54, color_idx=0, friction=0.14, angle_deg=14, is_target=False),
        make_slab("plug57", 174, 484, 152, 24, color_idx=2, friction=0.14),
    ]
    objs += make_poly_grid("f57", 3, 3, 174, 466, 42, 42, gap=2.0, start_color=0, friction=0.04, shape_fn=lambda r, c: "round")
    return make_level_shell(
        57, "借桥排雷·十字时序", "Crossroads Delay-Shield", "hard", "contraption_hybrid", 2,
        "炸弹高悬果仓之上，拆桥则毁、留桥则危——先手决定生死。",
        "NO BOMB! One wrong first move sends the bomb straight into the shredder.",
        win_rule="avoid_hazard", strict_cuts=True,
        static_walls=[
            {"x": 66, "y": 196, "w": 14, "h": 116, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 356, "y": 430, "w": 106, "h": 14, "angleDeg": 0, "friction": 0.30, "role": "pedestal"},
            {"x": 304, "y": 392, "w": 12, "h": 88, "angleDeg": 0, "friction": 0.20, "role": "hopper_wall"},
            {"x": 406, "y": 356, "w": 12, "h": 162, "angleDeg": 0, "friction": 0.20, "role": "hopper_wall"},
            {"x": 86, "y": 428, "w": 12, "h": 124, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 262, "y": 428, "w": 12, "h": 124, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 48, "y": 608, "w": 144, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 144, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": round(p1x, 1), "y": round(p1y, 1), "r": 8},
            {"x": round(p2x, 1), "y": round(p2y, 1), "r": 8},
            {"x": 114, "y": 508, "r": 8},
            {"x": 234, "y": 508, "r": 8},
        ],
        objects=objs,
    )


def lv_58():
    # COLLINEAR TWIN-ICE GAUNTLET (冰晶双锁·斜线贯通):
    objs = [
        make_obj("ice58_L", 156, 294, 134, 30, "frozen_shell", "polygon", poly_chamfer_rect(134, 30, 7), color_idx=2, is_target=False, friction=0.12),
        make_obj("ice58_R", 264, 444, 134, 30, "frozen_shell", "polygon", poly_chamfer_rect(134, 30, 7), color_idx=2, is_target=False, friction=0.12),
    ]
    objs += make_poly_grid("f58_L", 3, 2, 156, 272, 38, 38, gap=2.0, start_color=0, friction=0.03, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("f58_R", 3, 2, 264, 422, 38, 38, gap=2.0, start_color=2, friction=0.03, shape_fn=lambda r, c: "round")
    return make_level_shell(
        58, "冰晶双锁·斜线贯通", "Collinear Twin-Ice Gauntlet", "super_hard", "contraption_hybrid", 3,
        "双层寒冰配钢障，刀数严格见底——几何之美藏于一线之间。",
        "Twin double-hit ice locks with strict blade budget — find the hidden geometry.",
        strict_cuts=True,
        static_walls=[
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        steel_plates=[
            {"x": 318, "y": 294, "w": 112, "h": 14, "angleDeg": -28},
            {"x": 102, "y": 462, "w": 112, "h": 14, "angleDeg": 28},
        ],
        pegs=[
            {"x": 96, "y": 318, "r": 7}, {"x": 216, "y": 318, "r": 7},
            {"x": 204, "y": 468, "r": 7}, {"x": 324, "y": 468, "r": 7},
        ],
        objects=objs,
    )


def lv_59():
    # TWIN-WINDMILL SQUEEZE QUARANTINE (双风车液压排雷) [NO BOMB]:
    objs = [
        make_obj("iron59", 56, 174, 34, 34, "iron_core", "circle", r=17, is_target=False, friction=0.02),
        make_obj("haz59", 334, 186, 40, 40, "hazard", "circle", r=20, is_target=False, friction=0.005),
        make_fruit("guard59", 290, 206, 44, color_idx=2, friction=0.04),
        make_slab("plug59", 216, 382, 152, 24, color_idx=1, friction=0.16),
    ]
    objs += make_poly_grid("f59", 3, 3, 216, 364, 42, 42, gap=2.0, start_color=0, friction=0.04, shape_fn=lambda r, c: "round")
    return make_level_shell(
        59, "双风车液压排雷", "Windmill Squeeze Quarantine", "super_hard", "active_squeeze", 2,
        "液压墙步步紧逼，双风车飞转其下——两刀定乾坤！",
        "NO BOMB! Hydraulic pressure, twin windmills, and only 2 strict cuts.",
        win_rule="avoid_hazard", strict_cuts=True,
        static_walls=[
            {"x": 56, "y": 264, "w": 64, "h": 14, "angleDeg": 0, "friction": 0.25, "role": "pedestal"},
            {"x": 354, "y": 212, "w": 112, "h": 14, "angleDeg": -28, "friction": 0.005, "role": "ramp"},
            {"x": 24, "y": 460, "w": 12, "h": 260, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 396, "y": 460, "w": 12, "h": 260, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 54, "y": 608, "w": 146, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 146, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        squeeze_walls=[
            {"side": "left", "x": 118, "y": 310, "w": 18, "h": 148, "angleDeg": 0, "targetX": 148, "speed": 10, "maxPressure": 2.2, "trigger": "after_first_cut"},
        ],
        pegs=[{"x": 154, "y": 406, "r": 8}, {"x": 278, "y": 406, "r": 8}],
        windmills=[
            {"id": "wm59_L", "x": 126, "y": 512, "bladeLength": 112, "bladeWidth": 13, "angularSpeed": 1.65, "initialAngleDeg": 15},
            {"id": "wm59_R", "x": 294, "y": 512, "bladeLength": 112, "bladeWidth": 13, "angularSpeed": -1.65, "initialAngleDeg": -15},
        ],
        ropes=[{"id": "r59_btn", "anchorX": 56, "anchorY": 96, "targetId": "iron59"}],
        buttons=[{"id": "btn59", "x": 56, "y": 252, "w": 56, "h": 12, "gateIds": ["gate59_lock"], "color": "#00D4FF"}],
        gates=[{"id": "gate59_lock", "x": 310, "y": 98, "w": 16, "h": 84, "angleDeg": 0, "openDx": 0, "openDy": 104, "speed": 14.0, "color": "#00D4FF"}],
        objects=objs,
    )


def lv_60():
    # LV.60 GRAND OVER-STACK VAULT FINALE (终极双仓·爆石疏流):
    objs = [
        make_obj("tnt60", 98, 224, 40, 40, "tnt", "circle", r=20, is_target=False, friction=0.01, blast_radius=112, detonate_speed=1.3),
        make_obj("st60_L", 64, 466, 56, 34, "hard_shell", "polygon", poly_chamfer_rect(56, 34, 6), color_idx=1, is_target=False, friction=0.28),
        make_obj("st60_R", 126, 466, 56, 34, "hard_shell", "polygon", poly_chamfer_rect(56, 34, 6), color_idx=2, is_target=False, friction=0.28),
        make_slab("jam60_bot", 296, 488, 132, 24, color_idx=0, friction=0.12),
        make_slab("jam60_mid", 296, 402, 166, 24, color_idx=1, friction=0.12),
    ]
    objs += make_poly_grid("f60_L", 2, 3, 95, 444, 42, 42, gap=2.0, start_color=0, friction=0.04, shape_fn=lambda r, c: "round")
    for i, fx in enumerate([254, 296, 338]):
        objs.append(make_fruit(f"f60_rm{i}", fx, 452, 40, color_idx=i + 1, friction=0.04))
    objs += make_poly_grid("f60_R", 3, 3, 296, 384, 40, 40, gap=2.0, start_color=2, friction=0.04, shape_fn=lambda r, c: "round")
    return make_level_shell(
        60, "终极双仓·爆石疏流", "Twin-Vault Over-Stack", "super_hard", "contraption_hybrid", 3,
        "左仓硬石压顶、右仓密堆卡口，三刀破局",
        "Twin vaults: stone-capped left, over-stacked right — 3 strict cuts!",
        strict_cuts=True,
        static_walls=[
            {"x": 24, "y": 310, "w": 12, "h": 340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 182, "y": 310, "w": 14, "h": 360, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 396, "y": 290, "w": 12, "h": 340, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 208, "y": 420, "w": 56, "h": 14, "angleDeg": 36, "friction": 0.01, "role": "ramp"},
            {"x": 384, "y": 420, "w": 56, "h": 14, "angleDeg": -36, "friction": 0.01, "role": "ramp"},
            {"x": 54, "y": 608, "w": 148, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 366, "y": 608, "w": 148, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 44, "y": 494, "r": 8}, {"x": 148, "y": 494, "r": 8},
            {"x": 240, "y": 512, "r": 8}, {"x": 352, "y": 512, "r": 8},
        ],
        ropes=[{"id": "r60_tnt", "anchorX": 98, "anchorY": 120, "targetId": "tnt60"}],
        objects=objs,
    )


def lv_new_55():
    # BRAND-NEW JUICY RELEASE #9 (right after Lv.54 Hard Spike): 28-Fruit Honeycomb Z-Cascade!
    # 4 staggered rope-hung honeycomb fruit trays (7 fruits each = 28 explosive round fruits!)
    # over playful center Plinko bounce pegs — 1-2 sweeping slashes unleash a 28-fruit waterfall!
    objs = []
    ropes = []
    pods = [
        ("hc55_0", 112, 224, "#FF6B2B", 0),
        ("hc55_1", 308, 274, "#00D4FF", 2),
        ("hc55_2", 112, 396, "#FF1E8E", 1),
        ("hc55_3", 308, 446, "#8CE619", 3),
    ]
    for idx, (pid, cx, cy, rcol, cidx) in enumerate(pods):
        objs.append(make_slab(f"tray_{pid}", cx, cy, 136, 18, color_idx=cidx, friction=0.14, is_target=False))
        ropes.append({"id": f"rp_{pid}_L", "anchorX": cx - 48, "anchorY": cy - 116, "targetId": f"tray_{pid}", "color": rcol})
        ropes.append({"id": f"rp_{pid}_R", "anchorX": cx + 48, "anchorY": cy - 116, "targetId": f"tray_{pid}", "color": rcol})
        # 4 bottom + 3 top = 7 round fruits per pod (28 total!)
        for k, dx in enumerate([-46.5, -15.5, 15.5, 46.5]):
            objs.append(make_fruit(f"{pid}_b{k}", cx + dx, cy - 26, 30, color_idx=cidx + k, friction=0.025))
        for k, dx in enumerate([-31.0, 0.0, 31.0]):
            objs.append(make_fruit(f"{pid}_t{k}", cx + dx, cy - 58, 30, color_idx=cidx + k + 2, friction=0.025))
    return make_level_shell(
        55, "蜂巢果瀑·百果倾泻", "28-Fruit Honeycomb Cascade", "normal", "asmr_carve", 6,
        "爆汁释放！四层蜂巢28颗鲜果，横扫彩绳倾泻！",
        "JUICY RELEASE! Sweep the ropes to unleash 28 honeycomb fruits!",
        static_walls=[
            {"x": 18, "y": 380, "w": 12, "h": 380, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 402, "y": 380, "w": 12, "h": 380, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 52, "y": 604, "w": 146, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 368, "y": 604, "w": 146, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        pegs=[
            {"x": 210, "y": 318, "r": 9},
            {"x": 164, "y": 514, "r": 9},
            {"x": 256, "y": 514, "r": 9},
        ],
        ropes=ropes,
        objects=objs,
    )


def lv_new_60():
    # GRAND FINALE MEGA JUICY RELEASE (Lv.65!):
    # 54-Fruit Grand Fireworks Sky-Fountain! Center 4x9 (36 fruits, top 4 rows HIDDEN above screen!) + Left 3x3 (9) + Right 3x3 (9) = 54 FRUITS!
    # 1 sweeping slash across y=140 snips all 6 ropes -> 54 rainbow fruits pour from the sky through twin spinning windmills!
    objs = [
        make_slab("fw60_C", 210, 260, 134, 16, color_idx=0, friction=0.06, is_target=False),
        make_slab("fw60_L", 82, 384, 102, 16, color_idx=2, friction=0.06, is_target=False),
        make_slab("fw60_R", 338, 384, 102, 16, color_idx=1, friction=0.06, is_target=False),
    ]
    objs += make_poly_grid("f60C", 4, 9, 210, 248, 30, 30, gap=1.5, start_color=0, friction=0.02, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("f60L", 3, 3, 82, 372, 30, 30, gap=1.5, start_color=2, friction=0.02, shape_fn=lambda r, c: "round")
    objs += make_poly_grid("f60R", 3, 3, 338, 372, 30, 30, gap=1.5, start_color=1, friction=0.02, shape_fn=lambda r, c: "round")
    return make_level_shell(
        65, "终极烟花·天降百果", "Grand 54-Fruit Sky Fireworks", "bonus", "hopper_overflow", 6,
        "终极狂欢！横扫礼花彩绳，54颗鲜果从屏外倾天盛放！",
        "GRAND FINALE! Sweep the ropes to unleash 54 sky-fountain rainbow fruits!",
        hopper_height=420,
        static_walls=[
            # Center sky-fountain chute extending above top of screen
            {"x": 140, "y": -55, "w": 10, "h": 590, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 280, "y": -55, "w": 10, "h": 590, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 12, "y": 400, "w": 12, "h": 360, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 408, "y": 400, "w": 12, "h": 360, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
            {"x": 52, "y": 606, "w": 146, "h": 14, "angleDeg": 32, "friction": 0.01, "role": "funnel"},
            {"x": 368, "y": 606, "w": 146, "h": 14, "angleDeg": -32, "friction": 0.01, "role": "funnel"},
        ],
        windmills=[
            {"id": "wm60_L", "x": 138, "y": 514, "bladeLength": 96, "bladeWidth": 12, "angularSpeed": 2.3, "initialAngleDeg": 15},
            {"id": "wm60_R", "x": 282, "y": 514, "bladeLength": 96, "bladeWidth": 12, "angularSpeed": -2.3, "initialAngleDeg": -15},
        ],
        ropes=[
            {"id": "rp60_CL", "anchorX": 154, "anchorY": 70, "targetId": "fw60_C", "color": "#FF6B2B"},
            {"id": "rp60_CR", "anchorX": 266, "anchorY": 70, "targetId": "fw60_C", "color": "#FF6B2B"},
            {"id": "rp60_LL", "anchorX": 40, "anchorY": 92, "targetId": "fw60_L", "color": "#00D4FF"},
            {"id": "rp60_LR", "anchorX": 124, "anchorY": 92, "targetId": "fw60_L", "color": "#00D4FF"},
            {"id": "rp60_RL", "anchorX": 296, "anchorY": 92, "targetId": "fw60_R", "color": "#FF1E8E"},
            {"id": "rp60_RR", "anchorX": 380, "anchorY": 92, "targetId": "fw60_R", "color": "#FF1E8E"},
        ],
        objects=objs,
    )


# ==============================================================================
# PRECISION SIEVE & GIANT FRUIT DICING LEVELS (Layout Only, Tight Budgets)
# ==============================================================================
def lv_61():
    # DENSE CHECKERBOARD STEPPED SIEVE (隔格阶梯密阵 — Image 1 Dense Stacked Blueprint):
    # Tall containment frame densely packed with 21 alternating checkerboard fruits (6 tiers!)
    # perched on tiny micro-ledges directly above the central horizontal island + twin 3-step staircases.
    walls = [
        {"x": 14, "y": 270, "w": 12, "h": 388, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        {"x": 406, "y": 270, "w": 12, "h": 388, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        # Central horizontal island bar with subtle 8° twin-bevel peak so flat halves never balance forever
        {"x": 195, "y": 478, "w": 32, "h": 18, "angleDeg": -8, "friction": 0.01, "role": "pedestal"},
        {"x": 225, "y": 478, "w": 32, "h": 18, "angleDeg": 8, "friction": 0.01, "role": "pedestal"},
        # Left 3-step descending staircase (subtle 10° inward tilt)
        {"x": 24, "y": 476, "w": 28, "h": 18, "angleDeg": 10, "friction": 0.01, "role": "pedestal"},
        {"x": 52, "y": 498, "w": 28, "h": 18, "angleDeg": 10, "friction": 0.01, "role": "pedestal"},
        {"x": 80, "y": 520, "w": 28, "h": 18, "angleDeg": 10, "friction": 0.01, "role": "pedestal"},
        # Right 3-step descending staircase (mirrored)
        {"x": 396, "y": 476, "w": 28, "h": 18, "angleDeg": -10, "friction": 0.01, "role": "pedestal"},
        {"x": 368, "y": 498, "w": 28, "h": 18, "angleDeg": -10, "friction": 0.01, "role": "pedestal"},
        {"x": 340, "y": 520, "w": 28, "h": 18, "angleDeg": -10, "friction": 0.01, "role": "pedestal"},
    ]
    objs = []
    # Dense 7-column × 6-row alternating checkerboard matrix -> 21 tightly stacked 46px fruits!
    cols_x = [74, 119, 164, 210, 256, 301, 346]
    rows_y = [154, 210, 266, 322, 378, 434]
    idx = 0
    for r, ledge_y in enumerate(rows_y):
        active_cols = (0, 2, 4, 6) if r % 2 == 0 else (1, 3, 5)
        for c in active_cols:
            cx = cols_x[c]
            walls.append({
                "x": cx, "y": ledge_y, "w": 9, "h": 7,
                "angleDeg": 0, "friction": 0.05, "role": "pedestal",
            })
            objs.append(
                make_fruit(f"cb61_{r}_{c}", cx, ledge_y - 28.0, d=46, color_idx=idx, friction=0.03)
            )
            idx += 1

    return make_level_shell(
        61, "隔格阶梯密阵", "Dense Checkerboard Sieve", "hard", "precision_trim", 10,
        "21颗隔格水果密阵压顶，巧借连切疏通阶梯窄缝",
        "Slice efficiently through 21 densely packed fruits to clear the stepped slots.",
        strict_cuts=True,
        static_walls=walls,
        objects=objs,
    )


def lv_62():
    # GIANT FRUIT CHEVRON FUNNEL (巨果尖顶漏斗 — Image 2 Good Slice Blueprint, Tight 7 Cuts!):
    walls = [
        {"x": 8, "y": 292, "w": 16, "h": 480, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 412, "y": 292, "w": 16, "h": 480, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 168, "y": 356, "w": 108, "h": 22, "angleDeg": -42, "friction": 0.02, "role": "ramp"},
        {"x": 252, "y": 356, "w": 108, "h": 22, "angleDeg": 42, "friction": 0.02, "role": "ramp"},
        {"x": 64, "y": 488, "w": 236, "h": 26, "angleDeg": 42, "friction": 0.02, "role": "funnel"},
        {"x": 356, "y": 488, "w": 236, "h": 26, "angleDeg": -42, "friction": 0.02, "role": "funnel"},
    ]
    objs = [
        make_obj(
            "giant62_L", 104, 248, 168, 184, otype="sliceable", shape="polygon",
            vertices=poly_round(168, 184, 12), color_idx=0, friction=0.04,
        ),
        make_fruit("giant62_R", 318, 274, d=128, color_idx=1, friction=0.04),
    ]
    return make_level_shell(
        62, "巨果尖顶漏斗", "Giant Fruit Chevron Funnel", "hard", "precision_trim", 7,
        "刀数极紧！把巨果精准切碎，防大块在尖顶与窄口搭桥",
        "Tight cuts! Dice both giant fruits cleanly through the chevron & narrow mouth.",
        strict_cuts=True,
        static_walls=walls,
        pegs=[{"x": 210, "y": 320, "r": 12}],
        objects=objs,
    )


def lv_63():
    # TWIN MEGA-FRUITS & STAGGERED PEG SIEVE (双巨果钉网筛 — Good Slice Classic, Tight 8 Cuts!):
    walls = [
        {"x": 12, "y": 322, "w": 16, "h": 520, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 408, "y": 322, "w": 16, "h": 520, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 28, "y": 276, "w": 42, "h": 16, "angleDeg": 42, "friction": 0.02, "role": "ramp"},
        {"x": 392, "y": 276, "w": 42, "h": 16, "angleDeg": -42, "friction": 0.02, "role": "ramp"},
        {"x": 32, "y": 384, "w": 48, "h": 16, "angleDeg": 38, "friction": 0.02, "role": "ramp"},
        {"x": 388, "y": 384, "w": 48, "h": 16, "angleDeg": -38, "friction": 0.02, "role": "ramp"},
        {"x": 196, "y": 490, "w": 40, "h": 16, "angleDeg": -44, "friction": 0.02, "role": "ramp"},
        {"x": 224, "y": 490, "w": 40, "h": 16, "angleDeg": 44, "friction": 0.02, "role": "ramp"},
        {"x": 46, "y": 512, "w": 112, "h": 18, "angleDeg": 38, "friction": 0.02, "role": "funnel"},
        {"x": 374, "y": 512, "w": 112, "h": 18, "angleDeg": -38, "friction": 0.02, "role": "funnel"},
    ]
    pegs = [
        {"x": 106, "y": 276, "r": 10},
        {"x": 210, "y": 276, "r": 10},
        {"x": 314, "y": 276, "r": 10},
        {"x": 152, "y": 384, "r": 10},
        {"x": 268, "y": 384, "r": 10},
        {"x": 210, "y": 474, "r": 8},
    ]
    objs = [
        make_fruit("mega63_L", 122, 178, d=144, color_idx=2, friction=0.03),
        make_fruit("mega63_R", 298, 178, d=144, color_idx=3, friction=0.03),
    ]
    return make_level_shell(
        63, "双巨果钉网筛", "Twin Mega-Fruit Peg Sieve", "hard", "precision_trim", 8,
        "双巨果横切井字过三层错位钉网，切细才能不卡缝",
        "Tight cuts! Grid-dice twin mega-fruits through three staggered peg sieves.",
        strict_cuts=True,
        static_walls=walls,
        pegs=pegs,
        objects=objs,
    )


def lv_64():
    # ZIGZAG STAGGERED-SLOT MONOLITH (错层蛇形切块 — Slice Shapes Classic, Tight 8 Cuts!):
    walls = [
        {"x": 16, "y": 324, "w": 16, "h": 540, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 404, "y": 324, "w": 16, "h": 540, "angleDeg": 0, "friction": 0.02, "role": "hopper_wall"},
        {"x": 156, "y": 182, "w": 280, "h": 18, "angleDeg": 24, "friction": 0.02, "role": "ramp"},
        {"x": 264, "y": 398, "w": 280, "h": 18, "angleDeg": -24, "friction": 0.02, "role": "ramp"},
        {"x": 74, "y": 544, "w": 168, "h": 18, "angleDeg": 28, "friction": 0.02, "role": "funnel"},
        {"x": 346, "y": 544, "w": 168, "h": 18, "angleDeg": -28, "friction": 0.02, "role": "funnel"},
    ]
    objs = [
        make_slab("mono64_top", 295.5, 186, 188, 88, angle_deg=24, color_idx=0, friction=0.03, otype="sliceable"),
        make_slab("mono64_mid", 112, 416, 172, 84, angle_deg=-24, color_idx=2, friction=0.03, otype="sliceable"),
    ]
    return make_level_shell(
        64, "错层蛇形切块", "Zigzag Slot Monolith", "hard", "precision_trim", 8,
        "三层蛇形错口卡住两大块，少刀精准斜切防搭桥",
        "Tight cuts! Dice both monoliths cleanly through three zigzag narrow slots.",
        strict_cuts=True,
        static_walls=walls,
        objects=objs,
    )


def lv_65():
    # MILLSTONE & DENSE ALTERNATING FRUIT SIEVE (磨盘窄口果阵 — Tight 8 Cuts!):
    # Giant 148px center fruit + 6 stacked flanking fruits (3 left, 3 right) above rotating millstone.
    walls = [
        {"x": 10, "y": 318, "w": 14, "h": 510, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        {"x": 410, "y": 318, "w": 14, "h": 510, "angleDeg": 0, "friction": 0.01, "role": "hopper_wall"},
        # Upper hourglass shoulders (32° steep) leaving ~90px center throat (148px giant fruit cannot pass!)
        {"x": 86, "y": 250, "w": 150, "h": 18, "angleDeg": 32, "friction": 0.01, "role": "ramp"},
        {"x": 334, "y": 250, "w": 150, "h": 18, "angleDeg": -32, "friction": 0.01, "role": "ramp"},
        # Slim 10px micro-ledges for 6 densely stacked flanking fruits (3 per side, >48px outer clearance!)
        {"x": 74, "y": 134, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        {"x": 346, "y": 134, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        {"x": 74, "y": 192, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        {"x": 346, "y": 192, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        {"x": 74, "y": 382, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        {"x": 346, "y": 382, "w": 10, "h": 7, "angleDeg": 0, "friction": 0.05, "role": "pedestal"},
        # Lower steep V-chute walls (~74px twin exits around central peg)
        {"x": 60, "y": 512, "w": 136, "h": 20, "angleDeg": 36, "friction": 0.01, "role": "funnel"},
        {"x": 360, "y": 512, "w": 136, "h": 20, "angleDeg": -36, "friction": 0.01, "role": "funnel"},
    ]
    objs = [
        make_fruit("mill65_giant", 210, 174, d=148, color_idx=0, friction=0.02),
        make_fruit("mill65_TL", 74, 105, d=46, color_idx=1, friction=0.02),
        make_fruit("mill65_TR", 346, 105, d=46, color_idx=2, friction=0.02),
        make_fruit("mill65_UL", 74, 163, d=46, color_idx=3, friction=0.02),
        make_fruit("mill65_UR", 346, 163, d=46, color_idx=4, friction=0.02),
        make_fruit("mill65_ML", 74, 353, d=46, color_idx=2, friction=0.02),
        make_fruit("mill65_MR", 346, 353, d=46, color_idx=1, friction=0.02),
    ]
    return make_level_shell(
        65, "磨盘窄口果阵", "Millstone Fruit Sieve", "hard", "precision_trim", 8,
        "巨果配双侧叠果居于磨盘之上，精省刀数细切分流",
        "Tight cuts! Dice the giant & stacked side fruits through the millstone.",
        strict_cuts=True,
        static_walls=walls,
        pegs=[{"x": 210, "y": 506, "r": 12}],
        windmills=[
            {"id": "wm65_C", "x": 210, "y": 378, "bladeLength": 134, "bladeWidth": 14, "angularSpeed": 1.35, "initialAngleDeg": 12},
        ],
        objects=objs,
    )


# 65-Level Rising Sawtooth Difficulty Curve (All 65 levels preserved, zero deleted!):
# - Ch.1 (1-10): Onboarding + Lv.04 Juicy + Lv.10 37-Fruit Sky-Flood Juicy
# - Ch.2-Ch.7: EVERY x4 = Giant-Fruit / Dense-Stack / Master Hard Spike -> x5 = Explosive Juicy Release (with Sky-Waterfalls!)
#              EVERY x9 = Brutal Contraption / Hell Trial -> x0 = Explosive Juicy Sky-Waterfall Release!
# - Lv.64 Ultimate Hell Boss (翻桥借火) -> Lv.65 Grand 54-Fruit Sky Fireworks Finale!
BUILDERS = [
    # Chapter 1 (1-10): Golden Onboarding (lv_21 moved into Lv.08 so lv_08 Sky-Domino serves as Lv.60 Juicy!)
    lv_01, lv_02, lv_03, lv_04, lv_05, lv_06, lv_07, lv_21, lv_09, lv_10,
    # Chapter 2 (11-20): Lv.14 Giant Fruit Chevron (7 cuts!) -> Lv.15 Twin 40-Fruit Sky-Spires | Lv.19 Mass-Hammer -> Lv.20 Chandelier
    lv_11, lv_12, lv_13, lv_62, lv_15, lv_16, lv_17, lv_14, lv_56, lv_20,
    # Chapter 3 (21-30): Lv.24 21-Fruit Dense Checkerboard Sieve -> Lv.25 Plinko | Lv.29 Four-Gate Hell #1 -> Lv.30 44-Fruit Sky-Windmill
    lv_26, lv_22, lv_23, lv_61, lv_25, lv_19, lv_27, lv_28, lv_53, lv_30,
    # Chapter 4 (31-40): Lv.34 Zigzag Slot Monolith (8 cuts!) -> Lv.35 Pinatas | Lv.39 Mid-Air Pendulum Hell #2 -> Lv.40 50-Fruit Sky-Carnival
    lv_31, lv_32, lv_33, lv_64, lv_35, lv_36, lv_37, lv_24, lv_52, lv_40,
    # Chapter 5 (41-50): Lv.44 Twin Mega-Fruit Peg Sieve (8 cuts!) -> Lv.45 50-Fruit Sky-Organ | Lv.49 Deflector Catapult Hell #3 -> Lv.50 46-Fruit Sky-Amphitheater
    lv_41, lv_18, lv_47, lv_63, lv_45, lv_46, lv_44, lv_29, lv_51, lv_50,
    # Chapter 6 (51-60): Lv.54 Millstone Giant Sieve (8 cuts!) -> Lv.55 Honeycomb | Lv.59 Guillotine Bomb Hell #4 -> Lv.60 39-Fruit Sky-Domino
    lv_57, lv_39, lv_48, lv_65, lv_new_55, lv_59, lv_58, lv_49, lv_54, lv_08,
    # Chapter 7 (61-65): Master Vault Encore -> Lv.64 Ultimate 4-Stage Hell #5 -> Lv.65 Grand 54-Fruit Sky Fireworks Finale!
    lv_34, lv_60, lv_42, lv_55, lv_new_60,
]

# Non-spoiler concise hints (<= 18 Zh chars) for mid/late contraption levels so nothing spoils or ellipsizes
DESPOILED_HINTS = {
    16: ("先稳妥隔离炸弹，再释放仓内鲜果", "NO BOMB! Secure the bomb path before releasing fruits."),
    22: ("先落盾门封住炸弹，再放开鲜果", "NO BOMB! Drop the shield gate before releasing fruits."),
    23: ("悬锤TNT与硬石闸近在咫尺", "Pendulum TNT meets the stone gate."),
    26: ("冰封沙漏挡道，寻机破冰下漏", "Frozen hourglass blocks the chute."),
    27: ("Z字机关藏雷，先破局再放果", "NO BOMB! Trigger the Z-chute bridge before dropping fruits."),
    31: ("三绳悬空果篮，打破平衡即可倾泻", "Unbalance the 3-rope hammock to spill the fruits."),
    32: ("三枚TNT隐于中轴，一触即发", "Three TNTs poised around twin ice vaults."),
    33: ("双层跷跷板上下呼应，层层接力", "Twin seesaws stacked for a two-stage relay."),
    36: ("皇冠金王欲过断崖，须先合桥", "KING MODE! Extend the bridge before releasing the King."),
    37: ("双玻仓门连环封锁，铁球一穿而过", "Twin glass bunkers lined up for one heavy strike."),
    38: ("双风车护钢伞，寻隙速降金王", "KING MODE! Thread the Golden King past steel & windmills."),
    41: ("双级TNT接力，击碎左侧硬石闸", "Two-stage TNT chain aimed at the left stone vault."),
    42: ("双色电路封锁错层V翼，双绳开闸", "Dual color circuits lock the staggered V-wing vaults."),
    43: ("双轨交叉滑道，解除双侧止挡", "Twin criss-cross zigzag rails ready to roll."),
    46: ("钢顶罩红钮，绕下击发开王座", "KING MODE! Strike the button under the steel canopy."),
    47: ("斜冰叠玻墙，右锤蓄力破防", "Right pendulum faces angled glass & frozen ice."),
    48: ("双球高悬双斜玻，一击定胜负", "Twin iron balls suspended above angled glass vaults."),
    52: ("双钮连环控双闸，步步衔接", "Dual pressure buttons chained across two vaults."),
    53: ("双天平联动，失手即坠雷入机", "NO BOMB! Twin seesaws — quarantine the bomb first."),
    58: ("五环机关城堡，一触连锁引爆", "Master Rube-Goldberg citadel — trigger the chain!"),
    61: ("悬空炸弹挡道，先排雷再倾篮", "NO BOMB! Clear the mid-air bomb before tipping the basket."),
    63: ("风车下暗藏炸弹，先封雷道", "NO BOMB! Lock down the bomb chute above the windmill."),
}


def rebind_level(lv: dict, new_id: int) -> dict:
    lv = copy.deepcopy(lv)
    lv["id"] = new_id
    lv["chapter"] = (new_id - 1) // 10 + 1
    if new_id in JUICY_LEVEL_IDS:
        lv["juicyRelease"] = True
        lv.pop("strictCuts", None)
    else:
        lv.pop("juicyRelease", None)
        if new_id in STRICT_CUT_IDS:
            lv["strictCuts"] = True
        else:
            lv.pop("strictCuts", None)
    if new_id in DESPOILED_HINTS:
        zh, en = DESPOILED_HINTS[new_id]
        lv["hint"] = zh
        lv["hintEn"] = en
    if new_id in BENCHMARK_IDS:
        lv["benchmark"] = True
    else:
        lv.pop("benchmark", None)
    return lv


def upgrade_all_levels_to_fruits_and_jellies(lv: dict) -> dict:
    lv = copy.deepcopy(lv)
    lid = lv["id"]
    ch = lv.get("chapter") or ((lid - 1) // 10 + 1)
    arch = lv.get("archetype", "avalanche")

    is_chute_or_hopper = (
        lv.get("hopperHeight", 0) > 0
        or arch in ("hopper_overflow", "active_squeeze", "contraption_hybrid")
    )
    ch_palette = CHAPTER_GUMMY_PALETTES.get(ch, CHAPTER_GUMMY_PALETTES[1])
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
            or oid.startswith(("plug", "cant_beam", "arch", "melon_hold", "c_base", "base", "db_", "v12_0", "wm_", "beam", "hold", "top_cap", "gold_bridge", "mid_plug", "tnt_hold", "ham", "pin_", "tray", "org", "plinko", "carn", "sp30_plug", "fw60_", "bridge", "throne", "stop", "trap", "umb_deck", "x38_floor", "d21_base", "jam", "carve", "hammer", "tab", "shield", "shutter", "floor", "prop", "div", "spacer"))
            or (lid == 4 and oid.startswith("l"))
        )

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
                fkind = "watermelon" if lid in (12, 36) else "orange"
                o["layers"] = FRUIT_BASE_COLORS[fkind]
            else:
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
            if o["shape"] == "rect":
                o["shape"] = "polygon"
                o["vertices"] = poly_chamfer_rect(w, h, cut=min(9.0, h * 0.25))
            pal_pair = ch_palette[(lid + idx) % len(ch_palette)]
            if lid == 4:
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
            if o["shape"] == "rect":
                o["shape"] = "polygon"
                o["vertices"] = poly_chamfer_rect(w, h, cut=min(7.0, min(w, h) * 0.22))
            pal_pair = ch_palette[(lid + idx) % len(ch_palette)]
            fkind = "squishy" if (idx + lid) % 3 != 0 else "jelly"
            o["fruitKind"] = fkind
            o["layers"] = pal_pair

        fk = o["fruitKind"]
        if fk in ("watermelon", "orange", "lemon", "kiwi", "dragonfruit"):
            o["theme"] = "watermelon" if fk == "watermelon" else "macaron"
        elif fk == "cake":
            o["theme"] = "cake"
        else:
            o["theme"] = "jelly"

    return lv


if __name__ == "__main__":
    assert len(BUILDERS) == 65
    all_levels = [
        upgrade_all_levels_to_fruits_and_jellies(rebind_level(fn(), idx))
        for idx, fn in enumerate(BUILDERS, 1)
    ]
    for i, lv in enumerate(all_levels, 1):
        assert lv["id"] == i, f"Expected id {i}, got {lv['id']}"

    print("Count:", len(all_levels))
    print("Difficulty:", dict(Counter(l["difficulty"] for l in all_levels)))
    print("Archetype:", dict(Counter(l["archetype"] for l in all_levels)))
    plain_rects = sum(
        1 for l in all_levels for o in l["objects"]
        if o["shape"] == "rect" and o["type"] not in ("iron_core", "hard_shell", "frozen_shell")
    )
    non_round_fruits = sum(
        1 for l in all_levels for o in l["objects"]
        if o.get("fruitKind") in ROUND_FRUITS and len(o.get("vertices") or []) < 12
    )
    juicy_ids = [l["id"] for l in all_levels if l.get("juicyRelease")]
    nobomb_ids = [l["id"] for l in all_levels if l.get("winRule") == "avoid_hazard"]
    king_ids = [l["id"] for l in all_levels if l.get("winRule") == "golden_core"]
    strict_ids = [l["id"] for l in all_levels if l.get("strictCuts")]
    print(f"Remaining sharp plain sliceable rects: {plain_rects} (target 0)")
    print(f"Unrealistic non-round fruits: {non_round_fruits} (target 0)")
    print(f"Juicy Release ({len(juicy_ids)}): {juicy_ids}")
    print(f"NO BOMB ({len(nobomb_ids)}): {nobomb_ids}")
    print(f"Golden Crown ({len(king_ids)}): {king_ids}")
    print(f"Strict Cuts ({len(strict_ids)}): {strict_ids}")
    with open("src/levels/levels.json", "w", encoding="utf-8") as f:
        json.dump(all_levels, f, ensure_ascii=False, indent=2)
    print("Saved 65 zero-duplicate levels (60 Sawtooth + 5 Precision Sieve) to src/levels/levels.json!")
