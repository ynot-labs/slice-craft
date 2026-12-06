import {
  COLORS,
  SHREDDER_TOP_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type KnifeSkin,
} from '../theme';
import type { PhysicsWorld } from '../core/PhysicsWorld';
import type { HopperTracker } from '../gameplay/HopperTracker';
import type { ShredderSystem } from '../gameplay/ShredderSystem';
import type { ParticleSystem } from './ParticleSystem';
import type {
  FruitKind,
  LevelConfig,
  SlashEffect,
  SliceBodyMeta,
  TutorialGuideDef,
  Vec2,
} from '../types';
import {
  extendLineToViewport,
  localToWorld,
  raycastSteelPlates,
  segmentPolygonHitPoint,
  sliceConvexPolygon,
} from '../core/PolygonSlicer';

export interface RenderState {
  world: PhysicsWorld;
  level: LevelConfig;
  shredder: ShredderSystem;
  hopper: HopperTracker;
  particles: ParticleSystem;
  dragStart: Vec2 | null;
  dragEnd: Vec2 | null;
  laserArmed: boolean;
  slashEffects: SlashEffect[];
  activeSkin: KnifeSkin;
  blowerTimer: number;
  shakeOffset: Vec2;
  timeSec: number;
  debugMode: boolean;
  showTutorialGuide: boolean;
  tutorialGuide?: TutorialGuideDef;
  tutorialLang: 'en' | 'zh';
}

/**
 * Scheme 4: Voodoo Minimal High-Contrast 60fps 2-Pass Flat Shadow Renderer.
 * Zero external PNG assets — 100% crisp procedural Canvas 2D vector geometry.
 */
export class Renderer {
  private ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    ctx.save();

    // Clear with warm anti-glare off-white (#F7F6F2)
    ctx.fillStyle = COLORS.bgMain;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Apply micro screen shake
    ctx.translate(state.shakeOffset.x, state.shakeOffset.y);

    // 1. Background central hopper channel (#EAE9E4) funneling into shredder
    this.drawBackgroundChannel(ctx, state);

    // 1b. Persistent background wall juice splat decals (designated juicyRelease levels only!)
    state.particles.renderWallSplats(ctx);

    // 2. Blower wind streaks if active
    if (state.blowerTimer > 0) {
      this.drawBlowerWind(ctx, state.blowerTimer, state.timeSec);
    }

    // 3. PASS 1: Unified 45° Flat Shadows (+10px, +10px, rgba(30,36,48,0.08))
    this.drawFlatShadowPass(ctx, state);

    // 4. PASS 2: Static walls, glass walls, buttons/gates, ropes, seesaws, windmills, dynamic blocks, pegs, squeeze walls, steel plates
    this.drawStaticWalls(ctx, state.world);
    this.drawButtonsAndGates(ctx, state.world, state.timeSec);
    this.drawGlassWalls(ctx, state.world);
    this.drawRopes(ctx, state.world, state.timeSec);
    this.drawSeesaws(ctx, state.world);
    this.drawWindmills(ctx, state.world);
    this.drawDynamicBlocks(ctx, state.world, state.timeSec);
    this.drawPegs(ctx, state.world);
    this.drawSqueezeWalls(ctx, state.world);
    this.drawSteelPlates(ctx, state.world);

    // 5. Bottom shredder machine (strictly in bottom 18% zone)
    this.drawShredder(ctx, state.shredder);

    // 6. Top edge peeking blocks & ▼ N hopper overflow pill
    this.drawHopperIndicator(ctx, state.hopper);

    // 7. Interactive tutorial slash guide (Lv.1 / onboarding / DDA pity)
    if (state.showTutorialGuide && state.tutorialGuide && !state.dragStart) {
      this.drawTutorialGuide(ctx, state.tutorialGuide, state.timeSec, state.tutorialLang);
    }

    // 8. Laser armed neon frame + aiming beam + styled slash arcs
    if (state.laserArmed) {
      this.drawLaserArmedFrame(ctx, state.timeSec);
    }
    if (state.dragStart && state.dragEnd) {
      this.drawAimBeam(ctx, state);
    }
    this.drawSlashEffects(ctx, state.slashEffects, state.timeSec);

    // 9. Geometric confetti, shards, sparks & aggregated floating text
    state.particles.render(ctx);

    // 10. Optional Physics Debug Overlay
    if (state.debugMode) {
      this.drawDebugOverlay(ctx, state.world);
    }

