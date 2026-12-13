/**
 * Pure behavioral & autonomous mini-theater helpers for Hackclaw 2D companion liveliness.
 * Zero DOM/Electron dependencies so both renderer UI and Vitest unit tests share the exact logic.
 */

export function isLateNightHour(hour: number): boolean {
  return hour >= 0 && hour < 6;
}

export interface CursorTiltResult {
  rx: number;
  ry: number;
  leanDeg: number;
  gazeX: number;
  gazeY: number;
  isNear: boolean;
}

export function computeRelativeCursorTilt(
  cursorX: number,
  cursorY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxRange = 280,
): CursorTiltResult {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = cursorX - cx;
  const dy = cursorY - cy;
  const dist = Math.hypot(dx, dy);
  const safeRange = Math.max(1, maxRange);
  const nx = Math.max(-1, Math.min(1, dx / safeRange));
  const ny = Math.max(-1, Math.min(1, dy / safeRange));

  return {
    rx: Number((-ny * 5.2).toFixed(2)),
    ry: Number((nx * 7.5).toFixed(2)),
    leanDeg: Number((nx * 5.2).toFixed(2)),
    gazeX: Number((nx * 2.8).toFixed(2)),
    gazeY: Number((ny * 2.0).toFixed(2)),
    isNear: dist <= 220,
  };
}

export interface AutonomousMiniShow {
  interaction:
    | 'bush_peek'
    | 'dagger_trick'
    | 'gun_shake' | 'hug_red_loot' | 'rat_crouch' | "swipe_card" | "overweight_waddle" | "drop_bag_sprint"
    | 'jiahao_shake'
    | 'wooden_fish'
    | 'safebox_stuff'
    | 'show_chess'
    | 'show_ventilator'
    | 'tea_heal'
    | 'sleepy_doze';
  tag: string;
  durationMs: number;
}

const DAYTIME_SHOWS: AutonomousMiniShow[] = [
  { interaction: 'bush_peek', tag: '偷偷瞄你…', durationMs: 3400 },
  { interaction: 'dagger_trick', tag: '转转飞刀 ✨', durationMs: 3000 },
  { interaction: "swipe_card", tag: "刷房卡滴卡", durationMs: 2880 },
  { interaction: "overweight_waddle", tag: "超重背大包摇晃", durationMs: 2640 },
  { interaction: "drop_bag_sprint", tag: "丢包撤抱胸挂冲刺", durationMs: 2500 },
  { interaction: "rat_crouch", tag: "鼠鼠蹲起停火暗号", durationMs: 2700 },
  { interaction: "hug_red_loot", tag: "抱紧大红", durationMs: 2640 },
  { interaction: 'gun_shake', tag: '抖枪热身! 🔫', durationMs: 2800 },
  { interaction: 'jiahao_shake', tag: '给我往里豪! 😎', durationMs: 3200 },
  { interaction: 'wooden_fish', tag: '偷偷攒欧气…', durationMs: 2800 },
  { interaction: 'safebox_stuff', tag: '整理小金库…', durationMs: 3000 },
  { interaction: 'show_chess', tag: '炫耀纵横棋盘 ♟️', durationMs: 3400 },
  { interaction: 'show_ventilator', tag: '检视复苏呼吸机 🏥', durationMs: 3400 },
  { interaction: 'tea_heal', tag: '喝口茶摸鱼 🍵', durationMs: 3200 },
];

const NIGHT_SHOWS: AutonomousMiniShow[] = [
  { interaction: 'tea_heal', tag: '夜深喝口热茶 🍵', durationMs: 3200 },
  { interaction: 'bush_peek', tag: '悄悄盯着屏幕 ☾', durationMs: 3400 },
  { interaction: 'sleepy_doze', tag: '呼…困啦 ☾', durationMs: 3600 },
];

