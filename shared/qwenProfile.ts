import type { EnvKeyStatus, QwenVoiceProfileId, TtsProvider, UserSettings } from './types';

export interface VoicePresetOption {
  id: string;
  name: string;
  tag: string;
}

export interface QwenVoiceProfileConfig {
  id: QwenVoiceProfileId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  keyPrefixHint: string;
  ttsModel: string;
  defaultVoiceId: string;
  asrModel: string;
  chatModel: string;
  visionModel: string;
  ttsWsUrl: string;
  voicePresets: VoicePresetOption[];
}

export const QWEN_VOICE_PROFILES: Record<QwenVoiceProfileId, QwenVoiceProfileConfig> = {
  train_30_plan: {
    id: 'train_30_plan',
    label: '日常训练 · 3.0 套餐',
    shortLabel: '3.0 套餐训练',
    badge: 'Token Plan Credits',
    description: '消耗千问 Token Plan 套餐额度（sk-sp-...），HTTP SSE 流式语音 + qwen3.8-flash 单 Key 全能',
    keyPrefixHint: 'sk-sp-...',
    ttsModel: 'qwen-audio-3.0-tts-plus',
    defaultVoiceId: 'qwen-audio-3.0-tts-plus-longlanlingying',
    asrModel: 'qwen-audio-3.0-asr-flash',
    chatModel: 'qwen3.8-flash',
    visionModel: 'qwen3.8-flash',
    ttsWsUrl: 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference',
    voicePresets: [
      {
        id: 'qwen-audio-3.0-tts-plus-longlanlingying',
        name: '龙兰灵莹',
        tag: '灵动少女音 · 风格A推荐',
      },
      { id: 'longanlingxin', name: '龙安灵心', tag: '知心温暖 · 3.0 Plus 旗舰女声' },
      { id: 'longanlufeng', name: '龙安鲁风', tag: '明亮开朗 · 3.0 Plus 旗舰男声' },
    ],
  },
  prod_31_flash: {
    id: 'prod_31_flash',
    label: '最终实测 · 3.1 极速',
    shortLabel: '3.1 极速实测',
    badge: 'WS 百毫秒流式',
    description: '走按量付费 / 免费额度（sk-ws-...），WebSocket 长连接池 24kHz PCM + 68+ 精选音色',
    keyPrefixHint: 'sk-ws-...',
    ttsModel: 'qwen-audio-3.1-tts-flash',
    defaultVoiceId: 'anyuqing_v3.1',
    asrModel: 'qwen3-asr-flash',
    chatModel: 'qwen-plus',
    visionModel: 'qwen3-vl-plus',
    ttsWsUrl: 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference',
    voicePresets: [
      { id: 'anyuqing_v3.1', name: '安语晴', tag: '元气甜妹 · 风格A首推' },
      { id: 'longanlingxi_v3.1', name: '龙安灵希', tag: '可爱甜美 · 陪伴推荐' },
      { id: 'qiaoxiaojiao_v3.1', name: '乔小娇', tag: '俏丽可爱 · 撒娇灵动' },
      { id: 'xuxiaoqiao_v3.1', name: '徐小俏', tag: '自然俏皮 · 开黑搭子' },
      { id: 'longanhuan_v3.1', name: '龙安欢', tag: '官方默认多语种 · 开朗' },
      { id: 'longanlingxin_v3.1', name: '龙安灵心', tag: '知心温暖 · 陪伴旗舰' },
    ],
  },
};

export const E_VOICE = "qwen-audio-3.1-tts-plus-vd-maie-2bc1d236da124eeeb825edc3a7b7c688";
export const E_MODEL = "qwen-audio-3.1-tts-plus";

export function isTokenPlanApiKey(apiKey?: string | null): boolean {
  return Boolean(apiKey?.trim().startsWith('sk-sp-'));
}

export function isQianwenPaygApiKey(apiKey?: string | null): boolean {
  return Boolean(apiKey?.trim().startsWith('sk-ws-'));
}

export function resolveActiveQwenApiKey(settings: {
  qwenVoiceProfile?: QwenVoiceProfileId;
  dashscopeApiKey?: string;
  dashscopeTokenPlanApiKey?: string;
}): string {
  const planKey = settings.dashscopeTokenPlanApiKey?.trim() || '';
  const paygKey = settings.dashscopeApiKey?.trim() || '';
  if (settings.qwenVoiceProfile === 'train_30_plan') {
    return planKey || (isTokenPlanApiKey(paygKey) ? paygKey : '');
  }
  if (settings.qwenVoiceProfile === 'prod_31_flash') {
    return isTokenPlanApiKey(paygKey) ? '' : paygKey;
  }
  return paygKey || planKey;
}

