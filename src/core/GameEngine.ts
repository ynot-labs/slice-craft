import Matter from 'matter-js';
import {
  COLORS,
  FIXED_DT_SEC,
  KNIFE_SKINS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../theme';
import { i18n } from '../i18n';
import type {
  DDAParameters,
  GamePhase,
  LevelConfig,
  SlashEffect,
  Vec2,
} from '../types';
import { PhysicsWorld } from './PhysicsWorld';
import {
  computeMinThickness,
  localToWorld,
  polygonCentroid,
  raycastSteelPlates,
  segmentIntersectsCircle,
  sliceConvexPolygon,
} from './PolygonSlicer';
import { LevelLoader } from '../gameplay/LevelLoader';
import { ShredderSystem } from '../gameplay/ShredderSystem';
import { HopperTracker } from '../gameplay/HopperTracker';
import { ToolsSystem } from '../gameplay/ToolsSystem';
import { ParticleSystem } from '../juice/ParticleSystem';
import { Renderer } from '../juice/Renderer';
import { SoundSynth } from '../juice/SoundSynth';
import type { StreakBuff } from '../monetization/EconomyManager';

export interface HudSnapshot {
  phase: GamePhase;
  levelId: number;
  levelName: string;
  difficulty: LevelConfig['difficulty'];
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
  private settleTimer = 0;
  private winDelayTimer = 0;
  private ddaGustTimer = -1;

  // Screen shake state
  private shakeIntensity = 0;
  private shakeOffset: Vec2 = { x: 0, y: 0 };

  // Pointer drag state
  private pointerId: number | null = null;
  private dragStart: Vec2 | null = null;
  private dragEnd: Vec2 | null = null;

  // Visual slash arcs
  private slashEffects: SlashEffect[] = [];
  private activeTrailColor: string = COLORS.bladeGlow;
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
    });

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
        this.particles.emitFloatingText(
          i18n.t('glassShattered'),
          impactPoint.x,
          Math.max(120, impactPoint.y - 36),
          { color: '#8EE3FF', fontSize: 18 }
        );
      },
    });

    this.bindInputEvents();
    this.setupCanvasDPR();
  }

  public setSkin(skinId: string): void {
    const skin = KNIFE_SKINS.find((s) => s.id === skinId) ?? KNIFE_SKINS[0];
    this.activeTrailColor = skin.glowColor;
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
    this.shredder.reset(metrics.totalTargetArea, dda.winPercent);
    this.hopper.reset(level.hopperHeight > 0, metrics.initialOffscreenCount);
    this.tools.reset();
    this.particles.clear();

    this.maxCuts = level.maxCuts + streakBuff.extraCuts;
    this.cutsRemaining = this.maxCuts;
    this.cutsMade = 0;
    this.reviveUsedCount = 0;
    this.freeRvReviveUsed = false;
    this.hitstopTimer = 0;
    this.settleTimer = 0;
    this.winDelayTimer = 0;
    this.ddaGustTimer = -1;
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
    if (this.phase !== 'playing') return false;
    this.tools.armLaser(!this.tools.laserArmed);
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

    // Hitstop micro-freeze (25ms juicy impact pause)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dtSec);
      this.particles.update(dtSec * 0.25);
      return;
    }

    // Fixed Timestep (1/60s) Physics Simulation
    this.accumulator += dtSec;
    let substeps = 0;
    while (this.accumulator >= FIXED_DT_SEC && substeps < 4) {
      this.accumulator -= FIXED_DT_SEC;
      substeps++;
      this.fixedStep(FIXED_DT_SEC);
    }

    this.particles.update(dtSec);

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
  } {
    if (this.phase !== 'playing' || this.cutsRemaining <= 0) {
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false };
    }

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 16) {
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false };
    }

    const isLaser = this.tools.laserArmed;
    let effectiveEnd = { x: end.x, y: end.y };
    let blockedBySteel = false;

    // 1. Raycast against Steel Plates (unless Laser Blade is active!)
    if (!isLaser && this.world.steelPlates.length > 0) {
      const steelHit = raycastSteelPlates(start, end, this.world.steelPlates);
      if (steelHit) {
        effectiveEnd = steelHit.point;
        blockedBySteel = true;
        steelHit.plate.sparkFlash = 0.14;
        this.particles.emitSteelSparks(steelHit.point, { x: dx / len, y: dy / len });
        this.sound.playSteelClank();
        this.addScreenShake(4.5);
      }
    }

    // 2. Find all intersecting dynamic bodies along (start -> effectiveEnd)
    const snapshot = this.world.takeSnapshot(
      this.cutsRemaining,
      this.cutsMade,
      this.shredder.clearedArea
    );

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

      if (meta.shape === 'circle') {
        const hitPt = segmentIntersectsCircle(start, effectiveEnd, body.position, meta.radius);
        if (hitPt && meta.type === 'iron_core') {
          this.sound.playSteelClank();
          this.particles.emitSteelSparks(hitPt, { x: dx / len, y: dy / len });
        }
        continue;
      }

      const worldVerts = localToWorld(meta.localVertices, body.position, body.angle);
      const sliceRes = sliceConvexPolygon(worldVerts, start, effectiveEnd);
      if (!sliceRes) continue;

      // Hard shell deflection (unless Laser Blade!)
      if (meta.type === 'hard_shell' && !isLaser) {
        hitHardShell = true;
        meta.wobbleTimer = 0.12;
        this.sound.playHardShellThud();
        continue;
      }

      // Frozen shell: first normal cut cracks it; 2nd cut (or Laser Blade) splits it!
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

    // Emit tapered visual blade slash arc
    this.slashEffects.push({
      start: { x: start.x, y: start.y },
      end: effectiveEnd,
      timer: isLaser ? 0.14 : 0.095,
      duration: isLaser ? 0.14 : 0.095,
      isLaser,
      blockedAt: blockedBySteel ? effectiveEnd : undefined,
      trailColor: this.activeTrailColor,
    });

    const didHitAnything =
      targetsToSlice.length > 0 || crackedFrozenCount > 0 || blockedBySteel || hitHardShell;

    if (!didHitAnything) {
      // Swiping empty air doesn't waste a player's cut!
      this.sound.playWhoosh(false);
      return { slicedCount: 0, blockedBySteel: false, hitHardShell: false };
    }

    // Commit Undo snapshot & consume cut!
    this.tools.pushSnapshot(snapshot);
    if (isLaser) this.tools.consumeLaser();
    this.cutsRemaining = Math.max(0, this.cutsRemaining - 1);
    this.cutsMade++;

    this.sound.playWhoosh(isLaser);

    if (blockedBySteel && targetsToSlice.length === 0) {
      this.showToast(i18n.t('blockedBySteel'), 1.5);
    } else if (hitHardShell && targetsToSlice.length === 0) {
      this.showToast(i18n.t('hardShellDeflect'), 1.5);
    } else if (crackedFrozenCount > 0 && targetsToSlice.length === 0) {
      this.showToast(i18n.t('iceCracked'), 1.3);
    }

    // 3. Perform Polygon Splitting + Sliver Auto-Dissolve (Iron Law 3)
    const minSliverRatio = 0.03 * this.dda.sliverAreaScale;
    let slicedCount = 0;

    for (const item of targetsToSlice) {
      const { body, meta, result } = item;
      if (!meta) continue;
      slicedCount++;

      this.world.removeDynamicBody(body);

      const sepMag = 0.65;
      const halves = [
        { poly: result.posPoly, area: result.posArea, sign: 1 },
        { poly: result.negPoly, area: result.negArea, sign: -1 },
      ];

      for (const half of halves) {
        const minArea = Math.max(125, meta.originalArea * minSliverRatio);
        const thickness = computeMinThickness(half.poly);
        const isSliver = half.area < minArea || thickness < 5.5;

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
            color: meta.colors[0] || COLORS.orange,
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
              y: result.normal.y * half.sign * sepMag - 0.15,
            }
          );
        }
      }

      // Directional confetti burst & ASMR material-aware Foley + marimba pentatonic combo
      const isMulti = meta.type === 'multi_layer';
      this.particles.emitSliceConfetti(result.cutA, result.cutB, meta.colors, isMulti);
      this.sound.playSlicePop(slicedCount - 1, isMulti, meta.theme);
    }

    // 4. Hitstop & Combo Juice when slicing >= 3 blocks in one slash!
    if (slicedCount >= 3) {
      this.hitstopTimer = 0.025; // crisp 25ms Hitstop
      this.addScreenShake(Math.min(7, 2.5 + slicedCount * 0.7));
      const midX = (start.x + effectiveEnd.x) * 0.5;
      const midY = (start.y + effectiveEnd.y) * 0.5;
      this.particles.emitFloatingText(`COMBO ×${slicedCount}!`, midX, Math.max(115, midY - 24), {
        color: '#00D4FF',
        fontSize: 24,
      });
    } else if (slicedCount > 0) {
      this.addScreenShake(2.2);
    }

    // 5. Localized wakeup + trigger delayed hydraulic walls + DDA pity gust
    this.world.wakeNearCut(start, effectiveEnd, 110);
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
    return { slicedCount, blockedBySteel, hitHardShell };
  }

  private render(): void {
    if (!this.currentLevel) return;
    const showGuide =
      this.phase === 'playing' &&
      this.cutsMade === 0 &&
      Boolean(this.currentLevel.tutorialGuide) &&
      (this.currentLevel.id <= 7 || this.currentLevel.id === 16 || this.dda.showGuideHint);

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
      activeTrailColor: this.activeTrailColor,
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
      if (this.phase !== 'playing' || this.cutsRemaining <= 0) return;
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
    });

    const finishDrag = (e: PointerEvent) => {
      if (this.pointerId !== e.pointerId) return;
      e.preventDefault();
      const start = this.dragStart;
      const end = this.toWorldCoords(e.clientX, e.clientY);
      this.pointerId = null;
      this.dragStart = null;
      this.dragEnd = null;
      if (start) {
        this.executeSlice(start, end);
      }
    };

    this.canvas.addEventListener('pointerup', finishDrag);
    this.canvas.addEventListener('pointercancel', () => {
      this.pointerId = null;
      this.dragStart = null;
      this.dragEnd = null;
    });
  }
}
