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
    label: 'AI 统一精绘版（14 场景全套定制）',
    shortLabel: 'AI统一精绘',
    tagline: 'Qwen-Image 3.0 统一画风精绘 · 14 个独立场景专属动作与道具',
    accentColor: '#34d399',
  },
  {
    id: 'tactical',
    label: '战术原版（银白短发·双飞刀背心）',
    shortLabel: '战术原版',
    tagline: '银白短发左麻花辫 · 战术半面罩 · 军绿双飞刀背心',
    accentColor: '#2dd4bf',
  },
  {
    id: 'ink_cloud',
    label: '水墨云图风（银白高马尾·虎头肩甲）',
    shortLabel: '水墨云图',
    tagline: '银白高马尾 · 黑金面罩 · 银虎肩甲与水墨宽袖',
    accentColor: '#f59e0b',
  },
  {
    id: 'crimson_horn',
    label: '红角联动风（双红呆毛·绯红双角）',
    shortLabel: '红角联动',
    tagline: '银白短发 · 红色双呆毛与绯红角饰 · 非洲之心/金条',
    accentColor: '#f87171',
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
  tactical_main: './sprites/chibi_tactical_main.png',
  red_loot_hug: './sprites/chibi_red_loot_hug.png',
  croc_ride: './sprites/chibi_croc_ride.png',
} as const;

/**
 * Complete 4 Outfits x 14 Scene Actions sprite manifest:
 * - `ai_unified`: 14 bespoke unified-style 2D anime chibi sprites (featuring user's chibi tactical main & red-loot hug artworks)
 * - `tactical` / `ink_cloud` / `crimson_horn`: user's original reference outfits
 */
