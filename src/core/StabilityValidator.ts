import Matter from 'matter-js';
import { FIXED_DT_SEC, SHREDDER_KILL_Y } from '../theme';
import type { LevelConfig, ValidationResult } from '../types';
import { PhysicsWorld } from './PhysicsWorld';
import { localToWorld, pointInConvexPolygon, createRectVertices } from './PolygonSlicer';

/**
 * Automated Level Static Stability & Five-Iron-Laws Quality Gate.
 * Runs headless (Node CLI via `npm run validate:levels`) AND live inside the in-game QA Drawer.
 */
export class StabilityValidator {
  public static validateLevel(level: LevelConfig, ticks = 180): ValidationResult {
    const startMs = Date.now();
    const violations: string[] = [];

    // --- 1. Static Five Iron Laws Verification ---
    // Iron Law 1: No peg inside any sliceable target block
    for (const peg of level.pegs) {
      for (const obj of level.objects) {
        if (!obj.isTarget) continue;
        if (obj.shape === 'circle') {
          const dist = Math.hypot(peg.x - obj.x, peg.y - obj.y);
          if (dist < obj.r + peg.r - 1.5) {
            violations.push(`Iron Law 1: Peg (${peg.x},${peg.y}) overlaps target circle ${obj.id}`);
          }
        } else {
          const verts = localToWorld(
            createRectVertices(obj.w, obj.h),
            { x: obj.x, y: obj.y },
            (obj.angleDeg * Math.PI) / 180
          );
          if (pointInConvexPolygon({ x: peg.x, y: peg.y }, verts)) {
            violations.push(`Iron Law 1: Peg (${peg.x},${peg.y}) is inside target block ${obj.id}`);
          }
        }
      }
    }

    // Iron Law 2: Ramp & funnel slopes >= 24° and low friction <= 0.06
    for (const w of level.staticWalls) {
      if (w.role === 'ramp' || w.role === 'funnel') {
        if (Math.abs(w.angleDeg) < 24) {
          violations.push(
            `Iron Law 2: ${w.role} at (${w.x},${w.y}) slope ${w.angleDeg}° < 24°`
          );
        }
        if (w.friction > 0.065) {
          violations.push(
            `Iron Law 2: ${w.role} at (${w.x},${w.y}) friction ${w.friction} > 0.06`
          );
        }
      }
    }

    // Iron Law 6 (Pass-Through Clearance): Iron ball diameter must fit with >= 1.5x clearance
    // between its launch ramp tip and any facing glass wall so balls can never wedge in the gap.
    const ironBalls = level.objects.filter((o) => o.type === 'iron_core');
    if (ironBalls.length > 0 && level.glassWalls.length > 0) {
      for (const ball of ironBalls) {
        const ballDiameter = ball.r > 0 ? ball.r * 2 : ball.w;
        const minRequiredGap = ballDiameter * 1.5;

        for (const w of level.staticWalls) {
          if (w.role !== 'ramp' && w.role !== 'bumper') continue;
          const rad = (w.angleDeg * Math.PI) / 180;
          const halfW = w.w * 0.5;
          const spanX = halfW * Math.cos(rad);
          // Only validate ramps that actually catch/launch this iron ball
          const ballOverRamp =
            ball.x >= w.x - spanX - 24 && ball.x <= w.x + spanX + 24 && ball.y < w.y;
          if (!ballOverRamp) continue;

          const sign = w.angleDeg >= 0 ? 1 : -1;
          const tipX = w.x + sign * spanX;
          const tipY = w.y + sign * halfW * Math.sin(rad);

          for (const g of level.glassWalls) {
            const facing = (g.x - tipX) * sign > 0;
            const yNear = Math.abs(g.y - tipY) < g.h * 0.65 + 40;
            if (!facing || !yNear) continue;

            const gRad = (g.angleDeg * Math.PI) / 180;
            const glassNearX = g.x - sign * (Math.abs(Math.sin(gRad)) * g.h * 0.2 + g.w * 0.5);
            const clearance = Math.abs(glassNearX - tipX);
            if (clearance < minRequiredGap) {
              violations.push(
                `Pass-Through Clearance: Ramp tip (${tipX.toFixed(1)},${tipY.toFixed(1)}) to glass ${g.id} gap ${clearance.toFixed(1)}px < 1.5× ball diameter (${minRequiredGap.toFixed(1)}px)`
              );
            }
          }
        }
      }
    }

    // --- 2. Build Fresh Headless PhysicsWorld ---
    const world = new PhysicsWorld();
    for (const w of level.staticWalls) world.addStaticWall(w);
    for (const s of level.steelPlates) world.addSteelPlate(s);
    for (const g of level.glassWalls) world.addGlassWall(g);
    for (const p of level.pegs) world.addPeg(p);
    for (const ss of level.seesaws) world.addSeesaw(ss);
    for (const wm of level.windmills ?? []) world.addWindmill(wm);
    for (const sw of level.squeezeWalls) world.addSqueezeWall(sw);
    level.objects.forEach((obj, idx) => world.addLevelObject(obj, idx));

    // Check initial pairwise overlap among dynamic bodies (Iron Law 4)
    let overlapPairs = 0;
    for (let i = 0; i < world.dynamicBodies.length; i++) {
      for (let j = i + 1; j < world.dynamicBodies.length; j++) {
        const cols = Matter.Query.collides(world.dynamicBodies[i], [world.dynamicBodies[j]]);
        if (cols.length > 0 && cols[0].depth > 0.8) {
          overlapPairs++;
        }
      }
    }
    if (overlapPairs > 0) {
      violations.push(`Iron Law 4: ${overlapPairs} overlapping initial body pairs detected`);
    }

    // Record initial positions
    const initialPos = new Map<number, { x: number; y: number }>();
    for (const b of world.dynamicBodies) {
      initialPos.set(b.id, { x: b.position.x, y: b.position.y });
    }

    // --- 3. Simulate 180 Ticks (3.0 Seconds) With Zero Player Input ---
    const hasActiveStartSqueeze = level.squeezeWalls.some((sw) => sw.trigger === 'on_start');
    let maxInitialSpeed = 0;
    let maxDisplacement = 0;
    let earlyShredCount = 0;
    const shreddedIds = new Set<number>();

    for (let t = 0; t < ticks; t++) {
      world.step(FIXED_DT_SEC);
      for (const b of world.dynamicBodies) {
        const spd = Math.hypot(b.velocity.x, b.velocity.y);
        if (spd > maxInitialSpeed) maxInitialSpeed = spd;

        const init = initialPos.get(b.id)!;
        const disp = Math.hypot(b.position.x - init.x, b.position.y - init.y);
        if (disp > maxDisplacement) maxDisplacement = disp;

        const meta = world.dynamicMeta.get(b.id);
        if (meta?.isTarget && b.position.y > SHREDDER_KILL_Y && !shreddedIds.has(b.id)) {
          shreddedIds.add(b.id);
          earlyShredCount++;
        }
      }
    }

    if (earlyShredCount > 0) {
      violations.push(
        `Iron Law 4: ${earlyShredCount} target block(s) fell into shredder before first cut`
      );
    }

    const speedLimit = hasActiveStartSqueeze ? 4.5 : 0.8;
    const dispLimit = hasActiveStartSqueeze ? 48 : 8;
    if (maxInitialSpeed > speedLimit) {
      violations.push(
        `Instability: peak idle speed ${maxInitialSpeed.toFixed(2)} > ${speedLimit}`
      );
    }
    if (maxDisplacement > dispLimit) {
      violations.push(
        `Instability: peak idle displacement ${maxDisplacement.toFixed(1)}px > ${dispLimit}px`
      );
    }

    return {
      levelId: level.id,
      levelName: level.name,
      passed: violations.length === 0,
      ironLawViolations: violations,
      maxInitialSpeed: Number(maxInitialSpeed.toFixed(3)),
      maxDisplacement: Number(maxDisplacement.toFixed(2)),
      earlyShredCount,
      overlapPairs,
      durationMs: Date.now() - startMs,
    };
  }

  public static validateAll(levels: LevelConfig[]): ValidationResult[] {
    return levels.map((lvl) => this.validateLevel(lvl));
  }
}
