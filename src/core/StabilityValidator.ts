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
    let earlyTntBlast = false;
    const world = new PhysicsWorld({
      onTntExplode: () => {
        earlyTntBlast = true;
      },
    });
    for (const w of level.staticWalls) world.addStaticWall(w);
    for (const s of level.steelPlates) world.addSteelPlate(s);
    for (const g of level.glassWalls) world.addGlassWall(g);
    for (const p of level.pegs) world.addPeg(p);
    for (const ss of level.seesaws) world.addSeesaw(ss);
    for (const wm of level.windmills ?? []) world.addWindmill(wm);
    for (const sw of level.squeezeWalls) world.addSqueezeWall(sw);
    for (const gt of level.gates ?? []) world.addGate(gt);
    for (const btn of level.buttons ?? []) world.addButton(btn);
    level.objects.forEach((obj, idx) => world.addLevelObject(obj, idx));
    for (const r of level.ropes ?? []) world.addRope(r);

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
    if (earlyTntBlast) {
      violations.push('Iron Law 4: TNT detonated before first cut');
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

  /**
   * Automated Anti-Repetition / First-Frame Silhouette Diversity Gate:
   * Computes a visible-frame spatial occupancy grid + polygon shape signature + directional mechanism vector
   * and flags any pair within a rolling window (default 3 levels apart) whose similarity exceeds maxSimilarity.
   */
  public static validateCampaignDiversity(
    levels: LevelConfig[],
    windowSize = 3,
    maxSimilarity = 0.72
  ): Array<{ levelA: number; levelB: number; similarity: number }> {
    const fingerprints = levels.map((lv) => this.computeSilhouetteFingerprint(lv));
    const conflicts: Array<{ levelA: number; levelB: number; similarity: number }> = [];

    for (let i = 0; i < fingerprints.length; i++) {
      for (let j = i + 1; j <= Math.min(fingerprints.length - 1, i + windowSize); j++) {
        const sim = this.compareFingerprints(fingerprints[i], fingerprints[j]);
        if (sim >= maxSimilarity) {
          conflicts.push({
            levelA: levels[i].id,
            levelB: levels[j].id,
            similarity: Number(sim.toFixed(3)),
          });
        }
      }
    }
    return conflicts;
  }

  private static computeSilhouetteFingerprint(lv: LevelConfig): {
    grid: Uint8Array;
    shapes: Set<string>;
    mechs: Set<string>;
  } {
    const cols = 7;
    const rows = 10;
    const grid = new Uint8Array(cols * rows);
    const shapes = new Set<string>();
    const mechs = new Set<string>();

    let sumX = 0;
    let visCount = 0;

    for (const obj of lv.objects) {
      if (obj.y + obj.h * 0.5 < 0 || obj.y - obj.h * 0.5 > 660) continue;
      visCount++;
      sumX += obj.x;

      if (obj.shape === 'polygon' && obj.vertices) {
        const vc = obj.vertices.length;
        if (vc === 3) shapes.add('tri');
        else if (vc === 4) {
          // Distinguish diamond/trapezoid from axis-aligned rect
          const ys = new Set(obj.vertices.map((v) => Math.round(v.y)));
          shapes.add(ys.size >= 3 ? 'diamond' : 'trapezoid');
        } else if (vc === 5) shapes.add('pent');
        else if (vc === 6) shapes.add('hex');
        else if (vc >= 12) shapes.add('round');
        else shapes.add('oct');
      } else if (obj.shape === 'rect') {
        const aspect = obj.w / Math.max(1, obj.h);
        if (obj.w >= 140 && aspect >= 2.2) shapes.add('slab');
        else if (obj.h >= 120 && aspect <= 0.5) shapes.add('pillar');
        else shapes.add('rect');
      } else {
        shapes.add(obj.shape);
      }
      if (obj.type === 'hard_shell') shapes.add('mat_hard');
      if (obj.type === 'frozen_shell') shapes.add('mat_ice');

      const minC = Math.max(0, Math.floor((obj.x - obj.w * 0.5) / (420 / cols)));
      const maxC = Math.min(cols - 1, Math.floor((obj.x + obj.w * 0.5) / (420 / cols)));
      const minR = Math.max(0, Math.floor(Math.max(0, obj.y - obj.h * 0.5) / (660 / rows)));
      const maxR = Math.min(rows - 1, Math.floor(Math.min(659, obj.y + obj.h * 0.5) / (660 / rows)));
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          grid[r * cols + c] = 1;
        }
      }
    }

    if (visCount > 0) {
      const meanX = sumX / visCount;
      if (meanX < 188) mechs.add('BIAS_LEFT');
      else if (meanX > 232) mechs.add('BIAS_RIGHT');
      else mechs.add('BIAS_CENTER');

      // Distinguish 1-column full-width ASMR slab stacks from multi-column brick towers
      const distinctXs = new Set(
        lv.objects
          .filter((o) => o.isTarget && o.y + o.h * 0.5 >= 0 && o.y - o.h * 0.5 <= 660)
          .map((o) => Math.round(o.x / 25))
      );
      mechs.add(distinctXs.size <= 1 ? 'STACK_SLAB' : 'STACK_MULTI_COL');
    }

    // Directional & architectural mechanism signature
    const pedestals = lv.staticWalls.filter((w) => w.role === 'pedestal').length;
    if (pedestals > 0) mechs.add(`PED_${Math.min(3, pedestals)}`);
    const ramps = lv.staticWalls.filter((w) => w.role === 'ramp');
    if (ramps.some((r) => r.x < 190 && r.angleDeg > 0)) mechs.add('RAMP_LR');
    if (ramps.some((r) => r.x > 230 && r.angleDeg < 0)) mechs.add('RAMP_RL');
    if (lv.staticWalls.some((w) => w.role === 'bumper')) mechs.add('BUMPER');
    if (lv.staticWalls.filter((w) => w.role === 'hopper_wall').length >= 3) mechs.add('DUAL_CHUTE');
    else if (lv.hopperHeight > 0) mechs.add('SINGLE_HOPPER');

    if (lv.steelPlates.length > 0) mechs.add(`STEEL_${Math.min(3, lv.steelPlates.length)}`);
    if (lv.glassWalls.some((g) => g.x < 200)) mechs.add('GLASS_L');
    if (lv.glassWalls.some((g) => g.x > 220)) mechs.add('GLASS_R');
    if (lv.pegs.length > 0) mechs.add(`PEGS_${Math.min(4, lv.pegs.length)}`);
    if (lv.seesaws.length > 0) mechs.add('SEESAW');
    if ((lv.windmills?.length ?? 0) > 0) mechs.add('WINDMILL');
    if (lv.squeezeWalls.some((s) => s.centerMounted)) mechs.add('SQ_CENTER');
    else if (lv.squeezeWalls.length >= 2) mechs.add('SQ_DUAL');
    else if (lv.squeezeWalls.length === 1) mechs.add(lv.squeezeWalls[0].side === 'left' ? 'SQ_LEFT' : 'SQ_RIGHT');

    return { grid, shapes, mechs };
  }

  private static compareFingerprints(
    a: { grid: Uint8Array; shapes: Set<string>; mechs: Set<string> },
    b: { grid: Uint8Array; shapes: Set<string>; mechs: Set<string> }
  ): number {
    let inter = 0;
    let union = 0;
    for (let i = 0; i < a.grid.length; i++) {
      if (a.grid[i] && b.grid[i]) inter++;
      if (a.grid[i] || b.grid[i]) union++;
    }
    const gridSim = union === 0 ? 0 : inter / union;

    const jaccard = (s1: Set<string>, s2: Set<string>) => {
      if (s1.size === 0 && s2.size === 0) return 1;
      let hit = 0;
      for (const v of s1) if (s2.has(v)) hit++;
      return hit / (s1.size + s2.size - hit);
    };

    const mechSim = jaccard(a.mechs, b.mechs);
    const shapeSim = jaccard(a.shapes, b.shapes);
    return gridSim * 0.45 + mechSim * 0.35 + shapeSim * 0.2;
  }
}
