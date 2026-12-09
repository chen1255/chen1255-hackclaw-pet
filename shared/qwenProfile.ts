import type { EnvKeyStatus, QwenVoiceProfileId, UserSettings } from './types';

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

export function normalizeTtsModelForKey(model: string, apiKey?: string | null): string {
  if (isTokenPlanApiKey(apiKey)) {
    return 'qwen-audio-3.0-tts-plus';
  }
  return model.trim() || 'qwen-audio-3.1-tts-flash';
}

export function normalizeTtsVoiceForModel(voice: string, model: string): string {
  const cleanVoice = voice.trim();
  const cleanModel = model.trim().toLowerCase();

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

  if (cleanModel.startsWith('qwen3-tts')) {
    if (!cleanVoice || cleanVoice.includes('_v3')) return 'Cherry';
    return cleanVoice;
  }

  return cleanVoice || 'anyuqing_v3.1';
}

export function buildQwenProfileSwitchPatch(
  current: Pick<UserSettings, 'qwenVoiceProfile' | 'ttsVoiceId' | 'ttsVoiceId30' | 'ttsVoiceId31'>,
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

  const remembered31 =
    currentProfile === 'prod_31_flash'
      ? normalizeTtsVoiceForModel(current.ttsVoiceId || current.ttsVoiceId31, 'qwen-audio-3.1-tts-flash')
      : normalizeTtsVoiceForModel(
          current.ttsVoiceId31 || QWEN_VOICE_PROFILES.prod_31_flash.defaultVoiceId,
          'qwen-audio-3.1-tts-flash',
        );

  const nextVoice = target === 'train_30_plan' ? remembered30 : remembered31;

  return {
    qwenVoiceProfile: target,
    ttsModel: cfg.ttsModel,
    ttsVoiceId: nextVoice,
    ttsVoiceId30: remembered30,
    ttsVoiceId31: remembered31,
    asrModel: cfg.asrModel,
    ttsWsUrl: cfg.ttsWsUrl,
  };
}
