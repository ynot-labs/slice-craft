import type { PhysicsWorld } from '../core/PhysicsWorld';

export interface PeekingBlockInfo {
  x: number;
  w: number;
  color: string;
  angle: number;
  peekPx: number;
}

/**
 * Tracks off-screen hopper blocks (Y < 0) to render the top pressure pill (`▼ N`),
 * top-edge 12% peeking colorful blocks, elastic 1.15x drop bounce, and throat-jam pulse.
 */
export class HopperTracker {
  public offscreenCount = 0;
  public hasHopper = false;
  public pillScale = 1;
  public jamPulse = 0;
  public peekingBlocks: PeekingBlockInfo[] = [];

  private prevCount = 0;
  private stagnantTimer = 0;

  public reset(hasHopper: boolean, initialCount: number): void {
    this.hasHopper = hasHopper || initialCount > 0;
    this.offscreenCount = initialCount;
    this.prevCount = initialCount;
    this.pillScale = 1;
    this.jamPulse = 0;
    this.stagnantTimer = 0;
    this.peekingBlocks = [];
  }

  public update(world: PhysicsWorld, dtSec: number, cutsMade: number): void {
    let count = 0;
    let maxSpeedOffscreen = 0;
    const peeking: PeekingBlockInfo[] = [];

    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || !meta.isTarget || meta.shredded) continue;

      if (body.position.y < 0) {
        count++;
        const spd = Math.hypot(body.velocity.x, body.velocity.y);
        if (spd > maxSpeedOffscreen) maxSpeedOffscreen = spd;
      }

      // Blocks crossing or just above the top edge (Y in [-70, 26]) peek into viewport
      if (body.bounds.max.y > -8 && body.bounds.min.y < 14 && body.position.y < 36) {
        peeking.push({
          x: body.position.x,
          w: Math.max(24, body.bounds.max.x - body.bounds.min.x),
          color: meta.colors[0] || '#FF6B2B',
          angle: body.angle,
          peekPx: Math.min(18, Math.max(6, body.bounds.max.y + 8)),
        });
      }
    }

    if (count < this.prevCount && count >= 0) {
      // Elastic 1.15x bounce each time a block slides down into screen
      this.pillScale = 1.18;
      this.stagnantTimer = 0;
    } else if (count > 0 && cutsMade > 0 && maxSpeedOffscreen < 0.35) {
      // Throat jam detected — pulse softly to build tension
      this.stagnantTimer += dtSec;
    } else {
      this.stagnantTimer = 0;
    }

    this.prevCount = count;
    this.offscreenCount = count;
    this.peekingBlocks = peeking;

    // Smoothly spring pillScale back to 1.0
    this.pillScale += (1 - this.pillScale) * Math.min(1, dtSec * 12);

    if (this.stagnantTimer > 0.7 && count > 0) {
      this.jamPulse = (this.jamPulse + dtSec * 5.2) % (Math.PI * 2);
    } else {
      this.jamPulse = 0;
    }
  }
}