export function hasActiveQwenEnvKey(
  profile: QwenVoiceProfileId | undefined,
  envStatus?: EnvKeyStatus,
): boolean {
  if (!envStatus) return false;
  if (envStatus.hasEnvTokenPlanKey !== undefined || envStatus.hasEnvPaygKey !== undefined) {
    if (profile === 'train_30_plan') return Boolean(envStatus.hasEnvTokenPlanKey);
    if (profile === 'prod_31_flash') return Boolean(envStatus.hasEnvPaygKey);
    return Boolean(envStatus.hasEnvTokenPlanKey || envStatus.hasEnvPaygKey);
  }
  return Boolean(envStatus.hasEnvDashscopeKey);
}

export const VOICE_CUSTOM_TARGET_MODELS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'cosyvoice-v3.5-plus', label: 'cosyvoice-v3.5-plus（复刻 / 捏音色旗舰推荐）' },
  { id: 'cosyvoice-v3.5-flash', label: 'cosyvoice-v3.5-flash（复刻 / 低延迟极速）' },
  { id: 'qwen-audio-3.1-tts-plus', label: 'qwen-audio-3.1-tts-plus（3.1 精品复刻）' },
  { id: 'qwen-audio-3.1-tts-flash', label: 'qwen-audio-3.1-tts-flash（3.1 极速复刻）' },
];

export function sanitizeVoicePrefix(raw?: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 10);
  return cleaned || 'hackclaw';
}

const KNOWN_CUSTOM_TARGET_MODELS = [
  'cosyvoice-v3.5-plus',
  'cosyvoice-v3.5-flash',
  'cosyvoice-v3-plus',
  'cosyvoice-v3-flash',
  'qwen-audio-3.1-tts-plus',
  'qwen-audio-3.1-tts-flash',
  'qwen-audio-3.0-tts-plus',
  'qwen-audio-3.0-tts-flash',
] as const;

export function inferTargetModelFromCustomVoiceId(voiceId?: string | null): string | null {
  const clean = voiceId?.trim().toLowerCase() || '';
  if (!clean) return null;
  for (const model of KNOWN_CUSTOM_TARGET_MODELS) {
    if (clean.startsWith(`${model}-`)) {
      return model;
    }
  }
  return null;
}

export function isMinimaxTtsModel(model?: string | null): boolean {
  const clean = (model || '').trim().toLowerCase();
  return clean.startsWith('speech-') || clean.startsWith('minimax-');
}

export function normalizeTtsModelForKey(
  model: string,
  apiKey?: string | null,
  ttsProvider?: TtsProvider,
): string {
  if (ttsProvider === 'minimax' || isMinimaxTtsModel(model)) {
    return model.trim() || 'speech-2.8-hd';
  }
  if (isTokenPlanApiKey(apiKey)) {
    return 'qwen-audio-3.0-tts-plus';
  }
  return model.trim() || 'qwen-audio-3.1-tts-flash';
}

