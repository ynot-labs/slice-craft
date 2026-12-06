import Matter from 'matter-js';
import {
  COLORS,
  FIXED_DT_SEC,
  KNIFE_SKINS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type KnifeSkin,
} from '../theme';
import { i18n } from '../i18n';
import type {
  DDAParameters,
  GamePhase,
  LevelConfig,
  SlashEffect,
  SliceBodyMeta,
  Vec2,
} from '../types';
import { PhysicsWorld } from './PhysicsWorld';
import {
  computeMinThickness,
  extendLineToViewport,
  localToWorld,
  polygonCentroid,
  raycastSteelPlates,
  segmentIntersectsCircle,
  segmentPolygonHitPoint,
  sliceConvexPolygon,
} from './PolygonSlicer';
import { LevelLoader } from '../gameplay/LevelLoader';
import { ShredderSystem } from '../gameplay/ShredderSystem';
import { HopperTracker } from '../gameplay/HopperTracker';
import { ToolsSystem } from '../gameplay/ToolsSystem';
import { ParticleSystem } from '../juice/ParticleSystem';
import { Renderer, getFruitJuiceColor } from '../juice/Renderer';
import { SoundSynth } from '../juice/SoundSynth';
import type { StreakBuff } from '../monetization/EconomyManager';

interface PendingSweepCut {
  delay: number;
  body: Matter.Body;
  meta: SliceBodyMeta;
  fallbackResult: NonNullable<ReturnType<typeof sliceConvexPolygon>>;
  cutStart: Vec2;
  effectiveEnd: Vec2;
  cutDir: Vec2;
  isLaser: boolean;
  isJuicyRelease: boolean;
  minSliverRatio: number;
  comboIndex: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  levelId: number;
  levelName: string;
  difficulty: LevelConfig['difficulty'];
  juicyRelease: boolean;
  winRule: NonNullable<LevelConfig['winRule']>;
  progressPercent: number;
  winPercent: number;
  cutsRemaining: number;
  maxCuts: number;
  cutsMade: number;
  offscreenCount: number;
  laserArmed: boolean;
  canUndo: boolean;
  reviveUsedCount: number;
  freeRvReviveUsed: boolean;
  streakBuff: StreakBuff;
  toastText: string | null;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelWon: (level: LevelConfig, cutsRemaining: number, progressPercent: number) => void;
  onNearMiss: (level: LevelConfig, progressPercent: number, reviveUsedCount: number, freeRvReviveUsed: boolean) => void;
  onBlockShredded?: () => void;
}

export class GameEngine {
  public world: PhysicsWorld;
  public shredder: ShredderSystem;
  public hopper: HopperTracker;
  public tools: ToolsSystem;
  public particles: ParticleSystem;
  public sound: SoundSynth;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: Renderer;
  private callbacks: EngineCallbacks;

  private currentLevel!: LevelConfig;
  private dda!: DDAParameters;
  private streakBuff: StreakBuff = { tier: 0, extraCuts: 0, freeBlower: 0, freeLaser: 0 };

  public phase: GamePhase = 'menu';
  public cutsRemaining = 0;
  public maxCuts = 3;
  public cutsMade = 0;
  public reviveUsedCount = 0;
  public freeRvReviveUsed = false;
  public debugMode = false;
  public shakeEnabled = true;

  private rafId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private timeSec = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private settleTimer = 0;
  private winDelayTimer = 0;
  private ddaGustTimer = -1;
  private pendingSweepCuts: PendingSweepCut[] = [];

  // Screen shake state
  private shakeIntensity = 0;
  private shakeOffset: Vec2 = { x: 0, y: 0 };

  // Pointer drag state
  private pointerId: number | null = null;
  private dragStart: Vec2 | null = null;
  private dragEnd: Vec2 | null = null;

  // Visual slash arcs
  private slashEffects: SlashEffect[] = [];
  private activeSkin: KnifeSkin = KNIFE_SKINS[0];
  private toastText: string | null = null;
  private toastTimer = 0;

  // Throttle HUD updates cleanly
  private lastHudBroadcast = 0;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundSynth,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.sound = sound;
    this.callbacks = callbacks;

    this.particles = new ParticleSystem();
    this.hopper = new HopperTracker();
    this.tools = new ToolsSystem();
    this.renderer = new Renderer(this.ctx);

