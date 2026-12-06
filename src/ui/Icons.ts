/**
 * Voodoo Scheme 4 Custom Multi-Tone Vector Icon Kit, Art-Text Wordmarks,
 * Blade Skin Illustrations, Modal Art Banners & Chapter Emblems.
 *
 * Zero external image fetches, zero OS emoji inconsistencies, razor-sharp at any DPR,
 * and < 4 KB gzipped with zero per-frame Canvas overhead.
 */

export type IconName =
  | 'home'
  | 'heart'
  | 'coin'
  | 'blade'
  | 'soundOn'
  | 'soundOff'
  | 'settings'
  | 'close'
  | 'check'
  | 'undo'
  | 'blower'
  | 'laser'
  | 'retry'
  | 'map'
  | 'skins'
  | 'shop'
  | 'flame'
  | 'trophy'
  | 'star'
  | 'confetti'
  | 'adPlay'
  | 'tv'
  | 'warning'
  | 'lifebuoy'
  | 'noAds'
  | 'piggy'
  | 'gem'
  | 'infinity'
  | 'raceFlag'
  | 'lava'
  | 'sparkle'
  | 'vibrate'
  | 'globe'
  | 'debug'
  | 'signal'
  | 'shield'
  | 'shock';

const INK = '#232933';

const ICON_PATHS: Record<IconName, string> = {
  home: `
    <path d="M3.5 11.2 12 4l8.5 7.2" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5.5 10.2V20a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-9.8L12 4.8z" fill="#00D4FF" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <rect x="9.6" y="13.8" width="4.8" height="7.7" rx="1.2" fill="#FFFFFF" stroke="${INK}" stroke-width="1.8"/>
  `,
  heart: `
    <path d="M12 20.8S3.6 15.2 3.6 9.3a4.7 4.7 0 0 1 8.4-2.9 4.7 4.7 0 0 1 8.4 2.9c0 5.9-8.4 11.5-8.4 11.5z" fill="#FF3B5C" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M7.1 8.4c0-1.3 1-2.2 2.2-2.2" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  `,
  coin: `
    <circle cx="12" cy="12" r="9.2" fill="#FFD000" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="12" cy="12" r="6.1" fill="#FFE866" stroke="#C79C00" stroke-width="1.4"/>
    <path d="M12 8.2 13.1 10.6 15.7 11 13.8 12.8 14.3 15.4 12 14.1 9.7 15.4 10.2 12.8 8.3 11 10.9 10.6z" fill="#FF6B2B"/>
  `,
  blade: `
    <path d="M19.8 3.6 9.4 14l2.8 2.8c3.6-2.2 6.8-6.4 7.6-13.2z" fill="#FFFFFF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M18.4 5.8c-.7 3.6-2.4 6.5-5.3 8.6" fill="none" stroke="#00D4FF" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M9.4 14 4.2 19.2a1.6 1.6 0 0 0 2.3 2.3l5.7-4.7z" fill="#FF6B2B" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
  `,
  soundOn: `
    <path d="M4.5 9.2h3.8L13.5 5v14l-5.2-4.2H4.5a1.2 1.2 0 0 1-1.2-1.2v-3.2a1.2 1.2 0 0 1 1.2-1.2z" fill="#00D4FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16.5 8.8a4.6 4.6 0 0 1 0 6.4M19 6.3a8 8 0 0 1 0 11.4" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round"/>
  `,
  soundOff: `
    <path d="M4.5 9.2h3.8L13.5 5v14l-5.2-4.2H4.5a1.2 1.2 0 0 1-1.2-1.2v-3.2a1.2 1.2 0 0 1 1.2-1.2z" fill="#C8CFD8" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="m16.2 9.2 5.2 5.6M21.4 9.2l-5.2 5.6" fill="none" stroke="#FF3B30" stroke-width="2.4" stroke-linecap="round"/>
  `,
  settings: `
    <path d="M10.1 2.8h3.8l.6 2.5a7.2 7.2 0 0 1 1.8.8l2.2-1.3 2.7 2.7-1.3 2.2c.3.6.6 1.2.8 1.8l2.5.6v3.8l-2.5.6a7.2 7.2 0 0 1-.8 1.8l1.3 2.2-2.7 2.7-2.2-1.3a7.2 7.2 0 0 1-1.8.8l-.6 2.5h-3.8l-.6-2.5a7.2 7.2 0 0 1-1.8-.8l-2.2 1.3-2.7-2.7 1.3-2.2a7.2 7.2 0 0 1-.8-1.8l-2.5-.6v-3.8l2.5-.6c.2-.6.5-1.2.8-1.8L2.8 7.5l2.7-2.7 2.2 1.3c.6-.3 1.2-.6 1.8-.8z" fill="#D9DFE8" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round" transform="scale(0.84) translate(2.3 2.3)"/>
    <circle cx="12" cy="12" r="3.4" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
  `,
  close: `
    <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
  `,
  check: `
    <circle cx="12" cy="12" r="9.5" fill="#8CE619" stroke="${INK}" stroke-width="2"/>
    <path d="M7.6 12.2 10.8 15.4 16.8 8.8" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  undo: `
    <path d="M8.6 6.2 3.8 10.6l4.8 4.4V12h5.2a3.7 3.7 0 1 1 0 7.4H10" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M8.6 6.2 3.8 10.6l4.8 4.4z" fill="#00D4FF" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  blower: `
    <path d="M3.5 9.2h11.2a2.6 2.6 0 1 0-2.5-3.3" fill="none" stroke="#00D4FF" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M3.5 9.2h11.2a2.6 2.6 0 1 0-2.5-3.3" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
    <path d="M2.8 13.4h15.2a2.6 2.6 0 1 1-2.4 3.6" fill="none" stroke="#00B5E6" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M5.2 17.6h6.4a2.1 2.1 0 1 1-1.9 2.9" fill="none" stroke="#8CE619" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="19.6" cy="7.2" r="1.5" fill="#00D4FF"/>
  `,
  laser: `
    <path d="M13.8 2.4 5.4 13.1h5.8L9.6 21.6l9-11.2h-5.6z" fill="#FF1E8E" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M12.7 5.5 8.2 11.7h3.6l-.8 5.2" fill="none" stroke="#FFE047" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  retry: `
    <path d="M19.2 11.8A7.2 7.2 0 1 1 17 6.6" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M18.6 3.6v4.6H14" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  map: `
    <path d="M3.5 6.2 9 4.2l6 2 5.5-2v13.6L15 19.8l-6-2-5.5 2z" fill="#8CE619" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9 4.2v13.6M15 6.2v13.6" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="15" cy="11.2" r="2.2" fill="#FF6B2B" stroke="${INK}" stroke-width="1.4"/>
  `,
  skins: `
    <path d="M19.5 4.2 10.5 13.2l2.4 2.4c3.2-2.1 5.9-5.8 6.6-11.4z" fill="#00D4FF" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M4.5 4.2 13.5 13.2l-2.4 2.4C7.9 13.5 5.2 9.8 4.5 4.2z" fill="#FFD000" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="m8.2 15.5-3.4 3.4M15.8 15.5l3.4 3.4" stroke="#FF6B2B" stroke-width="3" stroke-linecap="round"/>
  `,
  shop: `
    <path d="M4 9.5h16v9.8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.3z" fill="#FFFFFF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M3 9.5 5.2 4.2h13.6L21 9.5z" fill="#FF6B2B" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9 4.2v5.3M15 4.2v5.3" stroke="${INK}" stroke-width="1.8"/>
    <rect x="9.4" y="13.4" width="5.2" height="7.4" rx="1" fill="#00D4FF" stroke="${INK}" stroke-width="1.8"/>
  `,
  flame: `
    <path d="M12.4 2.6c1 3.2 5.4 5.3 5.4 10.3a6 6 0 1 1-12 0c0-2.6 1.3-4.6 2.7-6.1.3 1.4 1 2.2 1.8 2.4-.5-2.6.6-5 2.1-6.6z" fill="#FF6B2B" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M12 10.8c1.5 1.6 2.6 3 2.6 4.7a2.8 2.8 0 0 1-5.6 0c0-1.7 1.2-3 3-4.7z" fill="#FFD000"/>
  `,
  trophy: `
    <path d="M6.5 4.2h11v4.6a5.5 5.5 0 0 1-11 0z" fill="#FFD000" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M6.5 6.2H3.8a2.3 2.3 0 0 0 2.7 3.8M17.5 6.2h2.7a2.3 2.3 0 0 1-2.7 3.8" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M12 14.4v3.4M8 20h8" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="7.4" y="17.8" width="9.2" height="2.6" rx="1.2" fill="#FF6B2B" stroke="${INK}" stroke-width="1.6"/>
  `,
  star: `
    <path d="M12 3.2 14.8 8.8l6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9z" fill="#FFD000" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M12 6.4 13.4 9.3" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
  `,
  confetti: `
    <path d="M4.2 19.8 8.4 7.8l7.8 7.8z" fill="#FF1E8E" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M14.2 5.2 16 3.4M18.8 9.2l2-.8M16.8 12.8l2.2 1.2" stroke="#FFD000" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="19" cy="5.4" r="1.7" fill="#00D4FF"/>
    <circle cx="12.2" cy="4.2" r="1.4" fill="#8CE619"/>
  `,
  adPlay: `
    <rect x="2.8" y="4.8" width="18.4" height="14.4" rx="3.4" fill="#00D4FF" stroke="${INK}" stroke-width="2"/>
    <path d="M10.2 8.8 15.8 12l-5.6 3.2z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
  `,
  tv: `
    <rect x="3" y="6.2" width="18" height="13" rx="3" fill="#FFD000" stroke="${INK}" stroke-width="2"/>
    <path d="m9 3.5 3 2.7 3-2.7" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="5.8" y="9" width="9.2" height="7.4" rx="1.4" fill="#FFFFFF" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="17.8" cy="11.2" r="1.1" fill="${INK}"/>
    <circle cx="17.8" cy="14.6" r="1.1" fill="#FF6B2B"/>
  `,
  warning: `
    <path d="M12 3.5 21 19.5H3z" fill="#FFD000" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M12 9.4v4.6" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="12" cy="16.7" r="1.3" fill="${INK}"/>
  `,
  lifebuoy: `
    <circle cx="12" cy="12" r="8.8" fill="#FF3B30" stroke="${INK}" stroke-width="2"/>
    <circle cx="12" cy="12" r="4.2" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
    <path d="M9.6 3.6h4.8v4.2H9.6zM9.6 16.2h4.8v4.2H9.6zM3.6 9.6h4.2v4.8H3.6zM16.2 9.6h4.2v4.8h-4.2z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.3"/>
  `,
  noAds: `
    <circle cx="12" cy="12" r="9" fill="#FF1E8E" stroke="${INK}" stroke-width="2"/>
    <text x="12" y="14.6" text-anchor="middle" font-size="8.2" font-weight="900" fill="#FFFFFF" font-family="system-ui,sans-serif">AD</text>
    <path d="M6.2 6.2 17.8 17.8" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M6.2 6.2 17.8 17.8" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.4"/>
  `,
  piggy: `
    <ellipse cx="12.2" cy="13.2" rx="7.6" ry="6" fill="#FF7EB6" stroke="${INK}" stroke-width="2"/>
    <circle cx="19.2" cy="13.4" r="2.1" fill="#FFB3D6" stroke="${INK}" stroke-width="1.8"/>
    <path d="M9.5 7.4 7.6 5.2l3.4.9" fill="#FF7EB6" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M10.2 10.6h3.8" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="15.2" cy="11.6" r="1.1" fill="${INK}"/>
    <circle cx="12.1" cy="6.4" r="2.2" fill="#FFD000" stroke="${INK}" stroke-width="1.4"/>
  `,
  gem: `
    <path d="M6.2 4.5h11.6L21 9.6 12 20.4 3 9.6z" fill="#00D4FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M3 9.6h18M8.8 4.5 7.6 9.6 12 20.4l4.4-10.8-1.2-5.1" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/>
  `,
  infinity: `
    <path d="M7.2 8.2a3.8 3.8 0 1 0 0 7.6c3.2 0 6.4-7.6 9.6-7.6a3.8 3.8 0 1 1 0 7.6c-3.2 0-6.4-7.6-9.6-7.6z" fill="none" stroke="#FFD000" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M7.2 8.2a3.8 3.8 0 1 0 0 7.6c3.2 0 6.4-7.6 9.6-7.6a3.8 3.8 0 1 1 0 7.6c-3.2 0-6.4-7.6-9.6-7.6z" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
  `,
  raceFlag: `
    <path d="M5.5 4v16.5" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M5.5 4.6h13l-2.4 4.4 2.4 4.4h-13z" fill="#FFFFFF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="6.5" y="5.6" width="3.2" height="3.2" fill="${INK}"/>
    <rect x="12.8" y="5.6" width="3.2" height="3.2" fill="${INK}"/>
    <rect x="9.7" y="8.8" width="3.2" height="3.6" fill="${INK}"/>
  `,
  lava: `
    <path d="M3.2 19.6 9.2 7.8h5.6l6 11.8z" fill="#495364" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9.4 7.8c0 2.8 1.2 3.8 2.6 5 1.4-1.2 2.6-2.2 2.6-5z" fill="#FF6B2B"/>
    <circle cx="12" cy="4.8" r="2.1" fill="#FFD000" stroke="${INK}" stroke-width="1.4"/>
  `,
  sparkle: `
    <path d="M12 2.5 14.3 9.7 21.5 12l-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3z" fill="#FFD000" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="18.6" cy="5.4" r="1.6" fill="#00D4FF"/>
  `,
  vibrate: `
    <rect x="7.4" y="3.8" width="9.2" height="16.4" rx="2.2" fill="#00D4FF" stroke="${INK}" stroke-width="2"/>
    <path d="M10.4 17.2h3.2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M4.2 8.2v7.6M19.8 8.2v7.6" stroke="#FF6B2B" stroke-width="2.2" stroke-linecap="round"/>
  `,
  globe: `
    <circle cx="12" cy="12" r="8.8" fill="#00D4FF" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="12" cy="12" rx="4.2" ry="8.6" fill="none" stroke="${INK}" stroke-width="1.8"/>
    <path d="M3.6 12h16.8M5.2 7.6h13.6M5.2 16.4h13.6" fill="none" stroke="${INK}" stroke-width="1.6"/>
  `,
  debug: `
    <polygon points="12,3.4 20.2,8.2 20.2,15.8 12,20.6 3.8,15.8 3.8,8.2" fill="#8CE619" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M12 3.4v17.2M3.8 8.2l16.4 7.6M20.2 8.2 3.8 15.8" stroke="${INK}" stroke-width="1.4" opacity="0.65"/>
  `,
  signal: `
    <rect x="4" y="14.5" width="3.4" height="5.5" rx="1" fill="#8CE619" stroke="${INK}" stroke-width="1.6"/>
    <rect x="10.3" y="10" width="3.4" height="10" rx="1" fill="#00D4FF" stroke="${INK}" stroke-width="1.6"/>
    <rect x="16.6" y="4.8" width="3.4" height="15.2" rx="1" fill="#FF6B2B" stroke="${INK}" stroke-width="1.6"/>
  `,
  shield: `
    <path d="M12 2.8 19.6 6v5.8c0 4.8-3.3 8-7.6 9.4-4.3-1.4-7.6-4.6-7.6-9.4V6z" fill="#8CE619" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="m8.8 12.1 2.4 2.4 4.4-4.8" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  shock: `
    <circle cx="12" cy="12" r="9.2" fill="#FF6B2B" stroke="${INK}" stroke-width="2"/>
    <path d="M12 6.8v6.2" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="12" cy="16.6" r="1.6" fill="#FFFFFF"/>
  `,
};

