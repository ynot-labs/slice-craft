import Matter from 'matter-js';
import { FIXED_DT_MS, mapToVoodooColors } from '../theme';
import type {
  ButtonDef,
  ButtonRuntime,
  DDAParameters,
  GateDef,
  GateRuntime,
  GlassWallDef,
  GlassWallRuntime,
  LevelObjectDef,
  PegDef,
  PegRuntime,
  PhysicsSnapshot,
  RopeDef,
  RopeRuntime,
  SeesawDef,
  SeesawRuntime,
  SliceBodyMeta,
  SqueezeWallDef,
  SqueezeWallRuntime,
  StaticWallDef,
  SteelPlateDef,
  SteelPlateRuntime,
  Vec2,
  WindmillDef,
  WindmillRuntime,
} from '../types';
import {
  createRectVertices,
  ensureClockwise,
  polygonArea,
  polygonCentroid,
  segmentIntersect,
  segmentPolygonHitPoint,
  worldToLocal,
} from './PolygonSlicer';

const MAX_LINEAR_SPEED = 22;
const MAX_ANGULAR_SPEED = 0.35;

export interface PhysicsCallbacks {
  onGlassShatter?: (glass: GlassWallRuntime, impactPoint: Vec2, impactVel: Vec2) => void;
  onHeavyImpact?: (pos: Vec2, speed: number) => void;
  onButtonPress?: (button: ButtonRuntime) => void;
  onTntExplode?: (pos: Vec2, radius: number, destroyedTargets: Array<{ pos: Vec2; area: number; color: string }>) => void;
}

export class PhysicsWorld {
  public engine: Matter.Engine;
  public world: Matter.World;

  public dynamicMeta = new Map<number, SliceBodyMeta>();
  public dynamicBodies: Matter.Body[] = [];
  public staticWalls: Array<{ def: StaticWallDef; body: Matter.Body }> = [];
  public steelPlates: SteelPlateRuntime[] = [];
  public glassWalls: GlassWallRuntime[] = [];
  public pegs: PegRuntime[] = [];
  public seesaws: SeesawRuntime[] = [];
  public windmills: WindmillRuntime[] = [];
  public squeezeWalls: SqueezeWallRuntime[] = [];
  public ropes: RopeRuntime[] = [];
  public buttons: ButtonRuntime[] = [];
  public gates: GateRuntime[] = [];

  private pendingTntIds = new Set<number>();
  private callbacks: PhysicsCallbacks;
  private dda: DDAParameters;
  private uidCounter = 0;
  private stepCount = 0;

  constructor(callbacks: PhysicsCallbacks = {}, dda?: DDAParameters) {
    this.callbacks = callbacks;
    this.dda = dda ?? {
      failCount: 0,
      winPercent: 90,
      frictionOffset: 0,
      glassBreakScale: 1,
      sliverAreaScale: 1,
      pressureScale: 1,
      showGuideHint: false,
      autoGustAfterFirstCut: false,
    };

    this.engine = Matter.Engine.create({
      enableSleeping: true,
      positionIterations: 10,
      velocityIterations: 8,
      constraintIterations: 4,
    });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = 1.05;
    this.engine.gravity.scale = 0.001;
    this.world = this.engine.world;

    this.bindCollisionEvents();
  }

  public setDDA(dda: DDAParameters): void {
    this.dda = dda;
  }

  public clear(): void {
    Matter.World.clear(this.world, false);
    Matter.Engine.clear(this.engine);
    this.dynamicMeta.clear();
    this.dynamicBodies = [];
    this.staticWalls = [];
    this.steelPlates = [];
    this.glassWalls = [];
    this.pegs = [];
    this.seesaws = [];
    this.windmills = [];
    this.squeezeWalls = [];
    this.ropes = [];
    this.buttons = [];
    this.gates = [];
    this.pendingTntIds.clear();
    this.stepCount = 0;
  }

