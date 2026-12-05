import Matter from 'matter-js';
import { SHREDDER_KILL_Y, SHREDDER_TOP_Y, WORLD_WIDTH } from '../theme';
import type { PhysicsWorld } from '../core/PhysicsWorld';
import type { Vec2 } from '../types';

export interface ShredderCallbacks {
  onShredPiece?: (pos: Vec2, color: string, area: number, isTarget: boolean) => void;
  onAggregatedPopup?: (percentGain: number, count: number, pos: Vec2) => void;
}

export class ShredderSystem {
  public totalTargetArea = 1;
  public clearedArea = 0;
  public winThresholdPercent = 90;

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

  public reset(totalTargetArea: number, winThresholdPercent = 90): void {
    this.totalTargetArea = Math.max(1, totalTargetArea);
    this.clearedArea = 0;
    this.winThresholdPercent = winThresholdPercent;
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
    const raw = (this.clearedArea / this.totalTargetArea) * 100;
    return Math.min(100, Math.max(0, raw));
  }

  public isWinReached(): boolean {
    return this.getProgressPercent() >= this.winThresholdPercent - 0.05;
  }

  public update(world: PhysicsWorld, dtSec: number): void {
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
      if (this.aggWindowTimer <= 0 && this.aggAreaGain > 0) {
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

      // Vortex suction zone near bottom shredder mouth (Y = 615..695)
      if (py > 615 && py < SHREDDER_KILL_Y + 20) {
        if (body.isSleeping) Matter.Sleeping.set(body, false);
        const centerPull = (WORLD_WIDTH * 0.5 - px) * 0.00018 * body.mass;
        const downPull = 0.0024 * body.mass;
        Matter.Body.applyForce(body, body.position, {
          x: centerPull,
          y: downPull,
        });
      }

      // Destroy when center crosses shredder teeth (Y >= 695) or falls far off-screen
      if (py >= SHREDDER_KILL_Y || px < -140 || px > WORLD_WIDTH + 140 || py > 820) {
        meta.shredded = true;
        toRemove.push(body);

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
          { x: Math.max(95, Math.min(WORLD_WIDTH - 95, px)), y: SHREDDER_TOP_Y + 8 },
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
