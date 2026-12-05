# Slice Craft · 切落工坊

**Mobile-First H5 Hybrid-Casual Physics Slicing Game** built with **Vite + TypeScript + Matter.js + Native HTML5 Canvas 2D + Web Audio API + CrazyGames HTML5 SDK v3**.

🎮 **Play Live (GitHub Pages)**: https://ynot-labs.github.io/slice-craft/

---

## Core Architecture

```text
src/
├── main.ts                        # Bootstrap, CrazyGames v3 lifecycle & scroll guards
├── types.ts                       # Strict schemas for levels, physics metadata & snapshots
├── theme.ts                       # Voodoo Scheme 4 high-contrast color tokens & knife skins
├── i18n.ts                        # Bilingual EN / 中文 localization (CrazyGames English default)
├── core/
│   ├── GameEngine.ts              # Fixed Timestep (1/60s), Hitstop (25ms), pointer slicing & DDA
│   ├── PhysicsWorld.ts            # Matter.js wrapper, Sleeping start, column wakeup, force-limited hydraulics
│   ├── PolygonSlicer.ts           # Sutherland-Hodgman half-plane cut, steel ray truncation, sliver filter
│   └── StabilityValidator.ts      # Automated 180-tick static settle & Five-Iron-Laws quality gate
├── gameplay/
│   ├── LevelLoader.ts             # Strict JSON schema loader
│   ├── ShredderSystem.ts          # Bottom vortex suction, chomp rattle, 90% progress & 0.4s aggregated popups
│   ├── HopperTracker.ts           # Off-screen Y < 0 remaining counter, top-edge peeking & jam pulse
│   └── ToolsSystem.ts             # +2/+3 Cuts, Shake/Blower, Laser Blade, Undo physics snapshot stack
├── juice/
│   ├── Renderer.ts                # 2-pass 45° flat shadow zero-blur pipeline & zero-clipping squash/stretch
│   ├── ParticleSystem.ts          # 160-slot object-pooled geometric confetti, glass shards & steel sparks
│   └── SoundSynth.ts              # Procedural Web Audio pentatonic slice combo & Foley synth
├── monetization/
│   ├── AdSdkAdapter.ts            # CrazyGames HTML5 SDK v3 + interactive Mock SDK fallback
│   └── EconomyManager.ts          # 5 Hearts, 900/1900/2900 revive ladder, 3-Tier Win Streak, IAA guardrails & DDA
├── ui/
│   └── UIController.ts            # Finished Atelier Home, HUD, 5-Chapter 100-level map, Skins, Shop & live QA Drawer
└── levels/
    └── levels.json                # Complete 100-Level Campaign across all 5 Chapters (Lv.1–Lv.100, incl. 6 Benchmarks)
```

## Five Physical Iron Laws (Enforced by CI)
1. **No internal dead rivets** inside sliceable target blocks — pegs strictly support from outside; pivots only on non-target mechanisms (seesaws & rotating windmills).
2. **Intuitive slope physics** — ramps and funnels use `>= 28°` angles and low friction (`<= 0.04`).
3. **90% area clear + micro-sliver auto-dissolve** (`< 3%` original area immediately sparkles & credits progress).
4. **Silent sleeping start & force-limited hydraulics** — zero initial jitter/overlap; hydraulic walls (including Chapter 5 center bidirectional pistons) pause at `maxPressure` and resume smoothly upon cut release.
5. **Instant visual material readability** — Scheme 4 Voodoo High-Contrast procedural vectors (soft clay, multi-layer, hard shell, 2-hit frozen crust, steel plates, frosted glass, iron balls, elastic bounce pads, windmills) with zero external PNG overhead.

## Commands

```bash
npm install
npm run dev              # Local development server
npm run validate:levels  # Headless 180-tick StabilityValidator across all 100 levels
npm test                 # Vitest physics & 100-level campaign playability suite
npm run build            # Production bundle (relative paths for CrazyGames ZIP & GitHub Pages)
```

## CrazyGames Deployment Ready
- Loads `https://sdk.crazygames.com/crazygames-sdk-v3.js` with `SDK.init()`, `loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, `requestAd('midgame' | 'rewarded')`, and `muteAudio` synchronization.
- Relative Vite asset paths (`base: './'`) — upload `dist/` directly as a CrazyGames HTML5 ZIP or host on GitHub Pages.
- Zero custom fullscreen button; prevents browser scroll on wheel, Space, and Arrow keys.
