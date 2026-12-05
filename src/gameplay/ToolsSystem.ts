import Matter from 'matter-js';
import { WORLD_WIDTH } from '../theme';
import type { PhysicsWorld } from '../core/PhysicsWorld';
import type { PhysicsSnapshot } from '../types';

/**
 * Manages the 4 core gameplay tools:
 * 1. +2/+3 Cuts (extra cuts via RV / coin revive / Win Streak)
 * 2. Shake / Blower (strong camera shake + directional vortex gust freeing jammed pieces)
 * 3. Laser Blade (arms next cut to slice through steelPlates, hard_shell & frozen_shell)
 * 4. Undo (snapshot stack restoring full physics state before last cut)
 */
export class ToolsSystem {
  public laserArmed = false;
  public blowerActiveTimer = 0;
  public blowerDuration = 0.55;

  private undoStack: PhysicsSnapshot[] = [];
  private readonly maxSnapshots = 12;

  public reset(): void {
    this.laserArmed = false;
    this.blowerActiveTimer = 0;
    this.undoStack = [];
  }

  public pushSnapshot(snapshot: PhysicsSnapshot): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public popSnapshot(): PhysicsSnapshot | null {
    return this.undoStack.pop() ?? null;
  }

  public armLaser(armed: boolean): void {
    this.laserArmed = armed;
  }

  public consumeLaser(): boolean {
    if (!this.laserArmed) return false;
    this.laserArmed = false;
    return true;
  }

  /**
   * Triggers Shake / Blower tool: wakes all blocks, applies strong rhythmic lateral shake +
   * downward funneling gust to dislodge throat jams & edge stragglers.
   */
  public triggerBlower(world: PhysicsWorld): void {
    this.blowerActiveTimer = this.blowerDuration;
    world.wakeAll();

    // Immediate un-jamming jolt
    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      const toCenter = (WORLD_WIDTH * 0.5 - body.position.x) * 0.015;
      const jitterX = (Math.random() - 0.5) * 2.8;
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + toCenter + jitterX,
        y: Math.max(body.velocity.y, 2.2) + 1.8,
      });
      Matter.Body.setAngularVelocity(
        body,
        body.angularVelocity + (Math.random() - 0.5) * 0.14
      );
    }
  }

  /**
   * Subtle invisible directional gust used by DDA pity >= 7 consecutive fails
   * 1.5s after first cut to ensure free players never stay permanently stuck.
   */
  public applyGentleDDAGust(world: PhysicsWorld): void {
    world.wakeAll();
    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || !meta.isTarget || meta.shredded) continue;
      if (body.position.y > 100 && body.position.y < 640) {
        const toCenter = Math.sign(WORLD_WIDTH * 0.5 - body.position.x) * 0.0005 * body.mass;
        Matter.Body.applyForce(body, body.position, {
          x: toCenter,
          y: 0.0014 * body.mass,
        });
      }
    }
  }

  public update(world: PhysicsWorld, dtSec: number): void {
    if (this.blowerActiveTimer <= 0) return;
    this.blowerActiveTimer = Math.max(0, this.blowerActiveTimer - dtSec);

    const wave = Math.sin(this.blowerActiveTimer * 42);
    for (const body of world.dynamicBodies) {
      const meta = world.dynamicMeta.get(body.id);
      if (!meta || meta.shredded) continue;
      if (body.isSleeping) Matter.Sleeping.set(body, false);
      const centerForce = (WORLD_WIDTH * 0.5 - body.position.x) * 0.000045 * body.mass;
      Matter.Body.applyForce(body, body.position, {
        x: centerForce + wave * 0.0016 * body.mass,
        y: 0.0022 * body.mass,
      });
    }
  }
}