export function normalizeTtsVoiceForModel(
  voice: string,
  model: string,
  ttsProvider?: TtsProvider,
): string {
  const cleanVoice = voice.trim();
  const cleanModel = model.trim().toLowerCase();

  if (ttsProvider === 'minimax' || isMinimaxTtsModel(cleanModel)) {
    return cleanVoice || 'Chinese (Mandarin)_Crisp_Girl';
  }

  const bound = inferTargetModelFromCustomVoiceId(cleanVoice);
  if (bound && bound !== cleanModel && cleanModel.startsWith("qwen-audio-3.1-")) {
    return normalizeTtsVoiceForModel("", cleanModel);
  }
  if (cleanVoice && cleanModel && cleanVoice.toLowerCase().startsWith(`${cleanModel}-`)) {
    return cleanVoice;
  }

  if (cleanModel === 'qwen-audio-3.0-tts-plus') {
    if (
      cleanVoice === 'longanlingxin' ||
      cleanVoice === 'longanlufeng' ||
      cleanVoice.startsWith('qwen-audio-3.0-tts-plus-')
    ) {
      return cleanVoice;
    }
    if (cleanVoice === 'longanlingxin_v3.1') {
      return 'longanlingxin';
    }
    if (
      !cleanVoice ||
      cleanVoice === 'Cherry' ||
      cleanVoice.endsWith('_v3.1') ||
      cleanVoice.endsWith('_v3.6') ||
      ['longanlingxi', 'longanxiaoxin', 'longanfengyue', 'longanyuanfei', 'longanyang'].includes(
        cleanVoice,
      ) ||
      cleanVoice.startsWith('qwen-audio-3.0-tts-flash-') ||
      cleanVoice.startsWith('qwen-audio-3.1-')
    ) {
      return 'qwen-audio-3.0-tts-plus-longlanlingying';
    }
    return cleanVoice;
  }

  if (cleanModel.startsWith('qwen-audio-3.0-')) {
    if (
      !cleanVoice ||
      cleanVoice === 'Cherry' ||
      cleanVoice === 'longanlingxin' ||
      cleanVoice === 'longanlufeng'
    ) {
      return 'longanlingxi';
    }
    if (cleanVoice === 'longanlingxi_v3.1') return 'longanlingxi';
    if (cleanVoice === 'longanhuan_v3.1') return 'longanhuan_v3.6';
    if (cleanVoice === 'longanfengyue_v3.1') return 'longanfengyue';
    if (cleanVoice === 'longanyuanfei_v3.1') return 'longanyuanfei';
    if (cleanVoice.endsWith('_v3.1')) return 'longanlingxi';
    return cleanVoice;
  }

  if (cleanModel === 'qwen-audio-3.1-tts-plus') {
    if (cleanVoice === 'longanlingxin') return 'longanlingxin_v3.1';
    if (cleanVoice === 'longanhuan_v3.6') return 'longanhuan_v3.1';
    if (cleanVoice === 'longanfengyue') return 'longanfengyue_v3.1';
    if (
      !cleanVoice ||
      cleanVoice === 'Cherry' ||
      cleanVoice === 'longanlufeng' ||
      cleanVoice === 'longanlingxi' ||
      cleanVoice === 'longanlingxi_v3.1' ||
      cleanVoice === 'qiaoxiaojiao_v3.1' ||
      cleanVoice === 'anyuqing_v3.1' ||
      cleanVoice === 'xuxiaoqiao_v3.1' ||
      cleanVoice === 'longhua_v3.1' ||
      cleanVoice === 'longanyang_v3.1' ||
      cleanVoice.startsWith('qwen-audio-3.0-')
    ) {
      return 'longanhuan_v3.1';
    }
    return cleanVoice;
  }

  if (cleanModel.startsWith('qwen-audio-3.1-')) {
    if (!cleanVoice || cleanVoice === 'Cherry') return 'anyuqing_v3.1';
    if (cleanVoice === 'longanlingxin') return 'longanlingxin_v3.1';
    if (cleanVoice === 'longanlingxi') return 'longanlingxi_v3.1';
    if (cleanVoice === 'longanhuan_v3.6') return 'longanhuan_v3.1';
    if (cleanVoice === 'longanfengyue') return 'longanfengyue_v3.1';
    if (cleanVoice === 'longanlufeng' || cleanVoice.startsWith('qwen-audio-3.0-')) {
      return 'anyuqing_v3.1';
    }
    return cleanVoice;
  }

  if (cleanModel.startsWith('cosyvoice-')) {
    if (
      !cleanVoice ||
      cleanVoice === 'Cherry' ||
      cleanVoice.endsWith('_v3.1') ||
      cleanVoice.endsWith('_v3.6') ||
      cleanVoice.startsWith('qwen-audio-')
    ) {
      return 'longanyang';
    }
    return cleanVoice;
  }

  if (cleanModel.startsWith('qwen3-tts')) {
    if (!cleanVoice || cleanVoice.includes('_v3')) return 'Cherry';
    return cleanVoice;
  }

  return cleanVoice || 'anyuqing_v3.1';
}

export function buildQwenProfileSwitchPatch(
  current: Pick<UserSettings, 'qwenVoiceProfile' | 'ttsVoiceId' | 'ttsVoiceId30' | 'ttsVoiceId31'> &
    Partial<Pick<UserSettings, 'ttsModel' | 'ttsModel31'>>,
  target: QwenVoiceProfileId,
): Partial<UserSettings> {
  const currentProfile: QwenVoiceProfileId = current.qwenVoiceProfile || 'train_30_plan';
  const cfg = QWEN_VOICE_PROFILES[target];

  const remembered30 =
    currentProfile === 'train_30_plan'
      ? normalizeTtsVoiceForModel(current.ttsVoiceId || current.ttsVoiceId30, 'qwen-audio-3.0-tts-plus')
      : normalizeTtsVoiceForModel(
          current.ttsVoiceId30 || QWEN_VOICE_PROFILES.train_30_plan.defaultVoiceId,
          'qwen-audio-3.0-tts-plus',
        );

  const rememberedModel31 =
    currentProfile === 'prod_31_flash' &&
    current.ttsModel?.trim() &&
    !current.ttsModel.trim().startsWith('qwen-audio-3.0-')
      ? current.ttsModel.trim()
      : current.ttsModel31?.trim() ||
        inferTargetModelFromCustomVoiceId(current.ttsVoiceId31) ||
        QWEN_VOICE_PROFILES.prod_31_flash.ttsModel;

  const remembered31 =
    currentProfile === 'prod_31_flash'
      ? normalizeTtsVoiceForModel(current.ttsVoiceId || current.ttsVoiceId31, rememberedModel31)
      : normalizeTtsVoiceForModel(
          current.ttsVoiceId31 || QWEN_VOICE_PROFILES.prod_31_flash.defaultVoiceId,
          rememberedModel31,
        );

  const nextVoice = target === 'train_30_plan' ? remembered30 : remembered31;
  const nextModel = target === 'train_30_plan' ? cfg.ttsModel : rememberedModel31;

  return {
    qwenVoiceProfile: target,
    ttsModel: nextModel,
    ttsVoiceId: nextVoice,
    ttsVoiceId30: remembered30,
    ttsVoiceId31: remembered31,
    ttsModel31: rememberedModel31,
    asrModel: cfg.asrModel,
    ttsWsUrl: cfg.ttsWsUrl,
  };
}
