import './styles.css';
import rawLevels from './levels/levels.json';
import { LevelLoader } from './gameplay/LevelLoader';
import { GameEngine } from './core/GameEngine';
import { SoundSynth } from './juice/SoundSynth';
import { AdSdkAdapter } from './monetization/AdSdkAdapter';
import { EconomyManager } from './monetization/EconomyManager';
import { UIController } from './ui/UIController';

/**
 * CrazyGames Requirement: prevent browser page scroll on wheel / arrow / spacebar.
 */
function installCrazyGamesScrollGuards(): void {
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

async function bootstrap(): Promise<void> {
  installCrazyGamesScrollGuards();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  if (!canvas) throw new Error('Missing #game-canvas');

  const sound = new SoundSynth();
  const economy = new EconomyManager();
  const levels = LevelLoader.parseLevels(rawLevels);

  const ads = new AdSdkAdapter({
    onAdStarted: () => {
      sound.setAdMuted(true);
    },
    onAdEnded: () => {
      sound.setAdMuted(false);
    },
    onPlatformMuteChange: (muted) => {
      sound.setPlatformMuted(muted);
    },
  });

  // Initialize CrazyGames SDK v3 (auto-falls back cleanly to Mock SDK outside CrazyGames)
  await ads.init();
  ads.loadingStart();

  let ui!: UIController;

  const engine = new GameEngine(canvas, sound, {
    onHudUpdate: (hud) => ui?.updateHud(hud),
    onLevelWon: (level, cutsRemaining, pct) => {
      ui?.handleLevelWon(level, cutsRemaining, pct);
    },
    onNearMiss: (level, pct, reviveCount, freeRvUsed) => {
      ui?.handleNearMiss(level, pct, reviveCount, freeRvUsed);
    },
    onBlockShredded: () => {
      economy.incrementBlocksShredded(1);
    },
  });

  ui = new UIController(levels, engine, economy, ads);

  // Keep canvas razor-sharp across orientation/viewport changes
  window.addEventListener('resize', () => engine.setupCanvasDPR());

  // Pause audio cleanly on browser tab hide (CrazyGames QA requirement)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sound.setAdMuted(true);
    } else {
      sound.setAdMuted(false);
    }
  });

  ui.showHome();
  engine.startLoop();
  ads.loadingStop();
}

bootstrap().catch((err) => {
  console.error('[Slice Craft] Failed to initialize:', err);
});