export function iconSvg(name: IconName, size = 18, extraClass = ''): string {
  const cls = extraClass ? `sc-svg-ico ${extraClass}` : 'sc-svg-ico';
  return `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

/**
 * Bespoke Voodoo Split-Slash Art-Text Wordmark for Home Screen (EN & ZH).
 */
export function renderTitleWordmark(lang: 'en' | 'zh'): string {
  if (lang === 'zh') {
    return `
      <svg class="sc-wordmark-svg" viewBox="0 0 340 104" role="img" aria-label="切落工坊">
        <defs>
          <linearGradient id="wmGradZh" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFE44D"/>
            <stop offset="55%" stop-color="#FF7A2B"/>
            <stop offset="100%" stop-color="#FF3B5C"/>
          </linearGradient>
          <clipPath id="wmTopZh"><polygon points="0,0 340,0 340,40 0,66"/></clipPath>
          <clipPath id="wmBotZh"><polygon points="0,66 340,40 340,104 0,104"/></clipPath>
        </defs>
        <!-- Bottom half -->
        <g clip-path="url(#wmBotZh)">
          <text x="174" y="80" text-anchor="middle" font-size="60" font-weight="900" letter-spacing="4" font-family="'Fredoka','PingFang SC','Microsoft YaHei',sans-serif" fill="#232933">切落工坊</text>
          <text x="170" y="75" text-anchor="middle" font-size="60" font-weight="900" letter-spacing="4" font-family="'Fredoka','PingFang SC','Microsoft YaHei',sans-serif" fill="url(#wmGradZh)" stroke="#232933" stroke-width="8" paint-order="stroke fill" stroke-linejoin="round">切落工坊</text>
        </g>
        <!-- Top half subtly shifted along diagonal blade cut -->
        <g clip-path="url(#wmTopZh)" transform="translate(-3, -2)">
          <text x="174" y="80" text-anchor="middle" font-size="60" font-weight="900" letter-spacing="4" font-family="'Fredoka','PingFang SC','Microsoft YaHei',sans-serif" fill="#232933">切落工坊</text>
          <text x="170" y="75" text-anchor="middle" font-size="60" font-weight="900" letter-spacing="4" font-family="'Fredoka','PingFang SC','Microsoft YaHei',sans-serif" fill="url(#wmGradZh)" stroke="#232933" stroke-width="8" paint-order="stroke fill" stroke-linejoin="round">切落工坊</text>
        </g>
        <!-- Razor blade slash gleam -->
        <polygon points="10,67 332,37 336,41 14,70" fill="#232933" opacity="0.22"/>
        <polygon points="12,65 330,38 332,40 14,68" fill="#FFFFFF"/>
        <polygon points="100,58 292,41 294,43 102,60" fill="#FFE047"/>
        <!-- Corner sparkle accent -->
        <path d="M312 22 315 29 322 32 315 35 312 42 309 35 302 32 309 29z" fill="#00D4FF" stroke="#232933" stroke-width="1.6"/>
      </svg>
    `;
  }

  return `
    <svg class="sc-wordmark-svg" viewBox="0 0 340 104" role="img" aria-label="SLICE CRAFT">
      <defs>
        <linearGradient id="wmSliceGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFE853"/>
          <stop offset="55%" stop-color="#FF7B29"/>
          <stop offset="100%" stop-color="#FF3B5C"/>
        </linearGradient>
        <linearGradient id="wmCraftGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5CF0FF"/>
          <stop offset="100%" stop-color="#00B8F0"/>
        </linearGradient>
        <clipPath id="wmTopEn"><polygon points="0,0 340,0 340,40 0,68"/></clipPath>
        <clipPath id="wmBotEn"><polygon points="0,68 340,40 340,104 0,104"/></clipPath>
      </defs>
      <!-- Bottom half -->
      <g clip-path="url(#wmBotEn)">
        <text x="174" y="76" text-anchor="middle" font-size="48" font-weight="900" letter-spacing="1.5" font-family="'Fredoka','Outfit',system-ui,sans-serif" fill="#232933">SLICE CRAFT</text>
        <text x="170" y="71" text-anchor="middle" font-size="48" font-weight="900" letter-spacing="1.5" font-family="'Fredoka','Outfit',system-ui,sans-serif" stroke="#232933" stroke-width="9" paint-order="stroke fill" stroke-linejoin="round">
          <tspan fill="url(#wmSliceGrad)">SLICE</tspan><tspan fill="url(#wmCraftGrad)"> CRAFT</tspan>
        </text>
      </g>
      <!-- Top half subtly shifted along diagonal slash -->
      <g clip-path="url(#wmTopEn)" transform="translate(-3, -2)">
        <text x="174" y="76" text-anchor="middle" font-size="48" font-weight="900" letter-spacing="1.5" font-family="'Fredoka','Outfit',system-ui,sans-serif" fill="#232933">SLICE CRAFT</text>
        <text x="170" y="71" text-anchor="middle" font-size="48" font-weight="900" letter-spacing="1.5" font-family="'Fredoka','Outfit',system-ui,sans-serif" stroke="#232933" stroke-width="9" paint-order="stroke fill" stroke-linejoin="round">
          <tspan fill="url(#wmSliceGrad)">SLICE</tspan><tspan fill="url(#wmCraftGrad)"> CRAFT</tspan>
        </text>
      </g>
      <!-- Razor blade slash gleam -->
      <polygon points="8,69 332,37 335,41 11,72" fill="#232933" opacity="0.22"/>
      <polygon points="10,67 330,38 332,40 12,70" fill="#FFFFFF"/>
      <polygon points="96,59 296,41 298,43 98,61" fill="#FFE047"/>
      <path d="M316 18 319 25 326 28 319 31 316 38 313 31 306 28 313 25z" fill="#8CE619" stroke="#232933" stroke-width="1.6"/>
    </svg>
  `;
}

/**
 * Bespoke Art-Text Ribbon Header for Victory / Bonus / Near-Miss Modals.
 */
export function renderModalArtBanner(
  kind: 'victory' | 'bonus' | 'near_miss',
  titleText: string
): string {
  const palette =
    kind === 'bonus'
      ? { bg1: '#FF3B9A', bg2: '#FF8A00', text: '#FFF4A3', accent: '#00D4FF' }
      : kind === 'near_miss'
      ? { bg1: '#FF6B2B', bg2: '#FF3B30', text: '#FFFFFF', accent: '#FFD000' }
      : { bg1: '#8CE619', bg2: '#00D4FF', text: '#FFFFFF', accent: '#FFD000' };

  const uid = `b_${kind}`;
  const stars =
    kind === 'near_miss'
      ? `<circle cx="34" cy="18" r="5" fill="#FFD000" stroke="${INK}" stroke-width="2"/>
         <circle cx="286" cy="18" r="5" fill="#00D4FF" stroke="${INK}" stroke-width="2"/>`
      : `<g transform="translate(116,2) scale(0.95)">${ICON_PATHS.star}</g>
         <g transform="translate(144,-4) scale(1.22)">${ICON_PATHS.star}</g>
         <g transform="translate(178,2) scale(0.95)">${ICON_PATHS.star}</g>`;

  return `
    <div class="sc-art-banner">
      <svg viewBox="0 0 320 76" class="sc-art-banner-svg" aria-label="${titleText}">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${palette.bg1}"/>
            <stop offset="100%" stop-color="${palette.bg2}"/>
          </linearGradient>
        </defs>
        <!-- Ribbon tails -->
        <polygon points="8,30 42,30 42,66 14,66 24,48" fill="${palette.accent}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="312,30 278,30 278,66 306,66 296,48" fill="${palette.accent}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <!-- Main chunky 3D banner plate -->
        <rect x="30" y="24" width="260" height="44" rx="14" fill="${INK}" transform="translate(0,4)"/>
        <rect x="30" y="24" width="260" height="44" rx="14" fill="url(#${uid})" stroke="${INK}" stroke-width="3.2"/>
        <!-- Top glossy strip -->
        <rect x="44" y="29" width="232" height="7" rx="3.5" fill="#FFFFFF" opacity="0.28"/>
        <!-- Crown stars / accents -->
        ${stars}
        <!-- Bold extruded art title -->
        <text x="160" y="55" text-anchor="middle" font-size="22" font-weight="900" letter-spacing="0.8" font-family="'Fredoka','Outfit','PingFang SC',sans-serif" fill="${palette.text}" stroke="${INK}" stroke-width="5.5" paint-order="stroke fill" stroke-linejoin="round">${titleText}</text>
      </svg>
    </div>
  `;
}

/**
 * Custom SVG Blade Skin Illustration for the Blades Atelier Modal.
 */
export function renderKnifeSkinArt(skinId: string, glowColor: string): string {
  const bladeStyle =
    skinId === 'electric_cyan'
      ? `
        <path d="M40 8 15 33l6 6c9-5 16-14 19-31z" fill="#E8FBFF" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 14 23 27l3 3" fill="none" stroke="${glowColor}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M15 33 7 41a3 3 0 0 0 4.2 4.2l9.8-6.2z" fill="#0098BD" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      `
      : skinId === 'neon_magenta'
      ? `
        <path d="M41 7 14 34l7 6c8-6 17-18 20-33z" fill="#FFD4EC" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 13 19 30" stroke="${glowColor}" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M14 34 7 41a3 3 0 0 0 4.2 4.2l9.8-5.2z" fill="#232933" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="15" cy="36" r="2.2" fill="${glowColor}"/>
      `
      : skinId === 'acid_lime'
      ? `
        <path d="M40 9c-3 14-10 23-20 29l-5-5C22 22 30 14 40 9z" fill="#F4FF9E" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M35 14c-4 8-10 14-16 18" fill="none" stroke="${glowColor}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M15 33 7 41a3 3 0 0 0 4.2 4.2l8.8-5.2z" fill="#5EA30A" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      `
      : skinId === 'sakura_ribbon'
      ? `
        <path d="M40 8C34 22 25 31 15 35l5 5C31 33 38 23 41 9z" fill="#FFD6EA" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 14C30 22 24 28 19 31" fill="none" stroke="#FF7EB6" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M15 35 7 42a2.8 2.8 0 0 0 4 4l9-6z" fill="#FF1E8E" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
        <circle cx="11" cy="13" r="3" fill="#FF7EB6" stroke="${INK}" stroke-width="1.3"/>
        <circle cx="37" cy="36" r="2.4" fill="#FFD000"/>
      `
      : skinId === 'prism_rainbow'
      ? `
        <defs>
          <linearGradient id="prismBladeG" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FF1E8E"/>
            <stop offset="35%" stop-color="#FFD000"/>
            <stop offset="70%" stop-color="#8CE619"/>
            <stop offset="100%" stop-color="#00D4FF"/>
          </linearGradient>
        </defs>
        <path d="M41 7 14 34l6.5 6.5C30 35 38 24 41 7z" fill="url(#prismBladeG)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 12 20 28" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M14 34 7 41a3 3 0 0 0 4.2 4.2l9.3-4.7z" fill="#232933" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M12 10 13.4 13.6 17 15 13.4 16.4 12 20 10.6 16.4 7 15 10.6 13.6z" fill="#FFD000" stroke="${INK}" stroke-width="1.2"/>
      `
      : `
        <path d="M40 8 15 33l6.5 6.5c8.5-4.5 16-14 18.5-31.5z" fill="#FFFFFF" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M35 14c-2.5 8-6.8 14-13 18.5" fill="none" stroke="${glowColor}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M15 33 7 41a3 3 0 0 0 4.2 4.2l10.3-4.7z" fill="#FF6B2B" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      `;

  const bg =
    skinId === 'prism_rainbow'
      ? 'linear-gradient(135deg, rgba(255,30,142,0.22), rgba(255,208,0,0.24), rgba(0,212,255,0.25))'
      : `radial-gradient(circle at 72% 28%, ${glowColor}55, #FFFFFF 75%)`;

  return `
    <div class="sc-skin-art" style="background: ${bg};">
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <path d="M6 12 Q24 4 42 10" fill="none" stroke="${glowColor}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
        ${bladeStyle}
      </svg>
    </div>
  `;
}

