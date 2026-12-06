import type { LevelConfig } from '../types';
import type { PhysicsWorld } from '../core/PhysicsWorld';

export interface LoadedLevelMetrics {
  totalTargetArea: number;
  targetObjectCount: number;
  initialOffscreenCount: number;
}

export class LevelLoader {
  public static parseLevels(raw: unknown): LevelConfig[] {
    if (!Array.isArray(raw)) {
      throw new Error('Invalid levels.json: root must be an array');
    }
    return raw.map((item, idx) => LevelLoader.validateSchema(item, idx));
  }

  public static validateSchema(item: unknown, index: number): LevelConfig {
    if (!item || typeof item !== 'object') {
      throw new Error(`Invalid level at index ${index}`);
    }
    const obj = item as Partial<LevelConfig>;
    if (typeof obj.id !== 'number' || typeof obj.name !== 'string') {
      throw new Error(`Level at index ${index} missing id or name`);
    }
    if (!Array.isArray(obj.objects) || obj.objects.length === 0) {
      throw new Error(`Level ${obj.id} has no objects`);
    }

    return {
      id: obj.id,
      name: obj.name,
      nameEn: obj.nameEn ?? obj.name,
      chapter: obj.chapter ?? Math.ceil(obj.id / 10),
      difficulty: obj.difficulty ?? 'normal',
      archetype: obj.archetype ?? 'avalanche',
      maxCuts: Math.max(1, obj.maxCuts ?? 3),
      winPercent: obj.winPercent ?? 90,
      winRule: obj.winRule ?? 'percent',
      hopperHeight: obj.hopperHeight ?? 0,
      hintText: obj.hintText ?? '',
      hintTextEn: obj.hintTextEn ?? obj.hintText ?? '',
      isBenchmark: Boolean(obj.isBenchmark),
      juicyRelease: Boolean(obj.juicyRelease),
      strictCuts: Boolean(obj.strictCuts),
      tutorialGuide: obj.tutorialGuide,
      designNotes: obj.designNotes,
      staticWalls: Array.isArray(obj.staticWalls) ? obj.staticWalls : [],
      steelPlates: Array.isArray(obj.steelPlates) ? obj.steelPlates : [],
      glassWalls: Array.isArray(obj.glassWalls) ? obj.glassWalls : [],
      pegs: Array.isArray(obj.pegs) ? obj.pegs : [],
      seesaws: Array.isArray(obj.seesaws) ? obj.seesaws : [],
      windmills: Array.isArray(obj.windmills) ? obj.windmills : [],
      squeezeWalls: Array.isArray(obj.squeezeWalls) ? obj.squeezeWalls : [],
      ropes: Array.isArray(obj.ropes) ? obj.ropes : [],
      buttons: Array.isArray(obj.buttons) ? obj.buttons : [],
      gates: Array.isArray(obj.gates) ? obj.gates : [],
      objects: obj.objects,
    };
  }

  public static loadIntoWorld(
    level: LevelConfig,
    world: PhysicsWorld
  ): LoadedLevelMetrics {
    world.clear();

    for (const w of level.staticWalls) {
      world.addStaticWall(w);
    }
    for (const s of level.steelPlates) {
      world.addSteelPlate(s);
    }
    for (const g of level.glassWalls) {
      world.addGlassWall(g);
    }
    for (const p of level.pegs) {
      world.addPeg(p);
    }
    for (const ss of level.seesaws) {
      world.addSeesaw(ss);
    }
    for (const wm of level.windmills ?? []) {
      world.addWindmill(wm);
    }
    for (const sw of level.squeezeWalls) {
      world.addSqueezeWall(sw);
    }
    for (const gt of level.gates ?? []) {
      world.addGate(gt);
    }
    for (const btn of level.buttons ?? []) {
      world.addButton(btn);
    }

    let totalTargetArea = 0;
    let targetObjectCount = 0;
    let initialOffscreenCount = 0;

    level.objects.forEach((def, idx) => {
      const body = world.addLevelObject(def, idx);
      const meta = world.dynamicMeta.get(body.id);
      if (meta && meta.isTarget) {
        totalTargetArea += meta.area;
        targetObjectCount++;
        if (def.y - def.h * 0.5 < 0) {
          initialOffscreenCount++;
        }
      }
    });

    // Attach ropes AFTER dynamic objects exist so constraints bind by targetId
    for (const r of level.ropes ?? []) {
      world.addRope(r);
    }

    return {
      totalTargetArea: Math.max(1, totalTargetArea),
      targetObjectCount,
      initialOffscreenCount,
    };
  }
}
