import { iconSvg } from '../ui/Icons';

/**
 * Pluggable IAA / IAP Adapter supporting CrazyGames HTML5 SDK v3
 * with automatic fallback to a high-fidelity interactive Mock UI when hosted on GitHub Pages / standalone.
 */

export type AdMode = 'crazygames' | 'crazygames_local' | 'mock';

export interface AdResult {
  completed: boolean;
  reason?: string;
}

interface CrazyGamesSDKv3 {
  environment: 'crazygames' | 'local' | 'disabled';
  init: () => Promise<void>;
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    settings: {
      muteAudio: boolean;
    };
    addSettingsChangeListener?: (cb: (settings: { muteAudio: boolean }) => void) => void;
  };
  ad: {
    requestAd: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
  user?: {
    systemInfo?: {
      locale?: string;
    };
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

export interface AdAudioHooks {
  onAdStarted: () => void;
  onAdEnded: () => void;
  onPlatformMuteChange: (muted: boolean) => void;
}

export class AdSdkAdapter {
  private mode: AdMode = 'mock';
  private sdk: CrazyGamesSDKv3 | null = null;
  private isGameplayActive = false;
  private platformMuted = false;
  private hooks: AdAudioHooks;

  constructor(hooks: AdAudioHooks) {
    this.hooks = hooks;
  }

  public getMode(): AdMode {
    return this.mode;
  }

  public isCrazyGamesRelease(): boolean {
    if (typeof __CRAZYGAMES_BUILD__ !== 'undefined' && __CRAZYGAMES_BUILD__) {
      return true;
    }
    return this.mode === 'crazygames';
  }

  public isPlatformAudioMuted(): boolean {
    return this.platformMuted;
  }

  private waitForCrazyGamesScript(timeoutMs = 1500): Promise<void> {
    if (typeof window === 'undefined' || window.CrazyGames?.SDK) return Promise.resolve();
    const script = document.querySelector<HTMLScriptElement>('script[src*="crazygames-sdk"]');
    if (!script) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      script.addEventListener('load', done, { once: true });
      script.addEventListener('error', done, { once: true });
      window.setTimeout(done, timeoutMs);
    });
  }

  public async init(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!window.CrazyGames?.SDK) {
      await this.waitForCrazyGamesScript(1500);
    }
    const cg = window.CrazyGames?.SDK;
    if (!cg) {
      this.mode = 'mock';
      return;
    }

    try {
      // Race SDK.init() with a 1.6s timeout so non-CrazyGames hosts (e.g. GitHub Pages) never block
      await Promise.race([
        cg.init(),
        new Promise<void>((resolve) => setTimeout(resolve, 1600)),
      ]);

      const env = cg.environment;
      if (env === 'crazygames' || env === 'local') {
        this.sdk = cg;
        this.mode = env === 'crazygames' ? 'crazygames' : 'crazygames_local';
        this.platformMuted = Boolean(cg.game?.settings?.muteAudio);
        this.hooks.onPlatformMuteChange(this.platformMuted);

        cg.game?.addSettingsChangeListener?.((settings) => {
          this.platformMuted = Boolean(settings.muteAudio);
          this.hooks.onPlatformMuteChange(this.platformMuted);
        });
      } else {
        this.mode = 'mock';
      }
    } catch {
      this.mode = 'mock';
    }
  }

  public loadingStart(): void {
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // safe no-op
    }
  }

  public loadingStop(): void {
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // safe no-op
    }
  }

  public gameplayStart(): void {
    if (this.isGameplayActive) return;
    this.isGameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // safe no-op
    }
  }

  public gameplayStop(): void {
    if (!this.isGameplayActive) return;
    this.isGameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // safe no-op
    }
  }

  public happytime(): void {
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // safe no-op
    }
  }

  public showInterstitial(): Promise<AdResult> {
    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    if (this.sdk) {
      return new Promise((resolve) => {
        try {
          this.sdk!.ad.requestAd('midgame', {
            adStarted: () => this.hooks.onAdStarted(),
            adFinished: () => {
              this.hooks.onAdEnded();
              if (wasPlaying) this.gameplayStart();
              resolve({ completed: true });
            },
            adError: (err) => {
              this.hooks.onAdEnded();
              if (wasPlaying) this.gameplayStart();
              resolve({ completed: false, reason: String(err) });
            },
          });
        } catch (err) {
          this.hooks.onAdEnded();
          if (wasPlaying) this.gameplayStart();
          resolve({ completed: false, reason: String(err) });
        }
      });
    }

    // High-fidelity Mock Interstitial overlay
    return this.showMockAdOverlay('interstitial', 'Interstitial Ad Break', 2.0).then((res) => {
      if (wasPlaying) this.gameplayStart();
      return res;
    });
  }

  public showRewarded(placementLabel: string): Promise<AdResult> {
    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    if (this.sdk) {
      return new Promise((resolve) => {
        try {
          this.sdk!.ad.requestAd('rewarded', {
            adStarted: () => this.hooks.onAdStarted(),
            adFinished: () => {
              this.hooks.onAdEnded();
              if (wasPlaying) this.gameplayStart();
              resolve({ completed: true });
            },
            adError: (err) => {
              this.hooks.onAdEnded();
              if (wasPlaying) this.gameplayStart();
              resolve({ completed: false, reason: String(err) });
            },
          });
        } catch (err) {
          this.hooks.onAdEnded();
          if (wasPlaying) this.gameplayStart();
          resolve({ completed: false, reason: String(err) });
        }
      });
    }

    // High-fidelity Mock Rewarded Video overlay
    return this.showMockAdOverlay('rewarded', placementLabel, 2.4).then((res) => {
      if (wasPlaying) this.gameplayStart();
      return res;
    });
  }

  public simulatePurchase(title: string, price: string): Promise<boolean> {
    if (typeof __CRAZYGAMES_BUILD__ !== 'undefined' && __CRAZYGAMES_BUILD__) {
      return Promise.resolve(false);
    }
    if (typeof document === 'undefined') return Promise.resolve(true);

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'sc-mock-overlay';
      overlay.innerHTML = `
        <div class="sc-mock-card">
          <div class="sc-mock-badge">IAP CHECKOUT · SANDBOX</div>
          <h3 class="sc-mock-title">${escapeHtml(title)}</h3>
          <div class="sc-mock-price">${escapeHtml(price)}</div>
          <p class="sc-mock-sub">Simulated Store Purchase (No real charge in Web Preview)</p>
          <div class="sc-mock-actions">
            <button class="sc-btn sc-btn-primary" data-act="confirm">Confirm Purchase</button>
            <button class="sc-btn sc-btn-ghost" data-act="cancel">Cancel</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const cleanup = (ok: boolean) => {
        overlay.remove();
        resolve(ok);
      };
      overlay.querySelector('[data-act="confirm"]')?.addEventListener('click', () => cleanup(true));
      overlay.querySelector('[data-act="cancel"]')?.addEventListener('click', () => cleanup(false));
    });
  }

  private showMockAdOverlay(
    type: 'interstitial' | 'rewarded',
    label: string,
    durationSec: number
  ): Promise<AdResult> {
    if (typeof document === 'undefined') return Promise.resolve({ completed: true });

    this.hooks.onAdStarted();

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'sc-mock-overlay';
      const isRV = type === 'rewarded';
      overlay.innerHTML = `
        <div class="sc-mock-card sc-mock-ad">
          <div class="sc-mock-badge">${isRV ? 'REWARDED VIDEO · MOCK SDK' : 'MIDGAME AD · MOCK SDK'}</div>
          <div class="sc-mock-ad-stage">
            <div class="sc-mock-ad-icon">${isRV ? iconSvg('adPlay', 48) : iconSvg('tv', 48)}</div>
            <div class="sc-mock-title">${escapeHtml(label)}</div>
            <div class="sc-mock-bar-wrap"><div class="sc-mock-bar-fill"></div></div>
            <div class="sc-mock-timer">Reward ready in ${durationSec.toFixed(1)}s...</div>
          </div>
          <div class="sc-mock-actions">
            ${isRV ? '<button class="sc-btn sc-btn-ghost" data-act="abort">Close (No Reward)</button>' : ''}
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const fill = overlay.querySelector('.sc-mock-bar-fill') as HTMLElement;
      const timerEl = overlay.querySelector('.sc-mock-timer') as HTMLElement;

      const start = performance.now();
      let finished = false;
      let rafId = 0;

      const finish = (completed: boolean) => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(rafId);
        overlay.remove();
        this.hooks.onAdEnded();
        resolve({ completed });
      };

      overlay.querySelector('[data-act="abort"]')?.addEventListener('click', () => finish(false));

      const tick = (now: number) => {
        const elapsed = (now - start) / 1000;
        const pct = Math.min(1, elapsed / durationSec);
        if (fill) fill.style.width = `${(pct * 100).toFixed(1)}%`;
        const rem = Math.max(0, durationSec - elapsed);
        if (timerEl) {
          timerEl.textContent =
            rem > 0
              ? `${isRV ? 'Reward in' : 'Resuming in'} ${rem.toFixed(1)}s...`
              : isRV
              ? 'Reward Unlocked!'
              : 'Done!';
        }
        if (elapsed >= durationSec) {
          finish(true);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}
