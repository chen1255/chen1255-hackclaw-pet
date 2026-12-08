/**
 * Data-driven multi-frame 2D sprite animation sequences for Hackclaw (骇爪小麦).
 * Each sequence lists transparent PNG frames + per-frame display duration (ms) for smooth
 * frame-by-frame cartoon playback without CSS-only stiffness.
 */

export type AnimationClipId =
  | 'idle'
  | 'headpat'
  | 'feed_red'
  | 'croc_ride'
  | 'poke_bounce'
  | 'tea_heal'
  | 'decode_scan'
  | 'wooden_fish'
  | 'dagger_trick'
  | 'bush_peek'
  | 'safebox_stuff'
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

  // 4-frame mouse-eared Hackclaw riding green crocodile bounce cycle
  croc_ride: {
    id: 'croc_ride',
    label: '麦小鼠骑鳄鱼',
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

  // Gentle curled-up mouse ball snooze loop for late-night / sleepy_doze mini-theater
  sleepy_doze: {
    id: 'sleepy_doze',
    label: '缩成鼠团打盹',
    loop: true,
    steps: [
      { src: './sprites/ms_sleep.webp', durationMs: 1600 },
      { src: './sprites/ms_yawn.webp', durationMs: 800 },
      { src: './sprites/ms_sleep.webp', durationMs: 1800 },
    ],
  },
};

export function getAllAnimationFramePaths(): string[] {
  const unique = new Set<string>();
  for (const clip of Object.values(ANIMATION_SEQUENCES)) {
    for (const step of clip.steps) {
      unique.add(step.src);
    }
  }
  return [...unique];
}
