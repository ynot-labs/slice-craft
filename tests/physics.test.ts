import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LevelLoader } from '../src/gameplay/LevelLoader';
import { PhysicsWorld } from '../src/core/PhysicsWorld';
import { ShredderSystem } from '../src/gameplay/ShredderSystem';
import { StabilityValidator } from '../src/core/StabilityValidator';
import {
  computeMinThickness,
  localToWorld,
  polygonCentroid,
  raycastSteelPlates,
  sliceConvexPolygon,
} from '../src/core/PolygonSlicer';
import { FIXED_DT_SEC } from '../src/theme';
import type { LevelConfig, Vec2 } from '../src/types';

const rawLevels = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/levels/levels.json'), 'utf-8')
);
const LEVELS: LevelConfig[] = LevelLoader.parseLevels(rawLevels);

type CutAction = { a: Vec2; b: Vec2; waitAfter?: number };

function simulateHeadlessCut(
  world: PhysicsWorld,
  shredder: ShredderSystem,
  start: Vec2,
  end: Vec2,
  isLaser = false
): { slicedCount: number; snippedCount: number; crackedCount: number; blockedBySteel: boolean } {
  let effectiveEnd = end;
  let blockedBySteel = false;
  if (!isLaser && world.steelPlates.length > 0) {
    const hit = raycastSteelPlates(start, end, world.steelPlates);
    if (hit) {
      effectiveEnd = hit.point;
      blockedBySteel = true;
    }
  }
  const snippedRopes = world.snipRopes(start, effectiveEnd);
  let slicedCount = 0;
  let crackedCount = 0;
  for (const body of [...world.dynamicBodies]) {
    const meta = world.dynamicMeta.get(body.id);
    if (
      !meta ||
      meta.shredded ||
      meta.shape === 'circle' ||
      meta.type === 'hazard' ||
      meta.type === 'tnt' ||
      meta.type === 'iron_core'
    ) {
      continue;
    }
    const wv = localToWorld(meta.localVertices, body.position, body.angle);
    const res = sliceConvexPolygon(wv, start, effectiveEnd);
    if (!res) continue;
    if (meta.type === 'hard_shell' && !isLaser) continue;
    if (meta.type === 'frozen_shell' && meta.cracks === 0 && !isLaser) {
      meta.cracks = 1;
      crackedCount++;
      continue;
    }
    slicedCount++;
    world.removeDynamicBody(body);
    for (const [poly, area, sign] of [
      [res.posPoly, res.posArea, 1],
      [res.negPoly, res.negArea, -1],
    ] as const) {
      if (area < Math.max(125, meta.originalArea * 0.03) || computeMinThickness(poly) < 5.5) {
        if (meta.isTarget) shredder.creditSliverArea(area, polygonCentroid(poly));
      } else {
        world.spawnSlicedPiece(poly, body, meta, res.cutA, res.cutB, {
          x: res.normal.x * sign * 0.65,
          y: res.normal.y * sign * 0.65 - 0.15,
        });
      }
    }
  }
  if (slicedCount > 0 || snippedRopes.length > 0) {
    world.wakeNearCut(start, effectiveEnd, 140);
  }
  return { slicedCount, snippedCount: snippedRopes.length, crackedCount, blockedBySteel };
}

