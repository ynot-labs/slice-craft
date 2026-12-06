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
import type { LevelConfig, Vec2 } from '../types';

const rawLevels = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/levels/levels.json'), 'utf-8')
);
const LEVELS: LevelConfig[] = LevelLoader.parseLevels(rawLevels);

function simulateHeadlessCut(
  world: PhysicsWorld,
  shredder: ShredderSystem,
  start: Vec2,
  end: Vec2,
  isLaser = false
): { slicedCount: number; snippedCount: number; blockedBySteel: boolean } {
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
  if (slicedCount > 0) {
    world.wakeNearCut(start, effectiveEnd, 110);
  }
  return { slicedCount, snippedCount: snippedRopes.length, blockedBySteel };
}

describe('Slice Craft Core Physics & 100-Level Campaign Playability', () => {
  it('contains exact 100-level campaign matching the design schedule distribution', () => {
    expect(LEVELS.length).toBe(100);
    const diffCount = LEVELS.reduce<Record<string, number>>((acc, l) => {
      acc[l.difficulty] = (acc[l.difficulty] ?? 0) + 1;
      return acc;
    }, {});
    const archCount = LEVELS.reduce<Record<string, number>>((acc, l) => {
      acc[l.archetype] = (acc[l.archetype] ?? 0) + 1;
      return acc;
    }, {});

    expect(diffCount).toEqual({
      normal: 71,
      hard: 10,
      super_hard: 9,
      bonus: 10,
    });
    expect(archCount).toEqual({
      hopper_overflow: 25,
      active_squeeze: 20,
      avalanche: 20,
      asmr_carve: 15,
      contraption_hybrid: 20,
    });
  });

  it('passes StabilityValidator on all 100 levels across all 5 chapters', () => {
    const results = StabilityValidator.validateAll(LEVELS);
    expect(results.length).toBe(100);
    for (const r of results) {
      expect(r.ironLawViolations, `Lv.${r.levelId} violations`).toEqual([]);
      expect(r.passed, `Lv.${r.levelId} failed stability`).toBe(true);
    }
  });

  it('passes First-Frame Silhouette Anti-Repetition Gate across all 100 levels (0 conflicts)', () => {
    const conflicts = StabilityValidator.validateCampaignDiversity(LEVELS, 3, 0.72);
    expect(conflicts).toEqual([]);
  });

  it('Lv.1 Benchmark: single diagonal base cut topples cake tower to >= 90%', () => {
    const lv1 = LEVELS.find((l) => l.id === 1)!;
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv1, world);
    shredder.reset(metrics.totalTargetArea, 90);

    const cut = simulateHeadlessCut(world, shredder, { x: 130, y: 455 }, { x: 290, y: 535 });
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 360; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(90);
  });

  it('Lv.4 Benchmark: single vertical cut slices all 6 rainbow layers to >= 90%', () => {
    const lv4 = LEVELS.find((l) => l.id === 4)!;
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv4, world);
    shredder.reset(metrics.totalTargetArea, 90);

    const cut = simulateHeadlessCut(world, shredder, { x: 208, y: 225 }, { x: 212, y: 552 });
    expect(cut.slicedCount).toBe(6);

    for (let i = 0; i < 300; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(90);
  });

  it('Lv.7 Benchmark: hydraulic squeeze walls close cleanly and diagonal cut blasts arch', () => {
    const lv7 = LEVELS.find((l) => l.id === 7)!;
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv7, world);
    shredder.reset(metrics.totalTargetArea, 90);

    for (let i = 0; i < 60; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBe(0);
    expect(world.squeezeWalls[0].currentX).toBeGreaterThan(64.5);

    const cut1 = simulateHeadlessCut(world, shredder, { x: 146, y: 405 }, { x: 274, y: 468 });
    expect(cut1.slicedCount).toBeGreaterThanOrEqual(1);
    world.triggerSqueezeWalls(1);

    for (let i = 0; i < 240; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    simulateHeadlessCut(world, shredder, { x: 160, y: 310 }, { x: 260, y: 430 });
    for (let i = 0; i < 260; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(60);
  });

  it('Lv.10 Benchmark: slicing plug1 unleashes 2-screen 36-block flood', () => {
    const lv10 = LEVELS.find((l) => l.id === 10)!;
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv10, world);
    shredder.reset(metrics.totalTargetArea, 90);

    const cut = simulateHeadlessCut(world, shredder, { x: 206, y: 372 }, { x: 214, y: 458 });
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 360; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(50);

    simulateHeadlessCut(world, shredder, { x: 56, y: 360 }, { x: 364, y: 420 });
    for (let i = 0; i < 240; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    simulateHeadlessCut(world, shredder, { x: 56, y: 370 }, { x: 155, y: 455 });
    for (let i = 0; i < 260; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    simulateHeadlessCut(world, shredder, { x: 364, y: 370 }, { x: 265, y: 455 });
    for (let i = 0; i < 260; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(90);
  });

  it('Lv.19 Benchmark: steel plate blocks horizontal cut, angled cut drops iron ball to shatter glass', () => {
    const lv19 = LEVELS.find((l) => l.id === 19)!;
    let glassBroken = false;
    const world = new PhysicsWorld({
      onGlassShatter: () => {
        glassBroken = true;
      },
    });
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv19, world);
    shredder.reset(metrics.totalTargetArea, 90);

    const blocked = simulateHeadlessCut(world, shredder, { x: 260, y: 160 }, { x: 60, y: 160 });
    expect(blocked.blockedBySteel).toBe(true);
    expect(blocked.slicedCount).toBe(0);

    const cut = simulateHeadlessCut(world, shredder, { x: 38, y: 132 }, { x: 122, y: 192 });
    expect(cut.blockedBySteel).toBe(false);
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);
    world.triggerSqueezeWalls(1);

    for (let i = 0; i < 480; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(glassBroken).toBe(true);
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(90);
    const stuckOffscreen = world.dynamicBodies.filter((b) => b.position.y < 0);
    expect(stuckOffscreen.length).toBe(0);
  });

  it('Lv.6 Iron Ball Smash: iron ball clears >= 2x diameter launch gap and shatters glass cleanly', () => {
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

    // Cut holder diagonally (exact tutorial guide)
    const cut = simulateHeadlessCut(world, shredder, { x: 40, y: 136 }, { x: 112, y: 188 });
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 360; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(glassBroken).toBe(true);
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(80);
  });

  it('Glass Wall Strict Rule: soft target blocks hitting glass NEVER shatter it without iron_core ball', () => {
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

    // Cut the soft blocks behind the glass (WITHOUT releasing the iron ball!)
    simulateHeadlessCut(world, shredder, { x: 260, y: 310 }, { x: 370, y: 420 });
    for (let i = 0; i < 180; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(glassBroken).toBe(false);
  });

  it('Lv.99 Ultimate Master Boss & Lv.100 3-Screen Centennial Bonus load and simulate cleanly', () => {
    const lv99 = LEVELS.find((l) => l.id === 99)!;
    const lv100 = LEVELS.find((l) => l.id === 100)!;
    expect(lv99.difficulty).toBe('super_hard');
    expect(lv99.windmills?.length).toBeGreaterThanOrEqual(1);
    expect(lv99.steelPlates.length).toBeGreaterThanOrEqual(2);
    expect(lv100.difficulty).toBe('bonus');
    expect(lv100.maxCuts).toBe(10);
    expect(lv100.objects.length).toBeGreaterThanOrEqual(60);

    // Verify Lv.100 3-screen flood activates smoothly on plug cut
    const world = new PhysicsWorld();
    const shredder = new ShredderSystem();
    const metrics = LevelLoader.loadIntoWorld(lv100, world);
    shredder.reset(metrics.totalTargetArea, 90);
    const cut = simulateHeadlessCut(world, shredder, { x: 206, y: 372 }, { x: 214, y: 458 });
    expect(cut.slicedCount).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 360; i++) {
      world.step(FIXED_DT_SEC);
      shredder.update(world, FIXED_DT_SEC);
    }
    expect(shredder.getProgressPercent()).toBeGreaterThanOrEqual(30);
  });

  it('Super Laser Blade: extends short drag edge-to-edge and detects steel & glass piercing hits', async () => {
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

  it('All 100 levels enforce strict fruit realism, rounded corners, paced juicyRelease beats, and UV-anchored fruit slicing', () => {
    const ROUND_FRUITS = new Set(['watermelon', 'orange', 'kiwi', 'dragonfruit', 'lemon']);
    const ch1JuicyIds = LEVELS.filter((l) => l.id <= 20 && l.juicyRelease).map((l) => l.id);
    expect(ch1JuicyIds).toEqual([4, 10, 13, 15, 20]);

    const totalJuicy = LEVELS.filter((l) => l.juicyRelease).length;
    expect(totalJuicy).toBeGreaterThanOrEqual(20);
    expect(totalJuicy).toBeLessThanOrEqual(26);

    for (const lv of LEVELS) {
      const sliceableTargets = lv.objects.filter(
        (o) => o.isTarget && o.type !== 'hard_shell' && o.type !== 'frozen_shell'
      );
      expect(sliceableTargets.length).toBeGreaterThan(0);
      for (const obj of sliceableTargets) {
        expect(obj.fruitKind, `Lv.${lv.id} ${obj.id} missing fruitKind`).toBeTruthy();
        // Zero plain sharp 90-degree sliceable rectangles anywhere in 100 levels!
        expect(obj.shape, `Lv.${lv.id} ${obj.id} should be chamfered/round polygon`).not.toBe('rect');
        // Fruits MUST ONLY be circular (>= 12 vertices)!
        if (ROUND_FRUITS.has(obj.fruitKind!)) {
          expect(
            obj.vertices?.length ?? 0,
            `Lv.${lv.id} ${obj.id} (${obj.fruitKind}) must be circular`
          ).toBeGreaterThanOrEqual(12);
        }
      }
    }

    // Verify UV-anchored fruit slicing: slicing 1 big watermelon preserves original texExtents
    // and shifts texOriginOffset symmetrically so halves expose real flesh (never 2 mini watermelons!)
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
    // Left & right halves point back toward the original center from opposite sides!
    expect(children[0].texOriginOffset.x * children[1].texOriginOffset.x).toBeLessThan(0);
  });

  it('Rebuilt Lv.29/59/99 Twin-Glass Bosses and new Ch.2-5 sculptural archetypes are 100% solvable with ZERO tools', () => {
    const scenarios: Array<{
      id: number;
      cuts: Array<[Vec2, Vec2, number]>;
      expectBrokenGlass?: number;
    }> = [
      { id: 21, cuts: [[{ x: 210, y: 440 }, { x: 210, y: 530 }, 420]] },
      {
        id: 25,
        cuts: [
          [{ x: 52, y: 472 }, { x: 132, y: 536 }, 60],
          [{ x: 170, y: 444 }, { x: 250, y: 508 }, 60],
          [{ x: 288, y: 416 }, { x: 368, y: 480 }, 420],
        ],
      },
      { id: 26, cuts: [[{ x: 56, y: 120 }, { x: 56, y: 205 }, 540]], expectBrokenGlass: 1 },
      { id: 29, cuts: [[{ x: 210, y: 135 }, { x: 210, y: 215 }, 600]], expectBrokenGlass: 2 },
      { id: 31, cuts: [[{ x: 210, y: 210 }, { x: 210, y: 550 }, 480]] },
      { id: 41, cuts: [[{ x: 210, y: 475 }, { x: 210, y: 540 }, 480]] },
      { id: 42, cuts: [[{ x: 93, y: 135 }, { x: 93, y: 210 }, 540]], expectBrokenGlass: 1 },
      { id: 47, cuts: [[{ x: 155, y: 485 }, { x: 265, y: 540 }, 480]] },
      { id: 59, cuts: [[{ x: 210, y: 135 }, { x: 210, y: 215 }, 600]], expectBrokenGlass: 2 },
      { id: 99, cuts: [[{ x: 210, y: 135 }, { x: 210, y: 215 }, 660]], expectBrokenGlass: 2 },
    ];

    for (const sc of scenarios) {
      const lv = LEVELS.find((l) => l.id === sc.id)!;
      expect(sc.cuts.length).toBeLessThanOrEqual(lv.maxCuts);
      const world = new PhysicsWorld();
      const shredder = new ShredderSystem();
      const metrics = LevelLoader.loadIntoWorld(lv, world);
      shredder.reset(metrics.totalTargetArea, lv.winPercent);

      sc.cuts.forEach(([p1, p2, waitTicks], idx) => {
        const res = simulateHeadlessCut(world, shredder, p1, p2, false);
        expect(res.slicedCount, `Lv.${sc.id} cut #${idx + 1} missed`).toBeGreaterThanOrEqual(1);
        world.triggerSqueezeWalls(idx + 1);
        for (let t = 0; t < waitTicks; t++) {
          world.step(FIXED_DT_SEC);
          shredder.update(world);
        }
      });

      if (sc.expectBrokenGlass !== undefined) {
        const broken = world.glassWalls.filter((g) => g.broken).length;
        expect(broken, `Lv.${sc.id} broken glass count`).toBe(sc.expectBrokenGlass);
      }
      const stuckOffscreen = world.dynamicBodies.filter(
        (b) => world.dynamicMeta.get(b.id)?.isTarget && b.position.y < 0
      ).length;
      expect(stuckOffscreen, `Lv.${sc.id} offscreen stuck blocks`).toBe(0);
      expect(shredder.getProgressPercent(), `Lv.${sc.id} zero-tool progress`).toBeGreaterThanOrEqual(90);
    }
  });

  it('Prototype Validation Pack: all 12 new-mechanic showcase levels (Ropes, Honest TNT, Entangled Hazards, Buttons/Gates, Golden Core) are 100% zero-tool solvable', () => {
    const scenarios: Array<{
      id: number;
      cuts: Array<[Vec2, Vec2, number]>;
      expectGlass?: number;
      expectTnt?: number;
      expectBtns?: number;
    }> = [
      { id: 11, cuts: [[{ x: 40, y: 272 }, { x: 58, y: 342 }, 540]], expectGlass: 1 },
      { id: 12, cuts: [[{ x: 208, y: 254 }, { x: 212, y: 496 }, 420]] },
      { id: 14, cuts: [[{ x: 28, y: 192 }, { x: 92, y: 238 }, 600]], expectTnt: 1 },
      {
        id: 16,
        cuts: [
          [{ x: 208, y: 176 }, { x: 268, y: 176 }, 140],
          [{ x: 98, y: 472 }, { x: 146, y: 504 }, 420],
        ],
      },
      { id: 17, cuts: [[{ x: 42, y: 218 }, { x: 110, y: 266 }, 540]], expectBtns: 1 },
      {
        id: 18,
        cuts: [
          [{ x: 10, y: 165 }, { x: 60, y: 165 }, 15],
          [{ x: 360, y: 165 }, { x: 410, y: 165 }, 540],
        ],
        expectBtns: 2,
      },
      {
        id: 22,
        cuts: [
          [{ x: 20, y: 165 }, { x: 76, y: 165 }, 110],
          [{ x: 220, y: 468 }, { x: 220, y: 524 }, 480],
        ],
        expectBtns: 1,
      },
      { id: 23, cuts: [[{ x: 34, y: 265 }, { x: 48, y: 345 }, 540]], expectTnt: 1 },
      { id: 24, cuts: [[{ x: 46, y: 238 }, { x: 120, y: 282 }, 540]], expectBtns: 1 },
      {
        id: 27,
        cuts: [
          [{ x: 344, y: 370 }, { x: 344, y: 410 }, 160],
          [{ x: 200, y: 125 }, { x: 310, y: 125 }, 540],
        ],
        expectBtns: 1,
      },
      { id: 32, cuts: [[{ x: 170, y: 135 }, { x: 250, y: 135 }, 600]], expectTnt: 3 },
      {
        id: 34,
        cuts: [
          [{ x: 34, y: 245 }, { x: 34, y: 295 }, 130],
          [{ x: 92, y: 150 }, { x: 140, y: 150 }, 420],
        ],
      },
    ];

    for (const sc of scenarios) {
      const lv = LEVELS.find((l) => l.id === sc.id)!;
      expect(sc.cuts.length).toBeLessThanOrEqual(lv.maxCuts);
      let glass = 0;
      let tnt = 0;
      let btns = 0;
      const shredder = new ShredderSystem();
      const world = new PhysicsWorld({
        onGlassShatter: () => {
          glass++;
        },
        onButtonPress: () => {
          btns++;
        },
        onTntExplode: (_pos, _r, dts) => {
          tnt++;
          for (const d of dts) shredder.creditSliverArea(d.area, d.pos);
        },
      });
      const metrics = LevelLoader.loadIntoWorld(lv, world);
      shredder.reset(metrics.totalTargetArea, lv.winPercent, lv.winRule ?? 'percent');

      sc.cuts.forEach(([p1, p2, waitTicks], idx) => {
        const res = simulateHeadlessCut(world, shredder, p1, p2, false);
        expect(res.slicedCount + res.snippedCount, `Lv.${sc.id} cut #${idx + 1} missed`).toBeGreaterThanOrEqual(1);
        world.triggerSqueezeWalls(idx + 1);
        for (let t = 0; t < waitTicks; t++) {
          world.step(FIXED_DT_SEC);
          shredder.update(world, FIXED_DT_SEC);
        }
      });

      if (sc.expectGlass !== undefined) expect(glass, `Lv.${sc.id} glass`).toBe(sc.expectGlass);
      if (sc.expectTnt !== undefined) expect(tnt, `Lv.${sc.id} tnt`).toBe(sc.expectTnt);
      if (sc.expectBtns !== undefined) expect(btns, `Lv.${sc.id} buttons`).toBe(sc.expectBtns);
      const offscreen = world.dynamicBodies.filter(
        (b) => world.dynamicMeta.get(b.id)?.isTarget && b.position.y < 0
      ).length;
      expect(offscreen, `Lv.${sc.id} offscreen stuck`).toBe(0);
      expect(shredder.hazardShredded, `Lv.${sc.id} hazardShredded`).toBe(false);
      expect(shredder.isWinReached(), `Lv.${sc.id} win reached`).toBe(true);
    }
  });

  it('Entangled NO BOMB Naive-Cut Fail Proof (4/4) & Golden Core Instant Win behave strictly as designed', () => {
    // 1. ALL 4 avoid_hazard levels (Lv.16, 22, 27, 34) MUST fail immediately if the player greedily releases fruits first!
    const naiveFails: Array<{ id: number; cut: [Vec2, Vec2]; ticks: number }> = [
      { id: 16, cut: [{ x: 98, y: 472 }, { x: 146, y: 504 }], ticks: 420 },
      { id: 22, cut: [{ x: 220, y: 468 }, { x: 220, y: 524 }], ticks: 420 },
      { id: 27, cut: [{ x: 200, y: 125 }, { x: 310, y: 125 }], ticks: 480 },
      { id: 34, cut: [{ x: 92, y: 150 }, { x: 140, y: 150 }], ticks: 420 },
    ];
    for (const nf of naiveFails) {
      const lv = LEVELS.find((l) => l.id === nf.id)!;
      let hazardCallbackFired = false;
      const shredder = new ShredderSystem({
        onHazardShredded: () => {
          hazardCallbackFired = true;
        },
      });
      const world = new PhysicsWorld();
      const metrics = LevelLoader.loadIntoWorld(lv, world);
      shredder.reset(metrics.totalTargetArea, lv.winPercent, lv.winRule ?? 'percent');
      const cut = simulateHeadlessCut(world, shredder, nf.cut[0], nf.cut[1]);
      expect(cut.slicedCount + cut.snippedCount, `Lv.${nf.id} naive cut missed`).toBeGreaterThanOrEqual(1);
      world.triggerSqueezeWalls(1);
      for (let t = 0; t < nf.ticks; t++) {
        world.step(FIXED_DT_SEC);
        shredder.update(world, FIXED_DT_SEC);
      }
      expect(hazardCallbackFired, `Lv.${nf.id} naive cut should fire onHazardShredded`).toBe(true);
      expect(shredder.hazardShredded, `Lv.${nf.id} naive cut should drop bomb into shredder`).toBe(true);
      expect(shredder.isWinReached(), `Lv.${nf.id} naive cut must NOT win`).toBe(false);
    }

    // 2. Lv.12 Golden Core wins at 100% even while flank towers remain untouched
    const lv12 = LEVELS.find((l) => l.id === 12)!;
    let goldenFired = false;
    const shredder12 = new ShredderSystem({
      onGoldenCoreShredded: () => {
        goldenFired = true;
      },
    });
    const world12 = new PhysicsWorld();
    const m12 = LevelLoader.loadIntoWorld(lv12, world12);
    shredder12.reset(m12.totalTargetArea, lv12.winPercent, lv12.winRule ?? 'percent');
    simulateHeadlessCut(world12, shredder12, { x: 208, y: 254 }, { x: 212, y: 496 });
    for (let t = 0; t < 360; t++) {
      world12.step(FIXED_DT_SEC);
      shredder12.update(world12, FIXED_DT_SEC);
    }
    expect(goldenFired).toBe(true);
    expect(shredder12.isWinReached()).toBe(true);
    expect(shredder12.getProgressPercent()).toBe(100);
    expect(world12.dynamicBodies.length).toBeGreaterThanOrEqual(6);
  });

  it('Honest TNT Physics: never detonates prematurely on smooth launch ramps and solid walls occlude shockwaves', () => {
    // 1. Lv.14 TNT rolls all the way down the smooth ramp (x=60 -> x>210) and ONLY detonates on direct contact with stone!
    const lv14 = LEVELS.find((l) => l.id === 14)!;
    const blastPositions: Vec2[] = [];
    const shredder14 = new ShredderSystem();
    const world14 = new PhysicsWorld({
      onTntExplode: (pos, _r, dts) => {
        blastPositions.push({ ...pos });
        for (const d of dts) shredder14.creditSliverArea(d.area, d.pos);
      },
    });
    const m14 = LevelLoader.loadIntoWorld(lv14, world14);
    shredder14.reset(m14.totalTargetArea, lv14.winPercent);
    simulateHeadlessCut(world14, shredder14, { x: 28, y: 192 }, { x: 92, y: 238 });
    for (let t = 0; t < 480; t++) {
      world14.step(FIXED_DT_SEC);
      shredder14.update(world14, FIXED_DT_SEC);
    }
    expect(blastPositions.length).toBe(1);
    expect(blastPositions[0].x).toBeGreaterThan(210);
    expect(blastPositions[0].y).toBeGreaterThan(400);

    // 2. Solid-Wall Occlusion Proof: TNT detonating on a striker anvil MUST NOT destroy a hard_shell behind a solid static wall!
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