    this.shredder = new ShredderSystem({
      onShredPiece: (pos, color, _area, isTarget) => {
        this.particles.emitShredderSpray(pos, color);
        this.sound.playShredCrunch();
        if (isTarget) {
          this.callbacks.onBlockShredded?.();
        }
      },
      onAggregatedPopup: (percentGain, count, pos) => {
        this.particles.emitFloatingText(`+${percentGain}%`, pos.x, pos.y, {
          color: '#FFE047',
          fontSize: percentGain >= 15 ? 30 : 24,
          subtext: count >= 5 ? `AVALANCHE ×${count}!` : undefined,
        });
      },
      onHazardShredded: (pos) => {
        this.particles.emitTntBlast(pos);
        this.sound.playHazardAlarm();
        this.addScreenShake(11);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
        this.particles.emitFloatingText(i18n.t('hazardShredded'), 210, 420, {
          color: '#FF2E54',
          fontSize: 22,
        });
        if (this.currentLevel && (this.phase === 'playing' || this.phase === 'settling')) {
          this.phase = 'near_miss';
          this.broadcastHud(true);
          this.callbacks.onNearMiss(
            this.currentLevel,
            this.shredder.getProgressPercent(),
            this.reviveUsedCount,
            this.freeRvReviveUsed
          );
        }
      },
      onGoldenCoreShredded: (pos) => {
        this.particles.emitVictoryConfetti();
        this.sound.playGoldenCore();
        this.addScreenShake(6);
        this.particles.emitFloatingText(i18n.t('goldenDelivered'), 210, Math.min(480, pos.y - 60), {
          color: '#FFD000',
          fontSize: 22,
        });
      },
    });

