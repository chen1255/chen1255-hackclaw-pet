import type { ActionId, OutfitId } from '@shared/types';

export interface SceneSpriteSpec {
  fileName: string;
  src: string;
  scale?: number;
  offsetY?: number;
  flipX?: boolean;
  filter?: string;
  auraColor: string;
}

export interface OutfitMeta {
  id: OutfitId;
  label: string;
  shortLabel: string;
  tagline: string;
  accentColor: string;
}

export const OUTFIT_LIST: OutfitMeta[] = [
  {
    id: 'ai_unified',
    label: '麦小鼠萌化版（无口罩 · 真口型 · 全套精绘）',
    shortLabel: '麦小鼠萌版',
    tagline: '无口罩软萌麦小鼠 · 精致小鼠耳 · 干净无面斑 · 60fps 音频驱动真嘴型',
    accentColor: '#34d399',
  },
];

function sprite(
  fileName: string,
  auraColor: string,
  opts?: { scale?: number; offsetY?: number; flipX?: boolean; filter?: string },
): SceneSpriteSpec {
  return {
    fileName,
    src: `./sprites/${fileName}`,
    auraColor,
    scale: opts?.scale ?? 1,
    offsetY: opts?.offsetY ?? 0,
    flipX: opts?.flipX ?? false,
    filter: opts?.filter,
  };
}

export const INTERACTION_SPRITES = {
  tactical_main: './sprites/anim/idle_0.webp',
  red_loot_hug: './sprites/anim/red_loot_0.webp',
  croc_ride: './sprites/anim/croc_ride_0.webp',
} as const;

/**
 * Single approved `ai_unified` outfit across scene and chat actions.
 */
export const OUTFIT_SCENE_SPRITES: Record<OutfitId, Record<ActionId, SceneSpriteSpec>> = {
  ai_unified: {
    wave: sprite('anim/idle_0.webp', 'rgba(45, 212, 191, 0.36)', { scale: 1.06 }),
    decode: sprite('ms_decode.webp', 'rgba(45, 212, 191, 0.52)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(45, 212, 191, 0.44))',
    }),
    headphones: sprite('ms_headphones.webp', 'rgba(56, 189, 248, 0.46)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(56, 189, 248, 0.4))',
    }),
    corner_hide: sprite('ms_corner_hide.webp', 'rgba(45, 212, 191, 0.24)', {
      scale: 1.06,
      filter: 'brightness(0.96)',
    }),
    cheer_coins: sprite('anim/cheer_coins_0.webp', 'rgba(250, 204, 21, 0.48)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.44))',
    }),
    takeoff: sprite('anim/red_loot_0.webp', 'rgba(248, 113, 113, 0.54)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 16px rgba(250, 204, 21, 0.48))',
    }),
    hold_head: sprite('anim/hold_head_0.webp', 'rgba(148, 163, 184, 0.3)', {
      scale: 1.06,
      filter: 'saturate(0.95)',
    }),
    pass_water: sprite('anim/pass_water_0.webp', 'rgba(251, 191, 36, 0.42)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.32))',
    }),
    empty_pockets: sprite('anim/empty_pockets_0.webp', 'rgba(148, 163, 184, 0.3)', {
      scale: 1.06,
    }),
    stretch: sprite('anim/pass_water_2.webp', 'rgba(52, 211, 153, 0.44)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.34))',
    }),
    yawn: sprite('ms_yawn.webp', 'rgba(129, 140, 248, 0.4)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(129, 140, 248, 0.32))',
    }),
    spin_dagger_sleep: sprite('ms_sleep.webp', 'rgba(148, 163, 184, 0.28)', {
      scale: 1.06,
    }),
    dodge: sprite('ms_dodge.webp', 'rgba(244, 114, 182, 0.48)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(244, 114, 182, 0.4))',
    }),
    // Timed actions use these posters for preload and their own clips for playback.
    harmonica: sprite('anim/harmonica_1.webp', 'rgba(52, 211, 153, 0.36)', { scale: 1.06 }),
    heal_medkit: sprite('anim/heal_medkit_1.webp', 'rgba(52, 211, 153, 0.36)', { scale: 1.06 }),
    swipe_card: sprite('anim/swipe_card_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    overweight_waddle: sprite('anim/overweight_waddle_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    drop_bag_sprint: sprite('anim/drop_bag_sprint_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    rat_crouch: sprite('anim/rat_crouch_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    hug_red_loot: sprite('anim/hug_red_loot_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    gun_shake: sprite('anim/gun_shake_0.webp', 'rgba(56, 189, 248, 0.42)', { scale: 1.06 }),
    unbox: sprite('anim/unbox_0.webp', 'rgba(52, 211, 153, 0.56)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 16px rgba(52, 211, 153, 0.48))',
    }),
  },
};

export function resolveSceneSprite(outfit: OutfitId, actionId: ActionId): SceneSpriteSpec {
  const table = OUTFIT_SCENE_SPRITES[outfit] ?? OUTFIT_SCENE_SPRITES.ai_unified;
  return table[actionId] ?? table.wave;
}
