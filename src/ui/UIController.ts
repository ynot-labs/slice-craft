import { i18n } from '../i18n';
import { KNIFE_SKINS, type KnifeSkin } from '../theme';
import type { LevelConfig, SlashEffect, ToolType, Vec2 } from '../types';
import type { GameEngine, HudSnapshot } from '../core/GameEngine';
import { StabilityValidator } from '../core/StabilityValidator';
import { ParticleSystem } from '../juice/ParticleSystem';
import { drawStyledAimBeam, drawStyledSlashEffect } from '../juice/Renderer';
import type { AdSdkAdapter } from '../monetization/AdSdkAdapter';
import {
  DAILY_LOGIN_REWARDS,
  ECONOMY_CONFIG,
  type EconomyManager,
} from '../monetization/EconomyManager';
import {
  iconSvg,
  renderChapterEmblem,
  renderKnifeSkinArt,
  renderModalArtBanner,
  renderTitleWordmark,
} from './Icons';

export class UIController {
  private levels: LevelConfig[];
  private engine: GameEngine;
  private economy: EconomyManager;
  private ads: AdSdkAdapter;

  private qaUnlockAll = false;
  private lastHud: HudSnapshot | null = null;
  private activeModal: string | null = null;
  private streakToastTimeout = 0;
  private previewRafId = 0;
  private previewSkinId: string | null = null;

  // Cached DOM references
  private elHome = document.getElementById('home-overlay')!;
  private elModal = document.getElementById('modal-backdrop')!;
  private elProgressStrip = document.getElementById('progress-strip')!;
  private elTooldock = document.getElementById('tooldock')!;

  private elLevelNum = document.getElementById('hud-level-num')!;
  private elDiffTag = document.getElementById('hud-diff-tag')!;
  private elJuicyTag = document.getElementById('hud-juicy-tag')!;
  private elHearts = document.getElementById('hud-hearts')!;
  private elCoins = document.getElementById('hud-coins')!;
  private elMute = document.getElementById('btn-mute')!;
  private elProgressFill = document.getElementById('hud-progress-fill')!;
  private elProgressGoal = document.getElementById('hud-progress-goal')!;
  private elPct = document.getElementById('hud-pct')!;
  private elHint = document.getElementById('hud-hint')!;
  private elCuts = document.getElementById('hud-cuts')!;
  private elCutsNum = document.getElementById('hud-cuts-num')!;
  private elStreakBanner = document.getElementById('streak-banner')!;
  private elLaserBanner = document.getElementById('laser-banner')!;
  private elGameToast = document.getElementById('game-toast')!;

  private btnUndo = document.getElementById('tool-undo') as HTMLButtonElement;
  private btnBlower = document.getElementById('tool-blower') as HTMLButtonElement;
  private btnLaser = document.getElementById('tool-laser') as HTMLButtonElement;
  private btnRetry = document.getElementById('tool-retry') as HTMLButtonElement;

  constructor(
    levels: LevelConfig[],
    engine: GameEngine,
    economy: EconomyManager,
    ads: AdSdkAdapter
  ) {
    this.levels = levels;
    this.engine = engine;
    this.economy = economy;
    this.ads = ads;

    this.bindEvents();
    this.economy.onChange(() => this.refreshResourcesAndHome());
    i18n.onChange(() => {
      this.refreshStaticLabels();
      this.refreshResourcesAndHome();
      if (this.lastHud) this.updateHud(this.lastHud);
    });

    this.mountStaticIcons();
    this.refreshStaticLabels();
    this.refreshResourcesAndHome();
  }