function runCampaignSolution(
  lv: LevelConfig,
  cuts: CutAction[],
  finalTicks = 380
): {
  pct: number;
  won: boolean;
  hazardShredded: boolean;
  tntBooms: Vec2[];
  glassBroken: number;
  buttonsPressed: number;
} {
  const tntBooms: Vec2[] = [];
  let glassBroken = 0;
  let buttonsPressed = 0;
  const shredder = new ShredderSystem();
  const world = new PhysicsWorld({
    onGlassShatter: () => {
      glassBroken++;
    },
    onButtonPress: () => {
      buttonsPressed++;
    },
    onTntExplode: (pos, _r, dts) => {
      tntBooms.push({ ...pos });
      for (const d of dts) shredder.creditSliverArea(d.area, d.pos);
    },
  });
  const metrics = LevelLoader.loadIntoWorld(lv, world);
  shredder.reset(metrics.totalTargetArea, lv.winPercent, lv.winRule ?? 'percent');

  for (let i = 0; i < 20; i++) {
    world.step(FIXED_DT_SEC);
  }

  cuts.forEach((c, idx) => {
    const res = simulateHeadlessCut(world, shredder, c.a, c.b, false);
    expect(
      res.slicedCount + res.snippedCount + res.crackedCount,
      `Lv.${lv.id} cut #${idx + 1} missed`
    ).toBeGreaterThanOrEqual(1);
    world.triggerSqueezeWalls(idx + 1);
    const wait = c.waitAfter ?? 45;
    for (let t = 0; t < wait; t++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
  });

  for (let t = 0; t < finalTicks; t++) {
    world.step(FIXED_DT_SEC);
    shredder.update(world, FIXED_DT_SEC);
  }

  return {
    pct: shredder.getProgressPercent(),
    won: shredder.isWinReached(),
    hazardShredded: shredder.hazardShredded,
    tntBooms,
    glassBroken,
    buttonsPressed,
  };
}

const ALL_50_SOLUTIONS: Record<number, CutAction[]> = {
  1: [{ a: { x: 148, y: 476 }, b: { x: 272, y: 536 } }],
  2: [{ a: { x: 100, y: 475 }, b: { x: 210, y: 535 } }],
  3: [
    { a: { x: 170, y: 405 }, b: { x: 250, y: 460 } },
    { a: { x: 85, y: 450 }, b: { x: 155, y: 500 } },
  ],
  4: [{ a: { x: 210, y: 230 }, b: { x: 210, y: 552 } }],
  5: [{ a: { x: 268, y: 370 }, b: { x: 268, y: 455 } }],
  6: [{ a: { x: 40, y: 136 }, b: { x: 112, y: 188 } }],
  7: [{ a: { x: 165, y: 400 }, b: { x: 255, y: 465 } }],
  8: [
    { a: { x: 92, y: 495 }, b: { x: 92, y: 545 } },
    { a: { x: 210, y: 465 }, b: { x: 210, y: 515 } },
    { a: { x: 328, y: 435 }, b: { x: 328, y: 485 } },
  ],
  9: [{ a: { x: 90, y: 475 }, b: { x: 330, y: 515 } }],
  10: [{ a: { x: 210, y: 380 }, b: { x: 210, y: 460 } }],
  11: [{ a: { x: 42, y: 274 }, b: { x: 42, y: 362 } }],
  12: [{ a: { x: 266, y: 396 }, b: { x: 326, y: 424 } }],
  13: [{ a: { x: 160, y: 265 }, b: { x: 260, y: 320 } }],
  14: [
    { a: { x: 148, y: 125 }, b: { x: 148, y: 220 }, waitAfter: 6 },
    { a: { x: 272, y: 125 }, b: { x: 272, y: 220 } },
  ],
  15: [
    { a: { x: 114, y: 500 }, b: { x: 114, y: 550 }, waitAfter: 10 },
    { a: { x: 306, y: 452 }, b: { x: 306, y: 502 } },
  ],
  16: [
    { a: { x: 204, y: 192 }, b: { x: 272, y: 192 }, waitAfter: 85 },
    { a: { x: 96, y: 466 }, b: { x: 156, y: 486 } },
  ],
  17: [{ a: { x: 54, y: 236 }, b: { x: 118, y: 286 } }],
  18: [{ a: { x: 168, y: 134 }, b: { x: 252, y: 134 } }],
  19: [
    { a: { x: 176, y: 424 }, b: { x: 244, y: 536 }, waitAfter: 10 },
    { a: { x: 104, y: 262 }, b: { x: 104, y: 304 }, waitAfter: 10 },
    { a: { x: 316, y: 298 }, b: { x: 316, y: 340 } },
  ],
  20: [{ a: { x: 20, y: 155 }, b: { x: 400, y: 155 } }],
  21: [{ a: { x: 210, y: 465 }, b: { x: 210, y: 525 } }],
  22: [
    { a: { x: 16, y: 168 }, b: { x: 76, y: 168 }, waitAfter: 15 },
    { a: { x: 220, y: 470 }, b: { x: 220, y: 530 } },
  ],
  23: [{ a: { x: 42, y: 280 }, b: { x: 42, y: 370 } }],
  24: [
    { a: { x: 135, y: 220 }, b: { x: 198, y: 232 }, waitAfter: 120 },
    { a: { x: 174, y: 462 }, b: { x: 174, y: 506 } },
  ],
  25: [{ a: { x: 80, y: 150 }, b: { x: 160, y: 150 } }],
  26: [{ a: { x: 50, y: 135 }, b: { x: 120, y: 135 } }],
  27: [
    { a: { x: 344, y: 362 }, b: { x: 344, y: 414 }, waitAfter: 105 },
    { a: { x: 220, y: 112 }, b: { x: 320, y: 112 } },
  ],
  28: [
    { a: { x: 140, y: 405 }, b: { x: 188, y: 465 }, waitAfter: 10 },
    { a: { x: 140, y: 405 }, b: { x: 188, y: 465 }, waitAfter: 10 },
    { a: { x: 232, y: 405 }, b: { x: 280, y: 465 }, waitAfter: 10 },
    { a: { x: 232, y: 405 }, b: { x: 280, y: 465 } },
  ],
  29: [
    { a: { x: 30, y: 150 }, b: { x: 30, y: 220 }, waitAfter: 40 },
    { a: { x: 110, y: 126 }, b: { x: 240, y: 126 } },
  ],
  30: [{ a: { x: 136, y: 215 }, b: { x: 136, y: 268 } }],
  31: [{ a: { x: 88, y: 220 }, b: { x: 240, y: 220 } }],
  32: [{ a: { x: 170, y: 215 }, b: { x: 250, y: 215 } }],
  33: [{ a: { x: 196, y: 284 }, b: { x: 252, y: 324 } }],
  34: [
    { a: { x: 120, y: 244 }, b: { x: 300, y: 494 }, waitAfter: 10 },
    { a: { x: 120, y: 244 }, b: { x: 300, y: 494 } },
  ],
  35: [
    { a: { x: 40, y: 255 }, b: { x: 380, y: 255 }, waitAfter: 15 },
    { a: { x: 160, y: 120 }, b: { x: 260, y: 120 }, waitAfter: 15 },
    { a: { x: 160, y: 400 }, b: { x: 260, y: 400 } },
  ],
  36: [
    { a: { x: 320, y: 170 }, b: { x: 395, y: 170 }, waitAfter: 65 },
    { a: { x: 105, y: 195 }, b: { x: 165, y: 195 } },
  ],
  37: [{ a: { x: 18, y: 115 }, b: { x: 82, y: 115 } }],
  38: [{ a: { x: 210, y: 265 }, b: { x: 210, y: 325 } }],
  39: [
    { a: { x: 272, y: 220 }, b: { x: 370, y: 152 }, waitAfter: 50 },
    { a: { x: 310, y: 76 }, b: { x: 374, y: 76 } },
  ],
  40: [{ a: { x: 210, y: 245 }, b: { x: 210, y: 295 } }],
  41: [{ a: { x: 240, y: 110 }, b: { x: 300, y: 110 } }],
  42: [
    { a: { x: 18, y: 186 }, b: { x: 78, y: 186 }, waitAfter: 20 },
    { a: { x: 342, y: 186 }, b: { x: 402, y: 186 } },
  ],
  43: [
    { a: { x: 104, y: 420 }, b: { x: 104, y: 470 }, waitAfter: 15 },
    { a: { x: 316, y: 420 }, b: { x: 316, y: 470 } },
  ],
  44: [
    { a: { x: 24, y: 135 }, b: { x: 92, y: 135 }, waitAfter: 25 },
    { a: { x: 216, y: 358 }, b: { x: 216, y: 408 } },
  ],
  45: [{ a: { x: 55, y: 120 }, b: { x: 365, y: 120 } }],
  46: [{ a: { x: 32, y: 345 }, b: { x: 32, y: 410 } }],
  47: [
    { a: { x: 155, y: 165 }, b: { x: 215, y: 165 }, waitAfter: 15 },
    { a: { x: 205, y: 235 }, b: { x: 265, y: 235 } },
  ],
  48: [
    { a: { x: 375, y: 215 }, b: { x: 375, y: 285 }, waitAfter: 25 },
    { a: { x: 122, y: 380 }, b: { x: 122, y: 445 }, waitAfter: 15 },
    { a: { x: 122, y: 380 }, b: { x: 122, y: 445 } },
  ],
  49: [
    { a: { x: 210, y: 484 }, b: { x: 210, y: 526 }, waitAfter: 28 },
    { a: { x: 30, y: 152 }, b: { x: 96, y: 152 } },
  ],
  50: [{ a: { x: 170, y: 105 }, b: { x: 250, y: 105 } }],
  51: [{ a: { x: 100, y: 130 }, b: { x: 320, y: 130 } }],
  52: [{ a: { x: 24, y: 130 }, b: { x: 84, y: 130 } }],
  53: [
    { a: { x: 290, y: 165 }, b: { x: 355, y: 165 }, waitAfter: 85 },
    { a: { x: 35, y: 414 }, b: { x: 96, y: 444 } },
  ],
  54: [
    { a: { x: 64, y: 165 }, b: { x: 132, y: 165 }, waitAfter: 10 },
    { a: { x: 296, y: 380 }, b: { x: 296, y: 424 }, waitAfter: 10 },
    { a: { x: 296, y: 466 }, b: { x: 296, y: 510 } },
  ],
  55: [
    { a: { x: 40, y: 175 }, b: { x: 380, y: 215 }, waitAfter: 15 },
    { a: { x: 40, y: 345 }, b: { x: 380, y: 385 } },
  ],
  56: [
    { a: { x: 20, y: 140 }, b: { x: 85, y: 140 }, waitAfter: 25 },
    { a: { x: 216, y: 380 }, b: { x: 216, y: 435 } },
  ],
  57: [{ a: { x: 80, y: 135 }, b: { x: 150, y: 135 } }],
  58: [
    { a: { x: 44, y: 270 }, b: { x: 44, y: 345 }, waitAfter: 95 },
    { a: { x: 84, y: 185 }, b: { x: 148, y: 185 } },
  ],
  59: [
    { a: { x: 210, y: 96 }, b: { x: 270, y: 96 }, waitAfter: 45 },
    { a: { x: 324, y: 96 }, b: { x: 384, y: 96 }, waitAfter: 130 },
    { a: { x: 40, y: 258 }, b: { x: 40, y: 326 } },
  ],
  60: [{ a: { x: 20, y: 140 }, b: { x: 400, y: 140 } }],
  61: [
    { a: { x: 60, y: 108 }, b: { x: 298, y: 408 }, waitAfter: 30 },
    { a: { x: 360, y: 108 }, b: { x: 122, y: 408 }, waitAfter: 30 },
    { a: { x: 210, y: 95 }, b: { x: 210, y: 200 }, waitAfter: 20 },
    { a: { x: 86, y: 250 }, b: { x: 86, y: 355 }, waitAfter: 20 },
    { a: { x: 334, y: 250 }, b: { x: 334, y: 355 }, waitAfter: 95 },
    { a: { x: 4, y: 161 }, b: { x: 206, y: 443 }, waitAfter: 90 },
    { a: { x: 65, y: 102 }, b: { x: 65, y: 502 }, waitAfter: 90 },
    { a: { x: 155, y: 303 }, b: { x: 416, y: 303 }, waitAfter: 90 },
    { a: { x: 356, y: 15 }, b: { x: 356, y: 357 }, waitAfter: 90 },
    { a: { x: 416, y: 322 }, b: { x: 207, y: 604 }, waitAfter: 90 },
  ],
  62: [
    { a: { x: 15, y: 255 }, b: { x: 405, y: 255 }, waitAfter: 50 },
    { a: { x: 104, y: 120 }, b: { x: 104, y: 400 }, waitAfter: 60 },
    { a: { x: 318, y: 140 }, b: { x: 318, y: 400 }, waitAfter: 75 },
    { a: { x: 4, y: 423 }, b: { x: 276, y: 423 }, waitAfter: 90 },
    { a: { x: 210, y: 474 }, b: { x: 210, y: 640 }, waitAfter: 90 },
    { a: { x: 299, y: 348 }, b: { x: 17, y: 630 }, waitAfter: 90 },
  ],
  63: [
    { a: { x: 20, y: 152 }, b: { x: 400, y: 152 }, waitAfter: 15 },
    { a: { x: 20, y: 204 }, b: { x: 400, y: 204 }, waitAfter: 15 },
    { a: { x: 100, y: 85 }, b: { x: 100, y: 270 }, waitAfter: 15 },
    { a: { x: 148, y: 85 }, b: { x: 148, y: 270 }, waitAfter: 15 },
    { a: { x: 272, y: 85 }, b: { x: 272, y: 270 }, waitAfter: 15 },
    { a: { x: 320, y: 85 }, b: { x: 320, y: 270 }, waitAfter: 110 },
    { a: { x: 132, y: 104 }, b: { x: 414, y: 386 }, waitAfter: 90 },
    { a: { x: 155, y: 64 }, b: { x: 155, y: 464 }, waitAfter: 90 },
    { a: { x: 414, y: 370 }, b: { x: 132, y: 640 }, waitAfter: 90 },
    { a: { x: 4, y: 415 }, b: { x: 398, y: 415 }, waitAfter: 90 },
    { a: { x: 341, y: 63 }, b: { x: 341, y: 463 }, waitAfter: 90 },
    { a: { x: 416, y: 112 }, b: { x: 218, y: 394 }, waitAfter: 90 },
  ],
  64: [
    { a: { x: 185, y: 148 }, b: { x: 395, y: 242 }, waitAfter: 15 },
    { a: { x: 255, y: 100 }, b: { x: 235, y: 280 }, waitAfter: 15 },
    { a: { x: 325, y: 115 }, b: { x: 305, y: 295 }, waitAfter: 15 },
    { a: { x: 28, y: 455 }, b: { x: 220, y: 365 }, waitAfter: 15 },
    { a: { x: 95, y: 320 }, b: { x: 115, y: 500 }, waitAfter: 15 },
    { a: { x: 155, y: 310 }, b: { x: 175, y: 485 }, waitAfter: 110 },
    { a: { x: 80, y: 338 }, b: { x: 416, y: 338 }, waitAfter: 90 },
    { a: { x: 22, y: 395 }, b: { x: 304, y: 640 }, waitAfter: 90 },
    { a: { x: 267, y: 147 }, b: { x: 267, y: 547 }, waitAfter: 90 },
    { a: { x: 260, y: 348 }, b: { x: 4, y: 630 }, waitAfter: 90 },
    { a: { x: 4, y: 526 }, b: { x: 303, y: 526 }, waitAfter: 90 },
    { a: { x: 4, y: 376 }, b: { x: 237, y: 640 }, waitAfter: 90 },
  ],
  65: [
    { a: { x: 68, y: 95 }, b: { x: 68, y: 385 }, waitAfter: 35 },
    { a: { x: 352, y: 95 }, b: { x: 352, y: 385 }, waitAfter: 35 },
    { a: { x: 135, y: 174 }, b: { x: 285, y: 174 }, waitAfter: 20 },
    { a: { x: 185, y: 90 }, b: { x: 185, y: 265 }, waitAfter: 20 },
    { a: { x: 235, y: 90 }, b: { x: 235, y: 265 }, waitAfter: 90 },
    { a: { x: 69, y: 83 }, b: { x: 351, y: 365 }, waitAfter: 90 },
    { a: { x: 187, y: 39 }, b: { x: 187, y: 439 }, waitAfter: 90 },
    { a: { x: 348, y: 130 }, b: { x: 66, y: 412 }, waitAfter: 90 },
    { a: { x: 4, y: 263 }, b: { x: 390, y: 263 }, waitAfter: 90 },
    { a: { x: 4, y: 351 }, b: { x: 242, y: 633 }, waitAfter: 90 },
  ],
};

describe('Slice Craft Core Physics & 65-Level Zero-Duplicate Campaign Playability', () => {
  it('contains exact 65 handcrafted levels (Ch.1-6 original 60 + Ch.7 5 Precision Sieve levels) with Sawtooth Juicy, NO BOMB, Golden Crown & Strict-Cut beats', () => {
    expect(LEVELS.length).toBe(65);
    for (let ch = 1; ch <= 6; ch++) {
      const inCh = LEVELS.filter((l) => l.chapter === ch);
      expect(inCh.length, `Chapter ${ch} count`).toBe(10);
    }
    expect(LEVELS.filter((l) => l.chapter === 7).length, 'Chapter 7 appended count').toBe(5);

    const juicyIds = LEVELS.filter((l) => l.juicyRelease).map((l) => l.id);
    expect(juicyIds).toEqual([4, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);

    // Every post-spike Juicy Release level (Lv.10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60) packs >= 24 explosive target fruits!
    for (const jid of [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]) {
      const lv = LEVELS.find((l) => l.id === jid)!;
      const targetCount = lv.objects.filter((o) => o.isTarget !== false).length;
      expect(targetCount, `Juicy Lv.${jid} explosive fruit count`).toBeGreaterThanOrEqual(24);
    }

    const noBombIds = LEVELS.filter((l) => l.winRule === 'avoid_hazard').map((l) => l.id);
    expect(noBombIds).toEqual([16, 22, 24, 27, 44, 49, 53, 56, 58]);

    const kingIds = LEVELS.filter((l) => l.winRule === 'golden_core').map((l) => l.id);
    expect(kingIds).toEqual([12, 36, 38, 39, 46]);

    // All 10 Hard/Hell Sawtooth spikes + non-Juicy Ch.6 Master levels + Ch.7 Precision Sieve levels enforce strictCuts
    const strictIds = LEVELS.filter((l) => l.strictCuts).map((l) => l.id);
    expect(strictIds).toEqual([14, 19, 24, 29, 34, 39, 44, 49, 51, 52, 53, 54, 56, 57, 58, 59, 61, 62, 63, 64, 65]);
  });

  it('passes StabilityValidator on ALL 65 levels (180 idle ticks, 0 overlaps, 0 Iron Law violations)', () => {
    const results = StabilityValidator.validateAll(LEVELS);
    expect(results.length).toBe(65);
    for (const r of results) {
      expect(r.ironLawViolations, `Lv.${r.levelId} violations`).toEqual([]);
      expect(r.passed, `Lv.${r.levelId} failed stability`).toBe(true);
    }
  });

  it('passes First-Frame Silhouette Anti-Repetition Gate across ALL 65 levels (0 conflicts)', () => {
    const conflicts = StabilityValidator.validateCampaignDiversity(LEVELS, 3, 0.72);
    expect(conflicts).toEqual([]);
  });

  it('proves ALL 65/65 levels are 100% solvable with ZERO tools within maxCuts', () => {
    for (let lid = 1; lid <= 65; lid++) {
      const lv = LEVELS.find((l) => l.id === lid)!;
      const cuts = ALL_50_SOLUTIONS[lid];
      expect(cuts, `Missing solution for Lv.${lid}`).toBeDefined();
      expect(cuts.length, `Lv.${lid} exceeds maxCuts`).toBeLessThanOrEqual(lv.maxCuts);
      const res = runCampaignSolution(lv, cuts, lid >= 50 || lv.juicyRelease ? 520 : 420);
      expect(res.hazardShredded, `Lv.${lid} shredded hazard`).toBe(false);
      expect(res.won, `Lv.${lid} failed to win (pct=${res.pct.toFixed(1)}%)`).toBe(true);
    }
  });

  it('proves Ch.7 Precision Sieve & Giant Fruit Dicing levels (Lv.61-65) ALL FAIL lazy 2-cut attempts (< 40%)', () => {
    const lazy2Cuts: Record<number, CutAction[]> = {
      61: [
        { a: { x: 60, y: 110 }, b: { x: 360, y: 420 }, waitAfter: 50 },
        { a: { x: 360, y: 110 }, b: { x: 60, y: 420 } },
      ],
      62: [
        { a: { x: 104, y: 120 }, b: { x: 104, y: 390 }, waitAfter: 50 },
        { a: { x: 318, y: 140 }, b: { x: 318, y: 390 } },
      ],
      63: [
        { a: { x: 122, y: 80 }, b: { x: 122, y: 285 }, waitAfter: 50 },
        { a: { x: 298, y: 80 }, b: { x: 298, y: 285 } },
      ],
      64: [
        { a: { x: 296, y: 100 }, b: { x: 296, y: 285 }, waitAfter: 50 },
        { a: { x: 112, y: 325 }, b: { x: 112, y: 505 } },
      ],
      65: [
        { a: { x: 210, y: 80 }, b: { x: 210, y: 275 }, waitAfter: 50 },
        { a: { x: 120, y: 174 }, b: { x: 300, y: 174 } },
      ],
    };
    for (const [idStr, cuts] of Object.entries(lazy2Cuts)) {
      const lid = Number(idStr);
      const lv = LEVELS.find((l) => l.id === lid)!;
      const res = runCampaignSolution(lv, cuts, 380);
      expect(res.won, `Lv.${lid} must NOT pass in 2 lazy cuts (got ${res.pct.toFixed(1)}%)`).toBe(false);
      expect(res.pct, `Lv.${lid} lazy 2-cut pct should stay low`).toBeLessThan(40);
    }
  });

  it('proves ALL 9/9 Entangled NO BOMB levels (Lv.16, 22, 24, 27, 44, 49, 53, 56, 58) FAIL on greedy naive cut', () => {
    const naiveCuts: Record<number, CutAction[]> = {
      16: [{ a: { x: 96, y: 466 }, b: { x: 156, y: 486 } }],
      22: [{ a: { x: 220, y: 470 }, b: { x: 220, y: 530 } }],
      24: [
        { a: { x: 174, y: 230 }, b: { x: 174, y: 300 }, waitAfter: 15 },
        { a: { x: 174, y: 462 }, b: { x: 174, y: 506 } },
      ],
      27: [{ a: { x: 230, y: 140 }, b: { x: 290, y: 140 } }],
      44: [{ a: { x: 216, y: 358 }, b: { x: 216, y: 408 } }],
      49: [{ a: { x: 210, y: 484 }, b: { x: 210, y: 526 } }],
      53: [{ a: { x: 35, y: 414 }, b: { x: 96, y: 444 } }],
      56: [{ a: { x: 216, y: 380 }, b: { x: 216, y: 435 } }],
      58: [{ a: { x: 84, y: 185 }, b: { x: 148, y: 185 } }],
    };

    for (const [idStr, cuts] of Object.entries(naiveCuts)) {
      const lid = Number(idStr);
      const lv = LEVELS.find((l) => l.id === lid)!;
      const res = runCampaignSolution(lv, cuts, 420);
      expect(res.hazardShredded, `Lv.${lid} naive cut MUST drop bomb into shredder`).toBe(true);
      expect(res.won, `Lv.${lid} naive cut must NOT win`).toBe(false);
    }
  });

  it('Sawtooth 10-Spike Anti-Triviality, Real-Time Timing & Over-Stacking Jam Proof (Lv.14, 19, 24, 29, 34, 39, 44, 49, 54, 59): ALL naive/wrong-order/wrong-timing cuts FAIL', () => {
    const spikeFails: Array<{ lid: number; label: string; cuts: CutAction[] }> = [
      // Lv.14 Hard #1: Mass-Hammer Glass Vault
      { lid: 14, label: 'chopping hammer in half loses mass (<100)', cuts: [{ a: { x: 210, y: 125 }, b: { x: 210, y: 220 } }] },
      // Lv.19 Hell #1: Four-Gate 3-Cut Over-Stack Jam
      { lid: 19, label: 'skipping jam53_mid over-stack jams (~14%)', cuts: [{ a: { x: 104, y: 262 }, b: { x: 104, y: 304 }, waitAfter: 10 }, { a: { x: 316, y: 298 }, b: { x: 316, y: 340 }, waitAfter: 10 }, { a: { x: 252, y: 496 }, b: { x: 252, y: 534 } }] },
      { lid: 19, label: 'vertical lower cut misses staggered jam53_bot', cuts: [{ a: { x: 176, y: 424 }, b: { x: 176, y: 536 }, waitAfter: 10 }, { a: { x: 104, y: 262 }, b: { x: 104, y: 304 }, waitAfter: 10 }, { a: { x: 316, y: 298 }, b: { x: 316, y: 340 } }] },
      // Lv.24 Hard #2: Crossroads Delay-Shield
      { lid: 24, label: 'early bridge cut drops bomb', cuts: [{ a: { x: 174, y: 230 }, b: { x: 174, y: 300 }, waitAfter: 15 }, { a: { x: 174, y: 462 }, b: { x: 174, y: 506 } }] },
      // Lv.29 Hell #2: Mid-Air Pendulum Throw (strict real-time release window!)
      { lid: 29, label: '1-cut swing stops short of glass vault', cuts: [{ a: { x: 30, y: 150 }, b: { x: 30, y: 220 } }] },
      { lid: 29, label: 'too-early mid-air release (26f) hits barrier', cuts: [{ a: { x: 30, y: 150 }, b: { x: 30, y: 220 }, waitAfter: 26 }, { a: { x: 110, y: 126 }, b: { x: 240, y: 126 } }] },
      { lid: 29, label: 'too-late mid-air release (54f) misses glass', cuts: [{ a: { x: 30, y: 150 }, b: { x: 30, y: 220 }, waitAfter: 54 }, { a: { x: 110, y: 126 }, b: { x: 240, y: 126 } }] },
      // Lv.34 Hard #3: Collinear Twin-Ice Gauntlet
      { lid: 34, label: 'separate vertical cuts exhaust 3-cut budget', cuts: [{ a: { x: 156, y: 266 }, b: { x: 156, y: 320 }, waitAfter: 10 }, { a: { x: 156, y: 266 }, b: { x: 156, y: 320 }, waitAfter: 10 }, { a: { x: 264, y: 416 }, b: { x: 264, y: 472 } }] },
      // Lv.39 Hell #3: Deflector Catapult
      { lid: 39, label: 'snip iron rope first without carving deflector', cuts: [{ a: { x: 310, y: 76 }, b: { x: 374, y: 76 } }] },
      { lid: 39, label: 'flat carve fails to deflect iron onto seesaw', cuts: [{ a: { x: 268, y: 188 }, b: { x: 376, y: 188 }, waitAfter: 30 }, { a: { x: 310, y: 76 }, b: { x: 374, y: 76 } }] },
      // Lv.44 Hard #4: Windmill Squeeze Quarantine
      { lid: 44, label: 'cutting fruit plug before cyan lock drops bomb', cuts: [{ a: { x: 216, y: 358 }, b: { x: 216, y: 408 } }] },
      // Lv.49 Hell #4: Guillotine Bomb-Sandwich (strict real-time gate timing!)
      { lid: 49, label: 'floor-only drops bombs into shredder', cuts: [{ a: { x: 210, y: 484 }, b: { x: 210, y: 526 } }] },
      { lid: 49, label: 'too-early guillotine (20f) traps fruits above gate', cuts: [{ a: { x: 210, y: 484 }, b: { x: 210, y: 526 }, waitAfter: 20 }, { a: { x: 30, y: 152 }, b: { x: 96, y: 152 } }] },
      { lid: 49, label: 'too-late guillotine (36f) lets bombs slip past', cuts: [{ a: { x: 210, y: 484 }, b: { x: 210, y: 526 }, waitAfter: 36 }, { a: { x: 30, y: 152 }, b: { x: 96, y: 152 } }] },
      // Lv.54 Hard #5: Twin-Vault Over-Stack
      { lid: 54, label: 'skipping upper cross-beam jams right silo', cuts: [{ a: { x: 64, y: 165 }, b: { x: 132, y: 165 }, waitAfter: 10 }, { a: { x: 296, y: 466 }, b: { x: 296, y: 510 } }] },
      // Lv.59 Hell #5: 4-Stage Reverse Rube-Goldberg Vault
      { lid: 59, label: 'TNT-first drops into right trap pocket', cuts: [{ a: { x: 324, y: 96 }, b: { x: 384, y: 96 } }] },
      { lid: 59, label: 'Iron-first blocked indefinitely by socket-locked stone55', cuts: [{ a: { x: 40, y: 258 }, b: { x: 40, y: 326 } }] },
      { lid: 59, label: '2-cut (cw + TNT only) cannot shatter glass without iron55', cuts: [{ a: { x: 210, y: 96 }, b: { x: 270, y: 96 }, waitAfter: 45 }, { a: { x: 324, y: 96 }, b: { x: 384, y: 96 } }] },
    ];

    for (const tc of spikeFails) {
      const lv = LEVELS.find((l) => l.id === tc.lid)!;
      const res = runCampaignSolution(lv, tc.cuts, 460);
      expect(res.won, `Lv.${tc.lid} (${tc.label}) MUST FAIL (got pct=${res.pct.toFixed(1)}%)`).toBe(false);
    }
  });

  it('Lv.22 Rapid-Cut Race Proof: fast drop-shield beats bomb even when player cuts plug just 5 frames (0.08s) after snipping rope', () => {
    const lv22 = LEVELS.find((l) => l.id === 22)!;
    for (const delayFrames of [5, 10, 15, 25, 45]) {
      const res = runCampaignSolution(
        lv22,
        [
          { a: { x: 16, y: 168 }, b: { x: 76, y: 168 }, waitAfter: delayFrames },
          { a: { x: 220, y: 470 }, b: { x: 220, y: 530 } },
        ],
        380
      );
      expect(res.hazardShredded, `Lv.22 delay=${delayFrames}f must NOT shred bomb`).toBe(false);
      expect(res.won, `Lv.22 delay=${delayFrames}f must win`).toBe(true);
    }
  });

  it('Glass Wall Strict Rule: soft fruits hitting glass NEVER shatter it without heavy iron_core ball', () => {
    const lv6 = LEVELS.find((l) => l.id === 6)!;
    let glassBroken = false;
    const world = new PhysicsWorld({
      onGlassShatter: () => {
        glassBroken = true;
      },
    });
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv6, world);
    shredder.reset(metrics.totalTargetArea, 90);

    simulateHeadlessCut(world, shredder, { x: 260, y: 310 }, { x: 370, y: 420 });
    for (let i = 0; i < 180; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(glassBroken).toBe(false);
  });

  it('Super Laser Blade extends edge-to-edge and detects steel & glass piercing hits', async () => {
    const { extendLineToViewport, segmentPolygonHitPoint } = await import('../src/core/PolygonSlicer');
    const ray = extendLineToViewport({ x: 180, y: 424 }, { x: 210, y: 424 }, 420, 740, 16);
    expect(ray.start.x).toBeLessThanOrEqual(-15);
    expect(ray.end.x).toBeGreaterThanOrEqual(435);

    const lv6 = LEVELS.find((l) => l.id === 6)!;
    const world = new PhysicsWorld();
    LevelLoader.loadIntoWorld(lv6, world);
    const glassHit = segmentPolygonHitPoint(ray.start, ray.end, world.glassWalls[0].body.vertices);
    expect(glassHit).not.toBeNull();
  });

  it('All 50 levels enforce strict circular fruit realism, zero plain sharp rects, and UV-anchored fruit slicing', () => {
    const ROUND_FRUITS = new Set(['watermelon', 'orange', 'kiwi', 'dragonfruit', 'lemon']);

    for (const lv of LEVELS) {
      const sliceableTargets = lv.objects.filter(
        (o) => o.isTarget && o.type !== 'hard_shell' && o.type !== 'frozen_shell'
      );
      expect(sliceableTargets.length).toBeGreaterThan(0);
      for (const obj of sliceableTargets) {
        expect(obj.fruitKind, `Lv.${lv.id} ${obj.id} missing fruitKind`).toBeTruthy();
        expect(obj.shape, `Lv.${lv.id} ${obj.id} should be chamfered/round polygon`).not.toBe('rect');
        if (ROUND_FRUITS.has(obj.fruitKind!)) {
          expect(
            obj.vertices?.length ?? 0,
            `Lv.${lv.id} ${obj.id} (${obj.fruitKind}) must be circular`
          ).toBeGreaterThanOrEqual(12);
        }
      }
    }

    // Verify UV-anchored fruit slicing preserves original extents and offsets symmetrically
    const lv10 = LEVELS.find((l) => l.id === 10)!;
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv10, world);
    shredder.reset(metrics.totalTargetArea, 90);
    const fruitBody = world.dynamicBodies.find((b) => {
      const m = world.dynamicMeta.get(b.id);
      return m?.fruitKind === 'watermelon' && m.localVertices.length >= 12;
    })!;
    expect(fruitBody).toBeTruthy();
    const origMeta = world.dynamicMeta.get(fruitBody.id)!;
    const origExtents = { ...origMeta.texExtents };
    const cx = fruitBody.position.x;
    const cy = fruitBody.position.y;
    const cut = simulateHeadlessCut(world, shredder, { x: cx, y: cy - 60 }, { x: cx, y: cy + 60 });
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);

    const children = world.dynamicBodies
      .map((b) => world.dynamicMeta.get(b.id)!)
      .filter((m) => m.originId === origMeta.originId && m.sliceGeneration === 1);
    expect(children.length).toBe(2);
    for (const cm of children) {
      expect(cm.texExtents.x).toBeCloseTo(origExtents.x, 1);
      expect(cm.texExtents.y).toBeCloseTo(origExtents.y, 1);
      expect(Math.hypot(cm.texOriginOffset.x, cm.texOriginOffset.y)).toBeGreaterThan(6);
    }
    expect(children[0].texOriginOffset.x * children[1].texOriginOffset.x).toBeLessThan(0);
  });

  it('Honest TNT Physics: rope-dropped Lv.18 hits stone directly, Lv.32 chains 3 TNTs, Lv.41 runs 2-stage cascade, and solid walls occlude shockwaves', () => {
    // 1. Relocated Lv.18: Rope-dropped TNT drops straight through open air onto V-bowl stones (ZERO plank under TNT!)
    const lv18 = LEVELS.find((l) => l.id === 18)!;
    const r18 = runCampaignSolution(lv18, ALL_50_SOLUTIONS[18], 420);
    expect(r18.tntBooms.length).toBe(1);
    expect(r18.tntBooms[0].y).toBeGreaterThan(420);
    expect(r18.won).toBe(true);

    // 2. Lv.32: Open-air 3-TNT Striker Chain
    const lv32 = LEVELS.find((l) => l.id === 32)!;
    const r32 = runCampaignSolution(lv32, ALL_50_SOLUTIONS[32], 420);
    expect(r32.tntBooms.length).toBe(3);
    expect(r32.won).toBe(true);

    // 3. Lv.41: Two-Stage TNT Cascade
    const lv41 = LEVELS.find((l) => l.id === 41)!;
    const r41 = runCampaignSolution(lv41, ALL_50_SOLUTIONS[41], 420);
    expect(r41.tntBooms.length).toBe(2);
    expect(r41.won).toBe(true);

    // 4. Solid-Wall Occlusion Proof: TNT detonating on striker MUST NOT destroy hard_shell behind a solid wall
    const syntheticWallTest: LevelConfig = {
      id: 999,
      chapter: 1,
      name: 'TNT Occlusion Unit Test',
      difficulty: 'normal',
      archetype: 'contraption_hybrid',
      maxCuts: 1,
      winPercent: 90,
      staticWalls: [
        { x: 160, y: 400, w: 48, h: 14, angleDeg: 0, friction: 0.2, role: 'striker' },
        { x: 210, y: 360, w: 16, h: 160, angleDeg: 0, friction: 0.1, role: 'hopper_wall' },
        { x: 260, y: 420, w: 60, h: 14, angleDeg: 0, friction: 0.3, role: 'pedestal' },
      ],
      steelPlates: [],
      glassWalls: [],
      pegs: [],
      seesaws: [],
      windmills: [],
      squeezeWalls: [],
      ropes: [],
      buttons: [],
      gates: [],
      objects: [
        {
          id: 'tnt_test',
          x: 160,
          y: 280,
          w: 40,
          h: 40,
          r: 20,
          angleDeg: 0,
          density: 0.004,
          friction: 0.02,
          type: 'tnt',
          shape: 'circle',
          layers: ['#EF4444'],
          isTarget: false,
          blastRadius: 140,
          detonateSpeed: 1.0,
        },
        {
          id: 'shielded_stone',
          x: 260,
          y: 386,
          w: 48,
          h: 48,
          angleDeg: 0,
          density: 0.005,
          friction: 0.2,
          type: 'hard_shell',
          shape: 'rect',
          layers: ['#64748B'],
          isTarget: false,
        },
      ],
    };
    let exploded = false;
    const wOcc = new PhysicsWorld({
      onTntExplode: () => {
        exploded = true;
      },
    });
    LevelLoader.loadIntoWorld(syntheticWallTest, wOcc);
    for (let t = 0; t < 180; t++) {
      wOcc.step(FIXED_DT_SEC);
    }
    expect(exploded).toBe(true);
    const stoneStillAlive = wOcc.dynamicBodies.some(
      (b) => wOcc.dynamicMeta.get(b.id)?.originId === 'shielded_stone'
    );
    expect(stoneStillAlive, 'Solid hopper_wall must occlude TNT shockwave from shielded_stone').toBe(true);
  });
});
