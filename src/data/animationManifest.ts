/**
 * Data-driven multi-frame 2D sprite animation sequences for Hackclaw (骇爪小麦).
 * Each sequence lists transparent PNG frames + per-frame display duration (ms) for smooth
 * frame-by-frame cartoon playback without CSS-only stiffness.
 */

export type AnimationClipId =
  | 'idle'
  | 'headpat'
  | 'cheek_pinch'
  | 'feed_red'
  | 'unbox'
  | 'empty_pockets'
  | 'croc_ride'
  | 'poke_bounce'
  | 'tea_heal'
  | 'decode_scan'
  | 'wooden_fish'
  | 'dagger_trick'
  | 'harmonica' | 'heal_medkit' | 'gun_shake' | 'hug_red_loot' | 'rat_crouch' | "swipe_card" | "overweight_waddle" | "drop_bag_sprint"
  | 'jiahao_shake'
  | 'bush_peek'
  | 'safebox_stuff'
  | 'show_chess'
  | 'show_ventilator'
  | 'cheer_coins'
  | 'hold_head'
  | 'pass_water'
  | 'talk'
  | 'sleepy_doze';

export interface AnimationFrameStep {
  src: string;
  durationMs: number;
}

export interface AnimationClipSpec {
  id: AnimationClipId;
  label: string;
  loop: boolean;
  steps: AnimationFrameStep[];
}

