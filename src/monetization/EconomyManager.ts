import type { DDAParameters, Difficulty, ToolType } from '../types';

const SAVE_KEY = 'slice_craft_economy_v1';

export const ECONOMY_CONFIG = {
  maxLives: 5,
  lifeRegenSeconds: 30 * 60, // 30 min per heart
  dailyHeartRvLimit: 3,
  dailyToolRvLimit: 2,
  refillHeartsCoins: 900,

  // Exact revive pricing ladder from 《百关数值经济、LTV与ROI测算模型》
  revivePrices: [900, 1900, 2900] as const,

  // Tool coin prices
  toolPrices: {
    undo: 400,
    blower: 600,
    laser: 800,
  } as Record<ToolType, number>,

  // Base coin rewards by difficulty
  baseRewards: {
    normal: 35,
    hard: 80,
    super_hard: 120,
    bonus: 150,
  } as Record<Difficulty, number>,
  leftoverCutBonus: 5,

  // IAA Guardrails
  firstInterstitialLevel: 8,
  interstitialCooldownSec: 120,
  postRvInterstitialCooldownSec: 150,

  // Win Streak unlocks at Lv.6
  winStreakUnlockLevel: 6,
  piggyBankPerWin: 150,
  piggyBankCap: 3000,
} as const;

export interface PlayerSaveData {
  currentLevel: number;
  highestUnlocked: number;
  clearedLevels: number[];
  coins: number;
  lives: number;
  lastLifeTimestamp: number;
  infiniteHeartsUntil: number;
  winStreak: number; // 0, 1, 2, 3+
  inventory: Record<ToolType, number>;
  noAdsOwned: boolean;
  piggyCoins: number;
  ownedSkins: string[];
  equippedSkinId: string;
  consecutiveFails: Record<number, number>;
  lastInterstitialAt: number;
  nextInterstitialAllowedAt: number;
  dailyDateKey: string;
  dailyHeartRvUsed: number;
  dailyToolRvUsed: Record<ToolType, number>;
  seenNoAdsOffer: boolean;
  claimedLv16LaserGift: boolean;
  totalBlocksShredded: number;
  /** Best star rating (1-3) achieved per level for D1 mastery replay & Star Chests */
  levelStars: Record<number, number>;
  /** Claimed star milestone thresholds (12, 30, 60, 100, 180) */
  claimedStarMilestones: number[];
  /** 5-day consecutive daily login reward counter (0..5) */
  dailyLoginDay: number;
  /** Date key (YYYY-M-D) when daily login gift was last claimed */
  lastLoginClaimKey: string;
}

export interface StreakBuff {
  tier: 0 | 1 | 2 | 3;
  extraCuts: number;
  freeBlower: number;
  freeLaser: number;
}

export interface StarMilestone {
  stars: number;
  coins: number;
  blower: number;
  laser: number;
}

export const STAR_MILESTONES: StarMilestone[] = [
  { stars: 15, coins: 200, blower: 0, laser: 0 },
  { stars: 36, coins: 0, blower: 0, laser: 1 },
  { stars: 65, coins: 500, blower: 1, laser: 0 },
  { stars: 105, coins: 0, blower: 0, laser: 2 },
  { stars: 150, coins: 1500, blower: 2, laser: 2 },
];

export interface DailyLoginReward {
  day: number;
  coins: number;
  blower: number;
  laser: number;
  skinId?: string;
}

export const DAILY_LOGIN_REWARDS: DailyLoginReward[] = [
  { day: 1, coins: 150, blower: 0, laser: 0 },
  { day: 2, coins: 0, blower: 0, laser: 1 },
  { day: 3, coins: 300, blower: 1, laser: 0 },
  { day: 4, coins: 0, blower: 0, laser: 2 },
  { day: 5, coins: 800, blower: 1, laser: 1, skinId: 'electric_cyan' },
];

const MAX_CAMPAIGN_LEVEL = 65;

export class EconomyManager {
  private state: PlayerSaveData;
  private listeners = new Set<() => void>();

  constructor() {
    this.state = this.load();
    this.tickLifeRegen();
    this.ensureDailyReset();
  }