  private bindCollisionEvents(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        this.handlePairCollision(pair.bodyA, pair.bodyB);
      }
    });
  }

  private handlePairCollision(bodyA: Matter.Body, bodyB: Matter.Body): void {
    // Check Glass Wall Shatter
    const glassA = this.glassWalls.find((g) => !g.broken && g.body.id === bodyA.id);
    const glassB = this.glassWalls.find((g) => !g.broken && g.body.id === bodyB.id);
    const glass = glassA ?? glassB;
    const hitter = glassA ? bodyB : glassB ? bodyA : null;

    if (glass && hitter && !hitter.isStatic) {
      const meta = this.dynamicMeta.get(hitter.id);
      const speed = Math.hypot(hitter.velocity.x, hitter.velocity.y);
      const threshold = glass.def.breakSpeed * this.dda.glassBreakScale;
      // Heavy iron balls (iron_core) or genuinely massive intact falling monoliths (mass >= 100) shatter glass cleanly
      if ((meta?.type === 'iron_core' || (meta && hitter.mass >= 100)) && speed >= threshold) {
        this.shatterGlassWall(glass, hitter.position, hitter.velocity);
      }
      // TNT hitting glass detonates immediately!
      if (meta?.type === 'tnt' && speed >= 1.5) {
        this.pendingTntIds.add(hitter.id);
      }
    }

    // Check Frozen Shell crushed by heavy iron ball & TNT impact detonation
    for (const [a, b] of [
      [bodyA, bodyB],
      [bodyB, bodyA],
    ]) {
      const mA = this.dynamicMeta.get(a.id);
      const mB = this.dynamicMeta.get(b.id);
      if (mA?.type === 'iron_core' && mB?.type === 'frozen_shell' && mB.cracks === 0) {
        const relSpd = Math.hypot(
          a.velocity.x - b.velocity.x,
          a.velocity.y - b.velocity.y
        );
        if (relSpd >= 2.8) {
          mB.cracks = 1;
          mB.flashTimer = 0.06;
        }
      }
      if (mA?.type === 'tnt' && !mA.shredded) {
        const relSpd = Math.hypot(
          a.velocity.x - b.velocity.x,
          a.velocity.y - b.velocity.y
        );
        const hitsArmor = mB?.type === 'hard_shell' || mB?.type === 'frozen_shell';
        const hitsExplosiveOrHazard = mB?.type === 'tnt' || mB?.type === 'hazard';
        const hitsSteel = this.steelPlates.some((sp) => sp.body.id === b.id);
        const hitsStriker = this.staticWalls.some(
          (sw) => sw.def.role === 'striker' && sw.body.id === b.id
        );
        // Honest TNT trigger: ONLY detonates when striking hard targets (armor, glass, steel, striker anvil, hazard, or TNT)!
        // Rolling onto smooth ramps/funnels/walls/fruits NEVER triggers premature mid-air explosions!
        if (hitsArmor || hitsExplosiveOrHazard || hitsSteel || hitsStriker) {
          const detThreshold = mA.detonateSpeed ?? 1.4;
          if (relSpd >= detThreshold) {
            this.pendingTntIds.add(a.id);
          }
        }
      }
    }
  }

  public shatterGlassWall(
    glass: GlassWallRuntime,
    impactPoint: Vec2,
    impactVel: Vec2
  ): void {
    if (glass.broken) return;
    glass.broken = true;
    Matter.World.remove(this.world, glass.body);
    // Wake all blocks near/behind and all the way up the off-screen hopper column above the shattered glass
    this.wakeRegion(
      glass.def.x - 160,
      -5000,
      glass.def.x + 240,
      glass.def.y + 180
    );
    this.callbacks.onGlassShatter?.(glass, impactPoint, impactVel);
  }

  public addStaticWall(def: StaticWallDef): Matter.Body {
    const adjustedFriction = Math.max(
      0.01,
      def.friction + (def.role === 'ramp' || def.role === 'funnel' ? this.dda.frictionOffset : 0)
    );
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      isStatic: true,
      angle: (def.angleDeg * Math.PI) / 180,
      friction: adjustedFriction,
      frictionStatic: adjustedFriction,
      restitution: def.restitution ?? 0.02,
      label: `wall_${def.role}`,
    });
    Matter.World.add(this.world, body);
    this.staticWalls.push({ def, body });
    return body;
  }

  public addSteelPlate(def: SteelPlateDef): SteelPlateRuntime {
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      isStatic: true,
      angle: (def.angleDeg * Math.PI) / 180,
      friction: 0.05,
      restitution: 0.05,
      label: 'steel_plate',
    });
    Matter.World.add(this.world, body);
    const runtime: SteelPlateRuntime = { def, body, sparkFlash: 0 };
    this.steelPlates.push(runtime);
    return runtime;
  }

  public addGlassWall(def: GlassWallDef): GlassWallRuntime {
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      isStatic: true,
      angle: (def.angleDeg * Math.PI) / 180,
      friction: 0.03,
      restitution: 0.05,
      label: `glass_${def.id}`,
    });
    Matter.World.add(this.world, body);
    const runtime: GlassWallRuntime = { def, body, broken: false };
    this.glassWalls.push(runtime);
    return runtime;
  }

  public addPeg(def: PegDef): PegRuntime {
    const body = Matter.Bodies.circle(def.x, def.y, def.r, {
      isStatic: true,
      friction: 0.04,
      frictionStatic: 0.04,
      restitution: 0.02,
      label: 'peg',
    });
    Matter.World.add(this.world, body);
    const runtime: PegRuntime = { def, body, loadPulse: 0 };
    this.pegs.push(runtime);
    return runtime;
  }

  public addSeesaw(def: SeesawDef): SeesawRuntime {
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      angle: ((def.angleDeg ?? 0) * Math.PI) / 180,
      density: 0.004,
      friction: def.friction ?? 0.04,
      frictionAir: 0.015,
      restitution: 0.04,
      label: `seesaw_${def.id}`,
    });
    const constraint = Matter.Constraint.create({
      pointA: { x: def.x, y: def.y },
      bodyB: body,
      pointB: { x: 0, y: 0 },
      stiffness: 1,
      length: 0,
    });
    Matter.World.add(this.world, [body, constraint]);
    const runtime: SeesawRuntime = { def, body, constraint };
    this.seesaws.push(runtime);
    return runtime;
  }

  public addWindmill(def: WindmillDef): WindmillRuntime {
    const angle = ((def.initialAngleDeg ?? 0) * Math.PI) / 180;
    const body = Matter.Bodies.rectangle(def.x, def.y, def.bladeLength, def.bladeWidth, {
      isStatic: true,
      angle,
      friction: 0.03,
      frictionStatic: 0.03,
      restitution: 0.12,
      label: `windmill_${def.id}`,
    });
    Matter.World.add(this.world, body);
    const runtime: WindmillRuntime = { def, body, angle };
    this.windmills.push(runtime);
    return runtime;
  }

  public addSqueezeWall(def: SqueezeWallDef): SqueezeWallRuntime {
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      isStatic: true,
      angle: (def.angleDeg * Math.PI) / 180,
      friction: 0.14,
      frictionStatic: 0.14,
      restitution: 0.01,
      label: `squeeze_${def.side}`,
    });
    Matter.World.add(this.world, body);

    // Slick 45° top deflector hood sloping into the chute:
    // Prevents off-screen hopper blocks from ever catching on the flat top or falling behind a moving piston!
    let deflectorBody: Matter.Body | undefined;
    if (Math.abs(def.angleDeg) < 15) {
      const span = def.centerMounted ? 36 : 84;
      const outerDir = def.side === 'right' ? 1 : -1;
      const frontX = def.x - outerDir * (def.w * 0.5);
      const topY = def.y - def.h * 0.5;
      const cx = frontX + outerDir * (span * 0.5);
      const cy = topY - span * 0.5 + 4;
      const diagLen = Math.hypot(span, span);
      const angle = outerDir > 0 ? -Math.PI / 4 : Math.PI / 4;
      deflectorBody = Matter.Bodies.rectangle(cx, cy, diagLen, 10, {
        isStatic: true,
        angle,
        friction: 0.01,
        frictionStatic: 0.01,
        restitution: 0.02,
        label: `squeeze_hood_${def.side}`,
      });
      Matter.World.add(this.world, deflectorBody);
    }

    const runtime: SqueezeWallRuntime = {
      def,
      body,
      deflectorBody,
      active: def.trigger === 'on_start',
      pressurized: false,
      pressure: 0,
      currentX: def.x,
      startX: def.x,
      arrowPhase: 0,
      tremorPhase: 0,
    };
    this.squeezeWalls.push(runtime);
    return runtime;
  }

  public addGate(def: GateDef): GateRuntime {
    const body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, {
      isStatic: true,
      angle: (def.angleDeg * Math.PI) / 180,
      friction: 0.03,
      frictionStatic: 0.03,
      restitution: 0.04,
      label: `gate_${def.id}`,
    });
    Matter.World.add(this.world, body);
    const runtime: GateRuntime = {
      def,
      body,
      opening: false,
      openProgress: 0,
    };
    this.gates.push(runtime);
    return runtime;
  }

  public addButton(def: ButtonDef): ButtonRuntime {
    // Solid flat pad so dropped fruits/cakes naturally land and rest on top of the button
    const body = Matter.Bodies.rectangle(def.x, def.y + def.h * 0.25, def.w, Math.max(8, def.h * 0.55), {
      isStatic: true,
      friction: 0.35,
      frictionStatic: 0.35,
      restitution: 0.05,
      label: `button_${def.id}`,
    });
    Matter.World.add(this.world, body);
    const runtime: ButtonRuntime = {
      def,
      body,
      pressed: false,
      pressAnim: 0,
    };
    this.buttons.push(runtime);
    return runtime;
  }

  public addRope(def: RopeDef): RopeRuntime | null {
    const targetBody = this.dynamicBodies.find(
      (b) => this.dynamicMeta.get(b.id)?.originId === def.targetId
    );
    if (!targetBody) return null;

    const pointBLocal: Vec2 = { x: def.offsetX ?? 0, y: def.offsetY ?? 0 };
    const cosA = Math.cos(targetBody.angle);
    const sinA = Math.sin(targetBody.angle);
    const attachWorldX = targetBody.position.x + pointBLocal.x * cosA - pointBLocal.y * sinA;
    const attachWorldY = targetBody.position.y + pointBLocal.x * sinA + pointBLocal.y * cosA;
    const naturalLen = Math.hypot(attachWorldX - def.anchorX, attachWorldY - def.anchorY);

    const constraint = Matter.Constraint.create({
      pointA: { x: def.anchorX, y: def.anchorY },
      bodyB: targetBody,
      pointB: pointBLocal,
      length: def.length ?? naturalLen,
      stiffness: def.stiffness ?? 0.96,
      damping: 0.04,
      label: `rope_${def.id}`,
    });
    Matter.World.add(this.world, constraint);
    const runtime: RopeRuntime = {
      def,
      body: targetBody,
      constraint,
      snipped: false,
      pointBLocal,
    };
    this.ropes.push(runtime);
    return runtime;
  }

  public getRopeEndpoints(rope: RopeRuntime): { a: Vec2; b: Vec2 } {
    const cosA = Math.cos(rope.body.angle);
    const sinA = Math.sin(rope.body.angle);
    return {
      a: { x: rope.def.anchorX, y: rope.def.anchorY },
      b: {
        x: rope.body.position.x + rope.pointBLocal.x * cosA - rope.pointBLocal.y * sinA,
        y: rope.body.position.y + rope.pointBLocal.x * sinA + rope.pointBLocal.y * cosA,
      },
    };
  }

  /**
   * Checks all intact ropes against a player swipe segment and snips every intersected rope!
   */
  public snipRopes(start: Vec2, end: Vec2): Array<{ rope: RopeRuntime; cutPoint: Vec2 }> {
    const snipped: Array<{ rope: RopeRuntime; cutPoint: Vec2 }> = [];
    for (const rope of this.ropes) {
      if (rope.snipped) continue;
      const pts = this.getRopeEndpoints(rope);
      const hit = segmentIntersect(start, end, pts.a, pts.b);
      if (hit) {
        rope.snipped = true;
        Matter.World.remove(this.world, rope.constraint);
        Matter.Sleeping.set(rope.body, false);
        // Subtle gravity-release wakeup across nearby bodies
        this.wakeRegion(
          rope.body.position.x - 100,
          rope.body.position.y - 100,
          rope.body.position.x + 100,
          rope.body.position.y + 100
        );
        snipped.push({ rope, cutPoint: hit.point });
      }
    }
    return snipped;
  }

  /**
   * Returns true if any solid static wall (excluding striker pads) or steel plate blocks line-of-sight
   * between a TNT blast epicenter and a target point — preventing unrealistic blasting through concrete walls!
   */
  public isBlastOccluded(from: Vec2, to: Vec2): boolean {
    for (const w of this.staticWalls) {
      if (w.def.role === 'striker') continue;
      if (segmentPolygonHitPoint(from, to, w.body.vertices)) {
        return true;
      }
    }
    for (const sp of this.steelPlates) {
      if (segmentPolygonHitPoint(from, to, sp.body.vertices)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Detonates a TNT barrel: shatters unoccluded nearby hard_shell / frozen_shell / glassWalls and blasts fruits!
   */
  public detonateTnt(tntBody: Matter.Body): void {
    const tntMeta = this.dynamicMeta.get(tntBody.id);
    if (!tntMeta || tntMeta.shredded) return;
    tntMeta.shredded = true;

    const pos = { x: tntBody.position.x, y: tntBody.position.y };
    const radius = tntMeta.blastRadius ?? 90;

    // 1. Shatter any unoccluded glass wall within honest blast radius
    for (const glass of this.glassWalls) {
      if (glass.broken) continue;
      const gPos = { x: glass.def.x, y: glass.def.y };
      const dist = Math.hypot(gPos.x - pos.x, gPos.y - pos.y);
      if (dist <= radius + glass.def.h * 0.35 && !this.isBlastOccluded(pos, gPos)) {
        this.shatterGlassWall(glass, pos, { x: (gPos.x - pos.x) * 0.15, y: 2 });
      }
    }

    // 2. Destroy unoccluded hard_shell & frozen_shell armor blocks inside blast radius, chain TNT, and blast others
    const destroyedTargets: Array<{ pos: Vec2; area: number; color: string }> = [];
    const toRemove: Matter.Body[] = [tntBody];

    for (const body of this.dynamicBodies) {
      if (body.id === tntBody.id) continue;
      const meta = this.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      const dx = body.position.x - pos.x;
      const dy = body.position.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius * 1.4) continue;
      if (this.isBlastOccluded(pos, body.position)) continue;

      if ((meta.type === 'hard_shell' || meta.type === 'frozen_shell') && dist <= radius) {
        meta.shredded = true;
        toRemove.push(body);
        if (meta.isTarget) {
          destroyedTargets.push({
            pos: { x: body.position.x, y: body.position.y },
            area: meta.area,
            color: meta.colors[0] || '#94A3B8',
          });
        }
      } else if (meta.type === 'tnt' && dist <= radius * 1.25) {
        this.pendingTntIds.add(body.id);
      } else if (dist <= radius * 1.4) {
        Matter.Sleeping.set(body, false);
        const factor = Math.max(0.15, 1 - dist / (radius * 1.4));
        const nx = dist > 1 ? dx / dist : 0;
        const ny = dist > 1 ? dy / dist : -1;
        Matter.Body.setVelocity(body, {
          x: clamp(body.velocity.x + nx * 6.2 * factor, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED),
          y: clamp(body.velocity.y + (ny * 5.0 + 1.0) * factor, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED),
        });
      }
    }

    for (const b of toRemove) {
      // Also snip any ropes attached to removed bodies
      for (const rope of this.ropes) {
        if (!rope.snipped && rope.body.id === b.id) {
          rope.snipped = true;
          Matter.World.remove(this.world, rope.constraint);
        }
      }
      this.removeDynamicBody(b);
    }

    this.wakeRegion(pos.x - 220, -5000, pos.x + 220, pos.y + 220);
    this.callbacks.onTntExplode?.(pos, radius, destroyedTargets);
  }

  public addLevelObject(def: LevelObjectDef, indexHint = 0): Matter.Body {
    const angleRad = (def.angleDeg * Math.PI) / 180;
    const colors = mapToVoodooColors(def.layers, def.type, indexHint);
    let body: Matter.Body;
    let localVertices: Vec2[] = [];
    let area = 0;

    const isLowFrictionOrb =
      def.type === 'iron_core' || def.type === 'tnt' || def.type === 'hazard';
    const commonOpts: Matter.IBodyDefinition = {
      angle: angleRad,
      density: def.density,
      friction: def.friction,
      // Keep static friction low enough that blocks never glue to >=28° ramps/funnels in Matter.js
      frictionStatic: isLowFrictionOrb ? 0.02 : Math.min(0.14, def.friction * 0.35),
      frictionAir: isLowFrictionOrb ? 0.002 : 0.006,
      restitution: def.restitution,
      sleepThreshold: 75,
      label: `obj_${def.id}`,
    };

    if (def.shape === 'circle') {
      const r = def.r > 0 ? def.r : def.w * 0.5;
      body = Matter.Bodies.circle(def.x, def.y, r, commonOpts, 24);
      area = Math.PI * r * r;
    } else if (def.shape === 'polygon' && def.vertices && def.vertices.length >= 3) {
      const cw = ensureClockwise(def.vertices);
      const centroid = polygonCentroid(cw);
      const centered = cw.map((v) => ({ x: v.x - centroid.x, y: v.y - centroid.y }));
      const cosA = Math.cos(angleRad);
      const sinA = Math.sin(angleRad);
      const worldCx = def.x + centroid.x * cosA - centroid.y * sinA;
      const worldCy = def.y + centroid.x * sinA + centroid.y * cosA;
      body = Matter.Bodies.fromVertices(worldCx, worldCy, [centered], commonOpts);
      Matter.Body.setPosition(body, { x: worldCx, y: worldCy });
      localVertices = body.vertices.map((v) => worldToLocal(v, body.position, body.angle));
      area = polygonArea(localVertices);
    } else {
      body = Matter.Bodies.rectangle(def.x, def.y, def.w, def.h, commonOpts);
      localVertices = createRectVertices(def.w, def.h);
      area = def.w * def.h;
    }

    // Iron Law 4: ALL dynamic stacks begin in quiet Sleeping state (zero initial jitter!)
    Matter.Sleeping.set(body, true);

    // Compute original half-extents for UV-anchored fruit/cake texture slicing
    let origRx = def.w * 0.5;
    let origRy = def.h * 0.5;
    if (localVertices.length >= 3) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const v of localVertices) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      origRx = Math.max(4, (maxX - minX) * 0.5);
      origRy = Math.max(4, (maxY - minY) * 0.5);
    }

    const meta: SliceBodyMeta = {
      uid: `b_${++this.uidCounter}`,
      originId: def.id,
      type: def.type,
      shape: def.shape,
      isTarget: def.isTarget,
      isGoldenCore: Boolean(def.isGoldenCore),
      detonateSpeed: def.detonateSpeed,
      blastRadius: def.blastRadius,
      theme: def.theme,
      fruitKind: def.fruitKind,
      colors,
      rawLayers: [...def.layers],
      localVertices,
      texOriginOffset: { x: 0, y: 0 },
      texAngleOffset: 0,
      texExtents: { x: origRx, y: origRy },
      radius: def.shape === 'circle' ? (def.r > 0 ? def.r : def.w * 0.5) : 0,
      area,
      originalArea: area,
      cracks: 0,
      flashTimer: 0,
      squashTimer: 0,
      faceSeed: (this.uidCounter * 1.618) % 6.28,
      isAimed: false,
      wobbleTimer: 0,
      lateralPressure: 0,
      dissolving: false,
      dissolveTimer: 0,
      shredded: false,
      sliceGeneration: 0,
    };

    Matter.World.add(this.world, body);
    this.dynamicMeta.set(body.id, meta);
    this.dynamicBodies.push(body);
    return body;
  }

  /**
   * Spawns a freshly sliced convex polygon body with exact centroid alignment,
   * UV-anchored original texture mapping (1 big fruit -> 2 real halves!),
   * juicy low-friction cut planes, crisp counter-spin angular kick, and a subtle blade kerf.
   */
  public spawnSlicedPiece(
    worldVerts: Vec2[],
    parentBody: Matter.Body,
    parentMeta: SliceBodyMeta,
    cutA: Vec2,
    cutB: Vec2,
    separationVel: Vec2,
    angularKick = 0
  ): Matter.Body | null {
    const cw = ensureClockwise(worldVerts);
    if (cw.length < 3) return null;

    const centroid = polygonCentroid(cw);
    const area = polygonArea(cw);
    if (area < 12) return null;

    // Freshly sliced juicy surfaces slide cleanly instead of binding at zero-gap seams
    const sliceFriction = Math.min(parentBody.friction, 0.05);
    const body = Matter.Bodies.fromVertices(
      centroid.x,
      centroid.y,
      [cw],
      {
        density: parentBody.density,
        friction: sliceFriction,
        frictionStatic: 0.03,
        frictionAir: parentBody.frictionAir,
        restitution: parentBody.restitution,
        sleepThreshold: 75,
        label: `piece_${parentMeta.originId}`,
      }
    );

    if (!body || !body.vertices || body.vertices.length < 3) {
      return null;
    }

    // Propagate parent's ORIGINAL intact texture center & angle into this child's local frame
    // BEFORE applying kerf so the sliced halves preserve exact zero-seam fruit/cake cross-sections!
    const cosP = Math.cos(parentBody.angle);
    const sinP = Math.sin(parentBody.angle);
    const origWorldX =
      parentBody.position.x +
      parentMeta.texOriginOffset.x * cosP -
      parentMeta.texOriginOffset.y * sinP;
    const origWorldY =
      parentBody.position.y +
      parentMeta.texOriginOffset.x * sinP +
      parentMeta.texOriginOffset.y * cosP;
    const childTexOrigin = worldToLocal(
      { x: origWorldX, y: origWorldY },
      body.position,
      body.angle
    );
    const childTexAngle = parentMeta.texAngleOffset + parentBody.angle - body.angle;

    // Subtle 0.85px blade kerf offset along separation direction prevents zero-gap stone-arch locking
    const sepLen = Math.hypot(separationVel.x, separationVel.y);
    const kerfX = sepLen > 1e-4 ? (separationVel.x / sepLen) * 0.85 : 0;
    const kerfY = sepLen > 1e-4 ? (separationVel.y / sepLen) * 0.85 : 0;
    Matter.Body.setPosition(body, {
      x: centroid.x + kerfX,
      y: centroid.y + kerfY,
    });

    const localVertices = body.vertices.map((v) =>
      worldToLocal(v, body.position, body.angle)
    );
    const localCutA = worldToLocal(cutA, body.position, body.angle);
    const localCutB = worldToLocal(cutB, body.position, body.angle);

    // Inherit parent velocity + crisp controlled separation impulse + opposing cleave spin
    const vx = clamp(parentBody.velocity.x + separationVel.x * 1.45, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    const vy = clamp(parentBody.velocity.y + separationVel.y * 1.45, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    Matter.Body.setVelocity(body, { x: vx, y: vy });
    Matter.Body.setAngularVelocity(
      body,
      clamp(parentBody.angularVelocity + angularKick, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED)
    );
    Matter.Sleeping.set(body, false);

    const meta: SliceBodyMeta = {
      ...parentMeta,
      uid: `b_${++this.uidCounter}`,
      shape: 'polygon',
      localVertices,
      texOriginOffset: childTexOrigin,
      texAngleOffset: childTexAngle,
      texExtents: { ...parentMeta.texExtents },
      area,
      flashTimer: 0.04, // crisp pure white hit-flash
      squashTimer: 0.16, // brief elastic squash-pop recoil
      isAimed: false,
      freshCutEdge: { a: localCutA, b: localCutB, timer: 0.32 },
      wobbleTimer: 0,
      lateralPressure: parentMeta.lateralPressure * 0.5,
      dissolving: false,
      dissolveTimer: 0,
      shredded: false,
      sliceGeneration: parentMeta.sliceGeneration + 1,
    };

    Matter.World.add(this.world, body);
    this.dynamicMeta.set(body.id, meta);
    this.dynamicBodies.push(body);
    return body;
  }

  public removeDynamicBody(body: Matter.Body): void {
    Matter.World.remove(this.world, body);
    this.dynamicMeta.delete(body.id);
    const idx = this.dynamicBodies.indexOf(body);
    if (idx !== -1) {
      this.dynamicBodies.splice(idx, 1);
    }
  }

  /**
   * Localized group wakeup: wakes blocks near the cut and propagates upward
   * through resting columns so tall off-screen hoppers avalanche smoothly while
   * untouched distant structures remain asleep.
   */
  public wakeNearCut(a: Vec2, b: Vec2, radius = 95): void {
    const minX = Math.min(a.x, b.x) - radius;
    const maxX = Math.max(a.x, b.x) + radius;
    const minY = Math.min(a.y, b.y) - radius;
    const maxY = Math.max(a.y, b.y) + radius;

    const woken = new Set<number>();
    for (const body of this.dynamicBodies) {
      const bnd = body.bounds;
      if (bnd.max.x >= minX && bnd.min.x <= maxX && bnd.max.y >= minY && bnd.min.y <= maxY) {
        Matter.Sleeping.set(body, false);
        woken.add(body.id);
      }
    }

    // Propagate wakeup upward through ANY stacked column resting above woken bodies (supports 3+ screen hoppers!)
    let changed = true;
    let passes = 0;
    while (changed && passes < 80) {
      changed = false;
      passes++;
      for (const body of this.dynamicBodies) {
        if (woken.has(body.id)) continue;
        const bnd = body.bounds;
        for (const other of this.dynamicBodies) {
          if (!woken.has(other.id)) continue;
          const ob = other.bounds;
          const horizOverlap = bnd.max.x >= ob.min.x - 18 && bnd.min.x <= ob.max.x + 18;
          const restingAbove = bnd.max.y >= ob.min.y - 18 && bnd.min.y <= ob.max.y + 10;
          if (horizOverlap && restingAbove) {
            Matter.Sleeping.set(body, false);
            woken.add(body.id);
            changed = true;
            break;
          }
        }
      }
    }
  }

  public wakeRegion(minX: number, minY: number, maxX: number, maxY: number): void {
    for (const body of this.dynamicBodies) {
      const b = body.bounds;
      if (b.max.x >= minX && b.min.x <= maxX && b.max.y >= minY && b.min.y <= maxY) {
        Matter.Sleeping.set(body, false);
      }
    }
  }

  public wakeAll(): void {
    for (const body of this.dynamicBodies) {
      Matter.Sleeping.set(body, false);
    }
  }

  public triggerSqueezeWalls(cutCount: number): void {
    for (const sw of this.squeezeWalls) {
      if (sw.active) continue;
      if (
        (sw.def.trigger === 'after_first_cut' && cutCount >= 1) ||
        (sw.def.trigger === 'after_second_cut' && cutCount >= 2)
      ) {
        sw.active = true;
        this.wakeRegion(
          sw.body.bounds.min.x - 200,
          -5000,
          sw.body.bounds.max.x + 200,
          sw.body.bounds.max.y + 100
        );
      }
    }
  }

  /**
   * Anti-Floating Gravity Guard for Matter.js sleeping bodies:
   * In Matter.js, if a supporting block falls away downward, a sleeping block directly above it
   * receives no collision and can remain frozen mid-air. Every 6 ticks, wake any sleeping body
   * that has no physical support underneath its bottom edge!
   */
  private wakeUnsupportedSleepingBodies(): void {
    const hasSupportUnder = (body: Matter.Body): boolean => {
      const b = body.bounds;
      const footMinX = b.min.x - 4;
      const footMaxX = b.max.x + 4;
      const footTop = b.max.y - 4;
      const footBot = b.max.y + 16;

      const overlapsFoot = (otherBounds: Matter.Bounds) =>
        otherBounds.max.x >= footMinX &&
        otherBounds.min.x <= footMaxX &&
        otherBounds.min.y <= footBot &&
        otherBounds.max.y >= footTop;

      // Static structures (ramps, pedestals, funnels, walls)
      for (const w of this.staticWalls) {
        if (w.def.role === 'hopper_wall') continue; // vertical side walls cannot hold a block from below!
        if (overlapsFoot(w.body.bounds)) return true;
      }
      for (const p of this.pegs) {
        if (overlapsFoot(p.body.bounds)) return true;
      }
      for (const g of this.glassWalls) {
        if (!g.broken && overlapsFoot(g.body.bounds)) return true;
      }
      for (const s of this.steelPlates) {
        if (overlapsFoot(s.body.bounds)) return true;
      }
      for (const ss of this.seesaws) {
        if (overlapsFoot(ss.body.bounds)) return true;
      }
      for (const wm of this.windmills) {
        if (overlapsFoot(wm.body.bounds)) return true;
      }
      for (const gate of this.gates) {
        if (gate.openProgress < 0.95 && overlapsFoot(gate.body.bounds)) return true;
      }
      for (const btn of this.buttons) {
        if (overlapsFoot(btn.body.bounds)) return true;
      }
      // Hanging from an intact rope counts as supported!
      for (const rope of this.ropes) {
        if (!rope.snipped && rope.body.id === body.id) return true;
      }
      // Squeeze walls can pinch a block horizontally only when actively pressurized
      for (const sw of this.squeezeWalls) {
        if (sw.pressurized && overlapsFoot(sw.body.bounds)) return true;
      }
      // Other dynamic bodies below this body
      for (const other of this.dynamicBodies) {
        if (other.id === body.id) continue;
        if (other.bounds.min.y >= b.min.y + 4 && overlapsFoot(other.bounds)) return true;
      }
      return false;
    };

    for (const body of this.dynamicBodies) {
      if (!body.isSleeping) continue;
      if (!hasSupportUnder(body)) {
        Matter.Sleeping.set(body, false);
      }
    }
  }

  /**
   * Fixed-timestep physics step (1/60s).
   * Updates force-limited hydraulic squeeze walls, mechanical gates, pressure buttons,
   * runs Matter.Engine, processes TNT blasts, clamps speeds, and updates visual timers.
   */
  public step(dtSec: number): void {
    this.stepCount++;

    // 0. Guarantee zero mid-air frozen blocks whenever support underneath falls away!
    if (this.stepCount % 6 === 0) {
      this.wakeUnsupportedSleepingBodies();
    }

    // 1. Update force-limited hydraulic squeeze walls (Iron Law 4), mechanical gates, & rotating windmills
    this.updateSqueezeWalls(dtSec);
    this.updateButtonsAndGates(dtSec);
    for (const wm of this.windmills) {
      wm.angle += wm.def.angularSpeed * dtSec;
      Matter.Body.setAngle(wm.body, wm.angle);
      Matter.Body.setAngularVelocity(wm.body, wm.def.angularSpeed * dtSec);
    }

    // 2. Step Matter.js with exact fixed timestep
    Matter.Engine.update(this.engine, FIXED_DT_MS);

    // 2.5 Process any queued TNT impact detonations cleanly outside Matter's collision callback
    if (this.pendingTntIds.size > 0) {
      const ids = [...this.pendingTntIds];
      this.pendingTntIds.clear();
      for (const id of ids) {
        const body = this.dynamicBodies.find((b) => b.id === id);
        if (body) this.detonateTnt(body);
      }
    }

    // 3. Clamp velocities to guarantee zero tunneling / explosion
    for (const body of this.dynamicBodies) {
      if (body.isSleeping) continue;
      const vx = body.velocity.x;
      const vy = body.velocity.y;
      const spd = Math.hypot(vx, vy);
      if (spd > MAX_LINEAR_SPEED) {
        const s = MAX_LINEAR_SPEED / spd;
        Matter.Body.setVelocity(body, { x: vx * s, y: vy * s });
      }
      if (Math.abs(body.angularVelocity) > MAX_ANGULAR_SPEED) {
        Matter.Body.setAngularVelocity(
          body,
          Math.sign(body.angularVelocity) * MAX_ANGULAR_SPEED
        );
      }
    }

    // 4. Update metadata visual timers & peg load indicators
    for (const body of this.dynamicBodies) {
      const meta = this.dynamicMeta.get(body.id);
      if (!meta) continue;
      if (meta.flashTimer > 0) meta.flashTimer = Math.max(0, meta.flashTimer - dtSec);
      if (meta.squashTimer > 0) meta.squashTimer = Math.max(0, meta.squashTimer - dtSec);
      if (meta.wobbleTimer > 0) meta.wobbleTimer = Math.max(0, meta.wobbleTimer - dtSec);
      if (meta.freshCutEdge) {
        meta.freshCutEdge.timer -= dtSec;
        if (meta.freshCutEdge.timer <= 0) {
          meta.freshCutEdge = undefined;
        }
      }
      meta.lateralPressure *= 0.88;
    }

    for (const plate of this.steelPlates) {
      if (plate.sparkFlash > 0) plate.sparkFlash = Math.max(0, plate.sparkFlash - dtSec);
    }

    // Peg load pulse check (lightweight AABB check every 3 ticks)
    if (this.stepCount % 3 === 0 && this.pegs.length > 0) {
      for (const peg of this.pegs) {
        let loaded = false;
        for (const body of this.dynamicBodies) {
          const dx = body.position.x - peg.def.x;
          const dy = peg.def.y - body.position.y;
          if (Math.abs(dx) < 80 && dy > 0 && dy < 75) {
            const b = body.bounds;
            if (b.max.y >= peg.def.y - peg.def.r - 6 && b.min.x <= peg.def.x + peg.def.r + 6 && b.max.x >= peg.def.x - peg.def.r - 6) {
              loaded = true;
              break;
            }
          }
        }
        peg.loadPulse += ((loaded ? 1 : 0) - peg.loadPulse) * 0.2;
      }
    }
  }

  /**
   * Force-limited hydraulic wall advancement (Iron Law 4):
   * - Advances smoothly across open air until making real contact with blocks.
   * - Measures opposing contact pressure across the channel.
   * - Pauses cleanly when pressure >= maxPressure (no hard-spring recoil or clipping).
   * - Smoothly resumes closing once the player cuts the arch and releases pressure.
   */
  private updateSqueezeWalls(dtSec: number): void {
    for (const sw of this.squeezeWalls) {
      sw.arrowPhase = (sw.arrowPhase + dtSec * (sw.pressurized ? 0.5 : 2.2)) % 1;
      if (sw.pressurized) {
        sw.tremorPhase += dtSec * 55;
      } else {
        sw.tremorPhase = 0;
      }

      if (!sw.active) {
        sw.pressure *= 0.85;
        sw.pressurized = false;
        continue;
      }

      const dir = sw.def.side === 'left' ? 1 : -1;
      const distRemaining = (sw.def.targetX - sw.currentX) * dir;
      if (distRemaining <= 0.15) {
        sw.pressurized = false;
        sw.pressure *= 0.85;
        continue;
      }

      // Inspect dynamic bodies in direct contact with this hydraulic wall
      const wallBounds = sw.body.bounds;
      const zoneMinY = wallBounds.min.y + 4;
      const zoneMaxY = wallBounds.max.y - 4;
      const innerFaceX = sw.def.side === 'left' ? wallBounds.max.x : wallBounds.min.x;

      // Determine opposing boundary X (either opposing squeeze wall or static wall)
      let oppositeX = sw.def.side === 'left' ? 400 : 20;
      for (const other of this.squeezeWalls) {
        if (other === sw) continue;
        if (other.def.side !== sw.def.side) {
          oppositeX =
            sw.def.side === 'left' ? other.body.bounds.min.x : other.body.bounds.max.x;
        }
      }
      for (const w of this.staticWalls) {
        if (w.def.role !== 'hopper_wall') continue;
        const wb = w.body.bounds;
        if (wb.max.y < zoneMinY || wb.min.y > zoneMaxY) continue;
        if (sw.def.side === 'left' && wb.min.x > innerFaceX && wb.min.x < oppositeX) {
          oppositeX = wb.min.x;
        } else if (sw.def.side === 'right' && wb.max.x < innerFaceX && wb.max.x > oppositeX) {
          oppositeX = wb.max.x;
        }
      }

      const channelWidth = Math.max(20, Math.abs(oppositeX - innerFaceX));

      // Actual Matter.Query collision check with wall face
      const collisions = Matter.Query.collides(sw.body, this.dynamicBodies);
      const touchingBodies: Matter.Body[] = [];
      let penetrationPressure = 0;
      for (const col of collisions) {
        penetrationPressure += Math.max(0.8, col.depth * 4.5);
        const other = col.bodyA.id === sw.body.id ? col.bodyB : col.bodyA;
        if (!touchingBodies.includes(other)) touchingBodies.push(other);
      }

      // Also include bodies within 2px of inner face for smooth pre-clamping detection
      for (const body of this.dynamicBodies) {
        const b = body.bounds;
        if (b.max.y < zoneMinY || b.min.y > zoneMaxY) continue;
        const distToFace =
          sw.def.side === 'left' ? b.min.x - innerFaceX : innerFaceX - b.max.x;
        if (distToFace <= 2.0 && distToFace >= -18) {
          if (!touchingBodies.includes(body)) touchingBodies.push(body);
        }
      }

      // Only accumulate arch resistance when wall is actually pressing against bodies!
      let totalRowOccupancy = 0;
      let maxBandFill = 0;

      if (touchingBodies.length > 0) {
        const rowBands = 5;
        const bandH = (zoneMaxY - zoneMinY) / rowBands;

        for (let bIdx = 0; bIdx < rowBands; bIdx++) {
          const y0 = zoneMinY + bIdx * bandH;
          const y1 = y0 + bandH;
          let bandHasFaceContact = false;
          let bandWidthSum = 0;
          let bandResistingMass = 0;

          for (const tb of touchingBodies) {
            if (tb.bounds.max.y >= y0 && tb.bounds.min.y <= y1) {
              bandHasFaceContact = true;
              break;
            }
          }
          if (!bandHasFaceContact) continue;

          for (const body of this.dynamicBodies) {
            const b = body.bounds;
            if (b.max.y < y0 || b.min.y > y1) continue;
            const xMin = Math.min(innerFaceX, oppositeX) - 6;
            const xMax = Math.max(innerFaceX, oppositeX) + 6;
            if (b.max.x < xMin || b.min.x > xMax) continue;

            const clippedW = Math.min(b.max.x, xMax) - Math.max(b.min.x, xMin);
            if (clippedW > 0) {
              bandWidthSum += clippedW;
              const movingWithWall = body.velocity.x * dir;
              if (movingWithWall < sw.def.speed * 0.5 && Math.abs(body.velocity.y) < 1.8) {
                bandResistingMass += body.mass;
              }
            }
          }
          const fillRatio = bandWidthSum / channelWidth;
          if (fillRatio > maxBandFill) maxBandFill = fillRatio;
          if (fillRatio >= 0.90 && bandResistingMass > 1.5) {
            totalRowOccupancy += fillRatio * 12 + Math.min(10, bandResistingMass * 0.35);
          }
        }
      }

      const targetPressure = totalRowOccupancy + penetrationPressure;
      sw.pressure += (targetPressure - sw.pressure) * 0.25;

      const limit = sw.def.maxPressure * this.dda.pressureScale;
      sw.pressurized =
        touchingBodies.length > 0 &&
        (sw.pressure >= limit || (maxBandFill >= 0.96 && sw.pressure >= limit * 0.72));

      // Update rendering-only squash & stretch pressure on compressed blocks
      const normP = clamp(sw.pressure / Math.max(1, limit), 0, 1);
      if (normP > 0.12 && touchingBodies.length > 0) {
        for (const body of this.dynamicBodies) {
          const b = body.bounds;
          if (b.max.y >= zoneMinY && b.min.y <= zoneMaxY) {
            const xMin = Math.min(innerFaceX, oppositeX) - 6;
            const xMax = Math.max(innerFaceX, oppositeX) + 6;
            if (b.max.x >= xMin && b.min.x <= xMax) {
              const meta = this.dynamicMeta.get(body.id);
              if (meta) {
                meta.lateralPressure = Math.max(meta.lateralPressure, normP);
              }
            }
          }
        }
      }

      if (!sw.pressurized) {
        const speedFactor = clamp(1 - (sw.pressure / Math.max(1, limit)) * 0.6, 0.22, 1);
        const move = Math.min(distRemaining, sw.def.speed * speedFactor);
        sw.currentX += dir * move;
        Matter.Body.setPosition(sw.body, {
          x: sw.currentX,
          y: sw.body.position.y,
        });
        if (sw.deflectorBody) {
          Matter.Body.setPosition(sw.deflectorBody, {
            x: sw.deflectorBody.position.x + dir * move,
            y: sw.deflectorBody.position.y,
          });
        }

        for (const body of touchingBodies) {
          if (body.isSleeping) Matter.Sleeping.set(body, false);
          const vx = body.velocity.x;
          if (vx * dir < move * 0.85) {
            Matter.Body.setVelocity(body, {
              x: vx + dir * move * 0.45,
              y: body.velocity.y,
            });
          }
        }
      }
    }
  }

  private updateButtonsAndGates(dtSec: number): void {
    // Check pressure button activation
    for (const btn of this.buttons) {
      if (!btn.pressed) {
        const minX = btn.def.x - btn.def.w * 0.5 - 2;
        const maxX = btn.def.x + btn.def.w * 0.5 + 2;
        const topY = btn.def.y - btn.def.h * 0.5 - 6;
        const botY = btn.def.y + btn.def.h * 0.5 + 4;
        for (const body of this.dynamicBodies) {
          const b = body.bounds;
          if (b.max.x >= minX && b.min.x <= maxX && b.max.y >= topY && b.min.y <= botY) {
            btn.pressed = true;
            for (const gateId of btn.def.gateIds) {
              const gate = this.gates.find((g) => g.def.id === gateId);
              if (gate && !gate.opening) {
                gate.opening = true;
                this.wakeRegion(
                  gate.def.x - gate.def.w - 100,
                  -5000,
                  gate.def.x + gate.def.w + 100,
                  gate.def.y + 120
                );
              }
            }
            this.callbacks.onButtonPress?.(btn);
            break;
          }
        }
      }
      if (btn.pressed && btn.pressAnim < 1) {
        btn.pressAnim = Math.min(1, btn.pressAnim + dtSec * 8);
      }
    }

    // Smoothly retract any opening mechanical gates
    for (const gate of this.gates) {
      if (!gate.opening || gate.openProgress >= 1) continue;
      const spd = gate.def.speed ?? 2.4;
      gate.openProgress = Math.min(1, gate.openProgress + spd * dtSec);
      const t = gate.openProgress;
      const nx = gate.def.x + gate.def.openDx * t;
      const ny = gate.def.y + gate.def.openDy * t;
      Matter.Body.setPosition(gate.body, { x: nx, y: ny });
      if (this.stepCount % 4 === 0 || gate.openProgress >= 1) {
        this.wakeRegion(
          gate.def.x - Math.max(80, gate.def.w),
          -5000,
          gate.def.x + Math.max(80, gate.def.w),
          gate.def.y + 100
        );
      }
    }
  }

  /**
   * Returns whether all dynamic bodies have essentially settled (for end-of-cut win/fail check).
   */
  public isSettled(speedThreshold = 0.28): boolean {
    for (const gate of this.gates) {
      if (gate.opening && gate.openProgress < 0.99) {
        return false;
      }
    }
    for (const sw of this.squeezeWalls) {
      if (sw.active && !sw.pressurized) {
        const dir = sw.def.side === 'left' ? 1 : -1;
        if ((sw.def.targetX - sw.currentX) * dir > 1.0) {
          return false;
        }
      }
    }
    for (const body of this.dynamicBodies) {
      if (body.isSleeping) continue;
      const spd = Math.hypot(body.velocity.x, body.velocity.y);
      if (spd > speedThreshold || Math.abs(body.angularVelocity) > 0.04) {
        return false;
      }
    }
    return true;
  }

  public takeSnapshot(cutsRemaining: number, cutsMade: number, clearedArea: number): PhysicsSnapshot {
    return {
      cutsRemaining,
      cutsMade,
      clearedArea,
      glassBrokenIds: this.glassWalls.filter((g) => g.broken).map((g) => g.def.id),
      snippedRopeIds: this.ropes.filter((r) => r.snipped).map((r) => r.def.id),
      pressedButtonIds: this.buttons.filter((b) => b.pressed).map((b) => b.def.id),
      gateStates: this.gates.map((g) => ({
        id: g.def.id,
        opening: g.opening,
        openProgress: g.openProgress,
      })),
      squeezeStates: this.squeezeWalls.map((sw) => ({
        currentX: sw.currentX,
        active: sw.active,
        pressure: sw.pressure,
      })),
      bodies: this.dynamicBodies.map((body) => {
        const meta = this.dynamicMeta.get(body.id)!;
        return {
          position: { x: body.position.x, y: body.position.y },
          angle: body.angle,
          velocity: { x: body.velocity.x, y: body.velocity.y },
          angularVelocity: body.angularVelocity,
          isSleeping: body.isSleeping,
          density: body.density,
          friction: body.friction,
          restitution: body.restitution,
          meta: {
            ...meta,
            colors: [...meta.colors],
            rawLayers: [...meta.rawLayers],
            localVertices: meta.localVertices.map((v) => ({ x: v.x, y: v.y })),
            texOriginOffset: { ...meta.texOriginOffset },
            texExtents: { ...meta.texExtents },
            freshCutEdge: undefined,
            flashTimer: 0,
          },
        };
      }),
    };
  }

  public restoreSnapshot(snapshot: PhysicsSnapshot): void {
    // Remove all current rope constraints
    for (const rope of this.ropes) {
      if (!rope.snipped) {
        Matter.World.remove(this.world, rope.constraint);
      }
    }
    const savedRopeDefs = this.ropes.map((r) => r.def);
    this.ropes = [];
    this.pendingTntIds.clear();

    // Remove all current dynamic bodies
    for (const body of [...this.dynamicBodies]) {
      Matter.World.remove(this.world, body);
    }
    this.dynamicBodies = [];
    this.dynamicMeta.clear();

    // Restore glass walls
    for (const g of this.glassWalls) {
      const shouldBeBroken = snapshot.glassBrokenIds.includes(g.def.id);
      if (g.broken && !shouldBeBroken) {
        g.broken = false;
        Matter.World.add(this.world, g.body);
      } else if (!g.broken && shouldBeBroken) {
        g.broken = true;
        Matter.World.remove(this.world, g.body);
      }
    }

    // Restore buttons & gates
    const pressedSet = new Set(snapshot.pressedButtonIds ?? []);
    for (const btn of this.buttons) {
      btn.pressed = pressedSet.has(btn.def.id);
      btn.pressAnim = btn.pressed ? 1 : 0;
    }
    if (snapshot.gateStates) {
      for (const gs of snapshot.gateStates) {
        const gate = this.gates.find((g) => g.def.id === gs.id);
        if (gate) {
          gate.opening = gs.opening;
          gate.openProgress = gs.openProgress;
          Matter.Body.setPosition(gate.body, {
            x: gate.def.x + gate.def.openDx * gs.openProgress,
            y: gate.def.y + gate.def.openDy * gs.openProgress,
          });
        }
      }
    }

    // Restore squeeze walls
    for (let i = 0; i < this.squeezeWalls.length; i++) {
      const sw = this.squeezeWalls[i];
      const st = snapshot.squeezeStates[i];
      if (st) {
        const deltaX = st.currentX - sw.currentX;
        sw.currentX = st.currentX;
        sw.active = st.active;
        sw.pressure = st.pressure;
        sw.pressurized = false;
        Matter.Body.setPosition(sw.body, { x: sw.currentX, y: sw.body.position.y });
        if (sw.deflectorBody) {
          Matter.Body.setPosition(sw.deflectorBody, {
            x: sw.deflectorBody.position.x + deltaX,
            y: sw.deflectorBody.position.y,
          });
        }
      }
    }

    // Recreate all dynamic bodies
    for (const bSnap of snapshot.bodies) {
      const m = bSnap.meta;
      let body: Matter.Body;
      const opts: Matter.IBodyDefinition = {
        angle: bSnap.angle,
        density: bSnap.density,
        friction: bSnap.friction,
        frictionStatic: Math.min(0.45, bSnap.friction + 0.06),
        frictionAir:
          m.type === 'iron_core' || m.type === 'tnt' || m.type === 'hazard' ? 0.002 : 0.008,
        restitution: bSnap.restitution,
        sleepThreshold: 35,
      };
      if (m.shape === 'circle') {
        body = Matter.Bodies.circle(bSnap.position.x, bSnap.position.y, m.radius, opts, 24);
      } else {
        const verts = m.localVertices.map((v) => ({ x: v.x, y: v.y }));
        body = Matter.Bodies.fromVertices(bSnap.position.x, bSnap.position.y, [verts], opts);
        Matter.Body.setPosition(body, bSnap.position);
        Matter.Body.setAngle(body, bSnap.angle);
      }
      Matter.Body.setVelocity(body, bSnap.velocity);
      Matter.Body.setAngularVelocity(body, bSnap.angularVelocity);
      Matter.Sleeping.set(body, bSnap.isSleeping);

      Matter.World.add(this.world, body);
      this.dynamicBodies.push(body);
      this.dynamicMeta.set(body.id, {
        ...m,
        colors: [...m.colors],
        rawLayers: [...m.rawLayers],
        localVertices: m.localVertices.map((v) => ({ x: v.x, y: v.y })),
        texOriginOffset: { ...m.texOriginOffset },
        texExtents: { ...m.texExtents },
      });
    }

    // Re-attach intact ropes
    const snippedSet = new Set(snapshot.snippedRopeIds ?? []);
    for (const rDef of savedRopeDefs) {
      const r = this.addRope(rDef);
      if (r && snippedSet.has(rDef.id)) {
        r.snipped = true;
        Matter.World.remove(this.world, r.constraint);
      }
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