/**
 * 5 Distinct Chapter Emblems for Home Chip & 100-Level Map.
 */
export function renderChapterEmblem(chapter: number, size = 18): string {
  let body = '';
  if (chapter === 1) {
    // Ch.1 Sweet Atelier: Sliced layered cake
    body = `
      <rect x="4" y="13" width="16" height="7" rx="2" fill="#FF6B2B" stroke="${INK}" stroke-width="2"/>
      <rect x="6" y="7" width="12" height="6" rx="1.8" fill="#00D4FF" stroke="${INK}" stroke-width="2"/>
      <circle cx="12" cy="4.8" r="2.2" fill="#FF1E8E" stroke="${INK}" stroke-width="1.6"/>
    `;
  } else if (chapter === 2) {
    // Ch.2 Tropical Press: Dual hydraulic pistons
    body = `
      <rect x="3" y="6" width="5.5" height="12" rx="1.5" fill="#323A46" stroke="${INK}" stroke-width="1.8"/>
      <rect x="15.5" y="6" width="5.5" height="12" rx="1.5" fill="#323A46" stroke="${INK}" stroke-width="1.8"/>
      <rect x="9.8" y="8" width="4.4" height="8" rx="1.2" fill="#8CE619" stroke="${INK}" stroke-width="1.6"/>
      <path d="M6 12h2M16 12h2" stroke="#7CFF00" stroke-width="2" stroke-linecap="round"/>
    `;
  } else if (chapter === 3) {
    // Ch.3 Aurora Jelly Lab: Glowing crystal prism
    body = `
      <polygon points="12,3 20,12 12,21 4,12" fill="#00D4FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="12,7 16,12 12,17 8,12" fill="#FF1E8E"/>
    `;
  } else if (chapter === 4) {
    // Ch.4 Dessert Armory: Iron sphere + steel ramp
    body = `
      <circle cx="9.5" cy="8.5" r="4.8" fill="#2B313C" stroke="${INK}" stroke-width="2"/>
      <circle cx="8" cy="7" r="1.4" fill="#FFFFFF" opacity="0.7"/>
      <path d="M4 15.5 20 20" stroke="#FFD000" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M4 15.5 20 20" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>
    `;
  } else if (chapter === 5) {
    // Ch.5 Master Slice Hall: Golden champion crown
    body = `
      <path d="M3.5 18.5 5 8l4.5 4.2L12 5.2l2.5 7L19 8l1.5 10.5z" fill="#FFD000" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="12" cy="14.6" r="1.6" fill="#FF1E8E"/>
    `;
  } else {
    // Ch.6 Master Trial Lab: Crimson-cyan precision star badge
    body = `
      <polygon points="12,2.8 14.9,8.7 21.4,9.6 16.7,14.2 17.8,20.6 12,17.5 6.2,20.6 7.3,14.2 2.6,9.6 9.1,8.7" fill="#FF2E63" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <circle cx="12" cy="12.2" r="2.4" fill="#FFD166" stroke="${INK}" stroke-width="1.4"/>
    `;
  }
  return `<svg class="sc-svg-ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}