export function pickAutonomousMiniShow(params: {
  hour: number;
  lastInteraction?: string | null;
  random?: number;
}): AutonomousMiniShow {
  const r = Math.max(0, Math.min(0.999999, params.random ?? Math.random()));

  if (isLateNightHour(params.hour)) {
    if (r < 0.6 && params.lastInteraction !== 'sleepy_doze') {
      return { interaction: 'sleepy_doze', tag: '呼…困啦 ☾', durationMs: 3600 };
    }
    const nightPool = NIGHT_SHOWS.filter((s) => s.interaction !== params.lastInteraction);
    const pool = nightPool.length > 0 ? nightPool : NIGHT_SHOWS;
    return pool[Math.floor(r * pool.length)];
  }

  const dayPool = DAYTIME_SHOWS.filter((s) => s.interaction !== params.lastInteraction);
  const pool = dayPool.length > 0 ? dayPool : DAYTIME_SHOWS;
  return pool[Math.floor(r * pool.length)];
}

export interface DailyLootFortune {
  luck: string;
  tag: string;
  line: string;
  emotion: 'ecstatic' | 'happy' | 'smug';
  animation: 'feed_red' | 'wooden_fish' | 'bush_peek' | 'safebox_stuff' | 'show_chess' | 'show_ventilator';
}

const DAILY_LOOT_FORTUNES: DailyLootFortune[] = [
  {
    luck: '上上签 · 必出非洲之心',
    tag: '🎴 上上签·非洲之心!',
    line: '哇哇！抽到今日特级欧皇签【必出非洲之心】！快进图开保险，这把稳稳发大财！',
    emotion: 'ecstatic',
    animation: 'feed_red',
  },
  {
    luck: '大吉 · 总裁室出大红',
    tag: '🎴 大吉·总裁室出红!',
    line: '破译完毕！今日签文【总裁室出大红】，金条呼吸机已经在招手啦，记得第一时间塞安全箱！',
    emotion: 'ecstatic',
    animation: 'show_ventilator',
  },
  {
    luck: '大吉 · 巴克什出纵横棋盘',
    tag: '🎴 大吉·纵横棋盘!',
    line: '哇哦！今日抽到【巴克什出纵横棋盘】！鎏金 3×3 大红到手，快塞进 3×3 安全箱锁死！',
    emotion: 'ecstatic',
    animation: 'show_chess',
  },
  {
    luck: '旺财签 · 金条塞满 3×3',
    tag: '🎴 旺财·塞满 3×3!',
    line: '叮！今日开运签是【金条塞满 3×3】～连呼吸机都挤不下那种，肥肥得吃不用愁！',
    emotion: 'happy',
    animation: 'safebox_stuff',
  },
  {
    luck: '吉 · 跑刀稳稳肥撤',
    tag: '🎴 吉·跑刀稳肥撤!',
    line: '抽到【跑刀稳稳肥撤】签！木鱼替你敲响了，轻装摸一圈包里鼓鼓直接撤离！',
    emotion: 'happy',
    animation: 'wooden_fish',
  },
  {
    luck: '护身签 · 远离草丛老六',
    tag: '🎴 护身·远离老六!',
    line: '嘀嘀！今日签文【远离草丛老六】，本干员自带第六感扫描，谁蹲草咱一眼看穿！',
    emotion: 'smug',
    animation: 'bush_peek',
  },
  {
    luck: '天选签 · 金图纸一个宝贝',
    tag: '🎴 天选·金图纸宝贝!',
    line: '哇塞！抽到传说签【金图纸一个宝贝】！今天摸的每个容器都自带金红光环，冲冲冲！',
    emotion: 'ecstatic',
    animation: 'feed_red',
  },
];

export function pickDailyLootFortune(random?: number): DailyLootFortune {
  const r = Math.max(0, Math.min(0.999999, random ?? Math.random()));
  return DAILY_LOOT_FORTUNES[Math.floor(r * DAILY_LOOT_FORTUNES.length)];
}