export const ANIMATION_SEQUENCES: Record<AnimationClipId, AnimationClipSpec> = {
  // 4-frame hand-drawn chibi blinking + waving + hovering drone loop
  idle: {
    id: 'idle',
    label: '待机眨眼挥手',
    loop: true,
    steps: [
      { src: './sprites/anim/idle_0.webp', durationMs: 1150 },
      { src: './sprites/anim/idle_0.webp', durationMs: 950 },
      { src: './sprites/anim/idle_1.webp', durationMs: 120 },
      { src: './sprites/anim/idle_2.webp', durationMs: 220 },
      { src: './sprites/anim/idle_1.webp', durationMs: 120 },
      { src: './sprites/anim/idle_3.webp', durationMs: 980 },
    ],
  },

  // 4-frame hand-drawn headpatting + blushing smile + floating hearts loop
  headpat: {
    id: 'headpat',
    label: '摸头杀撒娇',
    loop: true,
    steps: [
      { src: './sprites/anim/headpat_0.webp', durationMs: 280 },
      { src: './sprites/anim/headpat_1.webp', durationMs: 240 },
      { src: './sprites/anim/headpat_2.webp', durationMs: 320 },
      { src: './sprites/anim/headpat_1.webp', durationMs: 240 },
      { src: './sprites/anim/headpat_2.webp', durationMs: 320 },
      { src: './sprites/anim/headpat_3.webp', durationMs: 420 },
    ],
  },

  // 4-frame red-loot treasure hug bounce & sparkle celebration
  feed_red: {
    id: 'feed_red',
    label: '满怀大红抱宝',
    loop: true,
    steps: [
      { src: './sprites/anim/red_loot_0.webp', durationMs: 200 },
      { src: './sprites/anim/red_loot_1.webp', durationMs: 185 },
      { src: './sprites/anim/red_loot_2.webp', durationMs: 230 },
      { src: './sprites/anim/red_loot_3.webp', durationMs: 200 },
    ],
  },

  // 4-frame mouse-eared Hackclaw riding cute chibi pony bounce cycle
  croc_ride: {
    id: 'croc_ride',
    label: '麦小鼠骑小马巡逻',
    loop: true,
    steps: [
      { src: './sprites/anim/croc_ride_0.webp', durationMs: 165 },
      { src: './sprites/anim/croc_ride_1.webp', durationMs: 165 },
      { src: './sprites/anim/croc_ride_2.webp', durationMs: 165 },
      { src: './sprites/anim/croc_ride_3.webp', durationMs: 165 },
    ],
  },

  // 4-frame electronic wooden fish luck ritual ("欧气 +1")
  wooden_fish: {
    id: 'wooden_fish',
    label: '敲电子木鱼攒欧气',
    loop: true,
    steps: [
      { src: './sprites/anim/wooden_fish_0.webp', durationMs: 200 },
      { src: './sprites/anim/wooden_fish_1.webp', durationMs: 110 },
      { src: './sprites/anim/wooden_fish_2.webp', durationMs: 240 },
      { src: './sprites/anim/wooden_fish_3.webp', durationMs: 220 },
    ],
  },

  // 4-frame glowing cyan data dagger spin trick
  dagger_trick: {
    id: 'dagger_trick',
    label: '甩数据飞刀耍帅',
    loop: true,
    steps: [
      { src: './sprites/anim/dagger_trick_0.webp', durationMs: 190 },
      { src: './sprites/anim/dagger_trick_1.webp', durationMs: 155 },
      { src: './sprites/anim/dagger_trick_2.webp', durationMs: 175 },
      { src: './sprites/anim/dagger_trick_3.webp', durationMs: 320 },
    ],
  },

  harmonica: {
    id: 'harmonica', label: '吹口琴', loop: true,
    steps: [1, 2, 3, 4].map(n => ({ src: './sprites/anim/harmonica_' + n + '.webp', durationMs: 220 })),
  },
  heal_medkit: {
    id: 'heal_medkit', label: '站立打药', loop: true,
    steps: [1, 2, 3, 4].map(n => ({ src: './sprites/anim/heal_medkit_' + n + '.webp', durationMs: 200 })),
  },
  swipe_card: {
    id: "swipe_card", label: "刷房卡滴卡", loop: true,
    steps: [
      { src: "./sprites/anim/swipe_card_0.webp", durationMs: 180 },
      { src: "./sprites/anim/swipe_card_1.webp", durationMs: 180 },
      { src: "./sprites/anim/swipe_card_2.webp", durationMs: 180 },
      { src: "./sprites/anim/swipe_card_3.webp", durationMs: 180 },
    ],
  },
  overweight_waddle: {
    id: "overweight_waddle", label: "超重背大包摇晃", loop: true,
    steps: [
      { src: "./sprites/anim/overweight_waddle_0.webp", durationMs: 165 },
      { src: "./sprites/anim/overweight_waddle_1.webp", durationMs: 165 },
      { src: "./sprites/anim/overweight_waddle_2.webp", durationMs: 165 },
      { src: "./sprites/anim/overweight_waddle_3.webp", durationMs: 165 },
    ],
  },
  drop_bag_sprint: {
    id: "drop_bag_sprint", label: "丢包撤抱胸挂冲刺", loop: true,
    steps: [
      { src: "./sprites/anim/drop_bag_sprint_0.webp", durationMs: 125 },
      { src: "./sprites/anim/drop_bag_sprint_1.webp", durationMs: 125 },
      { src: "./sprites/anim/drop_bag_sprint_2.webp", durationMs: 125 },
      { src: "./sprites/anim/drop_bag_sprint_3.webp", durationMs: 125 },
    ],
  },
  rat_crouch: {
    id: "rat_crouch", label: "鼠鼠蹲起停火暗号", loop: true,
    steps: [
      { src: "./sprites/anim/rat_crouch_0.webp", durationMs: 135 },
      { src: "./sprites/anim/rat_crouch_1.webp", durationMs: 135 },
      { src: "./sprites/anim/rat_crouch_2.webp", durationMs: 135 },
      { src: "./sprites/anim/rat_crouch_3.webp", durationMs: 135 },
    ],
  },
  hug_red_loot: {
    id: "hug_red_loot", label: "抱紧大红", loop: true,
    steps: [
      { src: "./sprites/anim/hug_red_loot_0.webp", durationMs: 165 },
      { src: "./sprites/anim/hug_red_loot_1.webp", durationMs: 165 },
      { src: "./sprites/anim/hug_red_loot_2.webp", durationMs: 165 },
      { src: "./sprites/anim/hug_red_loot_3.webp", durationMs: 165 },
    ],
  },
  gun_shake: {
    id: 'gun_shake',
    label: '战术抖枪整活',
    loop: true,
    steps: [
      { src: './sprites/anim/gun_shake_0.webp', durationMs: 115 },
      { src: './sprites/anim/gun_shake_1.webp', durationMs: 95 },
      { src: './sprites/anim/gun_shake_2.webp', durationMs: 105 },
      { src: './sprites/anim/gun_shake_3.webp', durationMs: 145 },
    ],
  },

  jiahao_shake: {
    id: 'jiahao_shake',
    label: '顶级嘉豪抖枪',
    loop: true,
    steps: [
      { src: './sprites/anim/jiahao_shake_0.webp', durationMs: 85 },
      { src: './sprites/anim/jiahao_shake_1.webp', durationMs: 75 },
      { src: './sprites/anim/jiahao_shake_2.webp', durationMs: 85 },
      { src: './sprites/anim/jiahao_shake_3.webp', durationMs: 110 },
    ],
  },

  // 4-frame stealthy bush peek ("老六暗中观察")
  bush_peek: {
    id: 'bush_peek',
    label: '蹲草丛老六观察',
    loop: true,
    steps: [
      { src: './sprites/anim/bush_peek_0.webp', durationMs: 360 },
      { src: './sprites/anim/bush_peek_1.webp', durationMs: 520 },
      { src: './sprites/anim/bush_peek_2.webp', durationMs: 520 },
      { src: './sprites/anim/bush_peek_3.webp', durationMs: 360 },
    ],
  },

  // 4-frame stuffing gold bar & Heart of Africa into 3x3 tactical safebox
  safebox_stuff: {
    id: 'safebox_stuff',
    label: '塞 3x3 安全箱锁宝',
    loop: true,
    steps: [
      { src: './sprites/anim/safebox_stuff_0.webp', durationMs: 320 },
      { src: './sprites/anim/safebox_stuff_1.webp', durationMs: 240 },
      { src: './sprites/anim/safebox_stuff_2.webp', durationMs: 240 },
      { src: './sprites/anim/safebox_stuff_3.webp', durationMs: 420 },
    ],
  },

  // 4-frame playful poke dodge & tsundere smile
  poke_bounce: {
    id: 'poke_bounce',
    label: '戳一戳傲娇闪避',
    loop: false,
    steps: [
      { src: './sprites/anim/idle_0.webp', durationMs: 130 },
      { src: './sprites/ms_dodge.webp', durationMs: 360 },
      { src: './sprites/anim/idle_2.webp', durationMs: 240 },
      { src: './sprites/anim/idle_3.webp', durationMs: 260 },
    ],
  },

  // 4-frame caring warm tea & cheer-up wellness interaction
  tea_heal: {
    id: 'tea_heal',
    label: '递热茶回血打气',
    loop: true,
    steps: [
      { src: './sprites/anim/pass_water_0.webp', durationMs: 280 },
      { src: './sprites/anim/pass_water_1.webp', durationMs: 320 },
      { src: './sprites/anim/pass_water_2.webp', durationMs: 300 },
      { src: './sprites/anim/pass_water_3.webp', durationMs: 320 },
    ],
  },

  // 4-frame winning extraction gold coins & ingot celebration
  cheer_coins: {
    id: 'cheer_coins',
    label: '肥肥撤离撒币欢呼',
    loop: true,
    steps: [
      { src: './sprites/anim/cheer_coins_0.webp', durationMs: 210 },
      { src: './sprites/anim/cheer_coins_1.webp', durationMs: 180 },
      { src: './sprites/anim/cheer_coins_2.webp', durationMs: 210 },
      { src: './sprites/anim/cheer_coins_3.webp', durationMs: 260 },
    ],
  },

  // 4-frame KIA sulk & cheer-back-up sequence
  hold_head: {
    id: 'hold_head',
    label: '阵亡抱头抓狂回血',
    loop: true,
    steps: [
      { src: './sprites/anim/hold_head_0.webp', durationMs: 260 },
      { src: './sprites/anim/hold_head_1.webp', durationMs: 320 },
      { src: './sprites/anim/hold_head_2.webp', durationMs: 340 },
      { src: './sprites/anim/hold_head_3.webp', durationMs: 380 },
    ],
  },

  // 4-frame warm tea caring sequence
  pass_water: {
    id: 'pass_water',
    label: '递热茶安慰打气',
    loop: true,
    steps: [
      { src: './sprites/anim/pass_water_0.webp', durationMs: 280 },
      { src: './sprites/anim/pass_water_1.webp', durationMs: 320 },
      { src: './sprites/anim/pass_water_2.webp', durationMs: 300 },
      { src: './sprites/anim/pass_water_3.webp', durationMs: 320 },
    ],
  },

  // 4-frame tactical decoder & comms scan animation
  decode_scan: {
    id: 'decode_scan',
    label: '破译器扫描',
    loop: true,
    steps: [
      { src: './sprites/anim/idle_0.webp', durationMs: 180 },
      { src: './sprites/ms_decode.webp', durationMs: 500 },
      { src: './sprites/ms_headphones.webp', durationMs: 380 },
      { src: './sprites/anim/idle_3.webp', durationMs: 240 },
    ],
  },

  // 4-frame uniform-anchor mouth shapes driven directly at 60fps by audio amplitude
  talk: {
    id: 'talk',
    label: '音频同步说话口型',
    loop: true,
    steps: [
      { src: './sprites/anim/talk_0.webp', durationMs: 140 },
      { src: './sprites/anim/talk_1.webp', durationMs: 120 },
      { src: './sprites/anim/talk_2.webp', durationMs: 120 },
      { src: './sprites/anim/talk_3.webp', durationMs: 140 },
    ],
  },

  // 4-frame yawn -> drowsy sit -> curled mouse ball snooze loop for late-night / sleepy_doze
  sleepy_doze: {
    id: 'sleepy_doze',
    label: '缩成鼠团打盹',
    loop: true,
    steps: [
      { src: './sprites/anim/sleepy_doze_0.webp', durationMs: 1100 },
      { src: './sprites/anim/sleepy_doze_1.webp', durationMs: 1300 },
      { src: './sprites/anim/sleepy_doze_2.webp', durationMs: 1800 },
      { src: './sprites/anim/sleepy_doze_3.webp', durationMs: 1800 },
    ],
  },

  // 4-frame shy blush & puffy cheek-pinch reaction
  cheek_pinch: {
    id: 'cheek_pinch',
    label: '捏脸颊鼓腮害羞',
    loop: true,
    steps: [
      { src: './sprites/anim/cheek_pinch_0.webp', durationMs: 240 },
      { src: './sprites/anim/cheek_pinch_1.webp', durationMs: 220 },
      { src: './sprites/anim/cheek_pinch_2.webp', durationMs: 300 },
      { src: './sprites/anim/cheek_pinch_3.webp', durationMs: 320 },
    ],
  },

  // 4-frame unlocking tactical safebox with golden burst excitement
  unbox: {
    id: 'unbox',
    label: '开大保险摸宝放光',
    loop: true,
    steps: [
      { src: './sprites/anim/unbox_0.webp', durationMs: 260 },
      { src: './sprites/anim/unbox_1.webp', durationMs: 200 },
      { src: './sprites/anim/unbox_2.webp', durationMs: 260 },
      { src: './sprites/anim/unbox_3.webp', durationMs: 340 },
    ],
  },

  // 4-frame broke crying & empty inverted pockets sulk
  empty_pockets: {
    id: 'empty_pockets',
    label: '亏麻翻空口袋委屈',
    loop: true,
    steps: [
      { src: './sprites/anim/empty_pockets_0.webp', durationMs: 280 },
      { src: './sprites/anim/empty_pockets_1.webp', durationMs: 240 },
      { src: './sprites/anim/empty_pockets_2.webp', durationMs: 300 },
      { src: './sprites/anim/empty_pockets_3.webp', durationMs: 360 },
    ],
  },

  // 4-frame raising Delta Force Zongheng ornate chessboard red collectible
  show_chess: {
    id: 'show_chess',
    label: '高举纵横棋盘炫耀',
    loop: true,
    steps: [
      { src: './sprites/anim/show_chess_0.webp', durationMs: 280 },
      { src: './sprites/anim/show_chess_1.webp', durationMs: 240 },
      { src: './sprites/anim/show_chess_2.webp', durationMs: 300 },
      { src: './sprites/anim/show_chess_3.webp', durationMs: 320 },
    ],
  },

  // 4-frame raising Delta Force portable resuscitation ventilator red collectible
  show_ventilator: {
    id: 'show_ventilator',
    label: '高举复苏呼吸机炫耀',
    loop: true,
    steps: [
      { src: './sprites/anim/show_ventilator_0.webp', durationMs: 280 },
      { src: './sprites/anim/show_ventilator_1.webp', durationMs: 240 },
      { src: './sprites/anim/show_ventilator_2.webp', durationMs: 300 },
      { src: './sprites/anim/show_ventilator_3.webp', durationMs: 320 },
    ],
  },
};