    let lastGlassToastAt = 0;
    this.world = new PhysicsWorld({
      onGlassShatter: (glass, impactPoint, impactVel) => {
        this.particles.emitGlassShatter(
          { x: glass.def.x, y: glass.def.y },
          glass.def.h,
          impactVel
        );
        this.sound.playGlassShatter();
        this.addScreenShake(7);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
        const now = performance.now();
        const isSimultaneous = now - lastGlassToastAt < 220;
        lastGlassToastAt = now;
        this.particles.emitFloatingText(
          isSimultaneous ? i18n.t('doubleGlassShattered') : i18n.t('glassShattered'),
          isSimultaneous ? 210 : Math.max(120, Math.min(300, impactPoint.x)),
          Math.max(115, impactPoint.y - (isSimultaneous ? 72 : 36)),
          { color: isSimultaneous ? '#FFE600' : '#8EE3FF', fontSize: isSimultaneous ? 21 : 18 }
        );
      },
      onButtonPress: (btn) => {
        this.sound.playButtonGate();
        this.addScreenShake(4.5);
        this.particles.emitFloatingText(
          i18n.t('gateOpened'),
          Math.max(115, Math.min(305, btn.def.x)),
          Math.max(120, btn.def.y - 38),
          { color: '#00E676', fontSize: 19 }
        );
      },
      onTntExplode: (pos, _radius, destroyedTargets) => {
        this.particles.emitTntBlast(pos);
        this.sound.playTntBlast();
        this.addScreenShake(12);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.036);
        for (const dt of destroyedTargets) {
          this.shredder.creditSliverArea(dt.area, dt.pos);
          this.particles.emitShredderSpray(dt.pos, dt.color);
        }
        this.particles.emitFloatingText(
          i18n.t('tntBoom'),
          Math.max(115, Math.min(305, pos.x)),
          Math.max(120, pos.y - 42),
          { color: '#FFE047', fontSize: 24 }
        );
      },
    });

    this.bindInputEvents();
    this.setupCanvasDPR();
  }

  public setSkin(skinId: string): void {
    this.activeSkin = KNIFE_SKINS.find((s) => s.id === skinId) ?? KNIFE_SKINS[0];
  }

  public getActiveSkin(): KnifeSkin {
    return this.activeSkin;
  }

  public setupCanvasDPR(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(WORLD_WIDTH * dpr);
    this.canvas.height = Math.round(WORLD_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public loadLevel(
    level: LevelConfig,
    dda: DDAParameters,
    streakBuff: StreakBuff,
    startPlaying = true
  ): void {
    this.currentLevel = level;
    this.dda = dda;
    this.streakBuff = streakBuff;
    this.world.setDDA(dda);

    const metrics = LevelLoader.loadIntoWorld(level, this.world);
    this.shredder.reset(metrics.totalTargetArea, dda.winPercent, level.winRule ?? 'percent');
    this.hopper.reset(level.hopperHeight > 0, metrics.initialOffscreenCount);
    this.tools.reset();
    this.particles.clear();

    this.maxCuts = level.maxCuts + (level.strictCuts ? 0 : streakBuff.extraCuts);
    this.cutsRemaining = this.maxCuts;
    this.cutsMade = 0;
    this.reviveUsedCount = 0;
    this.freeRvReviveUsed = false;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.settleTimer = 0;
    this.winDelayTimer = 0;
    this.ddaGustTimer = -1;
    this.pendingSweepCuts = [];
    this.shakeIntensity = 0;
    this.dragStart = null;
    this.dragEnd = null;
    this.pointerId = null;
    this.slashEffects = [];
    this.toastText = null;
    this.toastTimer = 0;

    this.phase = startPlaying ? 'playing' : 'menu';
    this.broadcastHud(true);
  }

  public startLoop(): void {
    if (this.rafId) return;
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.update(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.dragStart = null;
    this.dragEnd = null;
    this.pointerId = null;
    this.pendingSweepCuts = [];
    this.slowMoTimer = 0;
    this.clearAimedTargets();
    this.broadcastHud(true);
  }

  public addExtraCuts(count: number, markReviveType: 'rv' | 'coins' | 'none' = 'none'): void {
    this.cutsRemaining += count;
    if (markReviveType === 'rv') {
      this.freeRvReviveUsed = true;
    } else if (markReviveType === 'coins') {
      this.reviveUsedCount++;
    }
    this.settleTimer = 0;
    this.phase = 'playing';
    this.showToast(`+${count} ${i18n.t('cutsLeft')}!`);
    this.broadcastHud(true);
  }

  public useUndo(): boolean {
    if (this.phase !== 'playing' && this.phase !== 'settling') return false;
    const snap = this.tools.popSnapshot();
    if (!snap) return false;
    this.pendingSweepCuts = [];
    this.slowMoTimer = 0;
    this.clearAimedTargets();
    this.world.restoreSnapshot(snap);
    this.cutsRemaining = snap.cutsRemaining;
    this.cutsMade = snap.cutsMade;
    this.shredder.setClearedArea(snap.clearedArea);
    this.tools.armLaser(false);
    this.settleTimer = 0;
    this.phase = 'playing';
    this.sound.playClick();
    this.broadcastHud(true);
    return true;
  }

  public useBlower(): boolean {
    if (this.phase !== 'playing' && this.phase !== 'settling') return false;
    this.tools.triggerBlower(this.world);
    this.addScreenShake(9);
    this.sound.playBlowerGust();
    // Give physics extra settling window if player triggered blower at 0 cuts
    if (this.phase === 'settling') {
      this.settleTimer = 0;
    }
    this.broadcastHud(true);
    return true;
  }

  public toggleLaserArm(): boolean {
    if (this.phase !== 'playing' && this.phase !== 'settling') return false;
    this.tools.armLaser(!this.tools.laserArmed);
    if (this.tools.laserArmed && this.phase === 'settling') {
      this.phase = 'playing';
      this.settleTimer = 0;
    }
    this.sound.playClick();
    this.broadcastHud(true);
    return this.tools.laserArmed;
  }

  public showToast(msg: string, duration = 1.6): void {
    this.toastText = msg;
    this.toastTimer = duration;
    this.broadcastHud(true);
  }

  public addScreenShake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.shakeIntensity = Math.min(14, Math.max(this.shakeIntensity, amount));
  }

  private update(dtSec: number): void {
    this.timeSec += dtSec;

    if (this.toastTimer > 0) {
      this.toastTimer -= dtSec;
      if (this.toastTimer <= 0) {
        this.toastText = null;
        this.broadcastHud(true);
      }
    }

    // Update slash visuals even during hitstop
    for (let i = this.slashEffects.length - 1; i >= 0; i--) {
      this.slashEffects[i].timer -= dtSec;
      if (this.slashEffects[i].timer <= 0) {
        this.slashEffects.splice(i, 1);
      }
    }

    // Update screen shake
    if (this.shakeIntensity > 0.1) {
      this.shakeOffset.x = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeOffset.y = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.001, dtSec);
    } else {
      this.shakeIntensity = 0;
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }

    if (this.phase === 'paused' || this.phase === 'menu') {
      this.particles.update(dtSec);
      return;
    }

    // Sequential sweeping blade cuts on juicyRelease levels (unscaled dtSec for snappy cascade!)
    if (this.pendingSweepCuts.length > 0 && (this.phase === 'playing' || this.phase === 'settling')) {
      for (let i = this.pendingSweepCuts.length - 1; i >= 0; i--) {
        const q = this.pendingSweepCuts[i];
        q.delay -= dtSec;
        if (q.delay <= 0) {
          this.pendingSweepCuts.splice(i, 1);
          const liveMeta = this.world.dynamicMeta.get(q.body.id);
          if (liveMeta && !liveMeta.shredded) {
            const worldVerts = localToWorld(liveMeta.localVertices, q.body.position, q.body.angle);
            const freshRes = sliceConvexPolygon(worldVerts, q.cutStart, q.effectiveEnd) ?? q.fallbackResult;
            this.performSingleBodySplit(
              q.body,
              liveMeta,
              freshRes,
              q.cutDir,
              q.isLaser,
              q.isJuicyRelease,
              q.minSliverRatio,
              q.comboIndex
            );
            this.world.wakeNearCut(q.cutStart, q.effectiveEnd, q.isLaser ? 170 : 120);
          }
        }
      }
    }

    // Hitstop micro-freeze (16ms–36ms juicy impact pause)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dtSec);
      this.particles.update(dtSec * 0.25);
      return;
    }

    // Micro slow-mo savor (0.18s @ 0.42x) strictly on juicyRelease 3+ combos!
    let simScale = 1.0;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dtSec);
      simScale = 0.42;
    }

    // Fixed Timestep (1/60s) Physics Simulation
    this.accumulator += dtSec * simScale;
    let substeps = 0;
    while (this.accumulator >= FIXED_DT_SEC && substeps < 4) {
      this.accumulator -= FIXED_DT_SEC;
      substeps++;
      this.fixedStep(FIXED_DT_SEC);
    }

    this.particles.update(dtSec * (simScale < 1 ? 0.65 : 1));

    if (this.timeSec - this.lastHudBroadcast > 0.08) {
      this.broadcastHud(false);
    }
  }

  private fixedStep(dtSec: number): void {
    this.tools.update(this.world, dtSec);
    this.world.step(dtSec);
    this.shredder.update(this.world, dtSec);
    this.hopper.update(this.world, dtSec, this.cutsMade);

    // DDA pity >= 7 fails: subtle invisible gust 1.5s after first cut
    if (this.ddaGustTimer > 0) {
      this.ddaGustTimer -= dtSec;
      if (this.ddaGustTimer <= 0) {
        this.tools.applyGentleDDAGust(this.world);
      }
    }

    // Check victory condition (90% or DDA pity threshold)
    if ((this.phase === 'playing' || this.phase === 'settling') && this.shredder.isWinReached()) {
      this.winDelayTimer += dtSec;
      // Short 0.48s celebration anticipation so avalanche keeps pouring cleanly before victory modal
      if (this.winDelayTimer >= 0.48) {
        this.phase = 'won';
        this.particles.emitVictoryConfetti();
        this.sound.playVictory();
        this.broadcastHud(true);
        this.callbacks.onLevelWon(
          this.currentLevel,
          this.cutsRemaining,
          this.shredder.getProgressPercent()
        );
      }
      return;
    }

    // Check end-of-cuts settling -> Near-Miss / Revive screen
    if (this.phase === 'settling') {
      this.settleTimer += dtSec;
      const settled = this.world.isSettled(0.32);
      if ((settled && this.settleTimer >= 0.95) || this.settleTimer >= 4.2) {
        if (this.shredder.isWinReached()) {
          this.phase = 'won';
          this.particles.emitVictoryConfetti();
          this.sound.playVictory();
          this.broadcastHud(true);
          this.callbacks.onLevelWon(
            this.currentLevel,
            this.cutsRemaining,
            this.shredder.getProgressPercent()
          );
        } else {
          this.phase = 'near_miss';
          this.sound.playFail();
          this.broadcastHud(true);
          this.callbacks.onNearMiss(
            this.currentLevel,
            this.shredder.getProgressPercent(),
            this.reviveUsedCount,
            this.freeRvReviveUsed
          );
        }
      }
    }
  }

  /**
   * Executes a player slice from `start` to `end`.
   * Public so automated headless tests can also execute exact cuts!
   */
  public executeSlice(start: Vec2, end: Vec2): {
    slicedCount: number;
    blockedBySteel: boolean;
    hitHardShell: boolean;
    shatteredGlassCount: number;
  } {
    const isLaser = this.tools.laserArmed;
    if (
      (this.phase !== 'playing' && !(isLaser && this.phase === 'settling')) ||
      (!isLaser && this.cutsRemaining <= 0)
    ) {
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false, shatteredGlassCount: 0 };
    }

    const rawDx = end.x - start.x;
    const rawDy = end.y - start.y;
    const rawLen = Math.hypot(rawDx, rawDy);
    if (rawLen < 16) {
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false, shatteredGlassCount: 0 };
    }

    // Super Laser Blade extends edge-to-edge across the ENTIRE screen!
    const extended = isLaser
      ? extendLineToViewport(start, end, WORLD_WIDTH, WORLD_HEIGHT, 16)
      : { start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y } };

    const cutStart = extended.start;
    let effectiveEnd = extended.end;
    const dx = effectiveEnd.x - cutStart.x;
    const dy = effectiveEnd.y - cutStart.y;
    const len = Math.max(1, Math.hypot(dx, dy));

    let blockedBySteel = false;
    const laserSteelHits: Vec2[] = [];
    let shatteredGlassCount = 0;

    // 1. Steel Plates: Normal blade stops with sparks; Laser MELTS STRAIGHT THROUGH!
    if (!isLaser && this.world.steelPlates.length > 0) {
      const steelHit = raycastSteelPlates(cutStart, effectiveEnd, this.world.steelPlates);
      if (steelHit) {
        effectiveEnd = steelHit.point;
        blockedBySteel = true;
        steelHit.plate.sparkFlash = 0.14;
        this.particles.emitSteelSparks(steelHit.point, { x: dx / len, y: dy / len });
        this.sound.playSteelClank();
        this.addScreenShake(4.5);
      }
    } else if (isLaser && this.world.steelPlates.length > 0) {
      for (const plate of this.world.steelPlates) {
        const hit = segmentPolygonHitPoint(cutStart, effectiveEnd, plate.body.vertices);
        if (hit) {
          plate.sparkFlash = 0.28;
          laserSteelHits.push(hit);
          this.particles.emitSteelSparks(hit, { x: dx / len, y: dy / len });
        }
      }
    }

    // 2. Find all intersecting dynamic bodies along (cutStart -> effectiveEnd)
    const snapshot = this.world.takeSnapshot(
      this.cutsRemaining,
      this.cutsMade,
      this.shredder.clearedArea
    );

    // Super Laser Blade shatters any unbroken Glass Wall it crosses!
    if (isLaser && this.world.glassWalls.length > 0) {
      for (const glass of this.world.glassWalls) {
        if (glass.broken) continue;
        const hit = segmentPolygonHitPoint(cutStart, effectiveEnd, glass.body.vertices);
        if (hit) {
          shatteredGlassCount++;
          this.world.shatterGlassWall(glass, hit, { x: (dx / len) * 6, y: (dy / len) * 6 });
        }
      }
    }

    // 1.5 Check Rope Snipping (supports cutting ropes cleanly with any normal swipe or laser!)
    const snippedRopes = this.world.snipRopes(cutStart, effectiveEnd);
    if (snippedRopes.length > 0) {
      this.sound.playRopeSnip();
      for (const s of snippedRopes) {
        this.particles.emitRopeSnip(s.cutPoint);
      }
      this.addScreenShake(2.2);
    }

    const targetsToSlice: Array<{
      body: Matter.Body;
      meta: ReturnType<PhysicsWorld['dynamicMeta']['get']>;
      result: NonNullable<ReturnType<typeof sliceConvexPolygon>>;
    }> = [];

    let hitHardShell = false;
    let crackedFrozenCount = 0;

    for (const body of [...this.world.dynamicBodies]) {
      const meta = this.world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;

      if (meta.shape === 'circle' || meta.type === 'hazard' || meta.type === 'tnt') {
        const hitPt = segmentIntersectsCircle(
          cutStart,
          effectiveEnd,
          body.position,
          meta.radius || Math.max(meta.texExtents.x, meta.texExtents.y)
        );
        if (hitPt && (meta.type === 'iron_core' || meta.type === 'hazard')) {
          this.sound.playSteelClank();
          this.particles.emitSteelSparks(hitPt, { x: dx / len, y: dy / len });
        }
        continue;
      }

      const worldVerts = localToWorld(meta.localVertices, body.position, body.angle);
      const sliceRes = sliceConvexPolygon(worldVerts, cutStart, effectiveEnd);
      if (!sliceRes) continue;

      // Hard shell deflection (unless Super Laser Blade!)
      if (meta.type === 'hard_shell' && !isLaser) {
        hitHardShell = true;
        meta.wobbleTimer = 0.12;
        this.sound.playHardShellThud();
        continue;
      }

      // Frozen shell: first normal cut cracks it; 2nd cut (or Super Laser Blade) splits it!
      if (meta.type === 'frozen_shell' && meta.cracks === 0 && !isLaser) {
        meta.cracks = 1;
        meta.flashTimer = 0.04;
        crackedFrozenCount++;
        this.particles.emitSliceConfetti(sliceRes.cutA, sliceRes.cutB, ['#FFFFFF', '#A7ECFF'], false);
        this.sound.playGlassShatter();
        continue;
      }

      targetsToSlice.push({ body, meta, result: sliceRes });
    }

    // Emit vivid 0.34s skin-styled slash arc (or blazing 0.42s full-screen Super Laser beam!)
    this.slashEffects.push({
      start: { x: cutStart.x, y: cutStart.y },
      end: { x: effectiveEnd.x, y: effectiveEnd.y },
      timer: isLaser ? 0.42 : 0.34,
      duration: isLaser ? 0.42 : 0.34,
      isLaser,
      blockedAt: blockedBySteel ? effectiveEnd : undefined,
      trailColor: this.activeSkin.glowColor,
      secondaryColor: this.activeSkin.secondaryColor,
      trailStyle: this.activeSkin.trailStyle,
      steelHits: laserSteelHits.length > 0 ? laserSteelHits : undefined,
    });

    // Always emit skin trail signature particles on swipe so equipped blade feels unmistakably alive!
    if (isLaser) {
      this.particles.emitLaserBeamBurst(cutStart, effectiveEnd);
    } else {
      this.particles.emitSkinSlashParticles(cutStart, effectiveEnd, this.activeSkin);
    }

    const didHitAnything =
      snippedRopes.length > 0 ||
      targetsToSlice.length > 0 ||
      crackedFrozenCount > 0 ||
      shatteredGlassCount > 0 ||
      laserSteelHits.length > 0 ||
      blockedBySteel ||
      hitHardShell;

    if (!didHitAnything) {
      // Swiping empty air doesn't waste a cut or a Laser charge!
      this.sound.playWhoosh(false);
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false, shatteredGlassCount: 0 };
    }

    // Commit Undo snapshot; Super Laser is a FREE bonus super-cut (never drains cutsRemaining!)
    this.tools.pushSnapshot(snapshot);
    if (isLaser) {
      this.tools.consumeLaser();
    } else {
      this.cutsRemaining = Math.max(0, this.cutsRemaining - 1);
    }
    this.cutsMade++;

    this.sound.playWhoosh(isLaser);

    if (isLaser) {
      const midX = (start.x + end.x) * 0.5;
      const midY = (start.y + end.y) * 0.5;
      this.particles.emitFloatingText(i18n.t('laserPierce'), midX, Math.max(120, midY - 28), {
        color: '#FF1E8E',
        fontSize: 24,
      });
    } else if (blockedBySteel && targetsToSlice.length === 0 && snippedRopes.length === 0) {
      this.showToast(i18n.t('blockedBySteel'), 1.5);
    } else if (hitHardShell && targetsToSlice.length === 0 && snippedRopes.length === 0) {
      this.showToast(i18n.t('hardShellDeflect'), 1.5);
    } else if (crackedFrozenCount > 0 && targetsToSlice.length === 0 && snippedRopes.length === 0) {
      this.showToast(i18n.t('iceCracked'), 1.3);
    }

    // 3. Perform Polygon Splitting + Sliver Auto-Dissolve (Iron Law 3)
    const isJuicyRelease = Boolean(this.currentLevel.juicyRelease);
    const minSliverRatio = 0.03 * this.dda.sliverAreaScale * (isLaser ? 1.8 : 1.0);
    const cutDir = { x: dx / len, y: dy / len };

    // Sort targets along blade sweep direction (cutStart -> effectiveEnd)
    targetsToSlice.sort((a, b) => {
      const ta = (a.body.position.x - cutStart.x) * cutDir.x + (a.body.position.y - cutStart.y) * cutDir.y;
      const tb = (b.body.position.x - cutStart.x) * cutDir.x + (b.body.position.y - cutStart.y) * cutDir.y;
      return ta - tb;
    });

    const slicedCount = targetsToSlice.length;

    if (isJuicyRelease && slicedCount >= 2) {
      // Fruit-Ninja sweeping sequential cut (75–110ms cascade!) strictly on juicyRelease levels
      const totalSweepSec = Math.min(0.11, Math.max(0.068, (slicedCount - 1) * 0.022));
      const stepSec = totalSweepSec / (slicedCount - 1);

      targetsToSlice.forEach((item, idx) => {
        if (!item.meta) return;
        if (idx === 0) {
          this.performSingleBodySplit(
            item.body,
            item.meta,
            item.result,
            cutDir,
            isLaser,
            true,
            minSliverRatio,
            0
          );
        } else {
          this.pendingSweepCuts.push({
            delay: idx * stepSec,
            body: item.body,
            meta: item.meta,
            fallbackResult: item.result,
            cutStart: { x: cutStart.x, y: cutStart.y },
            effectiveEnd: { x: effectiveEnd.x, y: effectiveEnd.y },
            cutDir,
            isLaser,
            isJuicyRelease: true,
            minSliverRatio,
            comboIndex: idx,
          });
        }
      });
    } else {
      // Crisp immediate split on regular puzzle levels (clean, zero splatter/slow-mo clutter!)
      targetsToSlice.forEach((item, idx) => {
        if (!item.meta) return;
        this.performSingleBodySplit(
          item.body,
          item.meta,
          item.result,
          cutDir,
          isLaser,
          isJuicyRelease,
          minSliverRatio,
          idx
        );
      });
    }

    // 4. Hitstop, Micro Slow-Mo & Combo Juice
    if (isLaser) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.036);
      this.addScreenShake(8.5);
    } else if (slicedCount >= 3) {
      this.hitstopTimer = 0.024; // crisp 24ms Hitstop
      if (isJuicyRelease) {
        this.slowMoTimer = 0.18; // 0.18s @ 0.42x savor strictly on juicyRelease levels!
      }
      this.addScreenShake(Math.min(7.5, 2.5 + slicedCount * 0.75));
      const midX = (start.x + effectiveEnd.x) * 0.5;
      const midY = (start.y + effectiveEnd.y) * 0.5;
      this.particles.emitFloatingText(
        isJuicyRelease ? `JUICY ×${slicedCount}!` : `COMBO ×${slicedCount}!`,
        midX,
        Math.max(115, midY - 24),
        {
          color: isJuicyRelease ? '#FF385C' : '#00D4FF',
          fontSize: isJuicyRelease ? 27 : 24,
        }
      );
    } else if (slicedCount > 0) {
      // Tactile 16ms blade-bite hitstop even on 1–2 block cuts!
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.016);
      this.addScreenShake(2.4);
    }

    // 5. Localized wakeup + trigger delayed hydraulic walls + DDA pity gust
    this.world.wakeNearCut(cutStart, effectiveEnd, isLaser ? 170 : 110);
    this.world.triggerSqueezeWalls(this.cutsMade);

    if (this.cutsMade === 1 && this.dda.autoGustAfterFirstCut) {
      this.ddaGustTimer = 1.5;
    }

    // 6. If out of cuts, enter settling phase to let avalanche finish pouring in
    if (this.cutsRemaining <= 0) {
      this.phase = 'settling';
      this.settleTimer = 0;
    }

    this.broadcastHud(true);
    return { slicedCount, blockedBySteel, hitHardShell, shatteredGlassCount };
  }

  private performSingleBodySplit(
    body: Matter.Body,
    meta: SliceBodyMeta,
    result: NonNullable<ReturnType<typeof sliceConvexPolygon>>,
    cutDir: Vec2,
    isLaser: boolean,
    isJuicyRelease: boolean,
    minSliverRatio: number,
    comboIndex: number
  ): void {
    this.world.removeDynamicBody(body);

    // Super Laser delivers 2.4x thermal shockwave; juicyRelease adds brisk fruit-pop recoil!
    const sepMag = isLaser ? 1.55 : isJuicyRelease ? 0.85 : 0.68;
    const spinMag = isLaser ? 0.14 : isJuicyRelease ? 0.12 : 0.08;
    const halves = [
      { poly: result.posPoly, area: result.posArea, sign: 1 },
      { poly: result.negPoly, area: result.negArea, sign: -1 },
    ];

    for (const half of halves) {
      const minArea = Math.max(isLaser ? 220 : 125, meta.originalArea * minSliverRatio);
      const thickness = computeMinThickness(half.poly);
      const isSliver = half.area < minArea || thickness < (isLaser ? 7.5 : 5.5);

      if (isSliver) {
        // Iron Law 3: Auto-dissolve micro-slivers & credit progress immediately!
        const c = polygonCentroid(half.poly);
        if (meta.isTarget) {
          this.shredder.creditSliverArea(half.area, c);
        }
        const localV = half.poly.map((v) => ({ x: v.x - c.x, y: v.y - c.y }));
        this.particles.addSliverDissolve({
          x: c.x,
          y: c.y,
          angle: 0,
          localVertices: localV,
          color: isLaser ? '#FF1E8E' : meta.colors[0] || COLORS.orange,
          timer: 0.25,
          duration: 0.25,
        });
      } else {
        this.world.spawnSlicedPiece(
          half.poly,
          body,
          meta,
          result.cutA,
          result.cutB,
          {
            x: result.normal.x * half.sign * sepMag,
            y: result.normal.y * half.sign * sepMag - (isLaser ? 0.35 : 0.18),
          },
          half.sign * spinMag
        );
      }
    }

    // Material-aware Foley + marimba pentatonic combo + juice splash (juicyRelease) or clean confetti
    const isMulti = meta.type === 'multi_layer';
    const juiceColor = getFruitJuiceColor(meta.fruitKind, meta.colors[0] || COLORS.orange);

    if (isJuicyRelease) {
      const midPos = {
        x: (result.cutA.x + result.cutB.x) * 0.5,
        y: (result.cutA.y + result.cutB.y) * 0.5,
      };
      this.particles.emitJuicyDroplets(
        result.cutA,
        result.cutB,
        cutDir,
        [juiceColor, meta.colors[0], '#FFFFFF'],
        isMulti || isLaser
      );
      this.particles.emitJuiceSplat(midPos, cutDir, juiceColor, isMulti ? 1.15 : 0.95);
    } else {
      this.particles.emitSliceConfetti(result.cutA, result.cutB, meta.colors, isMulti || isLaser);
    }
    this.sound.playSlicePop(comboIndex, isMulti, meta.theme, this.activeSkin.trailStyle);
  }

  private render(): void {
    if (!this.currentLevel) return;
    const showGuide =
      this.phase === 'playing' &&
      this.cutsMade === 0 &&
      Boolean(this.currentLevel.tutorialGuide) &&
      (this.currentLevel.id <= 7 ||
        [11, 12, 14, 16, 17].includes(this.currentLevel.id) ||
        this.dda.showGuideHint);

    this.renderer.render({
      world: this.world,
      level: this.currentLevel,
      shredder: this.shredder,
      hopper: this.hopper,
      particles: this.particles,
      dragStart: this.dragStart,
      dragEnd: this.dragEnd,
      laserArmed: this.tools.laserArmed,
      slashEffects: this.slashEffects,
      activeSkin: this.activeSkin,
      blowerTimer: this.tools.blowerActiveTimer,
      shakeOffset: this.shakeOffset,
      timeSec: this.timeSec,
      debugMode: this.debugMode,
      showTutorialGuide: showGuide,
      tutorialGuide: this.currentLevel.tutorialGuide,
      tutorialLang: i18n.getLang(),
    });
  }

  private broadcastHud(force: boolean): void {
    if (!this.currentLevel) return;
    if (!force && this.timeSec - this.lastHudBroadcast < 0.08) return;
    this.lastHudBroadcast = this.timeSec;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      levelId: this.currentLevel.id,
      levelName:
        i18n.getLang() === 'zh'
          ? this.currentLevel.name
          : this.currentLevel.nameEn ?? this.currentLevel.name,
      difficulty: this.currentLevel.difficulty,
      juicyRelease: Boolean(this.currentLevel.juicyRelease),
      winRule: this.currentLevel.winRule ?? 'percent',
      progressPercent: this.shredder.getProgressPercent(),
      winPercent: this.shredder.winThresholdPercent,
      cutsRemaining: this.cutsRemaining,
      maxCuts: this.maxCuts,
      cutsMade: this.cutsMade,
      offscreenCount: this.hopper.offscreenCount,
      laserArmed: this.tools.laserArmed,
      canUndo: this.tools.canUndo(),
      reviveUsedCount: this.reviveUsedCount,
      freeRvReviveUsed: this.freeRvReviveUsed,
      streakBuff: this.streakBuff,
      toastText: this.toastText,
    });
  }

  private clearAimedTargets(): void {
    for (const meta of this.world.dynamicMeta.values()) {
      meta.isAimed = false;
    }
  }

  private updateAimedTargets(): void {
    if (!this.dragStart || !this.dragEnd) {
      this.clearAimedTargets();
      return;
    }
    if (Math.hypot(this.dragEnd.x - this.dragStart.x, this.dragEnd.y - this.dragStart.y) < 10) {
      this.clearAimedTargets();
      return;
    }

    const isLaser = this.tools.laserArmed;
    const seg = isLaser
      ? extendLineToViewport(this.dragStart, this.dragEnd, WORLD_WIDTH, WORLD_HEIGHT, 12)
      : { start: this.dragStart, end: this.dragEnd };

    let activeEnd = seg.end;
    if (!isLaser && this.world.steelPlates.length > 0) {
      const steelHit = raycastSteelPlates(seg.start, seg.end, this.world.steelPlates);
      if (steelHit) activeEnd = steelHit.point;
    }

    for (const body of this.world.dynamicBodies) {
      const meta = this.world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      if (meta.shape === 'circle' || (meta.type === 'hard_shell' && !isLaser)) {
        meta.isAimed = false;
        continue;
      }
      const worldVerts = localToWorld(meta.localVertices, body.position, body.angle);
      meta.isAimed = Boolean(sliceConvexPolygon(worldVerts, seg.start, activeEnd));
    }
  }

  private toWorldCoords(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * WORLD_WIDTH;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * WORLD_HEIGHT;
    return {
      x: Math.max(0, Math.min(WORLD_WIDTH, x)),
      y: Math.max(0, Math.min(WORLD_HEIGHT, y)),
    };
  }

  private bindInputEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.phase !== 'playing' || (this.cutsRemaining <= 0 && !this.tools.laserArmed)) return;
      if (this.pointerId !== null) return;
      e.preventDefault();
      this.pointerId = e.pointerId;
      this.canvas.setPointerCapture?.(e.pointerId);
      const pt = this.toWorldCoords(e.clientX, e.clientY);
      this.dragStart = pt;
      this.dragEnd = pt;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.pointerId !== e.pointerId || !this.dragStart) return;
      e.preventDefault();
      this.dragEnd = this.toWorldCoords(e.clientX, e.clientY);
      this.updateAimedTargets();
    });

    const finishDrag = (e: PointerEvent) => {
      if (this.pointerId !== e.pointerId) return;
      e.preventDefault();
      const start = this.dragStart;
      const end = this.toWorldCoords(e.clientX, e.clientY);
      this.pointerId = null;
      this.dragStart = null;
      this.dragEnd = null;
      this.clearAimedTargets();
      if (start) {
        this.executeSlice(start, end);
      }
    };

    this.canvas.addEventListener('pointerup', finishDrag);
    this.canvas.addEventListener('pointercancel', () => {
      this.pointerId = null;
      this.dragStart = null;
      this.dragEnd = null;
      this.clearAimedTargets();
    });
  }
}