export const OUTFIT_SCENE_SPRITES: Record<OutfitId, Record<ActionId, SceneSpriteSpec>> = {
  ai_unified: {
    wave: sprite('chibi_tactical_main.png', 'rgba(45, 212, 191, 0.36)', { scale: 1.06 }),
    decode: sprite('ai_decode.png', 'rgba(45, 212, 191, 0.52)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(45, 212, 191, 0.44))',
    }),
    headphones: sprite('ai_headphones.png', 'rgba(56, 189, 248, 0.46)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 12px rgba(56, 189, 248, 0.4))',
    }),
    corner_hide: sprite('ai_corner_hide.png', 'rgba(45, 212, 191, 0.22)', {
      scale: 0.96,
      offsetY: 10,
      filter: 'brightness(0.95)',
    }),
    cheer_coins: sprite('ai_cheer_coins.png', 'rgba(250, 204, 21, 0.48)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.44))',
    }),
    takeoff: sprite('chibi_red_loot_hug.png', 'rgba(248, 113, 113, 0.54)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 16px rgba(250, 204, 21, 0.48))',
    }),
    hold_head: sprite('ai_hold_head.png', 'rgba(148, 163, 184, 0.3)', {
      scale: 1.04,
      offsetY: 4,
      filter: 'saturate(0.92)',
    }),
    pass_water: sprite('ai_pass_water.png', 'rgba(251, 191, 36, 0.42)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.32))',
    }),
    empty_pockets: sprite('ai_empty_pockets.png', 'rgba(148, 163, 184, 0.3)', {
      scale: 1.04,
      offsetY: 4,
    }),
    stretch: sprite('ai_stretch.png', 'rgba(52, 211, 153, 0.44)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.34))',
    }),
    yawn: sprite('ai_yawn.png', 'rgba(129, 140, 248, 0.4)', {
      scale: 1.04,
      offsetY: 4,
      filter: 'drop-shadow(0 0 10px rgba(129, 140, 248, 0.32))',
    }),
    spin_dagger_sleep: sprite('ai_spin_dagger_sleep.png', 'rgba(148, 163, 184, 0.28)', {
      scale: 1.02,
      offsetY: 8,
    }),
    dodge: sprite('ai_dodge.png', 'rgba(244, 114, 182, 0.48)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(244, 114, 182, 0.4))',
    }),
    unbox: sprite('ai_unbox.png', 'rgba(52, 211, 153, 0.56)', {
      scale: 1.1,
      filter: 'drop-shadow(0 0 16px rgba(52, 211, 153, 0.48))',
    }),
  },

  tactical: {
    wave: sprite('tactical_dagger.png', 'rgba(45, 212, 191, 0.36)', { scale: 1.02 }),
    decode: sprite('tactical_dagger.png', 'rgba(45, 212, 191, 0.55)', {
      scale: 1.02,
      filter: 'drop-shadow(0 0 12px rgba(45, 212, 191, 0.42))',
    }),
    headphones: sprite('tactical_dagger.png', 'rgba(56, 189, 248, 0.45)', {
      scale: 1.04,
      filter: 'drop-shadow(0 0 10px rgba(56, 189, 248, 0.35))',
    }),
    corner_hide: sprite('tactical_dagger.png', 'rgba(45, 212, 191, 0.22)', {
      scale: 0.9,
      offsetY: 12,
      filter: 'brightness(0.92)',
    }),
    cheer_coins: sprite('tactical_champagne.png', 'rgba(250, 204, 21, 0.52)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.4))',
    }),
    takeoff: sprite('tactical_red_hoard.png', 'rgba(248, 113, 113, 0.62)', {
      scale: 1.1,
      filter: 'drop-shadow(0 0 18px rgba(248, 113, 113, 0.55))',
    }),
    hold_head: sprite('tactical_dagger.png', 'rgba(148, 163, 184, 0.25)', {
      scale: 0.96,
      offsetY: 8,
      filter: 'saturate(0.65) brightness(0.86) contrast(1.04)',
    }),
    pass_water: sprite('tactical_dagger.png', 'rgba(251, 191, 36, 0.35)', {
      scale: 1.0,
      filter: 'brightness(1.02) drop-shadow(0 0 10px rgba(251, 191, 36, 0.28))',
    }),
    empty_pockets: sprite('tactical_dagger.png', 'rgba(148, 163, 184, 0.26)', {
      scale: 0.98,
      offsetY: 6,
      filter: 'saturate(0.78) brightness(0.92)',
    }),
    stretch: sprite('tactical_champagne.png', 'rgba(52, 211, 153, 0.38)', {
      scale: 1.04,
      filter: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.3))',
    }),
    yawn: sprite('tactical_dagger.png', 'rgba(129, 140, 248, 0.34)', {
      scale: 0.98,
      offsetY: 4,
      filter: 'brightness(0.88) saturate(0.86) hue-rotate(-6deg)',
    }),
    spin_dagger_sleep: sprite('tactical_dagger.png', 'rgba(148, 163, 184, 0.24)', {
      scale: 0.96,
      offsetY: 6,
      filter: 'brightness(0.92)',
    }),
    dodge: sprite('tactical_dagger.png', 'rgba(244, 114, 182, 0.44)', {
      scale: 1.02,
      filter: 'drop-shadow(0 0 12px rgba(244, 114, 182, 0.38))',
    }),
    unbox: sprite('tactical_chess.png', 'rgba(250, 204, 21, 0.5)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.42))',
    }),
  },

  ink_cloud: {
    wave: sprite('ink_front.png', 'rgba(245, 158, 11, 0.38)', { scale: 1.06 }),
    decode: sprite('ink_front.png', 'rgba(45, 212, 191, 0.52)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(45, 212, 191, 0.45))',
    }),
    headphones: sprite('ink_front.png', 'rgba(245, 158, 11, 0.46)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.36))',
    }),
    corner_hide: sprite('ink_side.png', 'rgba(45, 212, 191, 0.25)', {
      scale: 0.94,
      offsetY: 12,
      filter: 'brightness(0.9)',
    }),
    cheer_coins: sprite('ink_ventilator.png', 'rgba(250, 204, 21, 0.52)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.42))',
    }),
    takeoff: sprite('ink_ventilator.png', 'rgba(248, 113, 113, 0.6)', {
      scale: 1.12,
      filter: 'drop-shadow(0 0 18px rgba(248, 113, 113, 0.52))',
    }),
    hold_head: sprite('ink_front.png', 'rgba(148, 163, 184, 0.24)', {
      scale: 1.0,
      offsetY: 8,
      filter: 'saturate(0.6) brightness(0.84)',
    }),
    pass_water: sprite('ink_front.png', 'rgba(251, 191, 36, 0.36)', {
      scale: 1.04,
      filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.3))',
    }),
    empty_pockets: sprite('ink_side.png', 'rgba(148, 163, 184, 0.26)', {
      scale: 1.0,
      offsetY: 6,
      filter: 'saturate(0.75) brightness(0.9)',
    }),
    stretch: sprite('ink_front.png', 'rgba(52, 211, 153, 0.38)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.3))',
    }),
    yawn: sprite('ink_front.png', 'rgba(129, 140, 248, 0.34)', {
      scale: 1.02,
      offsetY: 4,
      filter: 'brightness(0.88) saturate(0.84)',
    }),
    spin_dagger_sleep: sprite('ink_back.png', 'rgba(148, 163, 184, 0.24)', {
      scale: 1.0,
      offsetY: 6,
      filter: 'brightness(0.9)',
    }),
    dodge: sprite('ink_side.png', 'rgba(244, 114, 182, 0.44)', {
      scale: 1.04,
      flipX: true,
      filter: 'drop-shadow(0 0 12px rgba(244, 114, 182, 0.38))',
    }),
    unbox: sprite('ink_ventilator.png', 'rgba(250, 204, 21, 0.5)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.4))',
    }),
  },

  crimson_horn: {
    wave: sprite('crimson_front.png', 'rgba(248, 113, 113, 0.4)', { scale: 1.06 }),
    decode: sprite('crimson_front.png', 'rgba(45, 212, 191, 0.52)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 12px rgba(45, 212, 191, 0.44))',
    }),
    headphones: sprite('crimson_front.png', 'rgba(248, 113, 113, 0.48)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 12px rgba(248, 113, 113, 0.4))',
    }),
    corner_hide: sprite('crimson_side.png', 'rgba(248, 113, 113, 0.24)', {
      scale: 0.94,
      offsetY: 12,
      filter: 'brightness(0.9)',
    }),
    cheer_coins: sprite('crimson_goldbar.png', 'rgba(250, 204, 21, 0.54)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.44))',
    }),
    takeoff: sprite('crimson_heart.png', 'rgba(248, 113, 113, 0.65)', {
      scale: 1.12,
      filter: 'drop-shadow(0 0 18px rgba(248, 113, 113, 0.58))',
    }),
    hold_head: sprite('crimson_front.png', 'rgba(148, 163, 184, 0.24)', {
      scale: 1.0,
      offsetY: 8,
      filter: 'saturate(0.62) brightness(0.85)',
    }),
    pass_water: sprite('crimson_front.png', 'rgba(251, 191, 36, 0.36)', {
      scale: 1.04,
      filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.3))',
    }),
    empty_pockets: sprite('crimson_side.png', 'rgba(148, 163, 184, 0.26)', {
      scale: 1.0,
      offsetY: 6,
      filter: 'saturate(0.75) brightness(0.9)',
    }),
    stretch: sprite('crimson_front.png', 'rgba(52, 211, 153, 0.38)', {
      scale: 1.06,
      filter: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.3))',
    }),
    yawn: sprite('crimson_front.png', 'rgba(129, 140, 248, 0.34)', {
      scale: 1.02,
      offsetY: 4,
      filter: 'brightness(0.88) saturate(0.84)',
    }),
    spin_dagger_sleep: sprite('crimson_back.png', 'rgba(148, 163, 184, 0.24)', {
      scale: 1.0,
      offsetY: 6,
      filter: 'brightness(0.9)',
    }),
    dodge: sprite('crimson_side.png', 'rgba(244, 114, 182, 0.46)', {
      scale: 1.04,
      flipX: true,
      filter: 'drop-shadow(0 0 12px rgba(244, 114, 182, 0.4))',
    }),
    unbox: sprite('crimson_goldbar.png', 'rgba(250, 204, 21, 0.5)', {
      scale: 1.08,
      filter: 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.42))',
    }),
  },
};

export function resolveSceneSprite(outfit: OutfitId, actionId: ActionId): SceneSpriteSpec {
  const table = OUTFIT_SCENE_SPRITES[outfit] ?? OUTFIT_SCENE_SPRITES.tactical;
  return table[actionId] ?? table.wave;
}
