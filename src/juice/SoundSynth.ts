/**
 * ASMR Foley Web Audio Synthesizer + Pluggable CC0 Sample Loader.
 *
 * Acoustic design inspired by top hybrid-casual ASMR slicers (Kinetic Sand, Soap Carving, Fruit Crunch):
 * - Close-mic granular micro-crackle burst (2.8kHz–7.8kHz crisp fiber/sand/soap cutting texture)
 * - Wet resonant jelly squish sweep (1800Hz -> 620Hz bandpass) for jelly/fruit blocks
 * - Warm wooden marimba/kalimba pentatonic combo scaling (soothing, zero harsh digital beep)
 * - Soft crisp bubble-crumble shredder crunch
 * - Optional drop-in real CC0 audio clips (`public/sfx/*.ogg` / `.mp3`) with pitch jitter!
 */
const PENTATONIC_HZ = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export type SfxSlot =
  | 'slice_crunch'
  | 'slice_fiber'
  | 'slice_jelly'
  | 'glass_shatter'
  | 'steel_clank'
  | 'hard_thud'
  | 'shred_crunch'
  | 'ui_click';

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private userMuted = false;
  private platformMuted = false;
  private adMuted = false;
  private lastShredTime = 0;
  private defaultPackRequested = false;

  // Real CC0 ASMR Foley buffers (Kenney Impact Sounds, mastered to universal MP3)
  private customBuffers = new Map<SfxSlot, AudioBuffer[]>();

  constructor() {
    try {
      const saved = localStorage.getItem('slice_craft_muted');
      if (saved === '1') this.userMuted = true;
    } catch {
      // ignore
    }
  }

  public isMuted(): boolean {
    return this.userMuted || this.platformMuted || this.adMuted;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public setUserMuted(muted: boolean): void {
    this.userMuted = muted;
    try {
      localStorage.setItem('slice_craft_muted', muted ? '1' : '0');
    } catch {
      // ignore
    }
  }

  public setPlatformMuted(muted: boolean): void {
    this.platformMuted = muted;
  }

  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.defaultPackRequested && this.ctx) {
      this.defaultPackRequested = true;
      void this.preloadDefaultAsmrPack();
    }
  }

  public preloadDefaultAsmrPack(): Promise<void> {
    return this.loadCustomSamples({
      slice_crunch: ['./sfx/slice_crunch_1.mp3', './sfx/slice_crunch_2.mp3', './sfx/slice_crunch_3.mp3'],
      slice_fiber: ['./sfx/slice_fiber_1.mp3', './sfx/slice_fiber_2.mp3'],
      slice_jelly: ['./sfx/slice_jelly_1.mp3', './sfx/slice_jelly_2.mp3'],
      glass_shatter: ['./sfx/glass_shatter_1.mp3', './sfx/glass_shatter_2.mp3'],
      steel_clank: ['./sfx/steel_clank_1.mp3', './sfx/steel_clank_2.mp3'],
      hard_thud: ['./sfx/hard_thud_1.mp3'],
      shred_crunch: ['./sfx/shred_pop_1.mp3', './sfx/shred_pop_2.mp3'],
      ui_click: ['./sfx/ui_click_1.mp3'],
    });
  }

  /**
   * Drop-in loader for CC0 / Royalty-Free ASMR recordings (MP3/OGG/WAV).
   */
  public async loadCustomSamples(manifest: Partial<Record<SfxSlot, string[]>>): Promise<void> {
    if (typeof window === 'undefined' || !this.ctx) return;
    const tasks: Promise<void>[] = [];
    for (const [slot, urls] of Object.entries(manifest) as Array<[SfxSlot, string[]]>) {
      tasks.push(
        (async () => {
          const decoded: AudioBuffer[] = [];
          for (const url of urls) {
            try {
              const resp = await fetch(url);
              if (!resp.ok) continue;
              const arr = await resp.arrayBuffer();
              const buf = await this.ctx!.decodeAudioData(arr);
              decoded.push(buf);
            } catch {
              // Graceful fallback to procedural ASMR Foley synth
            }
          }
          if (decoded.length > 0) {
            this.customBuffers.set(slot, decoded);
          }
        })()
      );
    }
    await Promise.all(tasks);
  }

  private playCustomSample(slot: SfxSlot, rate = 1.0, volume = 0.55, delaySec = 0): boolean {
    const ctx = this.ready();
    if (!ctx) return false;
    const list = this.customBuffers.get(slot);
    if (!list || list.length === 0) return false;
    const buf = list[Math.floor(Math.random() * list.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    src.start(ctx.currentTime + delaySec);
    return true;
  }

  private ready(): AudioContext | null {
    if (this.isMuted()) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public playWhoosh(isLaser = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isLaser) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    // Soft silky blade whisper (ASMR close-mic air swoosh)
    const dur = 0.11;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(880, now + dur);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  /**
   * ASMR Layered Slice Foley + Warm Marimba Pentatonic Pop:
   * - Layer 1: Granular micro-crackle (kinetic sand / soap / crisp fruit fiber slice)
   * - Layer 2: Material texture (wet jelly squish vs crisp cake crunch)
   * - Layer 3: Soft close-mic marimba pentatonic combo pluck
   */
  public playSlicePop(comboIndex: number, isMultiLayer = false, theme = 'cake'): void {
    const ctx = this.ready();
    if (!ctx) return;

    const delaySec = Math.min(comboIndex * 0.026, 0.16);
    const comboRate = Math.pow(1.055, Math.min(comboIndex, 8));
    const preferredSlot: SfxSlot =
      theme === 'jelly'
        ? 'slice_jelly'
        : theme === 'watermelon' || isMultiLayer
        ? 'slice_fiber'
        : 'slice_crunch';

    const playedMain = this.playCustomSample(preferredSlot, comboRate, isMultiLayer ? 0.62 : 0.52, delaySec);
    if (playedMain) {
      // Layer subtle secondary crisp kinetic-sand crackle on multi_layer blocks!
      if (isMultiLayer) {
        this.playCustomSample('slice_crunch', comboRate * 1.15, 0.34, delaySec + 0.015);
      }
      this.playWarmMarimbaNote(ctx, comboIndex, isMultiLayer);
      return;
    }

    const now = ctx.currentTime + delaySec;

    // --- LAYER 1 (Procedural Fallback): ASMR Granular Crisp Micro-Crackle ---
    const crunchDur = isMultiLayer ? 0.115 : 0.085;
    const len = Math.floor(ctx.sampleRate * crunchDur);
    const crunchBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const cData = crunchBuf.getChannelData(0);

    const grainDensity = theme === 'jelly' ? 0.06 : 0.14;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 0.8) * Math.min(1, i / (len * 0.12));
      if (Math.random() < grainDensity) {
        cData[i] = (Math.random() * 2 - 1) * env;
      } else {
        cData[i] = (Math.random() * 2 - 1) * 0.14 * env;
      }
    }

    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = crunchBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(theme === 'jelly' ? 2200 : 4200 + comboIndex * 220, now);
    hp.frequency.exponentialRampToValueAtTime(theme === 'jelly' ? 950 : 6200, now + crunchDur);
    hp.Q.value = theme === 'jelly' ? 2.4 : 1.1;

    const crunchGain = ctx.createGain();
    crunchGain.gain.setValueAtTime(isMultiLayer ? 0.24 : 0.18, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + crunchDur);

    crunchSrc.connect(hp).connect(crunchGain).connect(ctx.destination);
    crunchSrc.start(now);

    // --- LAYER 2: Wet Squish / Juicy Pop for Jelly & Watermelon ---
    if (theme === 'jelly' || theme === 'watermelon' || isMultiLayer) {
      const sqOsc = ctx.createOscillator();
      const sqGain = ctx.createGain();
      sqOsc.type = 'sine';
      const baseF = 320 + (comboIndex % 5) * 45;
      sqOsc.frequency.setValueAtTime(baseF * 0.72, now);
      sqOsc.frequency.exponentialRampToValueAtTime(baseF * 1.85, now + 0.045);
      sqGain.gain.setValueAtTime(0.001, now);
      sqGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      sqGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      sqOsc.connect(sqGain).connect(ctx.destination);
      sqOsc.start(now);
      sqOsc.stop(now + 0.062);
    }

    // --- LAYER 3: Warm Close-Mic Marimba / Woodblock Pentatonic Pluck ---
    this.playWarmMarimbaNote(ctx, comboIndex, isMultiLayer);
  }

  private playWarmMarimbaNote(
    ctx: AudioContext,
    comboIndex: number,
    isMultiLayer: boolean
  ): void {
    const now = ctx.currentTime + Math.min(comboIndex * 0.026, 0.16);
    const freq = PENTATONIC_HZ[comboIndex % PENTATONIC_HZ.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * (isMultiLayer ? 3.0 : 3.98), now);
    oGain.gain.setValueAtTime(0.04, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    overtone.connect(oGain).connect(ctx.destination);
    overtone.start(now);
    overtone.stop(now + 0.035);
  }

  public playSteelClank(): void {
    if (this.playCustomSample('steel_clank', 1.0, 0.55)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [920, 1480, 2340];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.15);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }
  }

  public playHardShellThud(): void {
    if (this.playCustomSample('hard_thud', 0.95, 0.6)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.085);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playGlassShatter(): void {
    if (this.playCustomSample('glass_shatter', 1.0, 0.6)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const dur = 0.28;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.2, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp).connect(ng).connect(ctx.destination);
    src.start(now);

    const chimes = [2650, 3320, 4120, 4880];
    chimes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + idx * 0.022;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.055, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /**
   * Soft ASMR bubble-crumble & crisp foam crunch when shredder swallows pieces
   */
  public playShredCrunch(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastShredTime < 0.055) return;
    this.lastShredTime = now;

    if (this.playCustomSample('shred_crunch', 1.0, 0.4)) return;

    // Soft tactile pop + crisp granular crumble (soothing ASMR feel, zero harsh buzz)
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'sine';
    const f0 = 260 + Math.random() * 140;
    pop.frequency.setValueAtTime(f0, now);
    pop.frequency.exponentialRampToValueAtTime(f0 * 1.45, now + 0.032);
    pGain.gain.setValueAtTime(0.08, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    pop.connect(pGain).connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.045);

    const dur = 0.055;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() < 0.18 ? (Math.random() * 2 - 1) * (1 - i / data.length) : 0;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200 + Math.random() * 1400;
    bp.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(nGain).connect(ctx.destination);
    src.start(now);
  }

  public playBlowerGust(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.48;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.linearRampToValueAtTime(980, now + 0.24);
    bp.frequency.linearRampToValueAtTime(320, now + dur);
    bp.Q.value = 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
  }

  public playVictory(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  public playFail(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 349.23, 293.66];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  public playClick(): void {
    if (this.playCustomSample('ui_click', 1.18, 0.35)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.032);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playCoin(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((f, idx) => {
      const t0 = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  }
}
