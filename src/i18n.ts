export type Lang = 'en' | 'zh';

const STORAGE_KEY = 'slice_craft_lang';

const DICT = {
  title: { en: 'SLICE CRAFT', zh: '切落工坊' },
  subtitle: { en: 'HYBRID PHYSICS SLICER', zh: '高压物理切落解压' },
  play: { en: 'PLAY', zh: '开始挑战' },
  level: { en: 'LEVEL', zh: '第' },
  levelSuffix: { en: '', zh: '关' },
  chapter1: { en: 'Ch.1 · Sweet Atelier', zh: '第1章 · 甜蜜工坊启程' },
  chapter2: { en: 'Ch.2 · Tropical Press', zh: '第2章 · 热带水果压榨厂' },
  chapter3: { en: 'Ch.3 · Aurora Jelly Lab', zh: '第3章 · 极光果冻实验室' },
  chapter4: { en: 'Ch.4 · Dessert Armory', zh: '第4章 · 机械甜品兵工厂' },
  chapter5: { en: 'Ch.5 · Master Slice Hall', zh: '第5章 · 终极切落大师殿堂' },
  chapter6: { en: 'Ch.6 · Master Trial Lab', zh: '第6章 · 匠心试炼场' },
  chapter7: { en: 'Ch.7 · Precision Sieve Atelier', zh: '第7章 · 密阵切筛工坊' },
  levels: { en: '65 LEVELS', zh: '65关地图' },
  shop: { en: 'SHOP', zh: '商店' },
  skins: { en: 'BLADES', zh: '刀光' },
  settings: { en: 'SETTINGS', zh: '设置' },
  qaTools: { en: 'PHYSICS QA', zh: '物理校验' },
  winStreak: { en: 'WIN STREAK', zh: '三阶连胜' },
  streakUnlock: { en: 'Unlocks at Lv.6', zh: 'Lv.6 解锁连胜Buff' },
  streakTier1: { en: '+1 Cut', zh: '开局 +1 刀' },
  streakTier2: { en: '+1 Cut & 1 Blower', zh: '+1 刀 & 1 震屏吹风' },
  streakTier3: { en: '+2 Cuts & 1 Laser', zh: '+2 刀 & 1 激光刀' },
  streakActive: { en: 'STREAK BUFF ACTIVE', zh: '连胜 Buff 已生效' },
  streakWarning: { en: 'Lose Tier {tier} Win Streak if you quit!', zh: '放弃将清空 {tier} 阶连胜 Buff！' },
  cutsLeft: { en: 'CUTS', zh: '刀数' },
  goal: { en: 'GOAL', zh: '目标' },
  undo: { en: 'Undo', zh: '撤回' },
  blower: { en: 'Blower', zh: '吹风' },
  laser: { en: 'Laser', zh: '激光刀' },
  laserArmed: { en: 'LASER READY', zh: '激光已就绪' },
  retry: { en: 'Retry', zh: '重开' },
  freeAd: { en: 'AD', zh: '免费' },
  outOfCuts: { en: 'OUT OF CUTS!', zh: '刀数已耗尽！' },
  soClose: { en: 'SO CLOSE!', zh: '只差一点！' },
  reviveFreeAd: { en: 'FREE +2 CUTS', zh: '免费领 +2 刀' },
  watchAd: { en: 'Watch Ad', zh: '看视频续命' },
  reviveCoins1: { en: '+3 CUTS', zh: '+3 刀续命' },
  reviveCoins2: { en: '+3 CUTS + BLOWER', zh: '+3 刀 + 吹风×1' },
  reviveCoins3: { en: '+3 CUTS + LASER', zh: '+3 刀 + 激光刀×1' },
  giveUp: { en: 'Give Up (-1 Heart)', zh: '放弃本局 (-1 红心)' },
  levelClear: { en: 'LEVEL CLEAR!', zh: '完美通关！' },
  bonusClear: { en: 'BONUS FRENZY!', zh: '狂欢大丰收！' },
  baseReward: { en: 'Base Reward', zh: '关卡基础奖励' },
  cutBonus: { en: 'Leftover Cuts', zh: '剩余刀数奖励' },
  claim2x: { en: 'CLAIM 2X COINS', zh: '双倍领取' },
  nextLevel: { en: 'NEXT LEVEL', zh: '下一关' },
  noLivesTitle: { en: 'OUT OF HEARTS', zh: '红心体力已耗尽' },
  noLivesDesc: { en: 'Hearts regenerate every 30 min. Refill now to keep slicing!', zh: '每30分钟自动恢复1颗红心，立即补满继续冲关！' },
  refillFull: { en: 'FULL 5 HEARTS', zh: '补满 5 颗红心' },
  refillOneAd: { en: '+1 HEART (AD)', zh: '看视频 +1 红心' },
  sound: { en: 'Sound FX', zh: '程序化音效' },
  shake: { en: 'Screen Shake', zh: '打击震屏' },
  debugOverlay: { en: 'Physics Debug', zh: '物理调试图层' },
  language: { en: 'Language', zh: '界面语言' },
  close: { en: 'Close', zh: '关闭' },
  rescueTitle: { en: 'RESCUE PACK — 80% OFF', zh: '连败救援特惠包 · 限时2折' },
  rescueDesc: { en: '1,000 Coins + 1 Blower + 1 Undo to break through!', zh: '1,000 金币 + 震屏吹风×1 + 撤回×1，助你一刀破局！' },
  noAdsTitle: { en: 'NO-ADS STARTER BUNDLE', zh: '去广告新手超值包' },
  noAdsDesc: { en: 'Remove interstitial ads forever + 1,000 Coins + 30m Infinite Hearts + All Tools ×1!', zh: '永久移除强制插屏 + 1,000 金币 + 30分钟无限红心 + 全道具×1！' },
  hardStarterTitle: { en: 'STARTER POWER BUNDLE', zh: '开局超值补给包' },
  hardStarterDesc: { en: '1,500 Coins + 2 Lasers + 2 Blowers + 30m Infinite Hearts!', zh: '1,500 金币 + 激光刀×2 + 吹风×2 + 30分钟无限红心！' },
  noThanks: { en: 'No Thanks', zh: '暂不需要' },
  benchmarkBadge: { en: 'FEATURED', zh: '精选关' },
  hardBadge: { en: 'STAGE', zh: '关卡' },
  superHardBadge: { en: 'STAGE', zh: '关卡' },
  bonusBadge: { en: 'BONUS', zh: '狂欢奖励' },
  normalBadge: { en: 'STAGE', zh: '关卡' },
  equipped: { en: 'EQUIPPED', zh: '已装备' },
  equip: { en: 'EQUIP', zh: '装备' },
  buy: { en: 'UNLOCK', zh: '解锁' },
  purchased: { en: 'OWNED', zh: '已拥有' },
  runValidator: { en: 'Run 65-Level Stability Check', zh: '运行全65关物理静置校验' },
  validating: { en: 'Simulating 180 ticks × 65 levels...', zh: '正在模拟全65关每关180帧静置...' },
  sliceRace: { en: 'Slice Race · Top 5', zh: '切落竞速赛 · 5人冲榜' },
  lavaQuest: { en: 'Lava Quest · 10K Pool', zh: '熔岩连胜 · 1万金币池' },
  weekendRush: { en: 'Weekend Craft Rush', zh: '周末工坊冲榜赛' },
  championsLeague: { en: 'All-Clear Master', zh: '全关大师殿堂' },
  piggyBank: { en: 'Piggy Bank', zh: '工坊存钱罐' },
  ddaHint: { en: 'TIP: Try slicing along the dashed line!', zh: '提示：沿着推荐虚线斜切试试！' },
  blockedBySteel: { en: 'BLOCKED BY STEEL!', zh: '铁板阻挡！绕切或用激光刀' },
  hardShellDeflect: { en: 'HARD SHELL! Cut below it!', zh: '硬壳不可切！削底座送入粉碎机' },
  iceCracked: { en: 'ICE CRACKED! 1 more cut!', zh: '冰壳裂开！再切一刀碎裂' },
  glassShattered: { en: 'GLASS SHATTERED!', zh: '玻璃闸门击碎！' },
  doubleGlassShattered: { en: 'DOUBLE SHATTER!!', zh: '双玻璃粉碎！！' },
  ropeSnipped: { en: 'ROPE SNIPPED!', zh: '绳索剪断！' },
  tntBoom: { en: 'TNT BOOM!!', zh: '炸药爆破！！' },
  gateOpened: { en: 'GATE OPENED!', zh: '机械门开启！' },
  hazardShredded: { en: 'SPIKY BOMB SHREDDED!', zh: '毒刺球进粉碎机了！' },
  goldenDelivered: { en: 'ROYAL KING DELIVERED!!', zh: '黄金王冠果入袋！！' },
  avoidHazardBadge: { en: 'NO BOMB', zh: '禁落排雷' },
  goldenCoreBadge: { en: 'KING', zh: '皇冠速降' },
  infiniteHearts: { en: '∞', zh: '∞' },
  sdkMode: { en: 'SDK Mode', zh: '广告SDK模式' },
  laserBanner: {
    en: 'LASER READY · Full-Screen Pierce (Steel/Hard/Glass) · FREE Cut!',
    zh: '激光已就绪 · 全屏穿透铁板/硬壳/玻璃 · 不耗刀数！',
  },
  laserPierce: { en: 'LASER PIERCE!', zh: '激光全屏贯穿！' },
  skinPreviewHint: { en: 'Swipe here to test blade trail!', zh: '在此滑动试挥，实时体验刀光特效！' },
  rarityCommon: { en: 'CLASSIC', zh: '经典' },
  rarityRare: { en: 'RARE', zh: '稀有' },
  rarityEpic: { en: 'EPIC', zh: '史诗' },
  rarityLegendary: { en: 'LEGENDARY', zh: '传说' },
  juicyBadge: { en: 'JUICY', zh: '爆汁' },
  dailyGift: { en: 'Daily Gift', zh: '每日好礼' },
  dailyGiftTitle: { en: '5-DAY LOGIN REWARDS', zh: '5日连续登录礼' },
  dailyClaim: { en: 'CLAIM TODAY', zh: '领取今日奖励' },
  dailyClaimed: { en: 'CLAIMED TODAY', zh: '今日已领取' },
  dayN: { en: 'DAY {n}', zh: '第{n}天' },
  starChest: { en: 'STAR CHEST', zh: '星星宝箱' },
  claimChest: { en: 'CLAIM!', zh: '领取！' },
  nextUnlockLabel: { en: 'COMING UP IN {n} LVL', zh: '再闯 {n} 关解锁' },
  nextUnlockNow: { en: 'UNLOCKED NEXT!', zh: '下一关即解锁！' },
  allClearTitle: { en: 'THANK YOU FOR PLAYING!', zh: '感谢游玩！' },
  allClearHeadline: { en: 'ALL 65 LEVELS CLEARED!', zh: '恭喜通关全部 65 关！' },
  allClearMessage: {
    en: "Thank you so much for playing Slice Craft! We're still actively crafting more creative physics levels and fresh updates — please stay tuned!",
    zh: '非常感谢你的游玩与支持！我还在继续打磨并更新更多全新构思的关卡与玩法，敬请期待后续更新～',
  },
  allClearCta: { en: 'COMPLETE CAMPAIGN →', zh: '查看通关致谢 →' },
  replayLevels: { en: 'REPLAY LEVELS', zh: '重温关卡地图' },
  backHome: { en: 'BACK TO HOME', zh: '返回首页' },
} as const;

export type I18nKey = keyof typeof DICT;

class I18nManager {
  private lang: Lang;
  private listeners = new Set<() => void>();

  constructor() {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved === 'en' || saved === 'zh') {
      this.lang = saved;
    } else if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
      this.lang = 'zh';
    } else {
      // CrazyGames global default: English
      this.lang = 'en';
    }
  }

  getLang(): Lang {
    return this.lang;
  }

  setLang(lang: Lang): void {
    if (this.lang === lang) return;
    this.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage errors in restricted iframes
    }
    this.listeners.forEach((fn) => fn());
  }

  toggle(): Lang {
    const next: Lang = this.lang === 'en' ? 'zh' : 'en';
    this.setLang(next);
    return next;
  }

  t(key: I18nKey, vars?: Record<string, string | number>): string {
    let text: string = DICT[key][this.lang];
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replace(`{${k}}`, String(v));
      }
    }
    return text;
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const i18n = new I18nManager();
