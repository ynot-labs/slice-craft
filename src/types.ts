import type Matter from 'matter-js';

export type Difficulty = 'normal' | 'hard' | 'super_hard' | 'bonus';

export type LevelArchetype =
  | 'avalanche'
  | 'asmr_carve'
  | 'active_squeeze'
  | 'hopper_overflow'
  | 'contraption_hybrid';

export type ObjectType =
  | 'sliceable'
  | 'multi_layer'
  | 'jelly'
  | 'hard_shell'
  | 'frozen_shell'
  | 'iron_core'
  | 'hazard'
  | 'tnt';

export type WinRule = 'percent' | 'avoid_hazard' | 'golden_core';

export type ObjectShape = 'rect' | 'circle' | 'polygon';

export type WallRole = 'pedestal' | 'funnel' | 'hopper_wall' | 'ramp' | 'guide' | 'bumper' | 'striker';

export interface Vec2 {
  x: number;
  y: number;
}

export interface StaticWallDef {
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg: number;
  friction: number;
  restitution?: number;
  role: WallRole;
}

export interface SteelPlateDef {
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg: number;
}

export interface GlassWallDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg: number;
  breakSpeed: number;
}

export interface PegDef {
  x: number;
  y: number;
  r: number;
}

export interface SeesawDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg?: number;
  friction?: number;
}

export interface WindmillDef {
  id: string;
  x: number;
  y: number;
  bladeLength: number;
  bladeWidth: number;
  angularSpeed: number; // rad/sec (positive = clockwise)
  initialAngleDeg?: number;
}

export interface SqueezeWallDef {
  side: 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg: number;
  targetX: number;
  speed: number;
  maxPressure: number;
  trigger: 'on_start' | 'after_first_cut' | 'after_second_cut';
  centerMounted?: boolean;
}

export type FruitKind =
  | 'watermelon'
  | 'orange'
  | 'kiwi'
  | 'dragonfruit'
  | 'lemon'
  | 'berry'
  | 'cake'
  | 'jelly'
  | 'squishy';

export interface RopeDef {
  id: string;
  anchorX: number;
  anchorY: number;
  /** Matches LevelObjectDef.id of the hanging body */
  targetId: string;
  offsetX?: number;
  offsetY?: number;
  length?: number;
  stiffness?: number;
}

export interface ButtonDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  gateIds: string[];
  color?: string;
}

export interface GateDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg: number;
  /** Offset moved when fully open */
  openDx: number;
  openDy: number;
  speed?: number;
  color?: string;
}

export interface LevelObjectDef {
  id: string;
  type: ObjectType;
  shape: ObjectShape;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  angleDeg: number;
  density: number;
  friction: number;
  restitution: number;
  isTarget: boolean;
  isGoldenCore?: boolean;
  detonateSpeed?: number;
  blastRadius?: number;
  theme: string;
  fruitKind?: FruitKind;
  layers: string[];
  vertices?: Vec2[];
}

export interface TutorialGuideDef {
  from: Vec2;
  to: Vec2;
  calloutTextEn: string;
  calloutTextZh: string;
  calloutPos?: Vec2;
  badge?: string;
}

export interface DesignNotes {
  intendedSolution: string;
  nearMissDesign: string;
  monetizationHook: string;
}

export interface LevelConfig {
  id: number;
  name: string;
  nameEn?: string;
  chapter?: number;
  difficulty: Difficulty;
  archetype: LevelArchetype;
  maxCuts: number;
  winPercent: number;
  winRule?: WinRule;
  hopperHeight: number;
  hintText: string;
  hintTextEn?: string;
  isBenchmark?: boolean;
  /** Designated emotional release / frenzy level: sweeping sequential cut + background juice splatter + micro slow-mo */
  juicyRelease?: boolean;
  /** Enforce exact maxCuts without Win Streak extra-cut bonus (used for pure mastery trial levels) */
  strictCuts?: boolean;
  tutorialGuide?: TutorialGuideDef;
  designNotes?: DesignNotes;
  staticWalls: StaticWallDef[];
  steelPlates: SteelPlateDef[];
  glassWalls: GlassWallDef[];
  pegs: PegDef[];
  seesaws: SeesawDef[];
  windmills?: WindmillDef[];
  squeezeWalls: SqueezeWallDef[];
  ropes?: RopeDef[];
  buttons?: ButtonDef[];
  gates?: GateDef[];
  objects: LevelObjectDef[];
}

/**
 * Metadata attached to each dynamic Matter.Body in Slice Craft.
 * Stored in a WeakMap / Map keyed by body.id for clean TypeScript safety.
 */
