/**
 * Scheme 4: Voodoo Minimal High-Contrast Color Tokens
 * Strictly following 《切落工坊 Slice Craft》视觉风格与渲染落地规范
 */
export const COLORS = {
  // Background & Hopper Channel
  bgMain: '#F7F6F2',
  hopperChannel: '#EAE9E4',
  hopperBorder: '#DFDDD6',
  flatShadow: 'rgba(30, 36, 48, 0.08)',
  shadowOffsetX: 10,
  shadowOffsetY: 10,

  // 4 Primary High-Contrast Target Block Colors (Voodoo Scheme 4)
  orange: '#FF6B2B',
  cyan: '#00D4FF',
  magenta: '#FF1E8E',
  lime: '#8CE619',

  // Bright core variants for multi_layer inner blocks (0.6x scale)
  orangeCore: '#FFE047',
  cyanCore: '#E8FBFF',
  magentaCore: '#FFD4EC',
  limeCore: '#F4FF9E',

  // Mechanisms & Unsliceable Structures
  steelBody: '#323A46',
  steelDark: '#232933',
  steelLight: '#495364',
  cautionYellow: '#FFD000',

  // External Support Pegs (3 concentric rings)
  pegOuter: '#8E99A8',
  pegMid: '#D9DFE8',
  pegHighlight: '#FFFFFF',

  // Hard Shell (Non-caution gray diagonal hatch)
  hardShellFrame: '#4A5260',
  hardShellFill: '#C8CFD8',
  hardShellHatch: '#9AA4B2',

  // Frozen Shell (2-hit ice crust)
  frozenOuter: '#A7ECFF',
  frozenInner: '#E5F9FF',
  frozenCrack: '#FFFFFF',

  // Fragile Glass Wall
  glassFill: 'rgba(142, 227, 255, 0.55)',
  glassStroke: 'rgba(100, 195, 235, 0.85)',
  glassShine: 'rgba(255, 255, 255, 0.72)',

  // Heavy Iron Ball
  ironFill: '#2B313C',
  ironStroke: '#FFFFFF',
  ironHighlight: 'rgba(255, 255, 255, 0.55)',

  // Interactive VFX & HUD
  bladeCore: '#FFFFFF',
  bladeGlow: '#FFE047',
  laserCore: '#FFFFFF',
  laserGlow: '#FF1E8E',
  blockedRed: '#FF3B30',
  sparkOrange: '#FF8A00',

  hydraulicActive: '#7CFF00',
  hydraulicPaused: '#FF3B30',

  hudDark: '#232933',
  hudProgressFill: '#00D4FF',
  hudWinGold: '#FFD000',
  hudTextDark: '#1E2430',
  hudTextMuted: '#6B7485',
} as const;

export const VOODOO_PALETTE = [
  COLORS.orange,
  COLORS.cyan,
  COLORS.magenta,
  COLORS.lime,
] as const;

export const VOODOO_CORE_MAP: Record<string, string> = {
  [COLORS.orange]: COLORS.orangeCore,
  [COLORS.cyan]: COLORS.cyanCore,
  [COLORS.magenta]: COLORS.magentaCore,
  [COLORS.lime]: COLORS.limeCore,
};

/**
 * Deterministic mapping from level JSON layer hex colors to Voodoo Scheme 4 high-contrast tokens.
 * Preserves neighbor color contrast (adjacent blocks in JSON have distinct hues -> distinct Voodoo hues).
 */
export function mapToVoodooColors(rawLayers: string[], type: string, indexHint = 0): string[] {
  if (type === 'iron_core') {
    return [COLORS.ironFill, COLORS.steelLight];
  }
  if (type === 'hard_shell') {
    return [COLORS.hardShellFill, COLORS.hardShellFrame];
  }
  if (type === 'frozen_shell') {
    return [COLORS.frozenOuter, COLORS.frozenInner];
  }

  const primaryRaw = (rawLayers[0] || '').toUpperCase();
  let primary: string;

  // Map distinct JSON palette families onto the 4 Voodoo primaries
  if (
    primaryRaw.includes('FF9F') ||
    primaryRaw.includes('FF6B') ||
    primaryRaw.includes('E74C') ||
    primaryRaw.includes('9B59') ||
    primaryRaw.includes('8E44') ||
    primaryRaw.includes('FF1E')
  ) {
    primary = COLORS.magenta;
  } else if (
    primaryRaw.includes('48DB') ||
    primaryRaw.includes('54A0') ||
    primaryRaw.includes('3498') ||
    primaryRaw.includes('2980') ||
    primaryRaw.includes('00D4')
  ) {
    primary = COLORS.cyan;
  } else if (
    primaryRaw.includes('1DD1') ||
    primaryRaw.includes('2ECC') ||
    primaryRaw.includes('8CE6')
  ) {
    primary = COLORS.lime;
  } else if (
    primaryRaw.includes('FECA') ||
    primaryRaw.includes('FDE') ||
    primaryRaw.includes('F39C') ||
    primaryRaw.includes('E67E') ||
    primaryRaw.includes('F1C4') ||
    primaryRaw.includes('FF6B2B')
  ) {
    primary = COLORS.orange;
  } else {
    primary = VOODOO_PALETTE[indexHint % VOODOO_PALETTE.length];
  }

  if (type === 'multi_layer') {
    // High-contrast contrasting inner core (e.g. lime watermelon -> magenta core, orange cake -> cyan/yellow core)
    if (primary === COLORS.lime) {
      return [COLORS.lime, COLORS.magenta];
    }
    if (primary === COLORS.orange) {
      return [COLORS.orange, COLORS.orangeCore];
    }
    if (primary === COLORS.magenta) {
      return [COLORS.magenta, COLORS.orangeCore];
    }
    return [COLORS.cyan, COLORS.cyanCore];
  }

  return [primary];
}

export interface KnifeSkin {
  id: string;
  nameEn: string;
  nameZh: string;
  glowColor: string;
  coreColor: string;
  unlockCost: number; // 0 = default free
  unlockLevel?: number;
}

export const KNIFE_SKINS: KnifeSkin[] = [
  {
    id: 'classic_gold',
    nameEn: 'Sunbeam Blade',
    nameZh: '金光主厨刀',
    glowColor: '#FFE047',
    coreColor: '#FFFFFF',
    unlockCost: 0,
  },
  {
    id: 'electric_cyan',
    nameEn: 'Cryo Edge',
    nameZh: '电光青刃',
    glowColor: '#00D4FF',
    coreColor: '#FFFFFF',
    unlockCost: 600,
  },
  {
    id: 'neon_magenta',
    nameEn: 'Hyper Plasma',
    nameZh: '霓虹品红刃',
    glowColor: '#FF1E8E',
    coreColor: '#FFFFFF',
    unlockCost: 1200,
  },
  {
    id: 'acid_lime',
    nameEn: 'Venom Slice',
    nameZh: '青柠极速刃',
    glowColor: '#8CE619',
    coreColor: '#FFFFFF',
    unlockCost: 1800,
  },
];

// Logical viewport constants (exact specification)
export const WORLD_WIDTH = 420;
export const WORLD_HEIGHT = 740;
export const SHREDDER_TOP_Y = 675;
export const SHREDDER_KILL_Y = 695;
export const FIXED_DT_SEC = 1 / 60;
export const FIXED_DT_MS = 1000 / 60;