  private defaultSave(): PlayerSaveData {
    const now = Date.now();
    return {
      currentLevel: 1,
      highestUnlocked: 1,
      clearedLevels: [],
      coins: 0, // Matches currency-pinch model (hits ~670-820 before Lv.14 Hard 900g revive!)
      lives: ECONOMY_CONFIG.maxLives,
      lastLifeTimestamp: now,
      infiniteHeartsUntil: 0,
      winStreak: 0,
      inventory: {
        undo: 1,
        blower: 1,
        laser: 0,
      },
      noAdsOwned: false,
      piggyCoins: 0,
      ownedSkins: ['classic_gold'],
      equippedSkinId: 'classic_gold',
      consecutiveFails: {},
      lastInterstitialAt: 0,
      nextInterstitialAllowedAt: 0,
      dailyDateKey: todayKey(),
      dailyHeartRvUsed: 0,
      dailyToolRvUsed: { undo: 0, blower: 0, laser: 0 },
      seenNoAdsOffer: false,
      claimedLv16LaserGift: false,
      totalBlocksShredded: 0,
      levelStars: {},
      claimedStarMilestones: [],
      dailyLoginDay: 0,
      lastLoginClaimKey: '',
    };
  }

  private load(): PlayerSaveData {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return this.defaultSave();
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
      const def = this.defaultSave();
      const clampedCurrent = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, parsed.currentLevel ?? 1));
      const clampedUnlocked = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, parsed.highestUnlocked ?? 1));
      const clampedCleared = Array.isArray(parsed.clearedLevels)
        ? parsed.clearedLevels.filter((id) => typeof id === 'number' && id >= 1 && id <= MAX_CAMPAIGN_LEVEL)
        : [];
      return {
        ...def,
        ...parsed,
        currentLevel: clampedCurrent,
        highestUnlocked: clampedUnlocked,
        inventory: { ...def.inventory, ...(parsed.inventory ?? {}) },
        dailyToolRvUsed: { ...def.dailyToolRvUsed, ...(parsed.dailyToolRvUsed ?? {}) },
        consecutiveFails: { ...(parsed.consecutiveFails ?? {}) },
        levelStars: { ...(parsed.levelStars ?? {}) },
        claimedStarMilestones: Array.isArray(parsed.claimedStarMilestones)
          ? parsed.claimedStarMilestones
          : [],
        ownedSkins: Array.isArray(parsed.ownedSkins) && parsed.ownedSkins.length > 0
          ? parsed.ownedSkins
          : def.ownedSkins,
        clearedLevels: clampedCleared,
      };
    } catch {
      return this.defaultSave();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage quota / privacy mode errors
    }
    this.listeners.forEach((fn) => fn());
  }

  public onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getState(): Readonly<PlayerSaveData> {
    this.tickLifeRegen();
    this.ensureDailyReset();
    return this.state;
  }

  private ensureDailyReset(): void {
    const k = todayKey();
    if (this.state.dailyDateKey !== k) {
      this.state.dailyDateKey = k;
      this.state.dailyHeartRvUsed = 0;
      this.state.dailyToolRvUsed = { undo: 0, blower: 0, laser: 0 };
      this.save();
    }
  }

  public tickLifeRegen(): void {
    if (this.state.lives >= ECONOMY_CONFIG.maxLives) {
      this.state.lastLifeTimestamp = Date.now();
      return;
    }
    const now = Date.now();
    const elapsedSec = Math.floor((now - this.state.lastLifeTimestamp) / 1000);
    const gained = Math.floor(elapsedSec / ECONOMY_CONFIG.lifeRegenSeconds);
    if (gained > 0) {
      this.state.lives = Math.min(ECONOMY_CONFIG.maxLives, this.state.lives + gained);
      this.state.lastLifeTimestamp += gained * ECONOMY_CONFIG.lifeRegenSeconds * 1000;
      this.save();
    }
  }

  public hasInfiniteHearts(): boolean {
    return this.state.infiniteHeartsUntil > Date.now();
  }

  public getInfiniteHeartsRemainingSec(): number {
    return Math.max(0, Math.ceil((this.state.infiniteHeartsUntil - Date.now()) / 1000));
  }

  public getNextHeartRegenSec(): number {
    this.tickLifeRegen();
    if (this.state.lives >= ECONOMY_CONFIG.maxLives) return 0;
    const elapsed = (Date.now() - this.state.lastLifeTimestamp) / 1000;
    return Math.max(1, Math.ceil(ECONOMY_CONFIG.lifeRegenSeconds - elapsed));
  }

  public canPlayLevel(): boolean {
    this.tickLifeRegen();
    return this.hasInfiniteHearts() || this.state.lives > 0;
  }

  public grantInfiniteHearts(minutes: number): void {
    const base = Math.max(Date.now(), this.state.infiniteHeartsUntil);
    this.state.infiniteHeartsUntil = base + minutes * 60 * 1000;
    this.save();
  }

  public addCoins(amount: number): void {
    this.state.coins = Math.max(0, Math.round(this.state.coins + amount));
    this.save();
  }

  public spendCoins(amount: number): boolean {
    if (this.state.coins < amount) return false;
    this.state.coins -= amount;
    this.save();
    return true;
  }

  public addTool(tool: ToolType, qty = 1): void {
    this.state.inventory[tool] = (this.state.inventory[tool] ?? 0) + qty;
    this.save();
  }

  public consumeOwnedTool(tool: ToolType): boolean {
    if ((this.state.inventory[tool] ?? 0) <= 0) return false;
    this.state.inventory[tool]--;
    this.save();
    return true;
  }

  public canWatchToolRv(tool: ToolType): boolean {
    this.ensureDailyReset();
    return (this.state.dailyToolRvUsed[tool] ?? 0) < ECONOMY_CONFIG.dailyToolRvLimit;
  }

  public recordToolRvWatched(tool: ToolType): void {
    this.ensureDailyReset();
    this.state.dailyToolRvUsed[tool] = (this.state.dailyToolRvUsed[tool] ?? 0) + 1;
    this.recordRewardedVideoWatched();
  }

  public canWatchHeartRv(): boolean {
    this.ensureDailyReset();
    return this.state.dailyHeartRvUsed < ECONOMY_CONFIG.dailyHeartRvLimit;
  }

  public refillOneHeartByRv(): boolean {
    if (!this.canWatchHeartRv()) return false;
    this.state.dailyHeartRvUsed++;
    this.state.lives = Math.min(ECONOMY_CONFIG.maxLives, this.state.lives + 1);
    this.recordRewardedVideoWatched();
    return true;
  }

  public refillFullHeartsByCoins(): boolean {
    if (!this.spendCoins(ECONOMY_CONFIG.refillHeartsCoins)) return false;
    this.state.lives = ECONOMY_CONFIG.maxLives;
    this.state.lastLifeTimestamp = Date.now();
    this.save();
    return true;
  }

  public setCurrentLevel(levelId: number): void {
    this.state.currentLevel = levelId;
    if (levelId === 16 && !this.state.claimedLv16LaserGift) {
      this.state.claimedLv16LaserGift = true;
      this.state.inventory.laser += 1;
    }
    this.save();
  }

  /**
   * 3-Tier Win Streak Buff (unlocks Lv.6)
   */
  public getWinStreakBuff(levelId: number): StreakBuff {
    if (levelId < ECONOMY_CONFIG.winStreakUnlockLevel || this.state.winStreak <= 0) {
      return { tier: 0, extraCuts: 0, freeBlower: 0, freeLaser: 0 };
    }
    if (this.state.winStreak === 1) {
      return { tier: 1, extraCuts: 1, freeBlower: 0, freeLaser: 0 };
    }
    if (this.state.winStreak === 2) {
      return { tier: 2, extraCuts: 1, freeBlower: 1, freeLaser: 0 };
    }
    return { tier: 3, extraCuts: 2, freeBlower: 0, freeLaser: 1 };
  }

  /**
   * Computes level reward breakdown, 1-3 Star Mastery rating, & updates progression on victory
   */
  public recordWin(
    levelId: number,
    difficulty: Difficulty,
    cutsRemaining: number,
    maxLevelId: number,
    progressPercent = 95
  ): {
    baseCoins: number;
    cutBonus: number;
    totalCoins: number;
    newStreak: number;
    starsEarned: number;
  } {
    const baseCoins = ECONOMY_CONFIG.baseRewards[difficulty] ?? 35;
    const cutBonus = Math.max(0, cutsRemaining) * ECONOMY_CONFIG.leftoverCutBonus;
    const totalCoins = baseCoins + cutBonus;

    // 3★ if >= 1 cut remaining; 2★ if >= 94% cleared; 1★ otherwise
    const starsEarned = cutsRemaining >= 1 ? 3 : progressPercent >= 94 ? 2 : 1;
    const prevStars = this.state.levelStars[levelId] ?? 0;
    this.state.levelStars[levelId] = Math.max(prevStars, starsEarned);

    this.state.coins += totalCoins;
    if (!this.state.clearedLevels.includes(levelId)) {
      this.state.clearedLevels.push(levelId);
    }
    this.state.highestUnlocked = Math.min(
      maxLevelId,
      Math.max(this.state.highestUnlocked, levelId + 1)
    );
    this.state.currentLevel = Math.min(maxLevelId, levelId + 1);
    this.state.consecutiveFails[levelId] = 0;

    if (levelId >= ECONOMY_CONFIG.winStreakUnlockLevel - 1) {
      this.state.winStreak = Math.min(99, this.state.winStreak + 1);
    }

    // Piggy Bank accumulation (+150 per cleared level)
    this.state.piggyCoins = Math.min(
      ECONOMY_CONFIG.piggyBankCap,
      this.state.piggyCoins + ECONOMY_CONFIG.piggyBankPerWin
    );

    this.save();
    return { baseCoins, cutBonus, totalCoins, newStreak: this.state.winStreak, starsEarned };
  }

  public getTotalStars(): number {
    return Object.values(this.state.levelStars).reduce((sum, s) => sum + s, 0);
  }

  public getNextStarMilestone(): StarMilestone | null {
    return (
      STAR_MILESTONES.find((m) => !this.state.claimedStarMilestones.includes(m.stars)) ?? null
    );
  }

  public claimStarMilestone(starsThreshold: number): StarMilestone | null {
    if (this.state.claimedStarMilestones.includes(starsThreshold)) return null;
    if (this.getTotalStars() < starsThreshold) return null;
    const m = STAR_MILESTONES.find((x) => x.stars === starsThreshold);
    if (!m) return null;
    this.state.claimedStarMilestones.push(starsThreshold);
    if (m.coins > 0) this.state.coins += m.coins;
    if (m.blower > 0) this.state.inventory.blower += m.blower;
    if (m.laser > 0) this.state.inventory.laser += m.laser;
    this.save();
    return m;
  }

  public canClaimDailyLogin(): boolean {
    return this.state.lastLoginClaimKey !== todayKey() && this.state.dailyLoginDay < 5;
  }

  public claimDailyLogin(): DailyLoginReward | null {
    if (!this.canClaimDailyLogin()) return null;
    const nextDay = Math.min(5, this.state.dailyLoginDay + 1);
    const reward = DAILY_LOGIN_REWARDS[nextDay - 1];
    this.state.dailyLoginDay = nextDay;
    this.state.lastLoginClaimKey = todayKey();
    if (reward.coins > 0) this.state.coins += reward.coins;
    if (reward.blower > 0) this.state.inventory.blower += reward.blower;
    if (reward.laser > 0) this.state.inventory.laser += reward.laser;
    if (reward.skinId && !this.state.ownedSkins.includes(reward.skinId)) {
      this.state.ownedSkins.push(reward.skinId);
      this.state.equippedSkinId = reward.skinId;
    }
    this.save();
    return reward;
  }

  /**
   * Records a level failure (player gave up): deducts 1 heart, resets Win Streak, increments DDA fail count.
   */
  public recordFail(levelId: number): {
    failCount: number;
    shouldOfferRescuePack: boolean;
  } {
    if (!this.hasInfiniteHearts()) {
      if (this.state.lives === ECONOMY_CONFIG.maxLives) {
        this.state.lastLifeTimestamp = Date.now();
      }
      this.state.lives = Math.max(0, this.state.lives - 1);
    }
    this.state.winStreak = 0;
    const prev = this.state.consecutiveFails[levelId] ?? 0;
    const failCount = prev + 1;
    this.state.consecutiveFails[levelId] = failCount;
    this.save();

    const shouldOfferRescuePack = failCount >= 3 && this.state.coins < 900;
    return { failCount, shouldOfferRescuePack };
  }

  /**
   * Hidden Dynamic Difficulty Adjustment (DDA / Physics Pity Table)
   */
  public getDDAParameters(levelId: number, baseWinPercent = 90): DDAParameters {
    const failCount = this.state.consecutiveFails[levelId] ?? 0;
    if (failCount <= 2) {
      return {
        failCount,
        winPercent: baseWinPercent,
        frictionOffset: 0,
        glassBreakScale: 1.0,
        sliverAreaScale: 1.0,
        pressureScale: 1.0,
        showGuideHint: false,
        autoGustAfterFirstCut: false,
      };
    }
    if (failCount === 3) {
      return {
        failCount,
        winPercent: baseWinPercent,
        frictionOffset: 0,
        glassBreakScale: 1.0,
        sliverAreaScale: 1.0,
        pressureScale: 1.0,
        showGuideHint: true,
        autoGustAfterFirstCut: false,
      };
    }
    if (failCount === 4) {
      return {
        failCount,
        winPercent: Math.min(baseWinPercent, 88),
        frictionOffset: -0.005,
        glassBreakScale: 0.95,
        sliverAreaScale: 1.15,
        pressureScale: 1.0,
        showGuideHint: true,
        autoGustAfterFirstCut: false,
      };
    }
    if (failCount <= 6) {
      return {
        failCount,
        winPercent: Math.min(baseWinPercent, 86),
        frictionOffset: -0.01,
        glassBreakScale: 0.9,
        sliverAreaScale: 1.25,
        pressureScale: 1.1,
        showGuideHint: true,
        autoGustAfterFirstCut: false,
      };
    }
    return {
      failCount,
      winPercent: Math.min(baseWinPercent, 84),
      frictionOffset: -0.015,
      glassBreakScale: 0.85,
      sliverAreaScale: 1.35,
      pressureScale: 1.12,
      showGuideHint: true,
      autoGustAfterFirstCut: true,
    };
  }

  /**
   * Interstitial Guardrail Check:
   * - Never before Lv.8
   * - Never if No-Ads owned
   * - Respects 120s base cooldown & 150s post-RV protection!
   */
  public shouldShowInterstitial(completedLevelId: number): boolean {
    if (this.state.noAdsOwned) return false;
    if (completedLevelId < ECONOMY_CONFIG.firstInterstitialLevel) return false;
    return Date.now() >= this.state.nextInterstitialAllowedAt;
  }

  public recordInterstitialShown(): void {
    const now = Date.now();
    this.state.lastInterstitialAt = now;
    this.state.nextInterstitialAllowedAt =
      now + ECONOMY_CONFIG.interstitialCooldownSec * 1000;
    this.save();
  }

  public recordRewardedVideoWatched(): void {
    const now = Date.now();
    this.state.nextInterstitialAllowedAt = Math.max(
      this.state.nextInterstitialAllowedAt,
      now + ECONOMY_CONFIG.postRvInterstitialCooldownSec * 1000
    );
    this.save();
  }

  public getRevivePrice(reviveIndex: number): number {
    const idx = Math.min(reviveIndex, ECONOMY_CONFIG.revivePrices.length - 1);
    return ECONOMY_CONFIG.revivePrices[idx];
  }

  public applyIAPBundle(
    sku: 'rescue_099' | 'hard_starter_299' | 'no_ads_399' | 'pro_999' | 'piggy_299'
  ): void {
    switch (sku) {
      case 'rescue_099':
        this.state.coins += 1000;
        this.state.inventory.blower += 1;
        this.state.inventory.undo += 1;
        break;
      case 'hard_starter_299':
        this.state.coins += 1500;
        this.state.inventory.laser += 2;
        this.state.inventory.blower += 2;
        this.grantInfiniteHearts(30);
        break;
      case 'no_ads_399':
        this.state.noAdsOwned = true;
        this.state.seenNoAdsOffer = true;
        this.state.coins += 1000;
        this.state.inventory.undo += 1;
        this.state.inventory.blower += 1;
        this.state.inventory.laser += 1;
        this.grantInfiniteHearts(30);
        break;
      case 'pro_999':
        this.state.coins += 6000;
        this.state.inventory.undo += 3;
        this.state.inventory.blower += 3;
        this.state.inventory.laser += 3;
        this.grantInfiniteHearts(60);
        break;
      case 'piggy_299':
        this.state.coins += Math.max(1000, this.state.piggyCoins);
        this.state.piggyCoins = 0;
        break;
    }
    this.save();
  }

  public markNoAdsOfferSeen(): void {
    this.state.seenNoAdsOffer = true;
    this.save();
  }

  public unlockOrEquipSkin(skinId: string, cost: number): boolean {
    if (this.state.ownedSkins.includes(skinId)) {
      this.state.equippedSkinId = skinId;
      this.save();
      return true;
    }
    if (this.state.coins < cost) return false;
    this.state.coins -= cost;
    this.state.ownedSkins.push(skinId);
    this.state.equippedSkinId = skinId;
    this.save();
    return true;
  }

  public incrementBlocksShredded(count = 1): void {
    this.state.totalBlocksShredded += count;
    // Save lazily without firing full HUD re-render every single chip
  }

  public resetAllProgress(): void {
    this.state = this.defaultSave();
    this.save();
  }
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