export const timedClips = { swipe_card: 2880, overweight_waddle: 2640, drop_bag_sprint: 2500, hug_red_loot: 2640, rat_crouch: 2700, gun_shake: 2760, harmonica: 2640, heal_medkit: 1600 } as const;
export function isTimedClip(id: string): id is keyof typeof timedClips {
  return Object.prototype.hasOwnProperty.call(timedClips, id);
}

export function pickCompanionClip(player: string, reply = '', selected?: string) {
  const text = player + ' ' + reply;
  if (/倒地|倒了|倒下|击倒|等拉|等救|求拉|扶我|拉我|黑白|去色|淘汰|阵亡|死了|站不起来|趴地|爬行/.test(text)) return null;
  const standing = /^(?:我|本人|角色|玩家)?(?:现在|目前)?(?:人)?(?:还|仍然|仍)?(?:站着|站立|能站|在站立)/.test(player.trim());
  if (standing && /残血|黑胸|黑腿|碎甲|手术包|止痛药/.test(player) && !/队友|敌人|不是|没有|别打|不要|怎么办吗|假如|如果/.test(player)) return 'heal_medkit' as const;
  if (selected === 'harmonica') return 'harmonica';
  if (/鼠鼠暗号|两长三短|吹口琴|《父亲》|新年快乐|和平发育|跑刀避战/.test(text)) return 'harmonica' as const;
  return null;
}

export function isGunShakeBanter(text: string): boolean {
  const line = text.replace(/\s+/g, '');
  if (/什么意思|怎么用|怎么改|解释|科普|别抖|不要抖|别整活/.test(line)) return false;
  return /嘉豪|老赛甲|五套|M14(?![0-9])|猛攻整活|撤离(?:摇枪|抖枪)/i.test(line);
}

export function getAllAnimationFramePaths(): string[] {
  const unique = new Set<string>();
  for (const clip of Object.values(ANIMATION_SEQUENCES)) {
    for (const step of clip.steps) {
      unique.add(step.src);
    }
  }
  return [...unique];
}