export interface SliceBodyMeta {
  uid: string;
  originId: string;
  type: ObjectType;
  shape: ObjectShape;
  isTarget: boolean;
  isGoldenCore?: boolean;
  detonateSpeed?: number;
  blastRadius?: number;
  theme: string;
  fruitKind?: FruitKind;
  /** Mapped Voodoo Scheme 4 high-contrast colors: [outerColor, optionalCoreColor] */
  colors: string[];
  /** Raw colors from JSON */
  rawLayers: string[];
  /** Exact convex polygon vertices in local body coordinates (centroid-relative) */
  localVertices: Vec2[];
  /** Vector from this piece's centroid to the ORIGINAL un-sliced parent's center (local coords) */
  texOriginOffset: Vec2;
  /** Rotation offset from this piece's local frame to the ORIGINAL un-sliced parent's frame (radians) */
  texAngleOffset: number;
  /** Half-extents (rx, ry) of the ORIGINAL un-sliced parent — keeps fruit rinds & cake layers realistically anchored! */
  texExtents: Vec2;
  /** Circle radius if shape === 'circle' */
  radius: number;
  /** Area of this piece in px^2 */
  area: number;
  /** Original un-sliced area of the parent block (for 3% sliver auto-dissolve) */
  originalArea: number;
  /** Remaining hits for frozen_shell (1 = cracked, 0 = intact) */
  cracks: number;
  /** Visual hit-flash timer (seconds, starts at 0.035s) */
  flashTimer: number;
  /** Elastic squash-pop recoil timer after slice (seconds) */
  squashTimer: number;
  /** Random blink & meme-face seed */
  faceSeed: number;
  /** True while player's live aim line intersects this block */
  isAimed: boolean;
  /** Fresh cut edge highlight segment in local coords + fade timer (0.32s) */
  freshCutEdge?: { a: Vec2; b: Vec2; timer: number };
  /** Deflection wobble timer (0.1s) for hard_shell */
  wobbleTimer: number;
  /** Smoothed lateral pressure from squeeze walls (0..1) for zero-clipping squash/stretch */
  lateralPressure: number;
  /** Whether body is currently being dissolved as a sliver */
  dissolving: boolean;
  dissolveTimer: number;
  /** Whether this body has already been shredded */
  shredded: boolean;
  /** Number of times sliced */
  sliceGeneration: number;
}

export interface SqueezeWallRuntime {
  def: SqueezeWallDef;
  body: Matter.Body;
  deflectorBody?: Matter.Body;
  active: boolean;
  pressurized: boolean;
  pressure: number; // 0..maxPressure+
  currentX: number;
  startX: number;
  arrowPhase: number;
  tremorPhase: number;
}

export interface GlassWallRuntime {
  def: GlassWallDef;
  body: Matter.Body;
  broken: boolean;
}

export interface PegRuntime {
  def: PegDef;
  body: Matter.Body;
  loadPulse: number; // 0..1 visual load ring
}

export interface SteelPlateRuntime {
  def: SteelPlateDef;
  body: Matter.Body;
  sparkFlash: number;
}

export interface SeesawRuntime {
  def: SeesawDef;
  body: Matter.Body;
  constraint: Matter.Constraint;
}

export interface WindmillRuntime {
  def: WindmillDef;
  body: Matter.Body;
  angle: number;
}

export interface RopeRuntime {
  def: RopeDef;
  body: Matter.Body;
  constraint: Matter.Constraint;
  snipped: boolean;
  pointBLocal: Vec2;
}

export interface ButtonRuntime {
  def: ButtonDef;
  body: Matter.Body;
  pressed: boolean;
  pressAnim: number; // 0..1 visual depression
}

export interface GateRuntime {
  def: GateDef;
  body: Matter.Body;
  opening: boolean;
  openProgress: number; // 0 (closed) .. 1 (fully open)
}

export type ToolType = 'undo' | 'blower' | 'laser';

export type GamePhase =
  | 'menu'
  | 'playing'
  | 'settling'
  | 'won'
  | 'near_miss'
  | 'lost'
  | 'paused';

export interface SliceLine {
  start: Vec2;
  end: Vec2;
  isLaser: boolean;
}

export type SkinTrailStyle = 'blade' | 'frost' | 'lightning' | 'venom' | 'sakura' | 'prism';

export interface SlashEffect {
  start: Vec2;
  end: Vec2;
  timer: number;
  duration: number;
  isLaser: boolean;
  blockedAt?: Vec2;
  trailColor: string;
  secondaryColor?: string;
  trailStyle?: SkinTrailStyle;
  steelHits?: Vec2[];
}

export interface SliverDissolveEffect {
  x: number;
  y: number;
  angle: number;
  localVertices: Vec2[];
  color: string;
  timer: number;
  duration: number;
}

export interface PhysicsSnapshot {
  cutsRemaining: number;
  cutsMade: number;
  clearedArea: number;
  glassBrokenIds: string[];
  snippedRopeIds?: string[];
  pressedButtonIds?: string[];
  gateStates?: Array<{ id: string; opening: boolean; openProgress: number }>;
  squeezeStates: Array<{ currentX: number; active: boolean; pressure: number }>;
  bodies: Array<{
    position: Vec2;
    angle: number;
    velocity: Vec2;
    angularVelocity: number;
    isSleeping: boolean;
    density: number;
    friction: number;
    restitution: number;
    meta: SliceBodyMeta;
  }>;
}

export interface DDAParameters {
  failCount: number;
  winPercent: number;
  frictionOffset: number;
  glassBreakScale: number;
  sliverAreaScale: number;
  pressureScale: number;
  showGuideHint: boolean;
  autoGustAfterFirstCut: boolean;
}

export interface ValidationResult {
  levelId: number;
  levelName: string;
  passed: boolean;
  ironLawViolations: string[];
  maxInitialSpeed: number;
  maxDisplacement: number;
  earlyShredCount: number;
  overlapPairs: number;
  durationMs: number;
}