  private mountStaticIcons(): void {
    const set = (id: string, html: string) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };
    set('btn-home', iconSvg('home', 19));
    set('ico-hearts', iconSvg('heart', 17));
    set('ico-coins', iconSvg('coin', 17));
    set('btn-settings', iconSvg('settings', 19));
    set('ico-cuts-blade', iconSvg('blade', 18));
    set('ico-nav-levels', iconSvg('map', 24));
    set('ico-nav-skins', iconSvg('skins', 24));
    set('ico-nav-shop', iconSvg('shop', 24));
    set('ico-tool-undo', iconSvg('undo', 22));
    set('ico-tool-blower', iconSvg('blower', 22));
    set('ico-tool-laser', iconSvg('laser', 22));
    set('ico-tool-retry', iconSvg('retry', 22));
  }

  private bindEvents(): void {
    document.getElementById('btn-home')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.showHome();
    });

    document.getElementById('btn-play-main')?.addEventListener('click', () => {
      this.engine.sound.unlock();
      this.engine.sound.playClick();
      const lvl = this.economy.getState().currentLevel;
      this.startLevelWithGuards(lvl);
    });

    document.getElementById('btn-hearts')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openHeartsModal();
    });

    document.getElementById('btn-coins')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openShopModal();
    });

    this.elMute.addEventListener('click', () => {
      this.engine.sound.unlock();
      const next = !this.engine.sound.isUserMuted();
      this.engine.sound.setUserMuted(next);
      this.refreshMuteIcon();
      if (!next) this.engine.sound.playClick();
    });

    document.getElementById('btn-settings')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openSettingsModal();
    });

    document.getElementById('btn-lang-home')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      i18n.toggle();
    });

    document.getElementById('btn-open-levels')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openLevelsModal();
    });

    document.getElementById('btn-open-skins')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openSkinsModal();
    });

    document.getElementById('btn-open-shop')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openShopModal();
    });

    // Bottom 4 gameplay tools
    this.btnUndo.addEventListener('click', () => this.handleToolClick('undo'));
    this.btnBlower.addEventListener('click', () => this.handleToolClick('blower'));
    this.btnLaser.addEventListener('click', () => this.handleToolClick('laser'));
    this.btnRetry.addEventListener('click', () => {
      this.engine.sound.playClick();
      if (!this.lastHud) return;
      this.startLevelWithGuards(this.lastHud.levelId, true);
    });

    this.elModal.addEventListener('click', (e) => {
      if (e.target === this.elModal && this.activeModal !== 'victory' && this.activeModal !== 'near_miss') {
        this.closeModal();
      }
    });
  }

  public showHome(): void {
    this.closeModal();
    this.ads.gameplayStop();
    this.elHome.classList.remove('hidden');
    this.elProgressStrip.classList.add('hidden');
    this.elTooldock.classList.add('hidden');

    const lvl = this.findLevel(this.economy.getState().currentLevel);
    const dda = this.economy.getDDAParameters(lvl.id, lvl.winPercent);
    const buff = this.economy.getWinStreakBuff(lvl.id);
    this.engine.setSkin(this.economy.getState().equippedSkinId);
    this.engine.loadLevel(lvl, dda, buff, false);
    this.refreshResourcesAndHome();
  }

  public startLevelWithGuards(levelId: number, skipHardOffer = false): void {
    const level = this.findLevel(levelId);
    if (!this.economy.canPlayLevel()) {
      this.openHeartsModal();
      return;
    }

    // Hard / Super Hard pre-level starter offer (standalone preview only; omitted on CrazyGames)
    const st = this.economy.getState();
    if (
      !this.isCrazyGamesBuild() &&
      !skipHardOffer &&
      (level.difficulty === 'hard' || level.difficulty === 'super_hard') &&
      st.inventory.laser === 0 &&
      st.inventory.blower === 0 &&
      (st.consecutiveFails[level.id] ?? 0) === 1
    ) {
      this.openHardStarterOffer(level.id);
      return;
    }

    this.launchLevelNow(level);
  }

  private launchLevelNow(level: LevelConfig): void {
    this.closeModal();
    this.elHome.classList.add('hidden');
    this.elProgressStrip.classList.remove('hidden');
    this.elTooldock.classList.remove('hidden');

    this.economy.setCurrentLevel(level.id);
    const dda = this.economy.getDDAParameters(level.id, level.winPercent);
    const buff = this.economy.getWinStreakBuff(level.id);

    // Grant streak buff free tools for this run
    if (buff.freeBlower > 0) this.economy.addTool('blower', buff.freeBlower);
    if (buff.freeLaser > 0) this.economy.addTool('laser', buff.freeLaser);

    this.engine.setSkin(this.economy.getState().equippedSkinId);
    this.engine.loadLevel(level, dda, buff, true);
    this.ads.gameplayStart();

    if (buff.tier > 0) {
      const desc =
        buff.tier === 1
          ? i18n.t('streakTier1')
          : buff.tier === 2
          ? i18n.t('streakTier2')
          : i18n.t('streakTier3');
      this.showStreakBanner(
        `${iconSvg('flame', 16)} ${i18n.t('streakActive')} (T${buff.tier}): ${desc}`
      );
    } else if (dda.showGuideHint) {
      this.engine.showToast(i18n.t('ddaHint'), 2.4);
    }

    this.refreshToolDock();
  }

  private showStreakBanner(html: string): void {
    this.elStreakBanner.innerHTML = html;
    this.elStreakBanner.classList.remove('hidden');
    window.clearTimeout(this.streakToastTimeout);
    this.streakToastTimeout = window.setTimeout(() => {
      this.elStreakBanner.classList.add('hidden');
    }, 2400);
  }

  public updateHud(hud: HudSnapshot): void {
    this.lastHud = hud;

    this.elLevelNum.textContent = `LV.${hud.levelId}`;
    if (hud.winRule === 'avoid_hazard') {
      this.elDiffTag.classList.add('hidden');
      this.elJuicyTag.textContent = i18n.t('avoidHazardBadge');
      this.elJuicyTag.classList.remove('hidden');
      this.elJuicyTag.style.background = 'linear-gradient(135deg, #FF2E54, #9B1C31)';
    } else if (hud.winRule === 'golden_core') {
      this.elDiffTag.classList.add('hidden');
      this.elJuicyTag.textContent = i18n.t('goldenCoreBadge');
      this.elJuicyTag.classList.remove('hidden');
      this.elJuicyTag.style.background = 'linear-gradient(135deg, #FFB800, #FF6B00)';
    } else {
      // Never expose level difficulty (NORMAL / HARD / BOSS) on the HUD
      this.elDiffTag.classList.add('hidden');
      this.elJuicyTag.classList.add('hidden');
      this.elJuicyTag.style.background = '';
    }

    const pct = Math.min(100, Math.floor(hud.progressPercent));
    this.elProgressFill.style.width = `${hud.progressPercent.toFixed(1)}%`;
    this.elProgressFill.classList.toggle('near-win', hud.progressPercent >= hud.winPercent - 5);
    this.elProgressGoal.style.left = `${hud.winRule === 'golden_core' ? 100 : hud.winPercent}%`;
    this.elPct.textContent = hud.winRule === 'golden_core' ? (pct >= 100 ? '100%' : 'KING') : `${pct}%`;

    const lvl = this.findLevel(hud.levelId);
    this.elHint.textContent =
      i18n.getLang() === 'zh' ? lvl.hintText : lvl.hintTextEn ?? lvl.hintText;

    this.elCutsNum.textContent = String(hud.cutsRemaining);
    this.elCuts.classList.toggle('low', hud.cutsRemaining <= 1);

    if (hud.toastText) {
      this.elGameToast.textContent = hud.toastText;
      this.elGameToast.classList.remove('hidden');
    } else {
      this.elGameToast.classList.add('hidden');
    }

    if (hud.laserArmed && (hud.phase === 'playing' || hud.phase === 'settling')) {
      this.elLaserBanner.innerHTML = `${iconSvg('laser', 16)} <span>${i18n.t('laserBanner')}</span>`;
      this.elLaserBanner.classList.remove('hidden');
    } else {
      this.elLaserBanner.classList.add('hidden');
    }

    this.btnLaser.classList.toggle('armed', hud.laserArmed);
    this.btnUndo.disabled = !hud.canUndo;
    this.refreshToolDock();
  }

  private async handleToolClick(tool: ToolType): Promise<void> {
    this.engine.sound.unlock();
    if (!this.lastHud) return;
    if (tool === 'undo' && !this.lastHud.canUndo) return;

    // If Laser is already armed, let player toggle it off freely
    if (tool === 'laser' && this.lastHud.laserArmed) {
      this.engine.toggleLaserArm();
      return;
    }

    const st = this.economy.getState();
    const owned = st.inventory[tool] ?? 0;
    const price = ECONOMY_CONFIG.toolPrices[tool];

    const executeTool = () => {
      if (tool === 'undo') this.engine.useUndo();
      else if (tool === 'blower') this.engine.useBlower();
      else if (tool === 'laser') {
        this.engine.toggleLaserArm();
      }
    };

    if (owned > 0) {
      this.economy.consumeOwnedTool(tool);
      executeTool();
      return;
    }

    // Empty inventory -> Offer free RV trial (up to 2/day) OR coin purchase
    if (this.economy.canWatchToolRv(tool)) {
      const res = await this.ads.showRewarded(`Free ${tool.toUpperCase()} Tool`);
      if (res.completed) {
        this.economy.recordToolRvWatched(tool);
        executeTool();
      }
      return;
    }

    if (this.economy.spendCoins(price)) {
      executeTool();
    } else {
      this.openShopModal();
    }
  }

  public async handleLevelWon(
    level: LevelConfig,
    cutsRemaining: number,
    progressPercent: number
  ): Promise<void> {
    this.ads.gameplayStop();
    this.ads.happytime();

    const reward = this.economy.recordWin(
      level.id,
      level.difficulty,
      cutsRemaining,
      this.levels.length,
      progressPercent
    );

    const isBonus = level.difficulty === 'bonus';
    let doubled = false;
    const starHtml = [1, 2, 3]
      .map((idx) => {
        const size = idx === 2 ? 42 : 34;
        const earned = idx <= reward.starsEarned;
        return `<span class="sc-vic-star ${earned ? 'earned' : 'dim'}">${iconSvg('star', size)}</span>`;
      })
      .join('');

    const teaser = this.getNextUnlockTeaser(level.id);
    const teaserHtml = teaser
      ? `<div class="sc-unlock-teaser">
          <div class="sc-unlock-meta">
            <span>${teaser.remaining <= 1 ? i18n.t('nextUnlockNow') : i18n.t('nextUnlockLabel', { n: teaser.remaining })}</span>
            <strong>${i18n.getLang() === 'zh' ? teaser.labelZh : teaser.labelEn}</strong>
          </div>
          <div class="sc-unlock-bar"><div class="sc-unlock-fill" style="width:${teaser.pct}%"></div></div>
        </div>`
      : '';

    this.openModal(
      'victory',
      `
      ${renderModalArtBanner(isBonus ? 'bonus' : 'victory', isBonus ? i18n.t('bonusClear') : i18n.t('levelClear'))}
      <div class="sc-hero-stat">
        <div class="sc-hero-stars">${starHtml}</div>
        <div class="sc-hero-sub">LV.${level.id} · ${Math.round(progressPercent)}% CLEARED</div>
      </div>
      ${teaserHtml}
      <div class="sc-reward-rows">
        <div class="sc-reward-row">
          <span>${i18n.t('baseReward')}</span>
          <span class="sc-ico-inline">+${reward.baseCoins} ${iconSvg('coin', 16)}</span>
        </div>
        <div class="sc-reward-row">
          <span class="sc-ico-inline">${i18n.t('cutBonus')} (${cutsRemaining} ${iconSvg('blade', 15)})</span>
          <span class="sc-ico-inline">+${reward.cutBonus} ${iconSvg('coin', 16)}</span>
        </div>
        ${
          level.id >= ECONOMY_CONFIG.winStreakUnlockLevel - 1
            ? `<div class="sc-reward-row">
                <span class="sc-ico-inline">${iconSvg('flame', 16)} ${i18n.t('winStreak')}</span>
                <span>Tier ${Math.min(3, reward.newStreak)} / 3</span>
              </div>`
            : ''
        }
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-ad" id="btn-vic-2x">
          ${iconSvg('adPlay', 18)} ${i18n.t('claim2x')} (+${reward.totalCoins} ${iconSvg('coin', 16)})
        </button>
        <button class="sc-btn sc-btn-primary" id="btn-vic-next">
          ${level.id >= this.levels.length ? i18n.t('allClearCta') : `${i18n.t('nextLevel')} →`}
        </button>
      </div>
    `
    );

    const btn2x = document.getElementById('btn-vic-2x') as HTMLButtonElement | null;
    btn2x?.addEventListener('click', async () => {
      if (doubled) return;
      const res = await this.ads.showRewarded(`2x Coins (+${reward.totalCoins})`);
      if (res.completed) {
        doubled = true;
        this.economy.addCoins(reward.totalCoins);
        this.economy.recordRewardedVideoWatched();
        this.engine.sound.playCoin();
        if (btn2x) {
          btn2x.disabled = true;
          btn2x.innerHTML = `${iconSvg('check', 18)} +${reward.totalCoins * 2} ${iconSvg('coin', 16)} CLAIMED!`;
        }
      }
    });

    document.getElementById('btn-vic-next')?.addEventListener('click', async () => {
      this.engine.sound.playClick();

      // Final campaign level cleared -> pop up the warm "Thank You for Playing · More Updates Coming!" modal!
      if (level.id >= this.levels.length) {
        this.openAllClearModal();
        return;
      }

      const nextId = Math.min(this.levels.length, level.id + 1);

      // Interstitial guardrail: Lv.8+, 120s base cooldown, 150s post-RV protection
      if (!doubled && this.economy.shouldShowInterstitial(level.id)) {
        await this.ads.showInterstitial();
        this.economy.recordInterstitialShown();

        // Right after first interstitial at Lv.8 / Lv.10 -> show $3.99 No-Ads Starter Bundle (standalone only)
        const st = this.economy.getState();
        if (!this.isCrazyGamesBuild() && !st.noAdsOwned && (!st.seenNoAdsOffer || level.id === 10)) {
          this.economy.markNoAdsOfferSeen();
          this.openNoAdsOffer(nextId);
          return;
        }
      }

      this.startLevelWithGuards(nextId);
    });
  }

  private openAllClearModal(): void {
    const st = this.economy.getState();
    const totalStars = this.economy.getTotalStars();
    const maxStars = this.levels.length * 3;
    this.engine.sound.playVictory();

    this.openModal(
      'all_clear',
      `
      ${renderModalArtBanner('bonus', i18n.t('allClearTitle'))}
      <div class="sc-hero-stat">
        <div class="sc-hero-big" style="font-size:22px;line-height:1.25;">${i18n.t('allClearHeadline')}</div>
        <div class="sc-hero-sub" style="margin-top:6px;">
          ${st.clearedLevels.length} / ${this.levels.length} · ★ ${totalStars} / ${maxStars}
        </div>
      </div>
      <div class="sc-offer-desc" style="font-size:14px;line-height:1.65;padding:12px 14px;background:#f7f5ef;border-radius:14px;border:2px solid var(--ink);margin-bottom:14px;color:var(--ink);font-weight:700;">
        ${i18n.t('allClearMessage')}
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-primary" id="btn-allclear-levels">
          ${iconSvg('map', 18)} ${i18n.t('replayLevels')}
        </button>
        <button class="sc-btn sc-btn-ghost" id="btn-allclear-home">
          ${iconSvg('home', 18)} ${i18n.t('backHome')}
        </button>
      </div>
    `
    );

    document.getElementById('btn-allclear-levels')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openLevelsModal(6);
    });
    document.getElementById('btn-allclear-home')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.closeModal();
      this.showHome();
    });
  }

  public handleNearMiss(
    level: LevelConfig,
    progressPercent: number,
    reviveUsedCount: number,
    freeRvReviveUsed: boolean
  ): void {
    this.ads.gameplayStop();

    const pct = Math.floor(progressPercent);
    const isNear = pct >= 70;
    const st = this.economy.getState();
    const buff = this.economy.getWinStreakBuff(level.id);
    const reviveCost = this.economy.getRevivePrice(reviveUsedCount);
    const reviveLabel =
      reviveUsedCount === 0
        ? i18n.t('reviveCoins1')
        : reviveUsedCount === 1
        ? i18n.t('reviveCoins2')
        : i18n.t('reviveCoins3');

    this.openModal(
      'near_miss',
      `
      ${renderModalArtBanner('near_miss', isNear ? i18n.t('soClose') : i18n.t('outOfCuts'))}
      <div class="sc-hero-stat">
        <div class="sc-hero-big">${pct}% <span style="font-size:16px;color:#687282">/ ${this.lastHud?.winPercent ?? 90}%</span></div>
        <div class="sc-hero-sub">LV.${level.id} · ${i18n.getLang() === 'zh' ? level.name : level.nameEn ?? level.name}</div>
      </div>
      ${
        buff.tier > 0
          ? `<div class="sc-warning-box">${iconSvg('warning', 18)} <span>${i18n.t('streakWarning', { tier: buff.tier })}</span></div>`
          : ''
      }
      <div class="sc-stack">
        ${
          !freeRvReviveUsed
            ? `<button class="sc-btn sc-btn-ad" id="btn-rev-rv">
                ${iconSvg('adPlay', 18)} ${i18n.t('reviveFreeAd')} (${i18n.t('watchAd')})
              </button>`
            : ''
        }
        <button class="sc-btn sc-btn-gold" id="btn-rev-coins">
          ${iconSvg('coin', 18)} ${reviveCost.toLocaleString()} · ${reviveLabel}
        </button>
        <button class="sc-btn sc-btn-ghost" id="btn-rev-giveup">
          ${iconSvg('heart', 15)} ${i18n.t('giveUp')}
        </button>
      </div>
    `
    );

    document.getElementById('btn-rev-rv')?.addEventListener('click', async () => {
      const res = await this.ads.showRewarded('+2 Extra Cuts Revive');
      if (res.completed) {
        this.economy.recordRewardedVideoWatched();
        this.closeModal();
        this.ads.gameplayStart();
        this.engine.addExtraCuts(2, 'rv');
      }
    });

    document.getElementById('btn-rev-coins')?.addEventListener('click', () => {
      if (this.economy.spendCoins(reviveCost)) {
        this.engine.sound.playCoin();
        if (reviveUsedCount === 1) this.economy.addTool('blower', 1);
        if (reviveUsedCount >= 2) this.economy.addTool('laser', 1);
        this.closeModal();
        this.ads.gameplayStart();
        this.engine.addExtraCuts(3, 'coins');
      } else {
        // Currency Pinch! On CrazyGames open Coin/Rewarded Shop; standalone offers Rescue Pack
        if (!this.isCrazyGamesBuild() && st.coins < 900) {
          this.openRescuePackOffer(level.id, true);
        } else {
          this.openShopModal();
        }
      }
    });

    document.getElementById('btn-rev-giveup')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      const res = this.economy.recordFail(level.id);
      if (!this.isCrazyGamesBuild() && res.shouldOfferRescuePack) {
        this.openRescuePackOffer(level.id, false);
        return;
      }
      if (!this.economy.canPlayLevel()) {
        this.openHeartsModal();
      } else {
        this.startLevelWithGuards(level.id, true);
      }
    });
  }

  private openRescuePackOffer(levelId: number, resumeAfterBuy: boolean): void {
    this.openModal(
      'rescue',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('lifebuoy', 22)} ${i18n.t('rescueTitle')}</h2>
        <button class="sc-close-x" id="btn-close-offer">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-hero-stat">
        <div class="sc-hero-big">$0.99</div>
        <div class="sc-hero-sub">${i18n.t('rescueDesc')}</div>
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-primary" id="btn-buy-rescue">BUY RESCUE PACK · $0.99</button>
        <button class="sc-btn sc-btn-ghost" id="btn-skip-rescue">${i18n.t('noThanks')}</button>
      </div>
    `
    );

    const dismiss = () => {
      this.closeModal();
      if (resumeAfterBuy && this.lastHud) {
        this.handleNearMiss(
          this.findLevel(levelId),
          this.lastHud.progressPercent,
          this.lastHud.reviveUsedCount,
          this.lastHud.freeRvReviveUsed
        );
      } else if (this.economy.canPlayLevel()) {
        this.startLevelWithGuards(levelId, true);
      } else {
        this.openHeartsModal();
      }
    };

    document.getElementById('btn-close-offer')?.addEventListener('click', dismiss);
    document.getElementById('btn-skip-rescue')?.addEventListener('click', dismiss);
    document.getElementById('btn-buy-rescue')?.addEventListener('click', async () => {
      const ok = await this.ads.simulatePurchase('Rescue Pack (1,000 Coins + Blower + Undo)', '$0.99');
      if (ok) {
        this.economy.applyIAPBundle('rescue_099');
        this.engine.sound.playCoin();
        if (resumeAfterBuy) {
          this.economy.spendCoins(900);
          this.closeModal();
          this.ads.gameplayStart();
          this.engine.addExtraCuts(3, 'coins');
        } else {
          this.startLevelWithGuards(levelId, true);
        }
      }
    });
  }

  private openNoAdsOffer(nextLevelId: number): void {
    this.openModal(
      'no_ads',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('noAds', 22)} ${i18n.t('noAdsTitle')}</h2>
        <button class="sc-close-x" id="btn-close-noads">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-hero-stat">
        <div class="sc-hero-big">$3.99</div>
        <div class="sc-hero-sub">${i18n.t('noAdsDesc')}</div>
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-magenta" id="btn-buy-noads">REMOVE ADS · $3.99</button>
        <button class="sc-btn sc-btn-ghost" id="btn-skip-noads">${i18n.t('noThanks')}</button>
      </div>
    `
    );

    const goNext = () => this.startLevelWithGuards(nextLevelId);
    document.getElementById('btn-close-noads')?.addEventListener('click', goNext);
    document.getElementById('btn-skip-noads')?.addEventListener('click', goNext);
    document.getElementById('btn-buy-noads')?.addEventListener('click', async () => {
      const ok = await this.ads.simulatePurchase('No-Ads Starter Bundle', '$3.99');
      if (ok) {
        this.economy.applyIAPBundle('no_ads_399');
        this.engine.sound.playCoin();
        goNext();
      }
    });
  }

  private openHardStarterOffer(levelId: number): void {
    this.openModal(
      'hard_starter',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('flame', 22)} ${i18n.t('hardStarterTitle')}</h2>
        <button class="sc-close-x" id="btn-close-hard">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-hero-stat">
        <div class="sc-hero-big">$2.99</div>
        <div class="sc-hero-sub">${i18n.t('hardStarterDesc')}</div>
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-primary" id="btn-buy-hard">BOOST NOW · $2.99</button>
        <button class="sc-btn sc-btn-ghost" id="btn-skip-hard">${i18n.t('noThanks')}</button>
      </div>
    `
    );

    const go = () => this.startLevelWithGuards(levelId, true);
    document.getElementById('btn-close-hard')?.addEventListener('click', go);
    document.getElementById('btn-skip-hard')?.addEventListener('click', go);
    document.getElementById('btn-buy-hard')?.addEventListener('click', async () => {
      const ok = await this.ads.simulatePurchase('Hard Level Starter Pack', '$2.99');
      if (ok) {
        this.economy.applyIAPBundle('hard_starter_299');
        this.engine.sound.playCoin();
        go();
      }
    });
  }

  private openHeartsModal(): void {
    const st = this.economy.getState();
    const regenSec = this.economy.getNextHeartRegenSec();
    const min = Math.floor(regenSec / 60);
    const sec = String(regenSec % 60).padStart(2, '0');
    const canRv = this.economy.canWatchHeartRv();
    const rvLeft = ECONOMY_CONFIG.dailyHeartRvLimit - st.dailyHeartRvUsed;

    this.openModal(
      'hearts',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('heart', 22)} ${i18n.t('noLivesTitle')}</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-hero-stat">
        <div class="sc-hero-big sc-ico-inline" style="justify-content:center">
          ${this.economy.hasInfiniteHearts() ? iconSvg('infinity', 30) : `${st.lives} / 5`} ${iconSvg('heart', 28)}
        </div>
        <div class="sc-hero-sub">
          ${regenSec > 0 ? `Next heart in ${min}:${sec}` : i18n.t('noLivesDesc')}
        </div>
      </div>
      <div class="sc-stack">
        <button class="sc-btn sc-btn-ad" id="btn-heart-rv" ${!canRv || st.lives >= 5 ? 'disabled' : ''}>
          ${iconSvg('adPlay', 18)} ${i18n.t('refillOneAd')} (${rvLeft}/${ECONOMY_CONFIG.dailyHeartRvLimit})
        </button>
        <button class="sc-btn sc-btn-gold" id="btn-heart-coins" ${st.lives >= 5 ? 'disabled' : ''}>
          ${iconSvg('coin', 18)} ${ECONOMY_CONFIG.refillHeartsCoins} · ${i18n.t('refillFull')}
        </button>
      </div>
    `
    );

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
    document.getElementById('btn-heart-rv')?.addEventListener('click', async () => {
      const res = await this.ads.showRewarded('+1 Heart Refill');
      if (res.completed) {
        this.economy.refillOneHeartByRv();
        this.engine.sound.playCoin();
        this.closeModal();
      }
    });
    document.getElementById('btn-heart-coins')?.addEventListener('click', () => {
      if (this.economy.refillFullHeartsByCoins()) {
        this.engine.sound.playCoin();
        this.closeModal();
      } else {
        this.openShopModal();
      }
    });
  }

  private selectedChapterTab = 1;

  private chapterTitle(ch: number): string {
    switch (ch) {
      case 2:
        return i18n.t('chapter2');
      case 3:
        return i18n.t('chapter3');
      case 4:
        return i18n.t('chapter4');
      case 5:
        return i18n.t('chapter5');
      case 6:
        return i18n.t('chapter6');
      case 7:
        return i18n.t('chapter7');
      default:
        return i18n.t('chapter1');
    }
  }

  private openLevelsModal(chapterOverride?: number): void {
    const st = this.economy.getState();
    const totalChapters = Math.max(1, Math.ceil(this.levels.length / 10));
    if (chapterOverride) {
      this.selectedChapterTab = Math.min(totalChapters, Math.max(1, chapterOverride));
    } else if (!this.activeModal || this.activeModal !== 'levels') {
      this.selectedChapterTab = Math.min(totalChapters, Math.max(1, Math.ceil(st.currentLevel / 10)));
    }

    const ch = this.selectedChapterTab;
    const minId = (ch - 1) * 10 + 1;
    const maxId = Math.min(this.levels.length, ch * 10);
    const chapterLevels = this.levels.filter((lv) => lv.id >= minId && lv.id <= maxId);
    const clearedInCh = chapterLevels.filter((lv) => st.clearedLevels.includes(lv.id)).length;

    const tabs = Array.from({ length: totalChapters }, (_, idx) => idx + 1)
      .map(
        (c) =>
          `<button class="sc-ch-tab ${c === ch ? 'active' : ''}" data-ch="${c}">CH.${c}</button>`
      )
      .join('');

    const cells = chapterLevels
      .map((lv) => {
        const unlocked = this.qaUnlockAll || lv.id <= st.highestUnlocked;
        const cleared = st.clearedLevels.includes(lv.id);
        const isCurrent = lv.id === st.currentLevel;
        const stars = st.levelStars[lv.id] ?? (cleared ? 3 : 0);
        // Never leak difficulty labels (HARD/BOSS) on map cells!
        const subRow = cleared
          ? `<span class="sc-lvl-stars">${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}</span>`
          : `<span class="sc-lvl-tag">LV</span>`;
        return `
          <button
            class="sc-lvl-cell ${unlocked ? '' : 'locked'} ${cleared ? 'cleared' : ''} ${isCurrent ? 'current' : ''}"
            data-lvl="${lv.id}"
            ${unlocked ? '' : 'disabled'}
            title="Lv.${lv.id} ${lv.nameEn ?? lv.name}"
          >
            <span class="sc-lvl-n">${lv.id}</span>
            ${subRow}
          </button>
        `;
      })
      .join('');

    const totalStars = this.economy.getTotalStars();
    const nextChest = this.economy.getNextStarMilestone();
    const canClaimChest = Boolean(nextChest && totalStars >= nextChest.stars);
    const chestPct = nextChest ? Math.min(100, Math.round((totalStars / nextChest.stars) * 100)) : 100;
    const chestRewardText = nextChest
      ? [
          nextChest.coins > 0 ? `+${nextChest.coins}` : '',
          nextChest.blower > 0 ? `+${nextChest.blower} Blower` : '',
          nextChest.laser > 0 ? `+${nextChest.laser} Laser` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : 'MAX!';

    this.openModal(
      'levels',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('map', 22)} ${i18n.t('levels')} (${st.clearedLevels.length}/${this.levels.length})</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      ${
        nextChest
          ? `<div class="sc-star-chest-bar">
              <div class="sc-star-chest-info">
                <span class="sc-ico-inline">${iconSvg('star', 15)} <strong>${totalStars}/${nextChest.stars}</strong> · ${i18n.t('starChest')} (${chestRewardText})</span>
                ${
                  canClaimChest
                    ? `<button class="sc-mini-btn sc-chest-claim" id="btn-claim-star-chest">${i18n.t('claimChest')}</button>`
                    : ''
                }
              </div>
              <div class="sc-unlock-bar"><div class="sc-unlock-fill" style="width:${chestPct}%"></div></div>
            </div>`
          : ''
      }
      <div class="sc-ch-tabs">${tabs}</div>
      <div class="sc-ch-subtitle sc-ico-inline" style="justify-content:center">
        ${renderChapterEmblem(ch, 18)}
        <span>${this.chapterTitle(ch)} · Lv.${minId}–${maxId} (${clearedInCh}/${chapterLevels.length})</span>
      </div>
      <div class="sc-level-grid">${cells}</div>
      <div class="sc-setting-row">
        <span class="sc-ico-inline">${iconSvg('map', 15)} ${totalChapters} Chapters · ${this.levels.length} Levels</span>
        ${
          this.isCrazyGamesBuild()
            ? ''
            : `<button class="sc-mini-btn" id="btn-qa-unlock">
                ${this.qaUnlockAll ? `QA: ALL ${this.levels.length} OPEN` : `QA Unlock All ${this.levels.length}`}
              </button>`
        }
      </div>
    `
    );

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
    document.getElementById('btn-claim-star-chest')?.addEventListener('click', () => {
      if (nextChest && this.economy.claimStarMilestone(nextChest.stars)) {
        this.engine.sound.playCoin();
        this.openLevelsModal(this.selectedChapterTab);
      }
    });
    if (!this.isCrazyGamesBuild()) {
      document.getElementById('btn-qa-unlock')?.addEventListener('click', () => {
        this.qaUnlockAll = !this.qaUnlockAll;
        this.openLevelsModal(this.selectedChapterTab);
      });
    }

    this.elModal.querySelectorAll('[data-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCh = Number((btn as HTMLElement).dataset.ch);
        this.engine.sound.playClick();
        this.openLevelsModal(nextCh);
      });
    });

    this.elModal.querySelectorAll('[data-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number((btn as HTMLElement).dataset.lvl);
        this.engine.sound.playClick();
        this.startLevelWithGuards(id, true);
      });
    });
  }

  private rarityLabel(rarity: KnifeSkin['rarity']): string {
    switch (rarity) {
      case 'legendary':
        return i18n.t('rarityLegendary');
      case 'epic':
        return i18n.t('rarityEpic');
      case 'rare':
        return i18n.t('rarityRare');
      default:
        return i18n.t('rarityCommon');
    }
  }

  private openSkinsModal(selectedId?: string): void {
    const st = this.economy.getState();
    const activePreviewId = selectedId ?? this.previewSkinId ?? st.equippedSkinId;
    this.previewSkinId = activePreviewId;
    const previewSkin = KNIFE_SKINS.find((s) => s.id === activePreviewId) ?? KNIFE_SKINS[0];
    const lang = i18n.getLang();

    const cards = KNIFE_SKINS.map((skin) => {
      const owned = st.ownedSkins.includes(skin.id);
      const equipped = st.equippedSkinId === skin.id;
      const selected = skin.id === previewSkin.id;
      const name = lang === 'zh' ? skin.nameZh : skin.nameEn;
      const perk = lang === 'zh' ? skin.perkZh : skin.perkEn;
      return `
        <div class="sc-item-card sc-skin-card ${selected ? 'selected' : ''}" data-preview-skin="${skin.id}">
          ${renderKnifeSkinArt(skin.id, skin.glowColor)}
          <div class="sc-item-info">
            <div class="sc-item-name sc-ico-inline">
              <span>${name}</span>
              <span class="sc-rarity-tag rarity-${skin.rarity}">${this.rarityLabel(skin.rarity)}</span>
            </div>
            <div class="sc-item-desc">${perk}</div>
          </div>
          <button class="sc-mini-btn sc-ico-inline ${equipped ? 'equipped' : ''}" data-skin="${skin.id}" data-cost="${skin.unlockCost}">
            ${equipped ? i18n.t('equipped') : owned ? i18n.t('equip') : `${skin.unlockCost} ${iconSvg('coin', 13)}`}
          </button>
        </div>
      `;
    }).join('');

    this.openModal(
      'skins',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('skins', 22)} ${i18n.t('skins')}</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-skin-preview-box">
        <canvas id="skin-preview-canvas" class="sc-skin-preview-canvas" width="340" height="114"></canvas>
        <div class="sc-skin-preview-meta">
          <span class="sc-rarity-tag rarity-${previewSkin.rarity}">${this.rarityLabel(previewSkin.rarity)}</span>
          <span class="sc-skin-preview-hint">${i18n.t('skinPreviewHint')}</span>
        </div>
      </div>
      <div class="sc-card-list">${cards}</div>
    `
    );

    this.startSkinPreviewLoop(previewSkin);

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());

    this.elModal.querySelectorAll('[data-preview-skin]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-skin]')) return;
        const sid = (card as HTMLElement).dataset.previewSkin!;
        this.engine.sound.playClick();
        this.openSkinsModal(sid);
      });
    });

    this.elModal.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const skinId = (btn as HTMLElement).dataset.skin!;
        const cost = Number((btn as HTMLElement).dataset.cost);
        if (this.economy.unlockOrEquipSkin(skinId, cost)) {
          this.engine.setSkin(skinId);
          this.engine.sound.playCoin();
          this.openSkinsModal(skinId);
        } else {
          this.engine.sound.playFail();
          this.openSkinsModal(skinId);
        }
      });
    });
  }

  private stopSkinPreviewLoop(): void {
    if (this.previewRafId) {
      cancelAnimationFrame(this.previewRafId);
      this.previewRafId = 0;
    }
  }

  private startSkinPreviewLoop(skin: KnifeSkin): void {
    this.stopSkinPreviewLoop();
    const canvas = document.getElementById('skin-preview-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 340;
    const H = 114;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const previewParticles = new ParticleSystem();
    const effects: SlashEffect[] = [];
    let dragStart: Vec2 | null = null;
    let dragEnd: Vec2 | null = null;
    let autoTimer = 0.2;
    let tSec = 0;
    let lastTs = performance.now();

    const triggerSlash = (a: Vec2, b: Vec2, playSfx: boolean) => {
      effects.push({
        start: a,
        end: b,
        timer: 0.42,
        duration: 0.42,
        isLaser: false,
        trailColor: skin.glowColor,
        secondaryColor: skin.secondaryColor,
        trailStyle: skin.trailStyle,
      });
      previewParticles.emitSkinSlashParticles(a, b, skin);
      if (playSfx) {
        this.engine.sound.playWhoosh(false);
        this.engine.sound.playSlicePop(2, true, 'cake', skin.trailStyle);
      }
    };

    const toLocal = (e: PointerEvent): Vec2 => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      this.engine.sound.unlock();
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      dragStart = toLocal(e);
      dragEnd = dragStart;
      autoTimer = 2.4;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      e.preventDefault();
      dragEnd = toLocal(e);
    });
    const endSwipe = (e: PointerEvent) => {
      if (!dragStart) return;
      const end = toLocal(e);
      if (Math.hypot(end.x - dragStart.x, end.y - dragStart.y) >= 14) {
        triggerSlash(dragStart, end, true);
      }
      dragStart = null;
      dragEnd = null;
      autoTimer = 1.6;
    };
    canvas.addEventListener('pointerup', endSwipe);
    canvas.addEventListener('pointercancel', () => {
      dragStart = null;
      dragEnd = null;
    });

    const tick = (now: number) => {
      if (this.activeModal !== 'skins') {
        this.previewRafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      tSec += dt;

      if (!dragStart) {
        autoTimer -= dt;
        if (autoTimer <= 0) {
          autoTimer = 1.35;
          const flip = Math.floor(tSec) % 2 === 0;
          triggerSlash(
            flip ? { x: 42, y: 84 } : { x: 298, y: 84 },
            flip ? { x: 298, y: 26 } : { x: 42, y: 26 },
            false
          );
        }
      }

      for (let i = effects.length - 1; i >= 0; i--) {
        effects[i].timer -= dt;
        if (effects[i].timer <= 0) effects.splice(i, 1);
      }
      previewParticles.update(dt);

      // Dark studio showcase backdrop so every skin's glow pops vividly!
      ctx.fillStyle = '#1E2430';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < W; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 22; gy < H; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Showcase live aim beam while auto-previewing or dragging!
      if (dragStart && dragEnd) {
        drawStyledAimBeam(ctx, dragStart, dragEnd, skin, tSec, false, null);
      } else if (effects.length === 0) {
        drawStyledAimBeam(ctx, { x: 52, y: 82 }, { x: 288, y: 28 }, skin, tSec, false, null);
      }
      for (const fx of effects) {
        drawStyledSlashEffect(ctx, fx, tSec);
      }
      previewParticles.render(ctx);

      this.previewRafId = requestAnimationFrame(tick);
    };
    this.previewRafId = requestAnimationFrame(tick);
  }

  private isCrazyGamesBuild(): boolean {
    return (typeof __CRAZYGAMES_BUILD__ !== 'undefined' && __CRAZYGAMES_BUILD__) || this.ads.isCrazyGamesRelease();
  }

  private openShopModal(): void {
    const st = this.economy.getState();

    // CrazyGames release: 100% functional Rewarded Ad & In-Game Coin Store (zero fake USD / Remove Ads buttons)
    if (this.isCrazyGamesBuild()) {
      const zh = i18n.getLang() === 'zh';
      this.openModal(
        'shop',
        `
        <div class="sc-modal-header">
          <h2 class="sc-modal-title">${iconSvg('shop', 22)} ${i18n.t('shop')}</h2>
          <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
        </div>
        <div class="sc-card-list">
          <div class="sc-item-card">
            <div class="sc-shop-ico-badge">${iconSvg('coin', 26)}</div>
            <div class="sc-item-info">
              <div class="sc-item-name">${zh ? '免费金币补给' : 'Free Coin Stash'}</div>
              <div class="sc-item-desc sc-ico-inline">+300 ${iconSvg('coin', 13)} · ${zh ? '观看激励视频领取' : 'Watch Rewarded Ad'}</div>
            </div>
            <button class="sc-mini-btn sc-chest-claim" data-cg-shop="rv_coins">${zh ? '免费领' : 'WATCH AD'}</button>
          </div>
          <div class="sc-item-card">
            <div class="sc-shop-ico-badge">${iconSvg('laser', 26)}</div>
            <div class="sc-item-info">
              <div class="sc-item-name">${zh ? '超级激光刀 ×1' : 'Super Laser ×1'}</div>
              <div class="sc-item-desc">${zh ? '全屏穿透铁板与玻璃' : 'Pierces steel plates & glass'}</div>
            </div>
            <button class="sc-mini-btn sc-chest-claim" data-cg-shop="rv_laser">${zh ? '免费领' : 'WATCH AD'}</button>
          </div>
          <div class="sc-item-card">
            <div class="sc-shop-ico-badge">${iconSvg('lifebuoy', 26)}</div>
            <div class="sc-item-info">
              <div class="sc-item-name">${zh ? '工坊应急包' : 'Atelier Tool Kit'}</div>
              <div class="sc-item-desc">${zh ? '撤回 ×1 · 吹风机 ×1' : 'Undo ×1 · Blower ×1'}</div>
            </div>
            <button class="sc-mini-btn" data-cg-shop="coin_toolkit" ${st.coins < 450 ? 'disabled' : ''}>450 ${iconSvg('coin', 12)}</button>
          </div>
          <div class="sc-item-card">
            <div class="sc-shop-ico-badge">${iconSvg('flame', 26)}</div>
            <div class="sc-item-info">
              <div class="sc-item-name">${zh ? '双倍激光补给' : 'Twin Laser Pack'}</div>
              <div class="sc-item-desc">${zh ? '超级激光刀 ×2' : 'Super Laser ×2'}</div>
            </div>
            <button class="sc-mini-btn" data-cg-shop="coin_laser2" ${st.coins < 700 ? 'disabled' : ''}>700 ${iconSvg('coin', 12)}</button>
          </div>
          <div class="sc-item-card">
            <div class="sc-shop-ico-badge">${iconSvg('heart', 26)}</div>
            <div class="sc-item-info">
              <div class="sc-item-name">${zh ? '30分钟无限红心' : '30m Infinite Hearts'}</div>
              <div class="sc-item-desc">${zh ? '畅玩所有关卡不扣体力' : 'Unlimited attempts for 30 minutes'}</div>
            </div>
            <button class="sc-mini-btn" data-cg-shop="coin_inf_hearts" ${st.coins < 1200 ? 'disabled' : ''}>1,200 ${iconSvg('coin', 12)}</button>
          </div>
        </div>
      `
      );

      document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
      this.elModal.querySelectorAll('[data-cg-shop]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = (btn as HTMLElement).dataset.cgShop;
          if (act === 'rv_coins') {
            const res = await this.ads.showRewarded('Shop Free +300 Coins');
            if (res.completed) {
              this.economy.addCoins(300);
              this.engine.sound.playCoin();
              this.openShopModal();
            }
          } else if (act === 'rv_laser') {
            const res = await this.ads.showRewarded('Shop Free Super Laser');
            if (res.completed) {
              this.economy.addTool('laser', 1);
              this.engine.sound.playCoin();
              this.openShopModal();
            }
          } else if (act === 'coin_toolkit' && this.economy.spendCoins(450)) {
            this.economy.addTool('undo', 1);
            this.economy.addTool('blower', 1);
            this.engine.sound.playCoin();
            this.openShopModal();
          } else if (act === 'coin_laser2' && this.economy.spendCoins(700)) {
            this.economy.addTool('laser', 2);
            this.engine.sound.playCoin();
            this.openShopModal();
          } else if (act === 'coin_inf_hearts' && this.economy.spendCoins(1200)) {
            this.economy.grantInfiniteHearts(30);
            this.engine.sound.playCoin();
            this.openShopModal();
          }
        });
      });
      return;
    }

    this.openModal(
      'shop',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('shop', 22)} ${i18n.t('shop')}</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-card-list">
        <div class="sc-item-card">
          <div class="sc-shop-ico-badge">${iconSvg('noAds', 26)}</div>
          <div class="sc-item-info">
            <div class="sc-item-name">${i18n.t('noAdsTitle')}</div>
            <div class="sc-item-desc sc-ico-inline">No Interstitials · 1,000 ${iconSvg('coin', 13)} · 30m ${iconSvg('infinity', 14)}${iconSvg('heart', 13)}</div>
          </div>
          <button class="sc-mini-btn ${st.noAdsOwned ? 'equipped' : ''}" data-sku="no_ads_399" ${st.noAdsOwned ? 'disabled' : ''}>
            ${st.noAdsOwned ? i18n.t('purchased') : '$3.99'}
          </button>
        </div>
        <div class="sc-item-card">
          <div class="sc-shop-ico-badge">${iconSvg('lifebuoy', 26)}</div>
          <div class="sc-item-info">
            <div class="sc-item-name">Rescue Pack</div>
            <div class="sc-item-desc sc-ico-inline">1,000 ${iconSvg('coin', 13)} · Blower×1 · Undo×1</div>
          </div>
          <button class="sc-mini-btn" data-sku="rescue_099">$0.99</button>
        </div>
        <div class="sc-item-card">
          <div class="sc-shop-ico-badge">${iconSvg('flame', 26)}</div>
          <div class="sc-item-info">
            <div class="sc-item-name">Hard Starter Pack</div>
            <div class="sc-item-desc sc-ico-inline">1,500 ${iconSvg('coin', 13)} · Laser×2 · Blower×2 · 30m ${iconSvg('heart', 13)}</div>
          </div>
          <button class="sc-mini-btn" data-sku="hard_starter_299">$2.99</button>
        </div>
        <div class="sc-item-card">
          <div class="sc-shop-ico-badge">${iconSvg('piggy', 26)}</div>
          <div class="sc-item-info">
            <div class="sc-item-name">${i18n.t('piggyBank')} (${st.piggyCoins}/${ECONOMY_CONFIG.piggyBankCap})</div>
            <div class="sc-item-desc sc-ico-inline">Break bank to claim saved coins (min 1,000 ${iconSvg('coin', 13)})</div>
          </div>
          <button class="sc-mini-btn" data-sku="piggy_299">$2.99</button>
        </div>
        <div class="sc-item-card">
          <div class="sc-shop-ico-badge">${iconSvg('gem', 26)}</div>
          <div class="sc-item-info">
            <div class="sc-item-name">Pro Craft Bundle</div>
            <div class="sc-item-desc sc-ico-inline">6,000 ${iconSvg('coin', 13)} · All Tools×3 · 60m ${iconSvg('infinity', 14)}${iconSvg('heart', 13)}</div>
          </div>
          <button class="sc-mini-btn" data-sku="pro_999">$9.99</button>
        </div>
      </div>
    `
    );

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
    this.elModal.querySelectorAll('[data-sku]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sku = (btn as HTMLElement).dataset.sku as
          | 'rescue_099'
          | 'hard_starter_299'
          | 'no_ads_399'
          | 'pro_999'
          | 'piggy_299';
        const price = btn.textContent?.trim() || '$2.99';
        const ok = await this.ads.simulatePurchase(`Slice Craft · ${sku}`, price);
        if (ok) {
          this.economy.applyIAPBundle(sku);
          this.engine.sound.playCoin();
          this.openShopModal();
        }
      });
    });
  }

  private openSettingsModal(): void {
    const cgBuild = this.isCrazyGamesBuild();
    this.openModal(
      'settings',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('settings', 22)} ${cgBuild ? i18n.t('settings') : `${i18n.t('settings')} & ${i18n.t('qaTools')}`}</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-stack">
        <div class="sc-setting-row">
          <span class="sc-ico-inline">${iconSvg('soundOn', 18)} ${i18n.t('sound')}</span>
          <button class="sc-mini-btn" id="set-sound">${this.engine.sound.isUserMuted() ? 'OFF' : 'ON'}</button>
        </div>
        <div class="sc-setting-row">
          <span class="sc-ico-inline">${iconSvg('vibrate', 18)} ${i18n.t('shake')}</span>
          <button class="sc-mini-btn" id="set-shake">${this.engine.shakeEnabled ? 'ON' : 'OFF'}</button>
        </div>
        <div class="sc-setting-row">
          <span class="sc-ico-inline">${iconSvg('globe', 18)} ${i18n.t('language')}</span>
          <button class="sc-mini-btn" id="set-lang">${i18n.getLang().toUpperCase()}</button>
        </div>
        ${
          cgBuild
            ? ''
            : `
        <div class="sc-setting-row">
          <span class="sc-ico-inline">${iconSvg('debug', 18)} ${i18n.t('debugOverlay')}</span>
          <button class="sc-mini-btn" id="set-debug">${this.engine.debugMode ? 'ON' : 'OFF'}</button>
        </div>
        <div class="sc-setting-row">
          <span class="sc-ico-inline">${iconSvg('signal', 18)} ${i18n.t('sdkMode')}</span>
          <span style="font-size:12px;color:#0098bd">${this.ads.getMode().toUpperCase()}</span>
        </div>
        <button class="sc-btn sc-btn-cyan" id="btn-run-qa">
          ${iconSvg('shield', 18)} ${i18n.t('runValidator')}
        </button>
        <div class="sc-qa-list hidden" id="qa-output"></div>
        `
        }
      </div>
    `
    );

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
    document.getElementById('set-sound')?.addEventListener('click', () => {
      this.engine.sound.setUserMuted(!this.engine.sound.isUserMuted());
      this.refreshMuteIcon();
      this.openSettingsModal();
    });
    document.getElementById('set-shake')?.addEventListener('click', () => {
      this.engine.shakeEnabled = !this.engine.shakeEnabled;
      this.openSettingsModal();
    });
    document.getElementById('set-lang')?.addEventListener('click', () => {
      i18n.toggle();
      this.openSettingsModal();
    });
    if (!cgBuild) {
      document.getElementById('set-debug')?.addEventListener('click', () => {
        this.engine.debugMode = !this.engine.debugMode;
        this.openSettingsModal();
      });
      document.getElementById('btn-run-qa')?.addEventListener('click', () => {
        const out = document.getElementById('qa-output')!;
        out.classList.remove('hidden');
        out.textContent = i18n.t('validating');
        window.setTimeout(() => {
          const res = StabilityValidator.validateAll(this.levels);
          const passed = res.filter((r) => r.passed).length;
          const lines = [
            `=== STABILITY GATE: ${passed}/${res.length} PASSED ===`,
            ...res.map(
              (r) =>
                `${r.passed ? 'PASS' : 'FAIL'} Lv.${String(r.levelId).padStart(2, '0')} spd=${r.maxInitialSpeed} disp=${r.maxDisplacement}px shred=${r.earlyShredCount}`
            ),
          ];
          out.textContent = lines.join('\n');
        }, 30);
      });
    }
  }

  private openModal(id: string, html: string): void {
    this.stopSkinPreviewLoop();
    this.ads.gameplayStop();
    this.activeModal = id;
    this.elModal.innerHTML = `<div class="sc-modal">${html}</div>`;
    this.elModal.classList.remove('hidden');
  }

  private closeModal(): void {
    this.stopSkinPreviewLoop();
    const wasModal = this.activeModal !== null;
    this.activeModal = null;
    this.elModal.classList.add('hidden');
    this.elModal.innerHTML = '';
    if (wasModal && this.elHome.classList.contains('hidden')) {
      this.ads.gameplayStart();
    }
  }

  private refreshResourcesAndHome(): void {
    const st = this.economy.getState();
    this.elCoins.textContent = st.coins.toLocaleString();
    this.elHearts.textContent = this.economy.hasInfiniteHearts()
      ? i18n.t('infiniteHearts')
      : String(st.lives);

    this.refreshMuteIcon();
    this.refreshToolDock();

    // Update Home Chapter & Play CTA
    const lvl = this.findLevel(st.currentLevel);
    const ch = lvl.chapter ?? Math.ceil(lvl.id / 10);
    document.getElementById('home-chapter-chip')!.innerHTML = `${renderChapterEmblem(ch, 16)} <span>${this.chapterTitle(ch)} (${st.clearedLevels.length}/${this.levels.length})</span>`;
    const playBtn = document.getElementById('btn-play-main')!;
    playBtn.className = 'sc-play-cta';
    const playDiffEl = document.getElementById('home-play-diff')!;
    playDiffEl.textContent = '';
    playDiffEl.classList.add('hidden');
    document.getElementById('home-play-label')!.textContent =
      i18n.getLang() === 'zh'
        ? `${i18n.t('play')} · 第 ${lvl.id} 关`
        : `${i18n.t('play')} · LEVEL ${lvl.id}`;
    document.getElementById('home-play-name')!.textContent =
      i18n.getLang() === 'zh' ? lvl.name : lvl.nameEn ?? lvl.name;

    // Win Streak 3-tier UI
    const unlocked = st.highestUnlocked >= ECONOMY_CONFIG.winStreakUnlockLevel;
    const activeTier = unlocked ? Math.min(3, st.winStreak) : 0;
    document.getElementById('home-streak-status')!.textContent = unlocked
      ? `Tier ${activeTier} / 3`
      : i18n.t('streakUnlock');
    document.querySelectorAll('#home-streak-card .sc-tier').forEach((el) => {
      const t = Number((el as HTMLElement).dataset.tier);
      el.classList.toggle('active', unlocked && t <= activeTier);
    });

    // LiveOps event chips across all 60 levels (100% custom vector icons)
    const liveOps: string[] = [];
    const canClaimDaily = this.economy.canClaimDailyLogin();
    const dayIdx = Math.min(5, st.dailyLoginDay + (canClaimDaily ? 1 : 0));
    liveOps.push(
      `<button class="sc-event-pill daily ${canClaimDaily ? 'ready' : ''}" id="btn-open-daily">${iconSvg('sparkle', 14)} ${i18n.t('dailyGift')} ${dayIdx}/5</button>`
    );
    if (st.clearedLevels.includes(this.levels.length)) {
      liveOps.push(`<span class="sc-event-pill piggy">${iconSvg('trophy', 14)} ${i18n.t('championsLeague')}</span>`);
    } else if (st.highestUnlocked >= 30) {
      liveOps.push(`<span class="sc-event-pill race">${iconSvg('sparkle', 14)} ${i18n.t('weekendRush')}</span>`);
    }
    if (st.highestUnlocked >= 12) {
      liveOps.push(`<span class="sc-event-pill race">${iconSvg('raceFlag', 14)} ${i18n.t('sliceRace')}</span>`);
    }
    if (st.highestUnlocked >= 18) {
      liveOps.push(`<span class="sc-event-pill lava">${iconSvg('lava', 14)} ${i18n.t('lavaQuest')}</span>`);
    }
    if (st.piggyCoins > 0) {
      liveOps.push(
        `<span class="sc-event-pill piggy">${iconSvg('piggy', 15)} ${st.piggyCoins}/${ECONOMY_CONFIG.piggyBankCap} ${iconSvg('coin', 13)}</span>`
      );
    }
    document.getElementById('home-liveops')!.innerHTML = liveOps.join('');
    document.getElementById('btn-open-daily')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.openDailyGiftModal();
    });
  }

  private openDailyGiftModal(): void {
    const st = this.economy.getState();
    const canClaim = this.economy.canClaimDailyLogin();
    const nextDay = Math.min(5, st.dailyLoginDay + 1);

    const cards = DAILY_LOGIN_REWARDS.map((r) => {
      const claimed = r.day <= st.dailyLoginDay;
      const isToday = canClaim && r.day === nextDay;
      const rewardParts = [
        r.coins > 0 ? `+${r.coins} ${iconSvg('coin', 13)}` : '',
        r.blower > 0 ? `+${r.blower} ${iconSvg('blower', 13)}` : '',
        r.laser > 0 ? `+${r.laser} ${iconSvg('laser', 13)}` : '',
        r.skinId ? `${iconSvg('skins', 13)} SKIN` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <div class="sc-daily-card ${claimed ? 'claimed' : ''} ${isToday ? 'today' : ''} ${r.day === 5 ? 'grand' : ''}">
          <div class="sc-daily-day">${i18n.t('dayN', { n: r.day })}</div>
          <div class="sc-daily-reward sc-ico-inline">${rewardParts}</div>
          <div class="sc-daily-status">${claimed ? iconSvg('check', 15) : isToday ? '★' : ''}</div>
        </div>
      `;
    }).join('');

    this.openModal(
      'daily',
      `
      <div class="sc-modal-header">
        <h2 class="sc-modal-title">${iconSvg('sparkle', 22)} ${i18n.t('dailyGiftTitle')}</h2>
        <button class="sc-close-x" id="btn-close-modal">${iconSvg('close', 16)}</button>
      </div>
      <div class="sc-daily-grid">${cards}</div>
      <button class="sc-btn ${canClaim ? 'sc-btn-primary' : 'sc-btn-ghost'}" id="btn-claim-daily" ${canClaim ? '' : 'disabled'}>
        ${canClaim ? i18n.t('dailyClaim') : i18n.t('dailyClaimed')}
      </button>
    `
    );

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeModal());
    document.getElementById('btn-claim-daily')?.addEventListener('click', () => {
      if (this.economy.claimDailyLogin()) {
        this.engine.sound.playCoin();
        this.openDailyGiftModal();
      }
    });
  }

  private getNextUnlockTeaser(
    clearedLevelId: number
  ): { remaining: number; pct: number; labelEn: string; labelZh: string } | null {
    const milestones = [
      { id: 4, labelEn: 'JUICY Rainbow Carve!', labelZh: '爆汁彩虹6连切！' },
      { id: 6, labelEn: 'Iron Ball Glass Smash!', labelZh: '重铁球撞碎玻璃！' },
      { id: 10, labelEn: '37-Fruit Sky-Flood Feast!', labelZh: '37果通天大坝泄洪！' },
      { id: 14, labelEn: 'Giant Fruit Chevron Sieve!', labelZh: '巨果尖顶漏斗挑战！' },
      { id: 15, labelEn: '40-Fruit Twin Sky Spires!', labelZh: '40果通天双子塔泄洪！' },
      { id: 16, labelEn: 'FREE Super Laser + NO BOMB!', labelZh: '免费激光刀 + 排雷机关！' },
      { id: 20, labelEn: 'Ch.2 Grand Chandelier Feast!', labelZh: '第2章三层吊灯狂欢！' },
      { id: 24, labelEn: '21-Fruit Dense Checkerboard!', labelZh: '21果隔格阶梯密阵！' },
      { id: 25, labelEn: 'JUICY Pachinko Peg Cascade!', labelZh: '爆汁弹珠钉阵滚果！' },
      { id: 30, labelEn: '44-Fruit Sky Windmill Falls!', labelZh: '44果螺旋三风车天瀑！' },
      { id: 32, labelEn: '3-TNT Striker Chain Blast!', labelZh: '三连TNT引爆砧连锁！' },
      { id: 40, labelEn: '50-Fruit Sky Carnival!', labelZh: '50果风车弹珠嘉年华！' },
      { id: 45, labelEn: '50-Fruit Sky Pipe Organ!', labelZh: '50果五管风琴通天瀑！' },
      { id: 50, labelEn: 'Lv.50 46-Fruit Sky Theater!', labelZh: '50关天瀑剧场盛典！' },
      { id: 54, labelEn: 'Millstone Giant Fruit Sieve!', labelZh: '磨盘窄口巨果密阵！' },
      { id: 60, labelEn: '61-Fruit Sky Domino Avalanche!', labelZh: '61果通天多米诺雪崩！' },
      { id: 61, labelEn: 'Ch.7 Master Encore Chapter!', labelZh: '第7章 · 终极匠心返场！' },
      { id: 65, labelEn: 'Lv.65 54-Fruit Sky Fireworks!', labelZh: '65关终极烟花·天降百果！' },
    ];
    const next = milestones.find((m) => m.id > clearedLevelId);
    if (!next) return null;
    const prevId = milestones.filter((m) => m.id <= clearedLevelId).slice(-1)[0]?.id ?? 0;
    const span = Math.max(1, next.id - prevId);
    const pct = Math.min(100, Math.max(14, Math.round(((clearedLevelId - prevId) / span) * 100)));
    return {
      remaining: next.id - clearedLevelId,
      pct,
      labelEn: next.labelEn,
      labelZh: next.labelZh,
    };
  }

  private refreshToolDock(): void {
    const st = this.economy.getState();
    const updateBadge = (tool: ToolType, badgeId: string) => {
      const el = document.getElementById(badgeId);
      if (!el) return;
      const qty = st.inventory[tool] ?? 0;
      el.className = 'sc-tool-badge';
      if (qty > 0) {
        el.textContent = String(qty);
      } else if (this.economy.canWatchToolRv(tool)) {
        el.textContent = i18n.t('freeAd');
        el.classList.add('ad-badge');
      } else {
        el.textContent = `${ECONOMY_CONFIG.toolPrices[tool]}`;
        el.classList.add('coin-badge');
      }
    };
    updateBadge('undo', 'badge-undo');
    updateBadge('blower', 'badge-blower');
    updateBadge('laser', 'badge-laser');
  }

  private refreshMuteIcon(): void {
    this.elMute.innerHTML = this.engine.sound.isMuted()
      ? iconSvg('soundOff', 19)
      : iconSvg('soundOn', 19);
  }

  private refreshStaticLabels(): void {
    document.getElementById('home-title')!.innerHTML = renderTitleWordmark(i18n.getLang());
    document.getElementById('home-subtitle')!.textContent = i18n.t('subtitle');
    document.getElementById('home-streak-label')!.innerHTML = `${iconSvg('flame', 16)} <span>${i18n.t('winStreak')}</span>`;
    document.getElementById('tier1-desc')!.textContent = i18n.t('streakTier1');
    document.getElementById('tier2-desc')!.textContent = i18n.t('streakTier2');
    document.getElementById('tier3-desc')!.textContent = i18n.t('streakTier3');
    document.getElementById('nav-levels-txt')!.textContent = i18n.t('levels');
    document.getElementById('nav-skins-txt')!.textContent = i18n.t('skins');
    document.getElementById('nav-shop-txt')!.textContent = i18n.t('shop');
    document.getElementById('lbl-undo')!.textContent = i18n.t('undo');
    document.getElementById('lbl-blower')!.textContent = i18n.t('blower');
    document.getElementById('lbl-laser')!.textContent = i18n.t('laser');
    document.getElementById('lbl-retry')!.textContent = i18n.t('retry');
  }

  private findLevel(id: number): LevelConfig {
    return this.levels.find((l) => l.id === id) ?? this.levels[0];
  }
}