    ctx.restore();
  }

  private drawBackgroundChannel(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const chLeft = 96;
    const chRight = WORLD_WIDTH - 96;
    const funnelTop = 485;
    const shredLeft = 135;
    const shredRight = WORLD_WIDTH - 135;

    ctx.fillStyle = COLORS.hopperChannel;
    ctx.beginPath();
    ctx.moveTo(chLeft, 0);
    ctx.lineTo(chRight, 0);
    ctx.lineTo(chRight, funnelTop);
    ctx.lineTo(shredRight, SHREDDER_TOP_Y);
    ctx.lineTo(shredRight, WORLD_HEIGHT);
    ctx.lineTo(shredLeft, WORLD_HEIGHT);
    ctx.lineTo(shredLeft, SHREDDER_TOP_Y);
    ctx.lineTo(chLeft, funnelTop);
    ctx.closePath();
    ctx.fill();

    // Subtle vertical guide tracks for spatial depth
    ctx.strokeStyle = 'rgba(30, 36, 48, 0.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chLeft, 0);
    ctx.lineTo(chLeft, funnelTop);
    ctx.moveTo(chRight, 0);
    ctx.lineTo(chRight, funnelTop);
    ctx.stroke();
  }

  /**
   * Pass 1: Unified zero-blur 45° flat shadow for all blocks & key mechanisms
   */
  private drawFlatShadowPass(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { world } = state;
    ctx.save();
    ctx.translate(COLORS.shadowOffsetX, COLORS.shadowOffsetY);
    ctx.fillStyle = COLORS.flatShadow;

    // Static walls shadows (skip tall offscreen hopper walls to keep sides clean)
    for (const w of world.staticWalls) {
      if (w.def.role === 'hopper_wall') continue;
      ctx.save();
      ctx.translate(w.body.position.x, w.body.position.y);
      ctx.rotate(w.body.angle);
      const r = Math.min(w.def.w * 0.5, w.def.h * 0.5, 8);
      this.roundRect(ctx, -w.def.w * 0.5, -w.def.h * 0.5, w.def.w, w.def.h, r);
      ctx.fill();
      ctx.restore();
    }

    // Dynamic target blocks shadows
    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      if (body.bounds.max.y < -15) continue; // cull off-screen hopper blocks

      if (meta.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(body.position.x, body.position.y, meta.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (meta.sliceGeneration === 0 && meta.localVertices.length >= 11) {
        ctx.save();
        ctx.translate(body.position.x, body.position.y);
        ctx.rotate(body.angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, meta.texExtents.x, meta.texExtents.y, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (meta.sliceGeneration === 0) {
        this.traceRoundedPolygon(ctx, body.vertices, 9);
        ctx.fill();
      } else {
        this.traceBodyVertices(ctx, body.vertices);
        ctx.fill();
      }
    }

    // Steel plates & squeeze walls shadows
    for (const plate of world.steelPlates) {
      ctx.save();
      ctx.translate(plate.body.position.x, plate.body.position.y);
      ctx.rotate(plate.body.angle);
      this.roundRect(ctx, -plate.def.w * 0.5, -plate.def.h * 0.5, plate.def.w, plate.def.h, Math.min(7, plate.def.h * 0.5));
      ctx.fill();
      ctx.restore();
    }
    for (const sw of world.squeezeWalls) {
      ctx.save();
      ctx.translate(sw.body.position.x, sw.body.position.y);
      ctx.rotate(sw.body.angle);
      this.roundRect(ctx, -sw.def.w * 0.5, -sw.def.h * 0.5, sw.def.w, sw.def.h, 8);
      ctx.fill();
      ctx.restore();
    }

    // Shredder housing shadow
    this.roundRect(ctx, 104, SHREDDER_TOP_Y + 4, WORLD_WIDTH - 208, 52, 10);
    ctx.fill();

    ctx.restore();
  }

  private drawStaticWalls(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const w of world.staticWalls) {
      ctx.save();
      ctx.translate(w.body.position.x, w.body.position.y);
      ctx.rotate(w.body.angle);

      const hw = w.def.w * 0.5;
      const hh = w.def.h * 0.5;

      if (w.def.role === 'hopper_wall') {
        ctx.fillStyle = '#D8D6CE';
        this.roundRect(ctx, -hw, -hh, w.def.w, w.def.h, Math.min(6, hw));
        ctx.fill();
        // Inner crisp trim clipped cleanly inside rounded wall
        ctx.save();
        this.roundRect(ctx, -hw, -hh, w.def.w, w.def.h, Math.min(6, hw));
        ctx.clip();
        ctx.fillStyle = '#B7B5AC';
        const innerX = w.def.x < WORLD_WIDTH * 0.5 ? hw - 3 : -hw;
        ctx.fillRect(innerX, -hh, 3, w.def.h);
        ctx.restore();
      } else if (w.def.role === 'bumper') {
        // Elastic Bounce Pad — pill-rounded electric cyan spring pad
        const capR = Math.min(hw, hh);
        ctx.fillStyle = COLORS.steelBody;
        this.roundRect(ctx, -hw, -hh, w.def.w, w.def.h, capR);
        ctx.fill();
        ctx.fillStyle = COLORS.cyan;
        this.roundRect(ctx, -hw + 2, -hh, Math.max(4, w.def.w - 4), Math.max(6, w.def.h * 0.5), Math.min(capR, 6));
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        this.roundRect(ctx, -hw + 8, -hh + 2, Math.max(0, w.def.w - 16), 2.2, 1.1);
        ctx.fill();
      } else if (w.def.role === 'striker') {
        // Dedicated TNT Detonator Anvil — crimson-orange pill pad with crisp yellow spark cap
        const capR = Math.min(hw, hh);
        ctx.fillStyle = '#1E293B';
        this.roundRect(ctx, -hw, -hh, w.def.w, w.def.h, capR);
        ctx.fill();
        ctx.fillStyle = '#FF2E4C';
        this.roundRect(ctx, -hw + 2, -hh + 1, Math.max(6, w.def.w - 4), Math.max(6, w.def.h * 0.52), Math.min(capR, 5));
        ctx.fill();
        ctx.fillStyle = '#FFE047';
        this.roundRect(ctx, -Math.min(10, hw * 0.45), -hh + 2.5, Math.min(20, w.def.w * 0.45), 3, 1.5);
        ctx.fill();
      } else {
        // Pedestal, Ramp, Funnel — bold Voodoo pill-rounded dark slate #323A46
        const capR = Math.min(hw, hh);
        ctx.fillStyle = COLORS.steelBody;
        this.roundRect(ctx, -hw, -hh, w.def.w, w.def.h, capR);
        ctx.fill();

        // Top subtle rounded highlight lip for crisp readability
        if (w.def.w > 18) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          this.roundRect(ctx, -hw + 5, -hh + 1.8, Math.max(0, w.def.w - 10), 2.4, 1.2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawGlassWalls(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const g of world.glassWalls) {
      if (g.broken) continue;
      ctx.save();
      ctx.translate(g.body.position.x, g.body.position.y);
      ctx.rotate(g.body.angle);

      const hw = g.def.w * 0.5;
      const hh = g.def.h * 0.5;
      const gr = Math.min(7, hw, hh);

      // Frosted translucent ice-blue fill (#8EE3FF @ 55%) with smooth rounded corners
      ctx.fillStyle = COLORS.glassFill;
      this.roundRect(ctx, -hw, -hh, g.def.w, g.def.h, gr);
      ctx.fill();

      // Clip inside rounded glass for 2 crisp 45° diagonal white shine stripes
      ctx.save();
      this.roundRect(ctx, -hw, -hh, g.def.w, g.def.h, gr);
      ctx.clip();

      ctx.strokeStyle = COLORS.glassShine;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-hw - 16, -hh * 0.35);
      ctx.lineTo(hw + 16, -hh * 0.35 - 28);
      ctx.moveTo(-hw - 16, hh * 0.25);
      ctx.lineTo(hw + 16, hh * 0.25 - 28);
      ctx.stroke();

      // Corner hairline cracks indicating fragility
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw, -hh + 14);
      ctx.lineTo(-hw + 6, -hh + 22);
      ctx.lineTo(-hw + 3, -hh + 30);
      ctx.moveTo(hw, hh - 16);
      ctx.lineTo(hw - 7, hh - 24);
      ctx.lineTo(hw - 4, hh - 33);
      ctx.stroke();
      ctx.restore();

      // Clean rounded icy border
      ctx.strokeStyle = COLORS.glassStroke;
      ctx.lineWidth = 2;
      this.roundRect(ctx, -hw, -hh, g.def.w, g.def.h, gr);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSeesaws(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const ss of world.seesaws) {
      ctx.save();
      ctx.translate(ss.body.position.x, ss.body.position.y);
      ctx.rotate(ss.body.angle);
      const hw = ss.def.w * 0.5;
      const hh = ss.def.h * 0.5;

      ctx.fillStyle = COLORS.steelBody;
      this.roundRect(ctx, -hw, -hh, ss.def.w, ss.def.h, 5);
      ctx.fill();

      // Center rivet hub (non-target mechanism only — complies with Iron Law 1!)
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(7, hh + 2), 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegOuter;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, hh - 1), 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegMid;
      ctx.fill();
      ctx.restore();
    }
  }

  private drawWindmills(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const wm of world.windmills) {
      ctx.save();
      ctx.translate(wm.body.position.x, wm.body.position.y);
      ctx.rotate(wm.body.angle);
      const hw = wm.def.bladeLength * 0.5;
      const hh = wm.def.bladeWidth * 0.5;

      // Rotating steel baffle blade (non-target mechanism only — complies with Iron Law 1!)
      ctx.fillStyle = COLORS.steelBody;
      this.roundRect(ctx, -hw, -hh, wm.def.bladeLength, wm.def.bladeWidth, 5);
      ctx.fill();

      // High-contrast orange tips so players read rotation rhythm in 0.2s
      ctx.fillStyle = COLORS.orange;
      this.roundRect(ctx, -hw + 2, -hh + 2, 12, Math.max(4, wm.def.bladeWidth - 4), 3);
      ctx.fill();
      this.roundRect(ctx, hw - 14, -hh + 2, 12, Math.max(4, wm.def.bladeWidth - 4), 3);
      ctx.fill();

      // Central 3-ring pivot hub
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, hh + 3), 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegOuter;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(5, hh), 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegMid;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2, -2, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDynamicBlocks(
    ctx: CanvasRenderingContext2D,
    world: PhysicsWorld,
    timeSec: number
  ): void {
    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      if (body.bounds.max.y < -12) continue; // off-screen hopper blocks rendered via peeking UI

      ctx.save();
      // Subtle 0.85px nervous tremor when player's aim line crosses this sliceable fruit/block
      const aimShakeX = meta.isAimed ? Math.sin(timeSec * 56 + meta.faceSeed) * 0.85 : 0;
      const aimShakeY = meta.isAimed ? Math.cos(timeSec * 48 + meta.faceSeed) * 0.65 : 0;
      ctx.translate(body.position.x + aimShakeX, body.position.y + aimShakeY);

      // Deflection damped micro-wobble for hard_shell
      let wobbleAngle = 0;
      if (meta.wobbleTimer > 0) {
        wobbleAngle = Math.sin(meta.wobbleTimer * 90) * 0.08 * (meta.wobbleTimer / 0.1);
      }

      // Rendering-only Zero-Clipping Squash & Stretch (never mutates collision geometry!)
      const p = meta.lateralPressure;
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      if (meta.squashTimer > 0) {
        // Brief elastic squash-pop on newly sliced pieces (0.16s recoil snap)
        const sq = Math.sin((meta.squashTimer / 0.16) * Math.PI);
        ctx.scale(1 + sq * 0.09, 1 - sq * 0.08);
      } else if (p > 0.04) {
        const sx = 1 - p * 0.06; // 0.94..1.0
        const sy = 1 + p * 0.06; // 1.0..1.06
        ctx.scale(sx, sy);
      } else if (speed > 7.5 && meta.shape !== 'circle') {
        // Brief velocity stretch up to 1.14x as sliced chunks shoot toward shredder
        const velAngle = Math.atan2(body.velocity.y, body.velocity.x);
        const stretch = 1 + Math.min(0.14, (speed - 7.5) * 0.012);
        ctx.rotate(velAngle);
        ctx.scale(stretch, 1 / Math.sqrt(stretch));
        ctx.rotate(-velAngle);
      }

      ctx.rotate(body.angle + wobbleAngle);

      if (meta.shape === 'circle' && meta.type === 'iron_core') {
        this.drawIronBall(ctx, meta);
      } else if (meta.type === 'hazard') {
        this.drawHazardOrb(ctx, meta, timeSec);
      } else if (meta.type === 'tnt') {
        this.drawTntBarrel(ctx, meta, timeSec);
      } else {
        this.drawPolygonBlock(ctx, meta, timeSec, speed);
      }

      ctx.restore();

      // Draw upright bobbing golden crown & radiant halo over the VIP Golden Star Core!
      if (meta.isGoldenCore) {
        this.drawGoldenCoreCrown(ctx, body.position, meta, timeSec);
      }
    }
  }

  private drawRopes(ctx: CanvasRenderingContext2D, world: PhysicsWorld, timeSec: number): void {
    if (world.ropes.length === 0) return;
    ctx.save();
    for (const rope of world.ropes) {
      // Always draw ceiling/wall anchor ring bolt so player sees where rope was attached
      const ax = rope.def.anchorX;
      const ay = rope.def.anchorY;
      if (!rope.snipped) {
        const { a, b } = world.getRopeEndpoints(rope);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));

        // Dark outline for crisp contrast on warm off-white canvas
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#6B421E';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Warm braided hemp rope core
        ctx.strokeStyle = '#F2C572';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Braided twist ticks along the rope
        ctx.strokeStyle = '#B87333';
        ctx.lineWidth = 1.6;
        const nx = -dy / dist;
        const ny = dx / dist;
        const steps = Math.max(3, Math.floor(dist / 12));
        ctx.beginPath();
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const px = a.x + dx * t;
          const py = a.y + dy * t;
          ctx.moveTo(px - nx * 2.4 - (dx / dist) * 2.2, py - ny * 2.4 - (dy / dist) * 2.2);
          ctx.lineTo(px + nx * 2.4 + (dx / dist) * 2.2, py + ny * 2.4 + (dy / dist) * 2.2);
        }
        ctx.stroke();

        // Subtle pulsing scissor-cut highlight dot at rope midpoint
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * 5.2);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        ctx.beginPath();
        ctx.arc(mx, my, 4.2 + pulse * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.45 + pulse * 0.35})`;
        ctx.fill();

        // Knot at attachment point
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#D99B4E';
        ctx.fill();
        ctx.strokeStyle = '#6B421E';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Metallic anchor mount bolt
      ctx.beginPath();
      ctx.arc(ax, ay, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ax, ay, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#CBD5E1';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawButtonsAndGates(
    ctx: CanvasRenderingContext2D,
    world: PhysicsWorld,
    timeSec: number
  ): void {
    if (world.buttons.length === 0 && world.gates.length === 0) return;
    ctx.save();

    // 1. Dashed circuit wires connecting each button to its linked gate(s)
    for (const btn of world.buttons) {
      const wireColor = btn.pressed ? '#00C853' : '#FF2E54';
      ctx.strokeStyle = wireColor;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -timeSec * (btn.pressed ? 42 : 16);
      for (const gateId of btn.def.gateIds) {
        const gate = world.gates.find((g) => g.def.id === gateId);
        if (!gate) continue;
        ctx.beginPath();
        ctx.moveTo(btn.def.x, btn.def.y + 4);
        ctx.lineTo(btn.def.x, Math.max(btn.def.y + 28, gate.def.y + 24));
        ctx.lineTo(gate.def.x, Math.max(btn.def.y + 28, gate.def.y + 24));
        ctx.lineTo(gate.def.x, gate.def.y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // 2. Sliding mechanical gates
    for (const gate of world.gates) {
      ctx.save();
      ctx.translate(gate.body.position.x, gate.body.position.y);
      ctx.rotate(gate.body.angle);
      const hw = gate.def.w * 0.5;
      const hh = gate.def.h * 0.5;
      const accent = gate.opening ? '#00E676' : (gate.def.color ?? '#FF2E54');

      // Dark armor chassis
      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, -hw, -hh, gate.def.w, gate.def.h, 5);
      ctx.fill();

      // Glowing status stripe along center
      ctx.fillStyle = accent;
      this.roundRect(ctx, -hw + 4, -hh + 3.5, Math.max(6, gate.def.w - 8), Math.max(4, gate.def.h - 7), 3);
      ctx.fill();

      // Crisp white lock/unlock indicator chevron in middle
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(4.2, hh * 0.6), 0, Math.PI * 2);
      ctx.fill();

      // Pure white outer border for Scheme 4 pop
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      this.roundRect(ctx, -hw, -hh, gate.def.w, gate.def.h, 5);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Floor pressure buttons
    for (const btn of world.buttons) {
      const x = btn.def.x;
      const y = btn.def.y;
      const hw = btn.def.w * 0.5;
      const capLift = (1 - btn.pressAnim) * 7;
      const capColor = btn.pressed ? '#00E676' : (btn.def.color ?? '#FF2E54');

      // Glowing dome cap
      ctx.fillStyle = capColor;
      this.roundRect(ctx, x - hw + 4, y - 5 - capLift, btn.def.w - 8, 10 + capLift, 5);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Metallic heavy base plate
      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, x - hw - 2, y + 1, btn.def.w + 4, 10, 4);
      ctx.fill();

      // Pulsing down-arrow cue above unpressed button
      if (!btn.pressed) {
        const bob = Math.sin(timeSec * 6) * 3;
        ctx.fillStyle = '#FF2E54';
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 22 + bob);
        ctx.lineTo(x + 6, y - 22 + bob);
        ctx.lineTo(x, y - 14 + bob);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawHazardOrb(ctx: CanvasRenderingContext2D, meta: SliceBodyMeta, timeSec: number): void {
    const r = meta.radius > 0 ? meta.radius : Math.min(meta.texExtents.x, meta.texExtents.y);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 7.0);

    // Subtle pulsing crimson danger halo
    ctx.beginPath();
    ctx.arc(0, 0, r + 5.5 + pulse * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 30, 76, ${0.34 + pulse * 0.28})`;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 8 smooth rounded sea-mine knobs (clean rounded Voodoo silhouette, zero jagged spikes!)
    const knobs = 8;
    for (let i = 0; i < knobs; i++) {
      const ang = (Math.PI * 2 * i) / knobs;
      const kx = Math.cos(ang) * (r + 1.5);
      const ky = Math.sin(ang) * (r + 1.5);
      ctx.beginPath();
      ctx.arc(kx, ky, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FF2E54';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(kx, ky, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#2B1638';
      ctx.fill();
    }

    // Crisp white outer rim + deep obsidian bomb core
    ctx.beginPath();
    ctx.arc(0, 0, r + 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF2E54';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1E1128';
    ctx.fill();

    // Subtle top-left gloss dot
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.2, r * 0.11, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();

    // Clean bold glowing danger X icon in center (crystal-clear, zero visual clutter!)
    const xSize = r * 0.38;
    ctx.strokeStyle = '#FF385C';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-xSize, -xSize);
    ctx.lineTo(xSize, xSize);
    ctx.moveTo(xSize, -xSize);
    ctx.lineTo(-xSize, xSize);
    ctx.stroke();

    ctx.strokeStyle = '#FFE047';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-xSize * 0.85, -xSize * 0.85);
    ctx.lineTo(xSize * 0.85, xSize * 0.85);
    ctx.moveTo(xSize * 0.85, -xSize * 0.85);
    ctx.lineTo(-xSize * 0.85, xSize * 0.85);
    ctx.stroke();
  }

  private drawTntBarrel(ctx: CanvasRenderingContext2D, meta: SliceBodyMeta, timeSec: number): void {
    const r = meta.radius > 0 ? meta.radius : Math.min(meta.texExtents.x, meta.texExtents.y);
    const blastR = meta.blastRadius ?? 90;

    // Faint pulsing dashed honest blast-range preview ring so players read exact blast reach
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, blastR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 35, 60, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -timeSec * 14;
    ctx.stroke();
    ctx.restore();

    // Pure white crisp outer rim
    ctx.beginPath();
    ctx.arc(0, 0, r + 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Vivid crimson explosive sphere
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#EF233C';
    ctx.fill();

    // White horizontal TNT label band
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#FFF7ED';
    ctx.fillRect(-r, -r * 0.36, r * 2, r * 0.72);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-r, -r * 0.42, r * 2, 2.5);
    ctx.fillRect(-r, r * 0.36, r * 2, 2.5);
    ctx.restore();

    // Bold TNT text
    ctx.fillStyle = '#D90429';
    ctx.font = `900 ${Math.max(10, Math.round(r * 0.62))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);

    // Sparkling yellow fuse tip at top
    const spark = 0.6 + 0.4 * Math.sin(timeSec * 22);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r + 1);
    ctx.lineTo(4, -r - 7);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(5, -r - 8, 3.5 + spark * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = spark > 0.78 ? '#FFFFFF' : '#FFE047';
    ctx.fill();
  }

  private drawGoldenCoreCrown(
    ctx: CanvasRenderingContext2D,
    pos: Vec2,
    meta: SliceBodyMeta,
    timeSec: number
  ): void {
    const r = Math.max(meta.texExtents.x, meta.texExtents.y, meta.radius);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
    const bob = Math.sin(timeSec * 4.5) * 3;

    ctx.save();
    // Pulsing golden VIP ring
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 5 + pulse * 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 208, 0, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Bobbing cartoon gold crown right above the fruit
    const cx = pos.x;
    const cy = pos.y - r - 11 + bob;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 7);
    ctx.lineTo(cx - 14, cy - 5);
    ctx.lineTo(cx - 5, cy + 1);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx + 5, cy + 1);
    ctx.lineTo(cx + 14, cy - 5);
    ctx.lineTo(cx + 12, cy + 7);
    ctx.closePath();
    ctx.fillStyle = '#FFD000';
    ctx.fill();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ruby center jewel
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF1E8E';
    ctx.fill();
    ctx.restore();
  }

  private drawIronBall(ctx: CanvasRenderingContext2D, meta: SliceBodyMeta): void {
    const r = meta.radius;
    // Pure white outer stroke prevents blending into dark ramps (Scheme 4 spec)
    ctx.beginPath();
    ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ironStroke;
    ctx.fill();

    // Heavy iron sphere body (#2B313C)
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ironFill;
    ctx.fill();

    // Subtle lower metallic rim shading
    ctx.beginPath();
    ctx.arc(2, 2, r * 0.82, 0.3, Math.PI * 0.95);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Top-left double specular dots (exact match to visual_ref_1.png)
    ctx.fillStyle = COLORS.ironHighlight;
    ctx.beginPath();
    ctx.ellipse(-r * 0.36, -r * 0.36, r * 0.24, r * 0.14, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.14, -r * 0.58, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPolygonBlock(
    ctx: CanvasRenderingContext2D,
    meta: SliceBodyMeta,
    timeSec: number,
    speed: number
  ): void {
    const verts = meta.localVertices;
    if (verts.length < 3) return;

    const isIntact = meta.sliceGeneration === 0;
    const isRoundShape = isIntact && verts.length >= 11;

    // Intact round fruits trace a 100% smooth ellipse; ALL intact polygons (including hard_shell & frozen_shell!)
    // trace generous rounded corners so zero sharp/jagged angles clutter the scene!
    if (isRoundShape) {
      ctx.beginPath();
      ctx.ellipse(0, 0, meta.texExtents.x, meta.texExtents.y, 0, 0, Math.PI * 2);
    } else if (isIntact) {
      this.traceRoundedPolygon(ctx, verts, meta.type === 'hard_shell' ? 8.5 : 10);
    } else {
      this.traceRoundedPolygon(ctx, verts, 2.2);
    }

    if (meta.flashTimer > 0) {
      // 30ms pure white hit-flash on slice!
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    } else if (meta.type === 'hard_shell') {
      // Unsliceable hard shell: clean rounded stone brick + diagonal hatch
      ctx.fillStyle = COLORS.hardShellFill;
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = COLORS.hardShellHatch;
      ctx.lineWidth = 4;
      for (let d = -160; d <= 160; d += 14) {
        ctx.beginPath();
        ctx.moveTo(d, -120);
        ctx.lineTo(d + 120, 120);
        ctx.stroke();
      }
      ctx.restore();

      if (isIntact) this.traceRoundedPolygon(ctx, verts, 8.5);
      else this.traceLocalVertices(ctx, verts);
      ctx.strokeStyle = COLORS.hardShellFrame;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (meta.type === 'frozen_shell') {
      // 2-hit ice crust block (softly rounded ice cube corners!)
      ctx.fillStyle = COLORS.frozenOuter;
      ctx.fill();
      ctx.save();
      ctx.scale(0.74, 0.74);
      if (isIntact) this.traceRoundedPolygon(ctx, verts, 8);
      else this.traceLocalVertices(ctx, verts);
      ctx.fillStyle = COLORS.frozenInner;
      ctx.fill();
      ctx.restore();

      if (meta.cracks > 0) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-14, -10);
        ctx.lineTo(2, 0);
        ctx.lineTo(15, -8);
        ctx.moveTo(2, 0);
        ctx.lineTo(-6, 14);
        ctx.stroke();
      }
    } else if (meta.fruitKind) {
      this.drawFruitPolygonFill(ctx, meta, isIntact, isRoundShape, timeSec, speed);
    } else {
      // Pure solid Voodoo Scheme 4 color — NO outer stroke so sliced clusters stay razor clean!
      ctx.fillStyle = meta.colors[0];
      ctx.fill();

      // Multi-layer / sandwiched block: concentric 0.6x high-contrast bright inner core
      if (meta.type === 'multi_layer' && meta.colors[1]) {
        ctx.save();
        ctx.scale(0.62, 0.56);
        if (isIntact) this.traceRoundedPolygon(ctx, verts, 7);
        else this.traceLocalVertices(ctx, verts);
        ctx.fillStyle = meta.colors[1];
        ctx.fill();
        ctx.restore();
      } else if (meta.type === 'jelly') {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(-120, -120, 240, 125);
        ctx.restore();
      }
    }

    // Fresh cut edge: juicy inner-flesh cross-section glint + crisp white sheen (fading over 0.32s)
    if (meta.freshCutEdge && meta.freshCutEdge.timer > 0) {
      const alpha = Math.min(1, meta.freshCutEdge.timer / 0.28);
      const fleshCol = meta.fruitKind
        ? getFruitJuiceColor(meta.fruitKind, meta.colors[0])
        : meta.colors[1] || meta.colors[0];
      ctx.save();
      ctx.lineCap = 'round';
      if (meta.fruitKind) {
        ctx.globalAlpha = alpha * 0.88;
        ctx.strokeStyle = fleshCol;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(meta.freshCutEdge.a.x, meta.freshCutEdge.a.y);
        ctx.lineTo(meta.freshCutEdge.b.x, meta.freshCutEdge.b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = meta.fruitKind ? 2.6 : 3.5;
      ctx.beginPath();
      ctx.moveTo(meta.freshCutEdge.a.x, meta.freshCutEdge.a.y);
      ctx.lineTo(meta.freshCutEdge.b.x, meta.freshCutEdge.b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * UV-Anchored Reality-Consistent Fruit, Dessert & Meme-Jelly Renderer:
   * - Sliced pieces clip to their exact cut polygon and render the ORIGINAL full-size fruit/cake
   *   anchored at (texOriginOffset, texAngleOffset, texExtents), so 1 big watermelon splits into
   *   2 real half-watermelons with exposed crimson flesh along the cut — NEVER 2 mini watermelons!
   * - Only circular fruits draw rinds/segments; non-round shapes render as glossy rounded squishies,
   *   jellies, or layered patisserie cakes.
   */
  private drawFruitPolygonFill(
    ctx: CanvasRenderingContext2D,
    meta: SliceBodyMeta,
    isIntact: boolean,
    isRoundShape: boolean,
    timeSec: number,
    speed: number
  ): void {
    const kind = meta.fruitKind!;
    // ALWAYS use the ORIGINAL un-sliced half-extents so sliced pieces never shrink/re-wrap rind!
    const rx = Math.max(8, meta.texExtents.x);
    const ry = Math.max(8, meta.texExtents.y);
    const rad = Math.min(rx, ry);

    // Intact round fruits don't need clip() (huge 60fps win!); sliced pieces, cakes & non-round shapes clip cleanly
    const needsClip = !isIntact || !isRoundShape || kind === 'cake';

    ctx.save();
    if (needsClip) {
      ctx.clip();
    }

    // Anchor texture coordinate frame to ORIGINAL intact parent center & angle!
    if (!isIntact) {
      ctx.translate(meta.texOriginOffset.x, meta.texOriginOffset.y);
      ctx.rotate(meta.texAngleOffset);
    }

    if (kind === 'watermelon') {
      // Pure circular watermelon cross-section (green rind -> white pith -> crimson flesh + seeds)
      ctx.fillStyle = '#1FA84F';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8FBD8';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.87, ry * 0.87, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF385C';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.77, ry * 0.77, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E2430';
      const seedR = rad * 0.46;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(a) * seedR,
          Math.sin(a) * seedR,
          Math.max(1.8, rad * 0.08),
          Math.max(2.8, rad * 0.13),
          a + Math.PI / 2,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else if (kind === 'orange' || kind === 'lemon') {
      const peel = kind === 'orange' ? '#FF6B1A' : '#F2BE00';
      const pith = kind === 'orange' ? '#FFF1CF' : '#FFFBE0';
      const flesh = kind === 'orange' ? '#FFA11C' : '#FFE84D';
      ctx.fillStyle = peel;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pith;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.87, ry * 0.87, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pith;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * rx * 0.8, Math.sin(a) * ry * 0.8);
      }
      ctx.stroke();
      ctx.fillStyle = pith;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2.5, rad * 0.14), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'kiwi') {
      ctx.fillStyle = '#9C6B30';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8CE619';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8FAB9';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.34, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E2430';
      const sr = rad * 0.54;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * sr, Math.sin(a) * sr, 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'dragonfruit') {
      ctx.fillStyle = '#FF1E8E';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF9FC';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E2430';
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39996;
        const rr = rad * (0.2 + (i / 8) * 0.45);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'cake') {
      // Crisp layered mille-crepe / patisserie dessert slab (continuous aligned layers when sliced!)
      ctx.fillStyle = meta.colors[0] || COLORS.orange;
      ctx.fillRect(-rx - 3, -ry - 3, (rx + 3) * 2, (ry + 3) * 2);
      const bandH = Math.max(5.5, ry * 0.46);
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(-rx - 3, -bandH * 0.5, (rx + 3) * 2, bandH);
      const topH = Math.max(6, ry * 0.44);
      ctx.fillStyle = meta.colors[1] || '#FF4D8D';
      ctx.fillRect(-rx - 3, -ry - 2, (rx + 3) * 2, topH);
      // Glossy top icing sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(-rx + 10, -ry + 3, Math.max(16, rx * 0.72), 3);
    } else {
      // 'squishy' (kawaii meme-face gummy), 'jelly', or 'berry':
      // Candy-glossy translucent gummy with inner bounce rim + specular pill highlight!
      ctx.fillStyle = meta.colors[0];
      if (needsClip) {
        ctx.fillRect(-rx - 3, -ry - 3, (rx + 3) * 2, (ry + 3) * 2);
      } else {
        ctx.fill();
      }

      // Inner translucent jelly glow layer (stays anchored on slice!)
      if (meta.colors[1] && (kind === 'jelly' || meta.type === 'multi_layer')) {
        ctx.fillStyle = meta.colors[1];
        ctx.globalAlpha = kind === 'jelly' ? 0.38 : 0.65;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.66, ry * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Soft bottom bounce glow + top-left glossy jelly highlight pill + bubble dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.ellipse(rx * 0.08, ry * 0.44, rx * 0.58, ry * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.ellipse(
        -rx * 0.34,
        -ry * 0.36,
        Math.max(3.5, Math.min(18, rx * 0.24)),
        Math.max(2, Math.min(8, ry * 0.15)),
        -0.45,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-rx * 0.12, -ry * 0.54, Math.max(1.8, Math.min(4, rad * 0.1)), 0, Math.PI * 2);
      ctx.fill();
    }

    // Top-left crisp gloss sheen for round fruits
    if (
      kind === 'watermelon' ||
      kind === 'orange' ||
      kind === 'lemon' ||
      kind === 'kiwi' ||
      kind === 'dragonfruit'
    ) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.beginPath();
      ctx.ellipse(
        -rx * 0.3,
        -ry * 0.34,
        Math.max(3, rx * 0.2),
        Math.max(1.8, ry * 0.11),
        -0.65,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Ultra-clean Voodoo aesthetic: ZERO faces on any real fruits/berries (seeds & segments stay razor clean!).
    // Keep minimal cute faces ONLY on solid-color smooth 'squishy' meme-gummies with zero surface clutter.
    const showFace =
      isIntact &&
      meta.originalArea >= 950 &&
      rad >= 14 &&
      kind === 'squishy';

    if (showFace) {
      this.drawReactiveMicroFace(ctx, meta, rad, timeSec, speed, true);
    }

    ctx.restore();
  }

  /**
   * 6 Viral Kawaii/Meme Personalities + Reactive Physics Expressions:
   * - Aimed at by blade -> Terrified O口O + anime blue sweat drop!
   * - Squeezed by piston -> Squished >﹏<
   * - Falling fast (>5.2) -> Screaming ﾟДﾟ (O ▽ O)!
   * - At rest -> Periodic blink + one of 6 personalities (cat •ω•, happy ^◡^, chill ‾◡‾, starry ★◡★, blep •ڡ•, deadpan •_•)
   */
  private drawReactiveMicroFace(
    ctx: CanvasRenderingContext2D,
    meta: SliceBodyMeta,
    rad: number,
    timeSec: number,
    speed: number,
    isMemeSquishy: boolean
  ): void {
    const faceScale = isMemeSquishy ? 1.15 : 1.0;
    const eyeSpan = Math.min(11, rad * 0.35 * faceScale);
    const eyeY = -rad * 0.04;
    const eyeR = Math.max(1.9, Math.min(3.1, rad * 0.105 * faceScale));
    const personality = Math.floor(meta.faceSeed * 10) % 6;

    ctx.save();
    ctx.strokeStyle = '#1E2430';
    ctx.fillStyle = '#1E2430';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (meta.isAimed) {
      // Terrified O口O + blue anime sweat drop!
      for (const sx of [-eyeSpan, eyeSpan]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(sx, eyeY, eyeR * 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#1E2430';
        ctx.beginPath();
        ctx.arc(sx, eyeY, eyeR * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      // Open screaming mouth
      ctx.fillStyle = '#FF385C';
      ctx.beginPath();
      ctx.ellipse(0, eyeY + eyeR * 2.2, eyeR * 1.1, eyeR * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Cute blue sweat drop on upper right temple
      ctx.fillStyle = '#00D4FF';
      const drX = eyeSpan + eyeR * 1.8;
      const drY = eyeY - eyeR * 1.6;
      ctx.beginPath();
      ctx.moveTo(drX, drY - 3.6);
      ctx.quadraticCurveTo(drX + 3, drY + 1, drX, drY + 3.2);
      ctx.quadraticCurveTo(drX - 3, drY + 1, drX, drY - 3.6);
      ctx.fill();
    } else if (meta.lateralPressure > 0.22) {
      // Squished >﹏< face
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-eyeSpan - 2.6, eyeY - 2.2);
      ctx.lineTo(-eyeSpan + 1.6, eyeY);
      ctx.lineTo(-eyeSpan - 2.6, eyeY + 2.2);
      ctx.moveTo(eyeSpan + 2.6, eyeY - 2.2);
      ctx.lineTo(eyeSpan - 1.6, eyeY);
      ctx.lineTo(eyeSpan + 2.6, eyeY + 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3.2, eyeY + 4.4);
      ctx.quadraticCurveTo(-1.2, eyeY + 2.6, 0, eyeY + 4.4);
      ctx.quadraticCurveTo(1.2, eyeY + 6.2, 3.2, eyeY + 4.4);
      ctx.stroke();
    } else if (speed > 5.2) {
      // Free-falling screaming ﾟДﾟ face!
      for (const sx of [-eyeSpan, eyeSpan]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(sx, eyeY, eyeR * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#1E2430';
        ctx.beginPath();
        ctx.arc(sx, eyeY + eyeR * 0.2, eyeR * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#1E2430';
      ctx.beginPath();
      ctx.moveTo(-eyeR * 1.25, eyeY + eyeR * 1.6);
      ctx.lineTo(eyeR * 1.25, eyeY + eyeR * 1.6);
      ctx.quadraticCurveTo(0, eyeY + eyeR * 3.8, -eyeR * 1.25, eyeY + eyeR * 1.6);
      ctx.fill();
    } else {
      // Soft rosy cheeks for kawaii personalities
      if (isMemeSquishy || personality === 0 || personality === 1 || personality === 4) {
        ctx.fillStyle = 'rgba(255, 77, 141, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-eyeSpan * 1.25, eyeY + eyeR * 1.3, eyeR * 1.15, eyeR * 0.65, 0, 0, Math.PI * 2);
        ctx.ellipse(eyeSpan * 1.25, eyeY + eyeR * 1.3, eyeR * 1.15, eyeR * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E2430';
      }

      const blinkCycle = (timeSec + meta.faceSeed) % 3.6;
      const isBlinking = blinkCycle > 3.46;

      if (isBlinking || personality === 1) {
        // Happy ^ ^ or blinking eyes
        ctx.lineWidth = 1.9;
        for (const sx of [-eyeSpan, eyeSpan]) {
          ctx.beginPath();
          if (isBlinking) {
            ctx.moveTo(sx - eyeR * 1.1, eyeY);
            ctx.lineTo(sx + eyeR * 1.1, eyeY);
          } else {
            ctx.arc(sx, eyeY + eyeR * 0.35, eyeR * 1.05, Math.PI * 1.15, Math.PI * 1.85);
          }
          ctx.stroke();
        }
      } else if (personality === 2 && isMemeSquishy) {
        // Chill cool half-lidded meme eyes
        ctx.lineWidth = 1.9;
        for (const sx of [-eyeSpan, eyeSpan]) {
          ctx.beginPath();
          ctx.moveTo(sx - eyeR * 1.25, eyeY - eyeR * 0.25);
          ctx.lineTo(sx + eyeR * 1.25, eyeY - eyeR * 0.25);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx, eyeY + eyeR * 0.2, eyeR * 0.72, 0, Math.PI);
          ctx.fill();
        }
      } else {
        // Sparkling round kawaii eyes
        for (const sx of [-eyeSpan, eyeSpan]) {
          ctx.beginPath();
          ctx.arc(sx, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(sx - eyeR * 0.32, eyeY - eyeR * 0.32, eyeR * 0.4, 0, Math.PI * 2);
          ctx.fill();
          if (personality === 3) {
            ctx.beginPath();
            ctx.arc(sx + eyeR * 0.28, eyeY + eyeR * 0.28, eyeR * 0.22, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#1E2430';
        }
      }

      // Expressive mouth by personality
      ctx.lineWidth = 1.6;
      if (personality === 0) {
        // Cat smile ω
        ctx.beginPath();
        ctx.arc(-eyeR * 0.8, eyeY + eyeR * 1.3, eyeR * 0.8, 0.1, Math.PI - 0.1);
        ctx.arc(eyeR * 0.8, eyeY + eyeR * 1.3, eyeR * 0.8, 0.1, Math.PI - 0.1);
        ctx.stroke();
      } else if (personality === 4) {
        // Cheeky blep (tiny pink tongue sticking out!)
        ctx.beginPath();
        ctx.moveTo(-eyeR * 1.1, eyeY + eyeR * 1.4);
        ctx.lineTo(eyeR * 1.1, eyeY + eyeR * 1.4);
        ctx.stroke();
        ctx.fillStyle = '#FF5E8A';
        ctx.beginPath();
        ctx.arc(eyeR * 0.35, eyeY + eyeR * 1.5, eyeR * 0.72, 0, Math.PI);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (personality === 5 && isMemeSquishy) {
        // Hilarious deadpan meme • _ •
        ctx.beginPath();
        ctx.moveTo(-eyeR * 1.1, eyeY + eyeR * 1.65);
        ctx.lineTo(eyeR * 1.1, eyeY + eyeR * 1.65);
        ctx.stroke();
      } else {
        // Cheerful curved smile
        ctx.beginPath();
        ctx.arc(0, eyeY + eyeR * 1.1, eyeR * 1.05, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPegs(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const peg of world.pegs) {
      const { x, y, r } = peg.def;
      ctx.save();
      ctx.translate(x, y);

      // Subtle expanding load stress ring when bearing upper weight
      if (peg.loadPulse > 0.08) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 3 + peg.loadPulse * 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(142, 153, 168, ${(0.35 * peg.loadPulse).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // 3 concentric rings (#8E99A8 -> #D9DFE8 -> #FFFFFF highlight)
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegOuter;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegMid;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.24, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pegHighlight;
      ctx.fill();

      ctx.restore();
    }
  }

  private drawSteelPlates(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const plate of world.steelPlates) {
      ctx.save();
      ctx.translate(plate.body.position.x, plate.body.position.y);
      ctx.rotate(plate.body.angle);

      const { w, h } = plate.def;
      const hw = w * 0.5;
      const hh = h * 0.5;

      // Steel main body #323A46 with clean pill-rounded corners
      const sr = Math.min(7, hw, hh);
      ctx.fillStyle = plate.sparkFlash > 0 ? '#4E5868' : COLORS.steelBody;
      this.roundRect(ctx, -hw, -hh, w, h, sr);
      ctx.fill();

      // Clip and draw 45° yellow/black caution stripes on BOTH ends (exact Scheme 4 spec)
      ctx.save();
      this.roundRect(ctx, -hw, -hh, w, h, sr);
      ctx.clip();

      const isHorizontal = w >= h;
      const capLen = Math.min(22, (isHorizontal ? w : h) * 0.28);

      const drawCautionCap = (rx: number, ry: number, rw: number, rh: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        ctx.fillStyle = COLORS.cautionYellow;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = COLORS.steelDark;
        ctx.lineWidth = 5;
        for (let d = -60; d <= 120; d += 11) {
          ctx.beginPath();
          ctx.moveTo(rx + d, ry - 10);
          ctx.lineTo(rx + d - 40, ry + rh + 10);
          ctx.stroke();
        }
        ctx.restore();
      };

      if (isHorizontal) {
        drawCautionCap(-hw, -hh, capLen, h);
        drawCautionCap(hw - capLen, -hh, capLen, h);
      } else {
        drawCautionCap(-hw, -hh, w, capLen);
        drawCautionCap(-hw, hh - capLen, w, capLen);
      }

      ctx.restore();
      ctx.restore();
    }
  }

  private drawSqueezeWalls(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    for (const sw of world.squeezeWalls) {
      const { def } = sw;
      // 1px high-frequency visual tremor ONLY when pressurized (zero physics jitter!)
      const tremorX = sw.pressurized ? Math.sin(sw.tremorPhase) * 1.1 : 0;

      ctx.save();
      ctx.translate(sw.body.position.x + tremorX, sw.body.position.y);
      ctx.rotate(sw.body.angle);

      const hw = def.w * 0.5;
      const hh = def.h * 0.5;

      // Hydraulic piston shaft (omit long outer shaft for centerMounted bidirectional jacks!)
      if (!def.centerMounted) {
        const shaftW = 180;
        const shaftH = Math.min(82, def.h * 0.42);
        const shaftX = def.side === 'left' ? -hw - shaftW + 2 : hw - 2;
        ctx.fillStyle = '#3B4453';
        this.roundRect(ctx, shaftX, -shaftH * 0.5, shaftW, shaftH, 10);
        ctx.fill();

        // Darker piston collar
        ctx.fillStyle = COLORS.steelDark;
        this.roundRect(ctx, def.side === 'left' ? -hw - 12 : hw, -shaftH * 0.5 - 4, 12, shaftH + 8, 5);
        ctx.fill();
      } else {
        // Short telescoping center jack rod back to center spine
        const travel = Math.abs(sw.currentX - sw.startX);
        if (travel > 1) {
          const rodH = Math.min(44, def.h * 0.28);
          ctx.fillStyle = '#4A5568';
          const rodX = def.side === 'left' ? -hw - travel : hw;
          this.roundRect(ctx, rodX, -rodH * 0.5, travel, rodH, 6);
          ctx.fill();
        }
      }

      // Sloped 45° top deflector hood (rounded corners for cohesive soft Voodoo silhouette)
      if (sw.deflectorBody) {
        const span = def.centerMounted ? 36 : 84;
        const outerDir = def.side === 'right' ? 1 : -1;
        const fx = -outerDir * hw;
        const hoodVerts = [
          { x: fx, y: -hh + 2 },
          { x: fx + outerDir * span, y: -hh - span + 4 },
          { x: fx + outerDir * span, y: -hh + 4 },
        ];
        ctx.fillStyle = '#3B4453';
        this.traceRoundedPolygon(ctx, hoodVerts, 9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx + outerDir * 8, -hh - 4);
        ctx.lineTo(fx + outerDir * (span - 8), -hh - span + 12);
        ctx.stroke();
      }

      // Main pressing face plate (#323A46) with smooth rounded corners
      ctx.fillStyle = COLORS.steelBody;
      this.roundRect(ctx, -hw, -hh, def.w, def.h, 8);
      ctx.fill();

      // Status accent strip along pushing face
      const statusColor = !sw.active
        ? '#7A8596'
        : sw.pressurized
        ? COLORS.hydraulicPaused
        : COLORS.hydraulicActive;
      ctx.fillStyle = statusColor;
      const faceX = def.side === 'left' ? hw - 4.5 : -hw + 0.5;
      this.roundRect(ctx, faceX, -hh + 10, 4, def.h - 20, 2);
      ctx.fill();

      // Double neon directional chevrons (>> or <<) — keep visible inside screen even near edge!
      ctx.strokeStyle = statusColor;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const dir = def.side === 'left' ? 1 : -1;
      const animShift = sw.active && !sw.pressurized ? (sw.arrowPhase - 0.5) * 6 * dir : 0;
      const spaceOutside =
        def.side === 'left' ? sw.body.position.x - hw : WORLD_WIDTH - (sw.body.position.x + hw);
      const drawOnFace = Boolean(def.centerMounted) || spaceOutside < 34;
      const baseX = drawOnFace
        ? animShift * 0.5
        : (def.side === 'left' ? -hw - Math.min(38, spaceOutside * 0.5) : hw + Math.min(38, spaceOutside * 0.5)) +
          animShift;

      const chevOffsets = drawOnFace ? [-4, 4] : [-10, 5];
      const chevH = drawOnFace ? 9 : 13;
      const chevW = drawOnFace ? 5 : 7;
      for (const offset of chevOffsets) {
        const cx = baseX + offset * dir;
        ctx.beginPath();
        ctx.moveTo(cx - chevW * dir, -chevH);
        ctx.lineTo(cx + (chevW - 1) * dir, 0);
        ctx.lineTo(cx - chevW * dir, chevH);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawShredder(ctx: CanvasRenderingContext2D, shredder: ShredderSystem): void {
    const cx = WORLD_WIDTH * 0.5;
    const cy = SHREDDER_TOP_Y + 26 + shredder.bounceY;
    const drumW = 148;
    const drumH = 44;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(shredder.rattleAngle);

    // Inner dark chute cavity
    ctx.fillStyle = '#1B2028';
    ctx.fillRect(-drumW * 0.5, -drumH * 0.5, drumW, drumH);

    // Spinning metallic sawtooth rows (top & bottom rollers)
    const toothCount = 7;
    const spacing = drumW / toothCount;
    const shift = ((shredder.gearAngle * 14) % spacing + spacing) % spacing;

    ctx.fillStyle = '#CFD6E0';
    for (let i = -1; i <= toothCount + 1; i++) {
      const tx = -drumW * 0.5 + i * spacing + shift;
      if (tx < -drumW * 0.5 - 6 || tx > drumW * 0.5 + 6) continue;
      // Top teeth pointing down
      ctx.beginPath();
      ctx.moveTo(tx - 6, -drumH * 0.5);
      ctx.lineTo(tx, -drumH * 0.5 + 11);
      ctx.lineTo(tx + 6, -drumH * 0.5);
      ctx.closePath();
      ctx.fill();

      // Bottom teeth pointing up
      const bx = -drumW * 0.5 + i * spacing + (spacing - shift);
      if (bx >= -drumW * 0.5 - 6 && bx <= drumW * 0.5 + 6) {
        ctx.beginPath();
        ctx.moveTo(bx - 6, drumH * 0.5);
        ctx.lineTo(bx, drumH * 0.5 - 11);
        ctx.lineTo(bx + 6, drumH * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center rotating axle bar with metallic sheen
    const grad = ctx.createLinearGradient(0, -14, 0, 14);
    grad.addColorStop(0, '#3D4655');
    grad.addColorStop(0.5, '#252B36');
    grad.addColorStop(1, '#3D4655');
    ctx.fillStyle = grad;
    ctx.fillRect(-drumW * 0.5, -12, drumW, 24);

    // Left & Right heavy side housings (exact match to visual_ref_0.png)
    ctx.fillStyle = COLORS.steelBody;
    this.roundRect(ctx, -drumW * 0.5 - 28, -drumH * 0.5 - 6, 30, drumH + 12, 6);
    ctx.fill();
    this.roundRect(ctx, drumW * 0.5 - 2, -drumH * 0.5 - 6, 30, drumH + 12, 6);
    ctx.fill();

    // Housing highlight bars
    ctx.fillStyle = '#4B5566';
    ctx.fillRect(-drumW * 0.5 - 24, -drumH * 0.5, 22, 8);
    ctx.fillRect(drumW * 0.5 + 2, -drumH * 0.5, 22, 8);

    ctx.restore();
  }

  private drawHopperIndicator(ctx: CanvasRenderingContext2D, hopper: HopperTracker): void {
    if (!hopper.hasHopper && hopper.offscreenCount <= 0) return;

    // Draw top-edge peeking colorful blocks (12% peek for overhead pressure feel)
    if (hopper.offscreenCount > 0) {
      ctx.save();
      for (const b of hopper.peekingBlocks) {
        ctx.save();
        ctx.translate(b.x, b.peekPx - 12);
        ctx.rotate(b.angle);
        ctx.fillStyle = b.color;
        this.roundRect(ctx, -b.w * 0.5, -8, b.w, 20, 8);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    if (hopper.offscreenCount <= 0) return;

    // Top dark pill `▼ N` with elastic 1.15x drop bounce & jam breathing pulse
    const jamScale = hopper.jamPulse > 0 ? 1 + Math.sin(hopper.jamPulse) * 0.06 : 1;
    const scale = hopper.pillScale * jamScale;

    ctx.save();
    ctx.translate(WORLD_WIDTH * 0.5, 22);
    ctx.scale(scale, scale);

    ctx.fillStyle = hopper.jamPulse > 0 ? '#D92D20' : COLORS.hudDark;
    this.roundRect(ctx, -40, -14, 80, 28, 14);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 15px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`▼ ${hopper.offscreenCount}`, 0, 0.5);
    ctx.restore();
  }

  private drawTutorialGuide(
    ctx: CanvasRenderingContext2D,
    guide: TutorialGuideDef,
    timeSec: number,
    lang: 'en' | 'zh'
  ): void {
    const { from, to } = guide;
    const cycle = (timeSec * 0.72) % 1;
    // Ease out sweep across the cut path
    const moveT = cycle < 0.75 ? easeInOutCubic(cycle / 0.75) : 1;
    const handX = from.x + (to.x - from.x) * moveT;
    const handY = from.y + (to.y - from.y) * moveT;
    const fadeAlpha = cycle > 0.85 ? 1 - (cycle - 0.85) / 0.15 : 1;

    ctx.save();
    // Pulsing dashed target slash line
    ctx.strokeStyle = 'rgba(30, 36, 48, 0.45)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -timeSec * 36;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Glowing gold accent overlay
    ctx.strokeStyle = COLORS.bladeGlow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Start & end target dots
    ctx.fillStyle = COLORS.hudDark;
    ctx.beginPath();
    ctx.arc(from.x, from.y, 5, 0, Math.PI * 2);
    ctx.arc(to.x, to.y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Animated pointer finger / slice cursor puck
    ctx.globalAlpha = fadeAlpha;
    ctx.translate(handX, handY);
    // Crisp custom vector pointer hand (zero OS emoji inconsistency)
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = COLORS.hudDark;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.orange;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Sculpted vector diagonal slice blade cursor inside puck
    ctx.fillStyle = COLORS.hudDark;
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.lineTo(-2, 4);
    ctx.lineTo(2, 8);
    ctx.quadraticCurveTo(8, 2, 8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.orange;
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.lineTo(-8, 9);
    ctx.lineTo(-5, 11.5);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.cyan;
    ctx.beginPath();
    ctx.arc(5, -5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floating onboarding callout banner
    const text = lang === 'zh' ? guide.calloutTextZh : guide.calloutTextEn;
    if (text) {
      const rawCx = guide.calloutPos?.x ?? WORLD_WIDTH * 0.5;
      const cy = guide.calloutPos?.y ?? Math.max(92, Math.min(from.y, to.y) - 62);
      ctx.save();
      ctx.font = '700 13px "Inter", "PingFang SC", system-ui, sans-serif';
      const w = Math.min(WORLD_WIDTH - 28, ctx.measureText(text).width + 32);
      const cx = Math.max(w * 0.5 + 14, Math.min(WORLD_WIDTH - w * 0.5 - 14, rawCx));
      const h = 34;

      ctx.fillStyle = 'rgba(35, 41, 51, 0.92)';
      this.roundRect(ctx, cx - w * 0.5, cy - h * 0.5, w, h, 17);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 0.5);
      ctx.restore();
    }
  }

  private drawLaserArmedFrame(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 30, 142, ${(0.28 + pulse * 0.34).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, WORLD_WIDTH - 6, WORLD_HEIGHT - 6);
    ctx.strokeStyle = `rgba(255, 224, 71, ${(0.35 + pulse * 0.35).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, WORLD_WIDTH - 12, WORLD_HEIGHT - 12);
    ctx.restore();
  }

  /**
   * Animated skin-styled aiming beam, or full-screen edge-to-edge Super Laser sightline
   * with live piercing crosshairs on Steel Plates & Glass Walls!
   */
  private drawAimBeam(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const rawStart = state.dragStart!;
    const rawEnd = state.dragEnd!;
    if (Math.hypot(rawEnd.x - rawStart.x, rawEnd.y - rawStart.y) < 6) return;

    if (state.laserArmed) {
      const ray = extendLineToViewport(rawStart, rawEnd, WORLD_WIDTH, WORLD_HEIGHT, 10);
      drawStyledAimBeam(ctx, ray.start, ray.end, state.activeSkin, state.timeSec, true, null);

      // Highlight every steel plate & glass wall that this full-screen laser will PIERCE/SHATTER!
      ctx.save();
      for (const plate of state.world.steelPlates) {
        const hit = segmentPolygonHitPoint(ray.start, ray.end, plate.body.vertices);
        if (hit) this.drawLaserPierceReticle(ctx, hit, '#FFE047', state.timeSec);
      }
      for (const glass of state.world.glassWalls) {
        if (glass.broken) continue;
        const hit = segmentPolygonHitPoint(ray.start, ray.end, glass.body.vertices);
        if (hit) this.drawLaserPierceReticle(ctx, hit, '#00D4FF', state.timeSec);
      }
      ctx.restore();
      return;
    }

    const steelHit = raycastSteelPlates(rawStart, rawEnd, state.world.steelPlates);
    const activeEnd = steelHit ? steelHit.point : rawEnd;

    // Crisp pre-cut tension highlight line directly across every intersected sliceable block!
    ctx.save();
    ctx.lineCap = 'round';
    for (const body of state.world.dynamicBodies) {
      const meta = state.world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded || meta.shape === 'circle' || meta.type === 'hard_shell') continue;
      if (body.bounds.max.y < -12) continue;
      const worldVerts = localToWorld(meta.localVertices, body.position, body.angle);
      const res = sliceConvexPolygon(worldVerts, rawStart, activeEnd);
      if (!res) continue;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(res.cutA.x, res.cutA.y);
      ctx.lineTo(res.cutB.x, res.cutB.y);
      ctx.stroke();
    }
    ctx.restore();

    drawStyledAimBeam(
      ctx,
      rawStart,
      rawEnd,
      state.activeSkin,
      state.timeSec,
      false,
      steelHit ? steelHit.point : null
    );
  }

  private drawLaserPierceReticle(
    ctx: CanvasRenderingContext2D,
    pt: Vec2,
    color: string,
    timeSec: number
  ): void {
    const r = 11 + Math.sin(timeSec * 14) * 2;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r - 3, 0);
    ctx.lineTo(r + 3, 0);
    ctx.moveTo(0, -r - 3);
    ctx.lineTo(0, r + 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawSlashEffects(
    ctx: CanvasRenderingContext2D,
    effects: SlashEffect[],
    timeSec: number
  ): void {
    for (const fx of effects) {
      drawStyledSlashEffect(ctx, fx, timeSec);
    }
  }

  private drawBlowerWind(
    ctx: CanvasRenderingContext2D,
    timer: number,
    timeSec: number
  ): void {
    const alpha = Math.min(0.45, timer * 0.9);
    ctx.save();
    ctx.strokeStyle = `rgba(0, 212, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const x = 60 + ((i * 45 + Math.sin(timeSec * 12 + i) * 18) % (WORLD_WIDTH - 120));
      const y = ((timeSec * 720 + i * 95) % (WORLD_HEIGHT - 120)) + 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(timeSec * 18 + i) * 8, y + 55);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, world: PhysicsWorld): void {
    ctx.save();
    ctx.lineWidth = 1.2;
    for (const body of world.dynamicBodies) {
      ctx.strokeStyle = body.isSleeping ? 'rgba(0, 170, 80, 0.7)' : 'rgba(255, 59, 48, 0.85)';
      this.traceBodyVertices(ctx, body.vertices);
      ctx.stroke();
    }

    // Clear QA Debug badge + squeeze wall readout
    ctx.font = '700 10px monospace';
    ctx.fillStyle = '#1E2430';
    ctx.fillText('DEBUG WIREFRAME', 10, 102);
    world.squeezeWalls.forEach((sw, idx) => {
      ctx.fillText(
        `SW${idx} P:${sw.pressure.toFixed(1)}/${sw.def.maxPressure} ${sw.pressurized ? 'HOLD' : 'PUSH'}`,
        10,
        118 + idx * 14
      );
    });
    ctx.restore();
  }

  private traceBodyVertices(ctx: CanvasRenderingContext2D, verts: Vec2[]): void {
    ctx.beginPath();
    for (let i = 0; i < verts.length; i++) {
      if (i === 0) ctx.moveTo(verts[i].x, verts[i].y);
      else ctx.lineTo(verts[i].x, verts[i].y);
    }
    ctx.closePath();
  }

  private traceLocalVertices(ctx: CanvasRenderingContext2D, verts: Vec2[]): void {
    ctx.beginPath();
    for (let i = 0; i < verts.length; i++) {
      if (i === 0) ctx.moveTo(verts[i].x, verts[i].y);
      else ctx.lineTo(verts[i].x, verts[i].y);
    }
    ctx.closePath();
  }

  /**
   * Soft gummy rounded-corner polygon tracer for intact angular blocks (triangles, trapezoids,
   * hexagons, pentagons, slabs) — zero heap allocations, fast 60fps Canvas 2D primitives.
   */
  private traceRoundedPolygon(
    ctx: CanvasRenderingContext2D,
    verts: Vec2[],
    radius: number
  ): void {
    const n = verts.length;
    if (n < 3) return;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const prev = verts[(i - 1 + n) % n];
      const curr = verts[i];
      const next = verts[(i + 1) % n];

      const dx1 = prev.x - curr.x;
      const dy1 = prev.y - curr.y;
      const len1 = Math.hypot(dx1, dy1);
      const dx2 = next.x - curr.x;
      const dy2 = next.y - curr.y;
      const len2 = Math.hypot(dx2, dy2);

      const r = Math.min(radius, len1 * 0.36, len2 * 0.36);
      const sx = curr.x + (dx1 / Math.max(0.001, len1)) * r;
      const sy = curr.y + (dy1 / Math.max(0.001, len1)) * r;
      const ex = curr.x + (dx2 / Math.max(0.001, len2)) * r;
      const ey = curr.y + (dy2 / Math.max(0.001, len2)) * r;

      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      ctx.quadraticCurveTo(curr.x, curr.y, ex, ey);
    }
    ctx.closePath();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const cr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + cr, y);
    ctx.lineTo(x + w - cr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
    ctx.lineTo(x + w, y + h - cr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    ctx.lineTo(x + cr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
    ctx.lineTo(x, y + cr);
    ctx.quadraticCurveTo(x, y, x + cr, y);
    ctx.closePath();
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function getFruitJuiceColor(kind: FruitKind | undefined, fallback: string): string {
  switch (kind) {
    case 'watermelon':
      return '#FF385C';
    case 'orange':
      return '#FF921A';
    case 'lemon':
      return '#FFE135';
    case 'kiwi':
      return '#8CE619';
    case 'dragonfruit':
      return '#FF1E8E';
    case 'cake':
      return '#FF6B9A';
    case 'squishy':
    case 'berry':
    case 'jelly':
    default:
      return fallback;
  }
}

/**
 * Shared Skin-Styled Aim Beam renderer (used both in-game and in Blades Shop interactive preview!)
 */
export function drawStyledAimBeam(
  ctx: CanvasRenderingContext2D,
  start: Vec2,
  end: Vec2,
  skin: KnifeSkin,
  timeSec: number,
  isLaser: boolean,
  blockedPoint: Vec2 | null
): void {
  const activeEnd = blockedPoint ?? end;
  const dx = activeEnd.x - start.x;
  const dy = activeEnd.y - start.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isLaser) {
    // Full-screen pulsing plasma laser sightline!
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 18);
    ctx.strokeStyle = `rgba(255, 30, 142, ${(0.28 + pulse * 0.22).toFixed(3)})`;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(activeEnd.x, activeEnd.y);
    ctx.stroke();

    ctx.strokeStyle = '#FF1E8E';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(activeEnd.x, activeEnd.y);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -timeSec * 160;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(activeEnd.x, activeEnd.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }

  // Skin-specific vibrant outer halo
  if (skin.trailStyle === 'prism') {
    const grad = ctx.createLinearGradient(start.x, start.y, activeEnd.x, activeEnd.y);
    const shift = (timeSec * 0.8) % 1;
    const stops = ['#FF1E8E', '#FF6B2B', '#FFD000', '#8CE619', '#00D4FF', '#FF1E8E'];
    stops.forEach((c, idx) => grad.addColorStop(((idx / (stops.length - 1)) + shift) % 1, c));
    ctx.strokeStyle = grad;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 12;
  } else {
    ctx.strokeStyle = skin.glowColor;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 11;
  }
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(activeEnd.x, activeEnd.y);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Skin-specific animated core rail
  if (skin.trailStyle === 'lightning') {
    // Crackling miniature plasma zigzag along aim line
    const segs = Math.max(4, Math.floor(len / 22));
    ctx.strokeStyle = '#FF1E8E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const jitter =
        i === 0 || i === segs ? 0 : Math.sin(timeSec * 28 + i * 2.7) * 4.5;
      const px = start.x + dx * f + nx * jitter;
      const py = start.y + dy * f + ny * jitter;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else if (skin.trailStyle === 'venom') {
    // Flowing sine wave ribbon
    const segs = Math.max(6, Math.floor(len / 14));
    ctx.strokeStyle = skin.aimColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const wave =
        i === 0 || i === segs ? 0 : Math.sin(f * Math.PI * 5 - timeSec * 14) * 4;
      const px = start.x + dx * f + nx * wave;
      const py = start.y + dy * f + ny * wave;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = skin.trailStyle === 'blade' ? '#232933' : skin.aimColor;
    ctx.lineWidth = 3.2;
    ctx.setLineDash(skin.trailStyle === 'sakura' ? [12, 6] : [10, 7]);
    ctx.lineDashOffset = -timeSec * 95;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(activeEnd.x, activeEnd.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Crisp inner white highlight filament
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(activeEnd.x, activeEnd.y);
  ctx.stroke();

  if (blockedPoint) {
    ctx.strokeStyle = 'rgba(255, 59, 48, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(blockedPoint.x, blockedPoint.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(blockedPoint.x, blockedPoint.y);
    ctx.fillStyle = COLORS.blockedRed;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(4, 4);
    ctx.moveTo(4, -4);
    ctx.lineTo(-4, 4);
    ctx.stroke();
  } else {
    // Skin-styled start & tip handles
    for (const [pt, rad] of [
      [start, 5],
      [activeEnd, 6.5],
    ] as const) {
      ctx.fillStyle = skin.glowColor;
      ctx.strokeStyle = '#232933';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Shared 0.34s Multi-Layer Bespoke Blade Slash & Super Laser Beam Renderer.
 * Every skin renders its own signature geometry (not just a tint swap!).
 */
export function drawStyledSlashEffect(
  ctx: CanvasRenderingContext2D,
  fx: SlashEffect,
  timeSec: number
): void {
  const t = Math.max(0, fx.timer / fx.duration);
  if (t <= 0) return;

  const dx = fx.end.x - fx.start.x;
  const dy = fx.end.y - fx.start.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (fx.start.x + fx.end.x) * 0.5;
  const midY = (fx.start.y + fx.end.y) * 0.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // === SUPER LASER PIERCE BEAM (Full-screen blazing 3-layer plasma + steel melt flares!) ===
  if (fx.isLaser) {
    const ease = Math.pow(t, 0.7);
    ctx.globalAlpha = Math.min(1, ease * 1.3);

    // Outer wide plasma bloom
    ctx.strokeStyle = 'rgba(255, 30, 142, 0.42)';
    ctx.lineWidth = 34 * ease;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.lineTo(fx.end.x, fx.end.y);
    ctx.stroke();

    // Hot magenta energy beam
    ctx.strokeStyle = '#FF1E8E';
    ctx.lineWidth = 16 * ease;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.lineTo(fx.end.x, fx.end.y);
    ctx.stroke();

    // Golden-white plasma core
    ctx.strokeStyle = '#FFE047';
    ctx.lineWidth = 9 * ease;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.lineTo(fx.end.x, fx.end.y);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.5 * ease;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.lineTo(fx.end.x, fx.end.y);
    ctx.stroke();

    // Blazing molten scorch flares wherever Laser cut through a Steel Plate!
    if (fx.steelHits) {
      for (const hit of fx.steelHits) {
        ctx.fillStyle = '#FFE047';
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 16 * ease, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 8 * ease, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  const style = fx.trailStyle ?? 'blade';
  const secondary = fx.secondaryColor ?? fx.trailColor;
  const fade = Math.pow(t, 0.75);
  ctx.globalAlpha = Math.min(1, fade * 1.35);

  const glowW = 16 * fade;
  const midW = 10 * fade;
  const coreW = 4.2 * fade;

  // Build primary fill (dynamic rainbow gradient for Legendary Prism!)
  let outerFill: string | CanvasGradient = fx.trailColor;
  if (style === 'prism') {
    const grad = ctx.createLinearGradient(fx.start.x, fx.start.y, fx.end.x, fx.end.y);
    grad.addColorStop(0, '#FF1E8E');
    grad.addColorStop(0.25, '#FF6B2B');
    grad.addColorStop(0.5, '#FFD000');
    grad.addColorStop(0.75, '#8CE619');
    grad.addColorStop(1, '#00D4FF');
    outerFill = grad;
  }

  // 1. Wide luminous blade sweep halo
  ctx.fillStyle = outerFill;
  ctx.globalAlpha = Math.min(0.45, fade * 0.5);
  ctx.beginPath();
  ctx.moveTo(fx.start.x, fx.start.y);
  ctx.quadraticCurveTo(midX + nx * glowW * 1.4, midY + ny * glowW * 1.4, fx.end.x, fx.end.y);
  ctx.quadraticCurveTo(midX - nx * glowW * 0.8, midY - ny * glowW * 0.8, fx.start.x, fx.start.y);
  ctx.closePath();
  ctx.fill();

  // 2. Signature tapered main slash blade
  ctx.globalAlpha = Math.min(1, fade * 1.25);
  ctx.fillStyle = outerFill;
  ctx.beginPath();
  ctx.moveTo(fx.start.x, fx.start.y);
  ctx.lineTo(midX + nx * midW, midY + ny * midW);
  ctx.lineTo(fx.end.x, fx.end.y);
  ctx.lineTo(midX - nx * midW, midY - ny * midW);
  ctx.closePath();
  ctx.fill();

  // 3. Unique Per-Skin Secondary VFX Overlay!
  if (style === 'frost') {
    // Crystalline jagged frost spikes jutting out along the slash
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.4 * fade;
    const spikes = 7;
    for (let i = 1; i < spikes; i++) {
      const f = i / spikes;
      const side = i % 2 === 0 ? 1 : -1;
      const bx = fx.start.x + dx * f;
      const by = fx.start.y + dy * f;
      const spLen = (11 + (i % 3) * 4) * fade;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + nx * side * spLen + (dx / len) * 6, by + ny * side * spLen + (dy / len) * 6);
      ctx.stroke();
    }
  } else if (style === 'lightning') {
    // Twin crackling purple + white lightning bolts dancing along the slash!
    const segs = 10;
    for (const [col, amp, phase] of [
      [secondary, 13 * fade, timeSec * 40],
      ['#FFFFFF', 8 * fade, -timeSec * 52 + 1.5],
    ] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6 * fade;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const env = Math.sin(f * Math.PI);
        const jag = i === 0 || i === segs ? 0 : Math.sin(phase + i * 4.3) * amp * env;
        const px = fx.start.x + dx * f + nx * jag;
        const py = fx.start.y + dy * f + ny * jag;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (style === 'venom') {
    // Twin opposing neon speed vortex sine ribbons
    const segs = 14;
    for (const sign of [1, -1]) {
      ctx.strokeStyle = sign > 0 ? secondary : '#F4FF9E';
      ctx.lineWidth = 2.6 * fade;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const env = Math.sin(f * Math.PI);
        const w = Math.sin(f * Math.PI * 3.5) * 11 * fade * env * sign;
        const px = fx.start.x + dx * f + nx * w;
        const py = fx.start.y + dy * f + ny * w;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (style === 'sakura') {
    // Silky curved double-ribbon + golden edge trim
    ctx.strokeStyle = '#FFE047';
    ctx.lineWidth = 2 * fade;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.quadraticCurveTo(midX + nx * 16 * fade, midY + ny * 16 * fade, fx.end.x, fx.end.y);
    ctx.stroke();
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 3.5 * fade;
    ctx.beginPath();
    ctx.moveTo(fx.start.x, fx.start.y);
    ctx.quadraticCurveTo(midX - nx * 12 * fade, midY - ny * 12 * fade, fx.end.x, fx.end.y);
    ctx.stroke();
  } else if (style === 'prism') {
    // Sparkling prism cross-glints along the rainbow slash!
    for (const f of [0.25, 0.5, 0.75]) {
      const gx = fx.start.x + dx * f;
      const gy = fx.start.y + dy * f;
      const r = (f === 0.5 ? 14 : 9) * fade;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2 * fade;
      ctx.beginPath();
      ctx.moveTo(gx - r, gy);
      ctx.lineTo(gx + r, gy);
      ctx.moveTo(gx, gy - r);
      ctx.lineTo(gx, gy + r);
      ctx.stroke();
    }
  }

  // 4. Blazing pure-white razor core
  ctx.fillStyle = COLORS.bladeCore;
  ctx.beginPath();
  ctx.moveTo(fx.start.x, fx.start.y);
  ctx.lineTo(midX + nx * coreW, midY + ny * coreW);
  ctx.lineTo(fx.end.x, fx.end.y);
  ctx.lineTo(midX - nx * coreW, midY - ny * coreW);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

