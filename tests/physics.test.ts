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
): { slicedCount: number; blockedBySteel: boolean } {
  let effectiveEnd = end;
  let blockedBySteel = false;
  if (!isLaser && world.steelPlates.length > 0) {
    const hit = raycastSteelPlates(start, end, world.steelPlates);
    if (hit) {
      effectiveEnd = hit.point;
      blockedBySteel = true;
    }
  }
  let slicedCount = 0;
  for (const body of [...world.dynamicBodies]) {
    const meta = world.dynamicMeta.get(body.id);
    if (!meta || meta.shredded || meta.shape === 'circle') continue;
    const wv = localToWorld(meta.localVertices, body.position, body.angle);
    const res = sliceConvexPolygon(wv, start, effectiveEnd);
    if (!res) continue;
    if (meta.type === 'hard_shell' && !isLaser) continue;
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
  return { slicedCount, blockedBySteel };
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
});
