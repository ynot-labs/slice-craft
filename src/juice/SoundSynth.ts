/**
 * Ear-Verified CC0 Blade-Whoosh & ASMR Foley Audio Engine.
 *
 * Acoustic design:
 * - Blade Slash (playWhoosh): Real CC0 fast air swish + steel blade zip (`blade_whoosh_1..3.mp3`), ZERO bass boom.
 * - Object Cut (playSlicePop): Real CC0 crisp knife-slice & soap/sand ASMR texture (`slice_crisp_1..3.mp3`,
 *   `slice_jelly_1..2.mp3`) with gentle ascending pitch + soft close-mic marimba pentatonic sparkle.
 * - Bottom Shredder (playShredCrunch): Soothing ASMR bubble-pop / gentle droplet crumble (`shred_asmr_1..4.mp3`)
 *   + delicate high-passed fine-sand fizz, ZERO low-frequency explosions or thuds.
 * - Mechanisms: Clean metallic blade ting (`steel_ting_1.mp3`), sparkling glass chime + shard cascade,
 *   dry wood knock (`hard_knock_1.mp3`), and crisp micro UI tick (`ui_tick_1.mp3`).
 */
const PENTATONIC_HZ = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export type SfxSlot =
  | 'blade_whoosh'
  | 'slice_crisp'
  | 'slice_jelly'
  | 'shred_asmr'
  | 'glass_chime'
  | 'steel_ting'
  | 'hard_knock'
  | 'ui_tick';

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private userMuted = false;
  private platformMuted = false;
  private adMuted = false;
  private lastShredTime = 0;
  private shredStreak = 0;
  private defaultPackRequested = false;

  // Ear-verified CC0 MP3 Foley buffers (high-passed >= 240Hz, zero sub-bass explosions)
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
      blade_whoosh: [
        './sfx/blade_whoosh_1.mp3',
        './sfx/blade_whoosh_2.mp3',
        './sfx/blade_whoosh_3.mp3',
      ],
      slice_crisp: [
        './sfx/slice_crisp_1.mp3',
        './sfx/slice_crisp_2.mp3',
        './sfx/slice_crisp_3.mp3',
      ],
      slice_jelly: ['./sfx/slice_jelly_1.mp3', './sfx/slice_jelly_2.mp3'],
      shred_asmr: [
        './sfx/shred_asmr_1.mp3',
        './sfx/shred_asmr_2.mp3',
        './sfx/shred_asmr_3.mp3',
        './sfx/shred_asmr_4.mp3',
      ],
      glass_chime: ['./sfx/glass_chime_1.mp3'],
      steel_ting: ['./sfx/steel_ting_1.mp3'],
      hard_knock: ['./sfx/hard_knock_1.mp3'],
      ui_tick: ['./sfx/ui_tick_1.mp3'],
    });
  }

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
              // Fallback gracefully to procedural air/ASMR synthesis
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

  private playCustomSample(
    slot: SfxSlot,
    rate = 1.0,
    volume = 0.4,
    delaySec = 0,
    highpassHz = 0
  ): boolean {
    const ctx = this.ready();
    if (!ctx) return false;
    const list = this.customBuffers.get(slot);
    if (!list || list.length === 0) return false;
    const buf = list[Math.floor(Math.random() * list.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.6, Math.min(2.0, rate * (0.95 + Math.random() * 0.1)));

    const gain = ctx.createGain();
    gain.gain.value = volume;

    if (highpassHz > 0) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = highpassHz;
      src.connect(hp).connect(gain).connect(ctx.destination);
    } else {
      src.connect(gain).connect(ctx.destination);
    }
    src.start(ctx.currentTime + delaySec);
    return true;
  }

  private ready(): AudioContext | null {
    if (this.isMuted()) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /**
   * Razor Blade Air Whoosh (刀破空声):
   * Authentic CC0 air-swish + subtle high-frequency air-cut whisper, ZERO bass boom.
   */
  public playWhoosh(isLaser = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isLaser) {
      // Crisp high-energy plasma laser sweep + harmonic sparkle (zero muddy boom)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2200, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.24);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(hp).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);

      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1760, now);
      shimmer.frequency.exponentialRampToValueAtTime(3520, now + 0.14);
      sGain.gain.setValueAtTime(0.075, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      shimmer.connect(sGain).connect(ctx.destination);
      shimmer.start(now);
      shimmer.stop(now + 0.19);

      this.playCustomSample('blade_whoosh', 1.32, 0.42, 0, 520);
      return;
    }

    // Play ear-verified CC0 blade air whoosh!
    if (this.playCustomSample('blade_whoosh', 1.08, 0.52, 0, 260)) {
      return;
    }

    // Procedural fallback: smooth razor air-cut sweep (bandpass 3.6kHz -> 1.1kHz, zero low-end!)
    const dur = 0.13;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3600, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + dur);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  /**
   * ASMR Crisp Material Cut + Soft Marimba Pentatonic Sparkle (+ Legendary Prism crystal chime):
   * - Crisp knife-through-soap/sand/jelly ASMR texture (high-passed >= 380Hz, zero boom!)
   * - Staggered multi-block delay with ascending pentatonic pitch
   */
  public playSlicePop(
    comboIndex: number,
    isMultiLayer = false,
    theme = 'cake',
    skinStyle = 'blade'
  ): void {
    const ctx = this.ready();
    if (!ctx) return;

    // Limit stacked voices on huge multi-slice combos so mix stays silky and clean
    if (comboIndex > 6) return;

    const delaySec = Math.min(comboIndex * 0.028, 0.16);
    const comboRate = Math.pow(1.045, Math.min(comboIndex, 6));
    const slot: SfxSlot = theme === 'jelly' ? 'slice_jelly' : 'slice_crisp';

    // Legendary Prism skin adds an ethereal crystal bell shimmer!
    if (skinStyle === 'prism' && comboIndex <= 3) {
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      const t0 = ctx.currentTime + delaySec;
      chime.type = 'sine';
      chime.frequency.setValueAtTime(PENTATONIC_HZ[comboIndex % PENTATONIC_HZ.length] * 4, t0);
      cg.gain.setValueAtTime(0.04, t0);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      chime.connect(cg).connect(ctx.destination);
      chime.start(t0);
      chime.stop(t0 + 0.19);
    }

    const played = this.playCustomSample(
      slot,
      comboRate,
      isMultiLayer ? 0.34 : 0.28,
      delaySec,
      380
    );

    if (played) {
      if (isMultiLayer && theme !== 'jelly') {
        this.playCustomSample('slice_jelly', comboRate * 1.12, 0.18, delaySec + 0.015, 360);
      }
      this.playWarmMarimbaNote(ctx, comboIndex, isMultiLayer);
      return;
    }

    // Procedural ASMR fallback: fine high-frequency granular whisper + marimba
    const now = ctx.currentTime + delaySec;
    const crunchDur = isMultiLayer ? 0.095 : 0.07;
    const len = Math.floor(ctx.sampleRate * crunchDur);
    const crunchBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const cData = crunchBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      cData[i] = (Math.random() < 0.15 ? Math.random() * 2 - 1 : 0) * env;
    }

    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = crunchBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(theme === 'jelly' ? 2400 : 4800 + comboIndex * 220, now);
    bp.Q.value = 1.4;

    const crunchGain = ctx.createGain();
    crunchGain.gain.setValueAtTime(0.11, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + crunchDur);

    crunchSrc.connect(bp).connect(crunchGain).connect(ctx.destination);
    crunchSrc.start(now);

    this.playWarmMarimbaNote(ctx, comboIndex, isMultiLayer);
  }

  private playWarmMarimbaNote(
    ctx: AudioContext,
    comboIndex: number,
    isMultiLayer: boolean
  ): void {
    const now = ctx.currentTime + Math.min(comboIndex * 0.028, 0.16);
    const freq = PENTATONIC_HZ[comboIndex % PENTATONIC_HZ.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    if (isMultiLayer) {
      const overtone = ctx.createOscillator();
      const oGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.0, now);
      oGain.gain.setValueAtTime(0.028, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      overtone.connect(oGain).connect(ctx.destination);
      overtone.start(now);
      overtone.stop(now + 0.05);
    }
  }

  public playSteelClank(): void {
    if (this.playCustomSample('steel_ting', 1.05, 0.42, 0, 500)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [1480, 2340, 3420];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  public playHardShellThud(): void {
    if (this.playCustomSample('hard_knock', 1.05, 0.36, 0, 220)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.055);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * Sparkling Crystal Glass Shatter (zero bass boom — pure crystal chimes + fine glass shards)
   */
  public playGlassShatter(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Layer crystal glass chime sample (high-passed >= 800Hz)
    this.playCustomSample('glass_chime', 1.15, 0.32, 0, 800);

    // Fine sparkling glass shard burst (highpass 3.4kHz)
    const dur = 0.22;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] =
        (Math.random() < 0.35 ? Math.random() * 2 - 1 : 0) * Math.pow(1 - i / data.length, 1.7);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp).connect(ng).connect(ctx.destination);
    src.start(now);

    const chimes = [2850, 3580, 4420, 5240];
    chimes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + idx * 0.024;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.045, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    });
  }

  /**
   * Soothing ASMR Bottom Shredder Sound (底部搅碎 ASMR):
   * Delicate bubble-pop / crisp soap-crumble cascade with ascending pitch feel — ZERO explosion or bass thud!
   */
  public playShredCrunch(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastShredTime < 0.068) return;

    // Gentle musical pitch climb during continuous avalanche pours
    if (now - this.lastShredTime < 0.35) {
      this.shredStreak = Math.min(10, this.shredStreak + 1);
    } else {
      this.shredStreak = 0;
    }
    this.lastShredTime = now;

    const pitchScale = 0.94 + this.shredStreak * 0.035;

    // Layer 1: Ear-verified CC0 ASMR bubble/drop pop (high-passed >= 320Hz, gentle volume)
    const playedSample = this.playCustomSample('shred_asmr', pitchScale, 0.24, 0, 320);

    // Layer 2: Ultra-delicate close-mic ASMR fine sugar/foam crumble whisper (4kHz–7.5kHz, zero bass!)
    const dur = 0.048;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() < 0.14 ? Math.random() * 2 - 1 : 0) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4600 + Math.random() * 1800;
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(playedSample ? 0.048 : 0.085, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(nGain).connect(ctx.destination);
    src.start(now);

    if (!playedSample) {
      // Soft ASMR water-drop pop fallback
      const pop = ctx.createOscillator();
      const pGain = ctx.createGain();
      pop.type = 'sine';
      const f0 = (440 + Math.random() * 120) * pitchScale;
      pop.frequency.setValueAtTime(f0, now);
      pop.frequency.exponentialRampToValueAtTime(f0 * 1.55, now + 0.032);
      pGain.gain.setValueAtTime(0.06, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
      pop.connect(pGain).connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.042);
    }
  }

  public playBlowerGust(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.44;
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
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.linearRampToValueAtTime(1180, now + 0.22);
    bp.frequency.linearRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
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
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.34);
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
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    });
  }

  public playClick(): void {
    if (this.playCustomSample('ui_tick', 1.0, 0.28, 0, 300)) return;
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.025);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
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
      g.gain.setValueAtTime(0.085, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  /** Crisp taut rope snip (twang + snap) */
  public playRopeSnip(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.075);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Punchy TNT barrel explosion (tight sub thump + crackle burst, zero muddy clipping) */
  public playTntBlast(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Sub punch
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    og.gain.setValueAtTime(0.26, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    // Filtered crackle noise
    const dur = 0.28;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.8);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(920, now);
    lp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(ng).connect(ctx.destination);
    src.start(now);
  }

  /** Satisfying green-light mechanical button click + rising gate unlock chime */
  public playButtonGate(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, idx) => {
      const t0 = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /** Urgent descending buzzer when a hazard bomb enters the shredder */
  public playHazardAlarm(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [280, 185].forEach((f, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.linearRampToValueAtTime(f * 0.78, t0 + 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }

  /** Radiant royal chord when the Golden Star Core is delivered */
  public playGoldenCore(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }
}
