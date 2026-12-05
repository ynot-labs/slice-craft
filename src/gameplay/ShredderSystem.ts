import Matter from 'matter-js';
import { SHREDDER_TOP_Y, WORLD_WIDTH } from '../theme';
import type { PhysicsWorld } from '../core/PhysicsWorld';
import type { Vec2, WinRule } from '../types';

export interface ShredderCallbacks {
  onShredPiece?: (pos: Vec2, color: string, area: number, isTarget: boolean) => void;
  onAggregatedPopup?: (percentGain: number, count: number, pos: Vec2) => void;
  onHazardShredded?: (pos: Vec2) => void;
  onGoldenCoreShredded?: (pos: Vec2) => void;
}

export class ShredderSystem {
  public totalTargetArea = 1;
  public clearedArea = 0;
  public winThresholdPercent = 90;
  public winRule: WinRule = 'percent';
  public hazardShredded = false;
  public goldenCoreShredded = false;

  // Shredder visual juice states (strictly confined to bottom 18% screen)
  public gearAngle = 0;
  public gearSpeed = 2.6;
  public bounceY = 0;
  public rattleAngle = 0;
  public chompTimer = 0;

  // 0.4s aggregated floating text window (prevents overlapping HUD spam during avalanches)
  private aggWindowTimer = 0;
  private aggAreaGain = 0;
  private aggPieceCount = 0;
  private aggLastX = WORLD_WIDTH * 0.5;

  private callbacks: ShredderCallbacks;

  constructor(callbacks: ShredderCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public reset(totalTargetArea: number, winThresholdPercent = 90, winRule: WinRule = 'percent'): void {
    this.totalTargetArea = Math.max(1, totalTargetArea);
    this.clearedArea = 0;
    this.winThresholdPercent = winThresholdPercent;
    this.winRule = winRule;
    this.hazardShredded = false;
    this.goldenCoreShredded = false;
    this.gearSpeed = 2.6;
    this.bounceY = 0;
    this.rattleAngle = 0;
    this.chompTimer = 0;
    this.aggWindowTimer = 0;
    this.aggAreaGain = 0;
    this.aggPieceCount = 0;
    this.aggLastX = WORLD_WIDTH * 0.5;
  }

  public setClearedArea(area: number): void {
    this.clearedArea = Math.max(0, area);
  }

  public creditSliverArea(area: number, pos: Vec2): void {
    this.clearedArea += area;
    this.aggAreaGain += area;
    this.aggPieceCount++;
    this.aggLastX = Math.max(90, Math.min(WORLD_WIDTH - 90, pos.x));
    if (this.aggWindowTimer <= 0) {
      this.aggWindowTimer = 0.36;
    }
  }

  public getProgressPercent(): number {
    if (this.winRule === 'golden_core') {
      return this.goldenCoreShredded ? 100 : 0;
    }
    const raw = (this.clearedArea / this.totalTargetArea) * 100;
    return Math.min(100, Math.max(0, raw));
  }

  public isWinReached(): boolean {
    if (this.hazardShredded) return false;
    if (this.winRule === 'golden_core') return this.goldenCoreShredded;
    return this.getProgressPercent() >= this.winThresholdPercent - 0.05;
  }

  public update(world: PhysicsWorld, dtSec = 1 / 60): void {
    // Rotate toothed shredder drums
    this.gearAngle += this.gearSpeed * dtSec;
    this.gearSpeed += (2.6 - this.gearSpeed) * Math.min(1, dtSec * 6);

    // Decay chomp bounce & rattle
    if (this.chompTimer > 0) {
      this.chompTimer = Math.max(0, this.chompTimer - dtSec);
      const t = this.chompTimer / 0.14;
      this.bounceY = -3.2 * Math.sin(t * Math.PI);
      this.rattleAngle = Math.sin(t * Math.PI * 3) * ((1.5 * Math.PI) / 180) * t;
    } else {
      this.bounceY = 0;
      this.rattleAngle = 0;
    }

    // Flush 0.4s aggregated floating progress popup
    if (this.aggWindowTimer > 0) {
      this.aggWindowTimer -= dtSec;
      if (this.aggWindowTimer <= 0 && this.aggAreaGain > 0 && this.winRule !== 'golden_core') {
        const pct = Math.max(1, Math.round((this.aggAreaGain / this.totalTargetArea) * 100));
        this.callbacks.onAggregatedPopup?.(pct, this.aggPieceCount, {
          x: this.aggLastX,
          y: SHREDDER_TOP_Y - 14,
        });
        this.aggAreaGain = 0;
        this.aggPieceCount = 0;
      }
    }

    const toRemove: Matter.Body[] = [];

    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;

      const py = body.position.y;
      const px = body.position.x;

      // Prevent Matter.js from prematurely sleeping blocks mid-slide on bottom 32° funnels (zero artificial pull!)
      if (py > 590 && body.isSleeping) {
        Matter.Sleeping.set(body, false);
      }

      const enteredShredderMouth = py >= SHREDDER_TOP_Y + 12 && px >= 10 && px <= WORLD_WIDTH - 10;
      const fellOffscreen = px < -140 || px > WORLD_WIDTH + 140 || py > 820;

      if (enteredShredderMouth || fellOffscreen) {
        meta.shredded = true;
        toRemove.push(body);

        const shredPos = { x: Math.max(95, Math.min(WORLD_WIDTH - 95, px)), y: SHREDDER_TOP_Y + 8 };

        // Hazard entering the shredder mouth triggers instant fail! (Diverting off-side is safe)
        if (meta.type === 'hazard') {
          if (enteredShredderMouth) {
            this.hazardShredded = true;
            this.chompTimer = 0.18;
            this.gearSpeed = 14;
            this.callbacks.onHazardShredded?.(shredPos);
          }
          continue;
        }

        // Golden Star Core entering the shredder triggers instant 100% victory!
        if (meta.isGoldenCore && enteredShredderMouth) {
          this.goldenCoreShredded = true;
          this.clearedArea = this.totalTargetArea;
          this.chompTimer = 0.16;
          this.gearSpeed = 14;
          this.callbacks.onGoldenCoreShredded?.(shredPos);
          this.callbacks.onShredPiece?.(shredPos, '#FFD700', meta.area, true);
          continue;
        }

        if (meta.isTarget) {
          this.clearedArea += meta.area;
          this.aggAreaGain += meta.area;
          this.aggPieceCount++;
          this.aggLastX = Math.max(105, Math.min(WORLD_WIDTH - 105, px));
          if (this.aggWindowTimer <= 0) {
            this.aggWindowTimer = 0.36;
          }
        }

        // Trigger shredder chomp animation
        this.chompTimer = 0.14;
        this.gearSpeed = Math.min(14, this.gearSpeed + 3.2);

        this.callbacks.onShredPiece?.(
          shredPos,
          meta.colors[0] || '#FF6B2B',
          meta.area,
          meta.isTarget
        );
      }
    }

    for (const b of toRemove) {
      world.removeDynamicBody(b);
    }
  }
}
