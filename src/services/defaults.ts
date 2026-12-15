import type { DailyBattleMemory, UserSettings } from '@shared/types';

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_KID1_VOICE_ID =
  'cosyvoice-v3.5-plus-vd-kid1-b57b9147a77e4d4b8a72d9d5649f9458';

import { E_MODEL, E_VOICE } from "@shared/qwenProfile";

export const E_DEFAULTS = {
  qwenVoiceProfile: "prod_31_flash", ttsModel: E_MODEL, ttsModel31: E_MODEL,
  ttsVoiceId: E_VOICE, ttsVoiceId31: E_VOICE, customVoiceId: E_VOICE,
  asrModel: "qwen3-asr-flash",
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  userTitle: '长官',
  toxicLevel: 'normal',
  favoriteMap: '零号大坝',
  favoriteWeapon: 'M4A1 突击步枪',

  llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
  llmApiKey: '',
  llmModel: 'hy4-flash',
  disableThinking: true,
  dailyMessageLimit: 120,

  ...E_DEFAULTS,
  ttsProvider: 'minimax',
  minimaxApiKey: '',
  minimaxBaseUrl: 'https://api.minimaxi.com',
  minimaxModel: 'speech-2.8-hd',
  minimaxVoiceId: 'Chinese (Mandarin)_Crisp_Girl',
  dashscopeApiKey: '',
  dashscopeTokenPlanApiKey: '',
  dashscopeRegion: 'beijing',
  dashscopeCustomUrl: '',
  ttsWsUrl: 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference',
  ttsVoiceId30: 'qwen-audio-3.0-tts-plus-longlanlingying',
  ttsEnableEmotionInstruction: true,
  ttsEnabled: true,
  ttsVolume: 0.85,
  ttsMuted: false,
  muteInGame: true,
  quickMuteShortcut: 'Alt+M',
  useBrowserSpeechFallback: true,

  coolxiBaseUrl: '',
  enableElevenBackup: true,
  enableTminiBackup: true,
  passwordPollMinutes: 15,

  petScale: 0.72,
  clickThrough: false,
  autoHideInGame: true,
  autoLaunch: false,
  longPlayReminderMinutes: 120,
  avatarMode: 'photo_scene',
  outfit: 'ai_unified',
  live2dModelPath: '',
  collectUnknownSlang: false,
  enableStreamerQuotes: true,
  liveWatchIntervalSec: 12,
  liveWatchOnlyInGame: true,
  liveWatchDisplayId: null,
  autoStartLiveWatch: false,
  minimalPetUi: true,
  petOpacity: 0.9,
  lockPetDrag: true,
  enableAutoRoam: false,
  reducedMotion: false,
  ttsSpeechRate: 1.05,
  actionSfxEnabled: true,
  ttsPitch: 1.0,
  ttsStylePreset: 'lively',
  enableEdgeFastTrigger: true,
  enableCombatQuietMode: true,
  handsFreeVoiceEnabled: false,
  handsFreeRequireWakeWord: false,
  handsFreeAlwaysAttachScreen: false,
  handsFreeSensitivity: 'normal',
  handsFreeThresholdScale: 1.0,
  customWakeWords: '',
  preferredMicDeviceId: '',
  handsFreeAllowBargeIn: true,
};

export function createEmptyDailyMemory(date = getTodayDateStr()): DailyBattleMemory {
  return {
    date,
    extractions: 0,
    redLoots: 0,
    deaths: 0,
    consecutiveDeaths: 0,
    heavyLosses: 0,
    records: [],
  };
}

export const STORAGE_KEYS = {
  SETTINGS: 'settings',
  MEMORY: 'daily_memory',
  BATTLE_HISTORY: 'battle_history',
  LONG_TERM_MEMORY: 'long_term_memory',
  PET_POS: 'pet_position',
  CHAT: 'chat_history',
  TIMERS: 'craft_timers',
  CUSTOM_SLANG: 'custom_slang',
  CUSTOM_QUOTES: 'custom_streamer_quotes',
  MANUAL_PASSWORDS: 'manual_passwords',
  DAILY_USAGE: 'daily_usage',
  UNKNOWN_SLANG: 'unknown_slang_log',
  MATCH_ARCHIVE: 'match_archive',
} as const;
