import { stripSpeechPerformanceTagsForDisplay } from '@shared/speechTags';
import type { CompanionNoiseTier, EmotionId, UserSettings } from '@shared/types';
import { SCENE_MATRIX } from './scenes';

export const OFFLINE_VOICE_PACK_VOICE_ID = 'Chinese (Mandarin)_Crisp_Girl';
export const OFFLINE_VOICE_PACK_BASE_URL = './audio/minimax-crisp-pack';

export interface OfflineVoicePackEntry {
  id: string;
  file: string;
  text: string;
  aliases?: string[];
  category: 'scene_preset' | 'quick_reaction';
  emotion: EmotionId;
  noiseTier?: CompanionNoiseTier;
}

export const OFFLINE_VOICE_PACK_ENTRIES: readonly OfflineVoicePackEntry[] = [
  // ===== 24 exact SCENE_MATRIX preset lines =====
  // 5 P0 core scenes × 3 toxic levels (normal / gentle / spicy)
  {
    id: 'p01',
    file: 'p01_greeting_normal.mp3',
    text: SCENE_MATRIX.greeting.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.greeting.emotion,
  },
  {
    id: 'p02',
    file: 'p02_greeting_gentle.mp3',
    text: SCENE_MATRIX.greeting.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.greeting.emotion,
  },
  {
    id: 'p03',
    file: 'p03_greeting_spicy.mp3',
    text: SCENE_MATRIX.greeting.lines.spicy[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.greeting.emotion,
  },
  {
    id: 'p04',
    file: 'p04_extract_normal.mp3',
    text: SCENE_MATRIX.extract_success.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.extract_success.emotion,
  },
  {
    id: 'p05',
    file: 'p05_extract_gentle.mp3',
    text: SCENE_MATRIX.extract_success.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.extract_success.emotion,
  },
  {
    id: 'p06',
    file: 'p06_extract_spicy.mp3',
    text: SCENE_MATRIX.extract_success.lines.spicy[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.extract_success.emotion,
  },
  {
    id: 'p07',
    file: 'p07_red_loot_normal.mp3',
    text: SCENE_MATRIX.red_loot.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.red_loot.emotion,
  },
  {
    id: 'p08',
    file: 'p08_red_loot_gentle.mp3',
    text: SCENE_MATRIX.red_loot.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.red_loot.emotion,
  },
  {
    id: 'p09',
    file: 'p09_red_loot_spicy.mp3',
    text: SCENE_MATRIX.red_loot.lines.spicy[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.red_loot.emotion,
  },
  {
    id: 'p10',
    file: 'p10_kia_normal.mp3',
    text: SCENE_MATRIX.kia.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.kia.emotion,
  },
  {
    id: 'p11',
    file: 'p11_kia_gentle.mp3',
    text: SCENE_MATRIX.kia.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.kia.emotion,
  },
  {
    id: 'p12',
    file: 'p12_kia_spicy.mp3',
    text: SCENE_MATRIX.kia.lines.spicy[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.kia.emotion,
  },
  {
    id: 'p13',
    file: 'p13_poked_normal.mp3',
    text: SCENE_MATRIX.poked.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.poked.emotion,
  },
  {
    id: 'p14',
    file: 'p14_poked_gentle.mp3',
    text: SCENE_MATRIX.poked.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.poked.emotion,
  },
  {
    id: 'p15',
    file: 'p15_poked_spicy.mp3',
    text: SCENE_MATRIX.poked.lines.spicy[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.poked.emotion,
  },

  // Remaining 8 presetCacheable scenes (normal[0]) + game_start gentle[0]
  {
    id: 'p16',
    file: 'p16_game_start_normal.mp3',
    text: SCENE_MATRIX.game_start.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.game_start.emotion,
  },
  {
    id: 'p17',
    file: 'p17_in_game_normal.mp3',
    text: SCENE_MATRIX.in_game.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.in_game.emotion,
  },
  {
    id: 'p18',
    file: 'p18_loss_streak_normal.mp3',
    text: SCENE_MATRIX.loss_streak.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.loss_streak.emotion,
  },
  {
    id: 'p19',
    file: 'p19_heavy_loss_normal.mp3',
    text: SCENE_MATRIX.heavy_loss.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.heavy_loss.emotion,
  },
  {
    id: 'p20',
    file: 'p20_long_play_normal.mp3',
    text: SCENE_MATRIX.long_play.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.long_play.emotion,
  },
  {
    id: 'p21',
    file: 'p21_late_night_normal.mp3',
    text: SCENE_MATRIX.late_night.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.late_night.emotion,
  },
  {
    id: 'p22',
    file: 'p22_idle_sleep_normal.mp3',
    text: SCENE_MATRIX.idle_sleep.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.idle_sleep.emotion,
  },
  {
    id: 'p23',
    file: 'p23_season_event_normal.mp3',
    text: SCENE_MATRIX.season_event.lines.normal[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.season_event.emotion,
  },
  {
    id: 'p24',
    file: 'p24_game_start_gentle.mp3',
    text: SCENE_MATRIX.game_start.lines.gentle[0],
    category: 'scene_preset',
    emotion: SCENE_MATRIX.game_start.emotion,
  },

  // ===== 16 ultra-high-frequency Delta Force short lead-in & reaction phrases =====
  {
    id: 'q01',
    file: 'q01_really_dropped.mp3',
    text: '卧槽真出了？',
    aliases: ['卧槽，真出了？', '真出了？'],
    category: 'quick_reaction',
    emotion: 'ecstatic',
  },
  {
    id: 'q02',
    file: 'q02_red_dropped.mp3',
    text: '卧槽出大红了！',
    aliases: ['出大红了！', '出红了！', '出红了出红了！'],
    category: 'quick_reaction',
    emotion: 'ecstatic',
  },
  {
    id: 'q03',
    file: 'q03_put_in_safebox.mp3',
    text: '快塞安全箱！',
    aliases: ['赶紧塞安全箱！', '快塞保险箱！'],
    category: 'quick_reaction',
    emotion: 'ecstatic',
  },
  {
    id: 'q04',
    file: 'q04_ready_extract.mp3',
    text: '稳了，准备撤！',
    aliases: ['稳了准备撤', '可以撤了'],
    category: 'quick_reaction',
    emotion: 'happy',
  },
  {
    id: 'q05',
    file: 'q05_nice_one.mp3',
    text: '可以啊你！',
    aliases: ['可以啊', '漂亮啊'],
    category: 'quick_reaction',
    emotion: 'happy',
  },
  {
    id: 'q06',
    file: 'q06_charity_again.mp3',
    text: '行，又扶贫了？',
    aliases: ['又扶贫了？', '又精准扶贫了？'],
    category: 'quick_reaction',
    emotion: 'smug',
  },
  {
    id: 'q07',
    file: 'q07_earn_back_next.mp3',
    text: '没事，下把赚回来。',
    aliases: ['没事下把赚回来', '装备没了再赚就是'],
    category: 'quick_reaction',
    emotion: 'sad',
  },
  {
    id: 'q08',
    file: 'q08_smoke_first.mp3',
    text: '先封烟，别贪枪！',
    aliases: ['先封烟别贪枪', '别贪枪先封烟'],
    category: 'quick_reaction',
    emotion: 'annoyed',
    noiseTier: 'S1_combat_brief',
  },
  {
    id: 'q09',
    file: 'q09_listen_footsteps.mp3',
    text: '嘘，专心听脚步。',
    aliases: ['先听脚步', '安静听脚步'],
    category: 'quick_reaction',
    emotion: 'quiet',
    noiseTier: 'S1_combat_brief',
  },
  {
    id: 'q10',
    file: 'q10_extract_now.mp3',
    text: '撤了撤了！',
    aliases: ['赶紧撤！', '快撤快撤！'],
    category: 'quick_reaction',
    emotion: 'excited',
  },
  {
    id: 'q11',
    file: 'q11_drink_water.mp3',
    text: '先喝口水歇会儿。',
    aliases: ['喝口水歇会儿', '先歇两分钟'],
    category: 'quick_reaction',
    emotion: 'caring',
  },
  {
    id: 'q12',
    file: 'q12_huge_profit.mp3',
    text: '这波赚麻了！',
    aliases: ['赚麻了！', '这波肥肥得吃！'],
    category: 'quick_reaction',
    emotion: 'ecstatic',
  },
  {
    id: 'q13',
    file: 'q13_hold_angle.mp3',
    text: '别冲，先架着。',
    aliases: ['先别冲架着点', '先架着别急'],
    category: 'quick_reaction',
    emotion: 'annoyed',
    noiseTier: 'S1_combat_brief',
  },
  {
    id: 'q14',
    file: 'q14_watch_rat.mp3',
    text: '小心老六！',
    aliases: ['小心拐角老六', '防一手老六'],
    category: 'quick_reaction',
    emotion: 'worried',
    noiseTier: 'S1_combat_brief',
  },
  {
    id: 'q15',
    file: 'q15_check_price.mp3',
    text: '我查一下实时价。',
    aliases: ['我帮你查一下实时价', '我查查实时价'],
    category: 'quick_reaction',
    emotion: 'energetic',
  },
  {
    id: 'q16',
    file: 'q16_got_it_watching.mp3',
    text: '收到，我帮你盯着。',
    aliases: ['行，我帮你盯着', '我帮你看着点'],
    category: 'quick_reaction',
    emotion: 'energetic',
  },
];

export function normalizeOfflinePhraseKey(text: string): string {
  const clean = stripSpeechPerformanceTagsForDisplay(text);
  if (!clean) return '';
  return clean
    .replace(/[，。！？、；：…—\-,.!?\s~～「」『』（）()【】]+/g, '')
    .toLowerCase();
}

const OFFLINE_LOOKUP = new Map<string, OfflineVoicePackEntry>();

for (const entry of OFFLINE_VOICE_PACK_ENTRIES) {
  const candidates = [entry.text, ...(entry.aliases ?? [])];
  for (const candidate of candidates) {
    const key = normalizeOfflinePhraseKey(candidate);
    if (key && !OFFLINE_LOOKUP.has(key)) {
      OFFLINE_LOOKUP.set(key, entry);
    }
  }
}

export function isSettingsEligibleForOfflinePack(
  settings: Pick<UserSettings, 'ttsProvider' | 'minimaxVoiceId' | 'ttsPitch' | 'ttsSpeechRate'>,
): boolean {
  if ((settings.ttsProvider ?? 'minimax') !== 'minimax') {
    return false;
  }
  const voice = (settings.minimaxVoiceId ?? '').trim();
  if (voice && voice !== OFFLINE_VOICE_PACK_VOICE_ID) {
    return false;
  }
  const pitch = settings.ttsPitch ?? 1;
  if (Math.abs(pitch - 1) > 0.04) {
    return false;
  }
  const rate = settings.ttsSpeechRate ?? 1.05;
  if (Math.abs(rate - 1.05) > 0.08) {
    return false;
  }
  return true;
}

export function matchOfflineVoicePack(
  text: string,
  settings: Pick<UserSettings, 'ttsProvider' | 'minimaxVoiceId' | 'ttsPitch' | 'ttsSpeechRate'>,
): { entry: OfflineVoicePackEntry; assetUrl: string } | null {
  if (!text || !isSettingsEligibleForOfflinePack(settings)) {
    return null;
  }
  const key = normalizeOfflinePhraseKey(text);
  if (!key) return null;
  const entry = OFFLINE_LOOKUP.get(key);
  if (!entry) return null;
  return {
    entry,
    assetUrl: `${OFFLINE_VOICE_PACK_BASE_URL}/${entry.file}`,
  };
}
