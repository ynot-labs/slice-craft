import { COLORS, WORLD_WIDTH } from '../theme';
import type { SliverDissolveEffect, Vec2 } from '../types';

type ParticleShape = 'square' | 'triangle' | 'spark' | 'shard' | 'ring';

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  vAngle: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  shape: ParticleShape;
}

export interface FloatingText {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  scale: number;
  color: string;
  strokeColor: string;
  fontSize: number;
}

const POOL_SIZE = 160;

/**
 * Zero-GC Object-Pooled Geometric Particle System (Voodoo Scheme 4):
 * - Geometric square/triangle confetti sampled from sliced blocks
 * - 8 elongated #FF8A00 steel sparks
 * - 12 translucent ice-blue glass shards + shockwave ring
 * - Shredder bottom spray chips
 * - Sliver auto-dissolve animations (0.25s)
 * - Aggregated bold outlined floating popups (+24%, COMBO x5!)
 */
export class ParticleSystem {
  private pool: PooledParticle[] = [];
  private cursor = 0;
  public floatingTexts: FloatingText[] = [];
  public sliverDissolves: SliverDissolveEffect[] = [];

  constructor() {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        angle: 0,
        vAngle: 0,
        color: COLORS.orange,
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        gravity: 560,
        drag: 0.98,
        shape: 'square',
      });
    }
  }

  public clear(): void {
    for (const p of this.pool) p.active = false;
    this.floatingTexts = [];
    this.sliverDissolves = [];
  }

  private alloc(): PooledParticle {
    for (let i = 0; i < POOL_SIZE; i++) {
      const idx = (this.cursor + i) % POOL_SIZE;
      if (!this.pool[idx].active) {
        this.cursor = (idx + 1) % POOL_SIZE;
        return this.pool[idx];
      }
    }
    // Recycle oldest slot smoothly under extreme burst
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    return p;
  }

  /**
   * Directional geometric confetti burst along cut line (doubled for multi_layer!)
   */
  public emitSliceConfetti(
    cutA: Vec2,
    cutB: Vec2,
    colors: string[],
    isMultiLayer = false
  ): void {
    const count = isMultiLayer ? 18 : 10;
    const dx = cutB.x - cutA.x;
    const dy = cutB.y - cutA.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;

    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const t = Math.random();
      const side = i % 2 === 0 ? 1 : -1;
      const spread = 85 + Math.random() * 195;
      const tangentPush = (Math.random() - 0.5) * 160;

      p.active = true;
      p.x = cutA.x + dx * t;
      p.y = cutA.y + dy * t;
      p.vx = nx * side * spread + tx * tangentPush;
      p.vy = ny * side * spread + ty * tangentPush - 75;
      p.size = 5 + Math.random() * 7;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 14;
      p.color = colors[i % colors.length] || COLORS.orange;
      p.alpha = 1;
      p.maxLife = 0.48 + Math.random() * 0.34;
      p.life = p.maxLife;
      p.gravity = 620;
      p.drag = 0.97;
      p.shape = i % 3 === 0 ? 'triangle' : 'square';
    }
  }

  /**
   * 8 elongated #FF8A00 metallic sparks at steel plate hit intersection
   */
  public emitSteelSparks(point: Vec2, incomingDir: Vec2): void {
    const baseAngle = Math.atan2(-incomingDir.y, -incomingDir.x);
    for (let i = 0; i < 8; i++) {
      const p = this.alloc();
      const angle = baseAngle + (Math.random() - 0.5) * 1.9;
      const speed = 150 + Math.random() * 240;
      p.active = true;
      p.x = point.x;
      p.y = point.y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 40;
      p.size = 9 + Math.random() * 7;
      p.angle = angle;
      p.vAngle = 0;
      p.color = i % 3 === 0 ? '#FFE047' : COLORS.sparkOrange;
      p.alpha = 1;
      p.maxLife = 0.24 + Math.random() * 0.16;
      p.life = p.maxLife;
      p.gravity = 480;
      p.drag = 0.94;
      p.shape = 'spark';
    }
  }

  /**
   * 12 translucent ice-blue triangular shards + shockwave ring on glass wall shatter
   */
  public emitGlassShatter(center: Vec2, h: number, impactVel: Vec2): void {
    // Shockwave ring
    const ring = this.alloc();
    ring.active = true;
    ring.x = center.x;
    ring.y = center.y;
    ring.vx = 0;
    ring.vy = 0;
    ring.size = 18;
    ring.angle = 0;
    ring.vAngle = 0;
    ring.color = '#8EE3FF';
    ring.alpha = 0.9;
    ring.maxLife = 0.28;
    ring.life = 0.28;
    ring.gravity = 0;
    ring.drag = 1;
    ring.shape = 'ring';

    const pushX = Math.max(80, impactVel.x * 38);
    const pushY = impactVel.y * 22;

    for (let i = 0; i < 12; i++) {
      const p = this.alloc();
      const frac = i / 11 - 0.5;
      p.active = true;
      p.x = center.x + (Math.random() - 0.5) * 14;
      p.y = center.y + frac * h * 0.85;
      p.vx = pushX + (Math.random() - 0.25) * 200;
      p.vy = pushY + (Math.random() - 0.5) * 180 - 60;
      p.size = 9 + Math.random() * 11;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 16;
      p.color = i % 3 === 0 ? '#FFFFFF' : '#8EE3FF';
      p.alpha = 0.85;
      p.maxLife = 0.58 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.gravity = 580;
      p.drag = 0.985;
      p.shape = 'shard';
    }
  }

  /**
   * Bottom shredder colorful chip spray (kept cleanly in bottom 18% zone)
   */
  public emitShredderSpray(pos: Vec2, color: string): void {
    for (let i = 0; i < 6; i++) {
      const p = this.alloc();
      p.active = true;
      p.x = pos.x + (Math.random() - 0.5) * 28;
      p.y = pos.y + 6 + Math.random() * 8;
      p.vx = (Math.random() - 0.5) * 150;
      p.vy = 85 + Math.random() * 150; // spray downward out of shredder rollers
      p.size = 6 + Math.random() * 6;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 16;
      p.color = color;
      p.alpha = 1;
      p.maxLife = 0.35 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.gravity = 520;
      p.drag = 0.98;
      p.shape = i % 2 === 0 ? 'square' : 'triangle';
    }
  }

  /**
   * Victory confetti celebration cannon
   */
  public emitVictoryConfetti(): void {
    const palette = [COLORS.orange, COLORS.cyan, COLORS.magenta, COLORS.lime, COLORS.cautionYellow];
    for (let i = 0; i < 42; i++) {
      const p = this.alloc();
      const fromLeft = i % 2 === 0;
      p.active = true;
      p.x = fromLeft ? 20 : WORLD_WIDTH - 20;
      p.y = 420 + (Math.random() - 0.5) * 80;
      p.vx = (fromLeft ? 1 : -1) * (120 + Math.random() * 260);
      p.vy = -(280 + Math.random() * 280);
      p.size = 6 + Math.random() * 7;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 14;
      p.color = palette[i % palette.length];
      p.alpha = 1;
      p.maxLife = 1.2 + Math.random() * 0.6;
      p.life = p.maxLife;
      p.gravity = 420;
      p.drag = 0.985;
      p.shape = i % 3 === 0 ? 'triangle' : 'square';
    }
  }

  public addSliverDissolve(effect: SliverDissolveEffect): void {
    this.sliverDissolves.push(effect);
    for (let i = 0; i < 4; i++) {
      const p = this.alloc();
      p.active = true;
      p.x = effect.x;
      p.y = effect.y;
      p.vx = (Math.random() - 0.5) * 120;
      p.vy = (Math.random() - 0.5) * 120 - 30;
      p.size = 4 + Math.random() * 3;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = 10;
      p.color = '#FFFFFF';
      p.alpha = 1;
      p.maxLife = 0.25;
      p.life = 0.25;
      p.gravity = 240;
      p.drag = 0.95;
      p.shape = 'square';
    }
  }

  public emitFloatingText(
    text: string,
    x: number,
    y: number,
    opts?: { color?: string; fontSize?: number; subtext?: string }
  ): void {
    this.floatingTexts.push({
      text,
      subtext: opts?.subtext,
      x: Math.max(76, Math.min(WORLD_WIDTH - 76, x)),
      y,
      vy: -54,
      life: 0.9,
      maxLife: 0.9,
      scale: 0.5,
      color: opts?.color ?? '#FFE047',
      strokeColor: '#1E2430',
      fontSize: opts?.fontSize ?? 28,
    });
    if (this.floatingTexts.length > 10) {
      this.floatingTexts.shift();
    }
  }

  public update(dtSec: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dtSec;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.shape === 'ring') {
        p.size += dtSec * 360;
        p.alpha = (p.life / p.maxLife) * 0.8;
        continue;
      }
      p.vy += p.gravity * dtSec;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.angle += p.vAngle * dtSec;
      p.alpha = Math.min(1, (p.life / p.maxLife) * 1.4);
    }

    for (let i = this.sliverDissolves.length - 1; i >= 0; i--) {
      const s = this.sliverDissolves[i];
      s.timer -= dtSec;
      if (s.timer <= 0) {
        this.sliverDissolves.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dtSec;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dtSec;
      ft.vy *= 0.94;
      const progress = 1 - ft.life / ft.maxLife;
      // Elastic pop-in scale
      ft.scale = progress < 0.18 ? 0.55 + (progress / 0.18) * 0.65 : 1.2 - Math.min(0.2, (progress - 0.18) * 0.5);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // 1. Sliver auto-dissolve shrinking polygons
    for (const s of this.sliverDissolves) {
      const t = Math.max(0, s.timer / s.duration);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.scale(t, t);
      ctx.globalAlpha = t;
      ctx.fillStyle = t < 0.45 ? '#FFFFFF' : s.color;
      ctx.beginPath();
      s.localVertices.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Pooled particles
    for (const p of this.pool) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);

      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * (p.life / p.maxLife);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.7, -1.6, p.size * 1.4, 3.2);
      } else if (p.shape === 'shard') {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.65);
        ctx.lineTo(p.size * 0.55, p.size * 0.45);
        ctx.lineTo(-p.size * 0.45, p.size * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (p.shape === 'triangle') {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        const r = p.size * 0.65;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.9, r * 0.75);
        ctx.lineTo(-r * 0.9, r * 0.75);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        const h = p.size * 0.5;
        ctx.fillRect(-h, -h, p.size, p.size);
      }

      ctx.restore();
    }

    // 3. Aggregated 3D extruded arcade art-text popups (Voodoo bold outline + hard shadow, zero blur!)
    for (const ft of this.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale, ft.scale);
      ctx.font = `900 ${ft.fontSize}px "Fredoka", "Outfit", "PingFang SC", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      // Hard 3D extrusion offset shadow
      ctx.fillStyle = ft.strokeColor;
      ctx.fillText(ft.text, 0, 4);

      // Thick dark ink outline + bright art fill
      ctx.lineWidth = 7;
      ctx.strokeStyle = ft.strokeColor;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);

      if (ft.subtext) {
        ctx.font = `800 13px "Fredoka", "Outfit", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle = ft.strokeColor;
        ctx.fillText(ft.subtext, 0, 25);
        ctx.lineWidth = 4;
        ctx.strokeText(ft.subtext, 0, 23);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ft.subtext, 0, 23);
      }
      ctx.restore();
    }
  }
}
