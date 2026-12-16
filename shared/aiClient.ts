import crypto from 'node:crypto';
import WebSocket from 'ws';
import type {
  AsrRequestPayload,
  ChatRequestPayload,
  CompanionNoiseTier,
  EmotionId,
  QwenTtsDuplexStartPayload,
  QwenVoiceProfileId,
  StreamChatEvent,
  StreamTtsEvent,
  TtsRequestPayload,
  VoiceCustomItem,
  VoiceCustomRequestPayload,
  VoiceCustomResponse,
} from './types';
import {
  inferTargetModelFromCustomVoiceId,
  isQianwenPaygApiKey,
  isTokenPlanApiKey,
  normalizeTtsModelForKey,
  normalizeTtsVoiceForModel,
  resolveActiveQwenApiKey,
  sanitizeVoicePrefix,
} from './qwenProfile';
import { isNonRetryableTtsError, shouldUseQwenWsTts } from './ttsError';
import {
  MINIMAX_INTERJECTION_TAG_NAMES,
  MINIMAX_TAG_COOLDOWN_TURNS,
  ParalinguisticTagCooldown,
  hasMinimaxInterjectionTag,
  stripSpeechPerformanceTagsForQwen,
} from './speechTags';
export { shouldUseQwenWsTts, MINIMAX_TAG_COOLDOWN_TURNS, ParalinguisticTagCooldown };

export const DEFAULT_QWEN_AUDIO_WS_URL = 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference';

export function resolveDashScopeHosts(
  region: 'beijing' | 'singapore' | 'custom',
  customUrl?: string,
  apiKey?: string,
): {
  nativeTtsUrl: string;
  qwenAudioHttpTtsUrl: string;
  voiceCustomizationUrl: string;
  compatibleChatUrl: string;
  defaultWsUrl: string;
} {
  if (region === 'custom' && customUrl?.trim()) {
    const clean = customUrl.trim().replace(/\/+$/, '');
    const wsClean = clean.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return {
      nativeTtsUrl: `${clean}/api/v1/services/aigc/multimodal-generation/generation`,
      qwenAudioHttpTtsUrl: `${clean}/api/v1/services/audio/tts/SpeechSynthesizer`,
      voiceCustomizationUrl: `${clean}/api/v1/services/audio/tts/customization`,
      compatibleChatUrl: `${clean}/compatible-mode/v1/chat/completions`,
      defaultWsUrl: wsClean.includes('/api-ws/') ? wsClean : `${wsClean}/api-ws/v1/inference`,
    };
  }
  if (isTokenPlanApiKey(apiKey)) {
    const host =
      region === 'singapore'
        ? 'https://token-plan.maas.qwencloudapi.com'
        : 'https://token-plan.maas.qianwenaiapi.com';
    const wsHost = `${host.replace(/^https:/i, 'wss:')}/api-ws/v1/inference`;
    return {
      nativeTtsUrl: `${host}/api/v1/services/aigc/multimodal-generation/generation`,
      qwenAudioHttpTtsUrl: `${host}/api/v1/services/audio/tts/SpeechSynthesizer`,
      voiceCustomizationUrl: `${host}/api/v1/services/audio/tts/customization`,
      compatibleChatUrl: `${host}/compatible-mode/v1/chat/completions`,
      defaultWsUrl: wsHost,
    };
  }
  const isPaygPlatformKey = isQianwenPaygApiKey(apiKey);
  const host = isPaygPlatformKey
    ? region === 'singapore'
      ? 'https://maas.qwencloudapi.com'
      : 'https://cn-beijing.maas.qianwenaiapi.com'
    : region === 'singapore'
      ? 'https://dashscope-intl.aliyuncs.com'
      : 'https://dashscope.aliyuncs.com';
  const wsHost = isPaygPlatformKey
    ? region === 'singapore'
      ? 'wss://maas.qwencloudapi.com/api-ws/v1/inference'
      : DEFAULT_QWEN_AUDIO_WS_URL
    : region === 'singapore'
      ? 'wss://dashscope-intl.aliyuncs.com/api-ws/v1/inference'
      : DEFAULT_QWEN_AUDIO_WS_URL;
  return {
    nativeTtsUrl: `${host}/api/v1/services/aigc/multimodal-generation/generation`,
    qwenAudioHttpTtsUrl: `${host}/api/v1/services/audio/tts/SpeechSynthesizer`,
    voiceCustomizationUrl: `${host}/api/v1/services/audio/tts/customization`,
    compatibleChatUrl: `${host}/compatible-mode/v1/chat/completions`,
    defaultWsUrl: wsHost,
  };
}

export function resolveQwenApiKeyWithEnv(settings: {
  qwenVoiceProfile?: QwenVoiceProfileId;
  dashscopeApiKey?: string;
  dashscopeTokenPlanApiKey?: string;
}): string {
  const direct = resolveActiveQwenApiKey(settings);
  if (direct) return direct;
  if (settings.qwenVoiceProfile === 'train_30_plan') {
    const envPlan = process.env.TOKEN_PLAN_API_KEY?.trim() || '';
    if (envPlan) return envPlan;
    const envDs = process.env.DASHSCOPE_API_KEY?.trim() || '';
    return isTokenPlanApiKey(envDs) ? envDs : '';
  }
  if (settings.qwenVoiceProfile === 'prod_31_flash') {
    const envDs = process.env.DASHSCOPE_API_KEY?.trim() || '';
    return isTokenPlanApiKey(envDs) ? '' : envDs;
  }
  return process.env.DASHSCOPE_API_KEY?.trim() || process.env.TOKEN_PLAN_API_KEY?.trim() || '';
}

/**
 * 14 种情绪的「表演指令」：写具体的发声动作（气息、尾音、重音、笑），
 * 而不是「开心一点」这种抽象形容——模型对可执行的描述反应更明显。
 * 注意：v3.5 通道会截断到 96 权重（约 48 个汉字），下面每条都控制在预算内。
 */
const EMOTION_VOICE_INSTRUCTIONS: Record<EmotionId, string> = {
  energetic: '语速快而利落，尾音收得干净，像边操作边说话。',
  smug: '尾音上扬带点小得意，像憋着笑，句尾收得干脆。',
  excited: '音调往上顶，气息发亮，字和字之间带点冲劲。',
  quiet: '气声压低，贴着麦说，短句收住，别拖尾音。',
  happy: '带笑意，尾音轻轻翘起，节奏松快不生硬。',
  ecstatic: '先吸一口气再笑出来，音高冲上去，惊喜藏不住。',
  sad: '气息往下沉，语速放缓，尾音软软地落下去。',
  worried: '语气发紧，重音落在提醒上，像皱着眉说话。',
  empathetic: '先轻叹口气，声音放软，像拍着肩说话。',
  caring: '声音放软放缓，带点哄人的耐心，别像播报。',
  sleepy: '气声多、音量小，语速拖慢，句尾含糊一点。',
  bored: '平平地嘟囔，尾音往下掉，懒得使劲。',
  annoyed: '鼻腔先哼一声，语速快半拍，嫌弃但不凶。',
  expectant: '声音挑起来，故意留个尾巴等回应。',
};

/** CosyVoice v3.5 通道更短更口语的版本（每条 ≤ 48 汉字，留出噪声档位的预算） */
const COSYVOICE35_EMOTION_INSTRUCTIONS: Record<EmotionId, string> = {
  energetic: '语速快、尾音干净，像边打边聊，少停顿。',
  smug: '尾音上扬，带憋笑的小得意，句尾干脆，少停顿。',
  excited: '音调上顶，气息发亮，带着冲劲。',
  quiet: '气声压低贴麦说，短句收住。',
  happy: '带笑意，尾音轻翘，节奏松快少停顿。',
  ecstatic: '先吸气再笑出来，音高冲上去。',
  sad: '气息下沉，语速放慢，尾音发软。',
  worried: '语气发紧，重音落在提醒上。',
  empathetic: '先轻叹口气，声音放软，少停顿。',
  caring: '放软放缓，带点哄人的耐心，少停顿。',
  sleepy: '气声多音量小，语速拖慢，尾音发虚。',
  bored: '平平地嘟囔，尾音往下掉，少停顿。',
  annoyed: '先轻哼一声，语速快半拍，嫌弃不凶。',
  expectant: '声音挑起来，留个尾巴等回应，少停顿。',
};

/**
 * 噪声档位（noise_tier）决定「这一句在什么环境里说」：
 * 同样的台词，交火报点和大厅闲聊必须听得出反差。
 */
const NOISE_TIER_VOICE_INSTRUCTIONS: Record<CompanionNoiseTier, string> = {
  S0_silent: '',
  S1_combat_brief: '再压低声线，贴麦快说，字咬清，不拖尾音。',
  S2_loot_highlight: '气声带惊喜，往前顶着说，别飘。',
  S3_settlement: '松下来，收尾自然，带点复盘口气。',
  S4_lobby_chat: '像连麦闲聊，松弛自然，允许口头停顿。',
};

/** 档位对应的微调量：只做轻微偏移，避免和情绪指令打架 */
const NOISE_TIER_PROSODY: Record<CompanionNoiseTier, { rate: number; pitch: number }> = {
  S0_silent: { rate: 1, pitch: 1 },
  S1_combat_brief: { rate: 1.04, pitch: 0.97 },
  S2_loot_highlight: { rate: 1.03, pitch: 1.02 },
  S3_settlement: { rate: 0.98, pitch: 1.0 },
  S4_lobby_chat: { rate: 1.0, pitch: 1.0 },
};

// Subtle natural prosody deltas so Qwen TTS does not sound artificially rushed or pitch-shifted
// on top of natural-language `instruction` guidance.
const EMOTION_PROSODY: Record<EmotionId, { rate: number; pitch: number }> = {
  energetic: { rate: 1.01, pitch: 1.0 },
  smug: { rate: 1.0, pitch: 1.0 },
  excited: { rate: 1.02, pitch: 1.01 },
  quiet: { rate: 0.96, pitch: 0.99 },
  happy: { rate: 1.01, pitch: 1.01 },
  ecstatic: { rate: 1.03, pitch: 1.01 },
  sad: { rate: 0.96, pitch: 0.99 },
  worried: { rate: 0.97, pitch: 0.99 },
  empathetic: { rate: 0.98, pitch: 1.0 },
  caring: { rate: 0.97, pitch: 1.0 },
  sleepy: { rate: 0.93, pitch: 0.98 },
  bored: { rate: 0.96, pitch: 0.99 },
  annoyed: { rate: 1.02, pitch: 1.01 },
  expectant: { rate: 1.01, pitch: 1.0 },
};

const CALM_FLOW_EMOTIONS = new Set<EmotionId>([
  'energetic',
  'smug',
  'happy',
  'empathetic',
  'caring',
  'expectant',
  'bored',
]);

const COSYVOICE_CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;

/**
 * DashScope CosyVoice counts each Chinese character as 2 weighted chars and other chars as 1,
 * with a hard 100-char limit per request.
 */
export function truncateCosyVoiceInstruction(text: string, maxWeighted = 96): string {
  let weight = 0;
  let out = '';
  for (const ch of text.trim()) {
    const w = COSYVOICE_CJK_RE.test(ch) ? 2 : 1;
    if (weight + w > maxWeighted) break;
    out += ch;
    weight += w;
  }
  return out.trim();
}

/** CosyVoice 的加权字数：汉字算 2，其它算 1（接口上限 100，内部按 96 留余量） */
export function cosyVoiceInstructionWeight(text: string): number {
  let weight = 0;
  for (const ch of text) {
    weight += COSYVOICE_CJK_RE.test(ch) ? 2 : 1;
  }
  return weight;
}

const COSYVOICE_INSTRUCTION_BUDGET = 96;

/**
 * 组装「情绪 + 环境」的表演指令，严格保证不超过 CosyVoice 的加权上限。
 * 先给情绪（人设底色），再给档位（这一句的现场感），超出时只截情绪、保住档位。
 */
export function composeCosyVoiceInstruction(
  emotion?: EmotionId,
  noiseTier?: CompanionNoiseTier,
  budget = COSYVOICE_INSTRUCTION_BUDGET,
): string {
  const emoText = COSYVOICE35_EMOTION_INSTRUCTIONS[emotion ?? 'energetic'];
  const tierText = noiseTier ? NOISE_TIER_VOICE_INSTRUCTIONS[noiseTier] : '';
  if (!tierText.trim()) {
    return truncateCosyVoiceInstruction(emoText, budget);
  }
  const tierWeight = cosyVoiceInstructionWeight(tierText);
  const emoBudget = Math.max(16, budget - tierWeight - 1);
  const emoPart = truncateCosyVoiceInstruction(emoText, emoBudget);
  return truncateCosyVoiceInstruction(`${emoPart} ${tierText}`, budget);
}

const VOICE_STYLE_PRESET_HINTS: Record<'natural' | 'lively' | 'cool' | 'sweet', string> = {
  natural: '用平常和熟人开黑聊天的中文口吻表达，节奏明快连贯、自然顺畅少停顿。',
  lively: '用清脆机灵、好相处的女性游戏好友口吻说话，节奏明快连贯、自然顺畅少停顿。',
  cool: '声音平稳淡定、微冷微酷但很口语化，像老练队友在语音频道顺手报点聊天，直来直去少停顿。',
  sweet: '声线清甜灵动、轻快自然，节奏明快连贯、自然顺畅少停顿，像桌边陪玩的机灵小搭档。',
};

const QWEN_AUDIO_EMOTION_TAGS: Record<EmotionId, string> = {
  ecstatic: '[gasp][excited]',
  happy: '[giggles]',
  excited: '[excited]',
  smug: '[mischievously]',
  quiet: '[whispers]',
  sad: '[sighing][empathetic]',
  worried: '[empathetic]',
  empathetic: '[empathetic]',
  caring: '[empathetic]',
  annoyed: '[snorts]',
  sleepy: '[tired]',
  bored: '[bored]',
  expectant: '[amazed]',
  energetic: '',
};

export function decorateTextWithQwenAudioTags(
  text: string,
  model: string,
  emotion?: EmotionId,
  enableEmotionTags = true,
): string {
  const trimmed = text.trim();
  if (!enableEmotionTags || !emotion || !trimmed) return text;
  if (!model.trim().toLowerCase().startsWith('qwen-audio-3.')) return text;
  if (/^\[[a-z\s]+\]/i.test(trimmed)) return text;

  const tag = QWEN_AUDIO_EMOTION_TAGS[emotion];
  return tag ? `${tag}${text}` : text;
}

import { E_VOICE } from "./qwenProfile";

function resolveQwenTtsProsodyAndInstruction(params: {
  model?: string;
  voice?: string;
  emotion?: EmotionId;
  voiceStyle?: string;
  enableInstruction?: boolean;
  speechRateMultiplier?: number;
  pitchMultiplier?: number;
  stylePreset?: 'natural' | 'lively' | 'cool' | 'sweet';
  /** 噪声档位：交火报点压低声线快语速，大厅闲聊松弛，同一句台词听感不同 */
  noiseTier?: CompanionNoiseTier;
}) {
  const prosody = (params.emotion && EMOTION_PROSODY[params.emotion]) || { rate: 1, pitch: 1 };
  const tierProsody = params.noiseTier ? NOISE_TIER_PROSODY[params.noiseTier] : null;
  const userRateMul =
    typeof params.speechRateMultiplier === 'number' && Number.isFinite(params.speechRateMultiplier)
      ? Math.max(0.8, Math.min(1.18, params.speechRateMultiplier))
      : 1;
  const userPitchMul =
    typeof params.pitchMultiplier === 'number' && Number.isFinite(params.pitchMultiplier)
      ? Math.max(0.85, Math.min(1.15, params.pitchMultiplier))
      : 1;
  const effectiveStyle = params.stylePreset ?? 'lively';
  const presetPitchBias =
    effectiveStyle === 'cool'
      ? 0.96
      : effectiveStyle === 'sweet'
        ? 1.03
        : effectiveStyle === 'lively'
          ? params.voice === 'longanlingxin'
            ? 1.03
            : 1.01
          : 1.0;
  const lowerModel = params.model?.trim().toLowerCase() ?? '';
  const isCalmFlowModel = lowerModel.startsWith('cosyvoice-v3.5-');
  const isAnyCosyVoiceModel = lowerModel.startsWith('cosyvoice-');
  const calmFlowBoost =
    isCalmFlowModel && (!params.emotion || CALM_FLOW_EMOTIONS.has(params.emotion)) ? 1.14 : 1;
  const finalRate = Number(
    Math.max(
      0.75,
      // 上限收紧到 1.18：再快就会糊字，交火报点靠「压低 + 短句」而不是一味赶
      Math.min(1.18, params.voice === E_VOICE ? userRateMul : prosody.rate * userRateMul * calmFlowBoost * (tierProsody?.rate ?? 1)),
    ).toFixed(2),
  );
  const finalPitch = Number(
    Math.max(
      0.8,
      Math.min(1.2, prosody.pitch * userPitchMul * presetPitchBias * (tierProsody?.pitch ?? 1)),
    ).toFixed(2),
  );
  let instruction: string | undefined;
  if (params.enableInstruction) {
    if (isCalmFlowModel) {
      instruction = composeCosyVoiceInstruction(params.emotion, params.noiseTier);
    } else {
      const presetHint = VOICE_STYLE_PRESET_HINTS[effectiveStyle];
      const emoHint = params.emotion ? EMOTION_VOICE_INSTRUCTIONS[params.emotion] : '';
      const tierHint = params.noiseTier ? NOISE_TIER_VOICE_INSTRUCTIONS[params.noiseTier] : '';
      // CosyVoice 走 96 权重截断：情绪和档位排前面，避免被截掉后听起来毫无差别
      const combined = isAnyCosyVoiceModel
        ? [emoHint, tierHint, presetHint, params.voiceStyle].filter(Boolean).join(' ')
        : [presetHint, params.voiceStyle, emoHint, tierHint].filter(Boolean).join(' ');
      if (combined) {
        instruction = isAnyCosyVoiceModel
          ? truncateCosyVoiceInstruction(combined, 96)
          : combined;
      }
    }
  }
  return { finalRate, finalPitch, instruction };
}

export function buildQwenWsRunTaskPayload(params: {
  taskId: string;
  model: string;
  voice: string;
  emotion?: EmotionId;
  voiceStyle?: string;
  enableInstruction?: boolean;
  speechRateMultiplier?: number;
  pitchMultiplier?: number;
  stylePreset?: 'natural' | 'lively' | 'cool' | 'sweet';
  noiseTier?: CompanionNoiseTier;
  format?: 'mp3' | 'pcm';
}) {
  const { finalRate, finalPitch, instruction } = resolveQwenTtsProsodyAndInstruction(params);
  const format = params.format ?? 'mp3';
  const isQwenAudioModel = params.model.trim().toLowerCase().startsWith('qwen-audio-');
  const isCosyVoice35Model = params.model.trim().toLowerCase().startsWith('cosyvoice-v3.5-');
  const parameters: Record<string, unknown> = {
    text_type: 'PlainText',
    voice: params.voice,
    format,
    sample_rate: 24000,
    volume: 50,
    rate: finalRate,
    pitch: finalPitch,
    enable_ssml: false,
  };

  if (isQwenAudioModel) {
    if (format === 'mp3') {
      parameters.bit_rate = 128;
    }
    parameters.language_hints = ['zh'];
    parameters.enable_markdown_filter = true;
  } else if (isCosyVoice35Model && format === 'mp3') {
    parameters.bit_rate = 256;
  }

  if (instruction) {
    parameters.instruction = instruction;
  }

  return {
    header: {
      action: 'run-task',
      task_id: params.taskId,
      streaming: 'duplex',
    },
    payload: {
      task_group: 'audio',
      task: 'tts',
      function: 'SpeechSynthesizer',
      model: params.model,
      parameters,
      input: {},
    },
  };
}

export function buildQwenAudioHttpTtsBody(params: {
  text: string;
  model: string;
  voice: string;
  emotion?: EmotionId;
  voiceStyle?: string;
  enableInstruction?: boolean;
  enableEmotionTags?: boolean;
  speechRateMultiplier?: number;
  pitchMultiplier?: number;
  stylePreset?: 'natural' | 'lively' | 'cool' | 'sweet';
  noiseTier?: CompanionNoiseTier;
  format?: 'mp3' | 'pcm';
}) {
  const { finalRate, finalPitch, instruction } = resolveQwenTtsProsodyAndInstruction(params);
  const format = params.format ?? 'mp3';
  const expressiveText = decorateTextWithQwenAudioTags(
    params.text,
    params.model,
    params.emotion,
    params.enableEmotionTags !== false,
  );
  const input: Record<string, unknown> = {
    text: expressiveText,
    voice: params.voice,
    format,
    sample_rate: 24000,
    volume: 50,
    rate: finalRate,
    pitch: finalPitch,
    enable_ssml: false,
  };
  if (instruction) {
    input.instruction = instruction;
  }
  return {
    model: params.model,
    input,
  };
}

export interface ResolvedLlmConfig {
  provider: 'hy4' | 'dashscope';
  apiKey: string;
  baseUrl: string;
  model: string;
  hasImage: boolean;
}

export function resolveEffectiveLlmConfig(payload: ChatRequestPayload): ResolvedLlmConfig | null {
  const hasImage = payload.messages.some(
    (m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'),
  );
  const hy4Key =
    payload.settings.llmApiKey?.trim() ||
    process.env.TOKENHUB_API_KEY?.trim() ||
    process.env.HY4_API_KEY?.trim();
  if (hy4Key) {
    return {
      provider: 'hy4',
      apiKey: hy4Key,
      baseUrl: (payload.settings.llmBaseUrl || 'https://tokenhub.tencentmaas.com/v1')
        .trim()
        .replace(/\/+$/, ''),
      model: (payload.settings.llmModel || 'hy4-flash').trim(),
      hasImage,
    };
  }
  const dsKey = resolveQwenApiKeyWithEnv(payload.settings);
  if (dsKey) {
    const hosts = resolveDashScopeHosts(
      payload.settings.dashscopeRegion || 'beijing',
      payload.settings.dashscopeCustomUrl,
      dsKey,
    );
    const isTokenPlan = isTokenPlanApiKey(dsKey);
    const isPaygPlatform = isQianwenPaygApiKey(dsKey);
    return {
      provider: 'dashscope',
      apiKey: dsKey,
      baseUrl: hosts.compatibleChatUrl.replace(/\/chat\/completions$/, ''),
      model: isTokenPlan
        ? 'qwen3.8-flash'
        : hasImage
          ? isPaygPlatform
            ? 'qwen3-vl-plus'
            : 'qwen-vl-plus'
          : 'qwen-plus',
      hasImage,
    };
  }
  return null;
}

function buildHy4RequestBody(payload: ChatRequestPayload, stream: boolean, config: ResolvedLlmConfig) {
  const body: Record<string, unknown> = {
    model: config.model,
    messages: payload.messages,
    temperature: 0.8,
    presence_penalty: 0.45,
    max_tokens: payload.maxTokens && payload.maxTokens > 0 ? Math.floor(payload.maxTokens) : 480,
    stream,
  };

  if (config.provider === 'hy4' && payload.settings.disableThinking !== false) {
    body.thinking = { type: 'disabled' };
  } else if (
    config.provider === 'dashscope' &&
    payload.settings.disableThinking !== false &&
    /^qwen3/i.test(config.model)
  ) {
    body.enable_thinking = false;
  }

  if (payload.enableTools && Array.isArray(payload.tools) && payload.tools.length > 0) {
    body.tools = payload.tools;
    body.tool_choice = 'auto';
  }
  return body;
}

function isModelNotFoundError(status: number, errMsg: string): boolean {
  return status === 404 || /model[_\s-]*not[_\s-]*(?:exist|found)/i.test(errMsg);
}

/**
 * Non-streaming LLM chat completion (Hy4 flash primary, DashScope single-key fallback, 1 automatic retry).
 */
export async function callHy4FlashChat(payload: ChatRequestPayload): Promise<{
  ok: boolean;
  message?: {
    role: string;
    content: string | null;
    tool_calls?: Array<{
      id: string;
      type: 'function';
      function: { name: string; arguments: string };
    }>;
  };
  usage?: Record<string, unknown>;
  error?: string;
}> {
  const initialConfig = resolveEffectiveLlmConfig(payload);
  if (!initialConfig) {
    return { ok: false, error: 'NO_API_KEY' };
  }

  let activeConfig: ResolvedLlmConfig = initialConfig;
  const label = activeConfig.provider === 'dashscope' ? '千问对话' : 'Hy4 flash';
  let body = buildHy4RequestBody(payload, false, activeConfig);

  let lastError = '未知错误';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    try {
      const resp = await fetch(`${activeConfig.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeConfig.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
      if (!resp.ok) {
        const errMsg = data?.error?.message || data?.message || `HTTP ${resp.status}`;
        lastError = `${label} 调用失败: ${errMsg}`;
        if (
          activeConfig.provider === 'dashscope' &&
          attempt === 0 &&
          isModelNotFoundError(resp.status, errMsg)
        ) {
          if (activeConfig.model === 'qwen3.8-flash') {
            activeConfig = { ...activeConfig, model: 'qwen3.6-flash' };
            body = buildHy4RequestBody(payload, false, activeConfig);
            continue;
          }
          if (activeConfig.hasImage) {
            const fallbackModel = activeConfig.model === 'qwen3-vl-plus' ? 'qwen3.5-flash' : 'qwen3-vl-plus';
            activeConfig = { ...activeConfig, model: fallbackModel };
            body = buildHy4RequestBody(payload, false, activeConfig);
            continue;
          }
        }
        if ((resp.status === 429 || resp.status >= 500) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        return { ok: false, error: lastError };
      }

      const msg = data?.choices?.[0]?.message;
      if (!msg) {
        return { ok: false, error: `${label} 返回格式异常（缺少 choices[0].message）` };
      }

      return {
        ok: true,
        message: msg,
        usage: data?.usage,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      lastError = `${label} 请求异常: ${reason}`;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      return { ok: false, error: lastError };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, error: lastError };
}

function linkAbortSignal(
  controller: AbortController,
  externalSignal?: AbortSignal,
  onAbort?: () => void,
): { alreadyAborted: boolean; cleanup: () => void } {
  if (!externalSignal) {
    return { alreadyAborted: false, cleanup: () => {} };
  }
  const handleAbort = () => {
    try {
      onAbort?.();
    } finally {
      if (!controller.signal.aborted) {
        controller.abort();
      }
    }
  };
  if (externalSignal.aborted) {
    handleAbort();
    return { alreadyAborted: true, cleanup: () => {} };
  }
  externalSignal.addEventListener('abort', handleAbort, { once: true });
  return {
    alreadyAborted: false,
    cleanup: () => {
      externalSignal.removeEventListener('abort', handleAbort);
    },
  };
}

/**
 * Streaming SSE LLM chat completion (`stream: true`, Hy4 flash or DashScope single-key).
 */
export async function callHy4FlashChatStream(
  payload: ChatRequestPayload,
  onEvent: (ev: StreamChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  const initialConfig = resolveEffectiveLlmConfig(payload);
  if (!initialConfig) {
    onEvent({ type: 'done', ok: false, error: 'NO_API_KEY' });
    return;
  }

  let activeConfig: ResolvedLlmConfig = initialConfig;
  const label = activeConfig.provider === 'dashscope' ? '千问对话' : 'Hy4 flash';
  let body = buildHy4RequestBody(payload, true, activeConfig);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }

    const controller = new AbortController();
    let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const { alreadyAborted, cleanup } = linkAbortSignal(controller, signal, () => {
      void activeReader?.cancel().catch(() => {});
    });
    if (alreadyAborted) {
      cleanup();
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
      const resp = await fetch(`${activeConfig.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeConfig.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
        const errMsg = data?.error?.message || data?.message || `HTTP ${resp.status}`;
        if (
          activeConfig.provider === 'dashscope' &&
          attempt === 0 &&
          isModelNotFoundError(resp.status, errMsg)
        ) {
          if (activeConfig.model === 'qwen3.8-flash') {
            activeConfig = { ...activeConfig, model: 'qwen3.6-flash' };
            body = buildHy4RequestBody(payload, true, activeConfig);
            continue;
          }
          if (activeConfig.hasImage) {
            const fallbackModel = activeConfig.model === 'qwen3-vl-plus' ? 'qwen3.5-flash' : 'qwen3-vl-plus';
            activeConfig = { ...activeConfig, model: fallbackModel };
            body = buildHy4RequestBody(payload, true, activeConfig);
            continue;
          }
        }
        onEvent({ type: 'done', ok: false, error: `${label} 流式调用失败: ${errMsg}` });
        return;
      }

      const reader = resp.body.getReader();
      activeReader = reader;
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullContent = '';
      const toolCallsByIndex = new Map<
        number,
        { id: string; type: 'function'; function: { name: string; arguments: string } }
      >();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const chunk = JSON.parse(dataStr) as {
              choices?: Array<{
                delta?: {
                  content?: string;
                  tool_calls?: Array<{
                    index?: number;
                    id?: string;
                    type?: 'function';
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
            };
            const delta = chunk.choices?.[0]?.delta;
            if (!delta) continue;

            if (typeof delta.content === 'string' && delta.content.length > 0) {
              fullContent += delta.content;
              onEvent({ type: 'delta', content: delta.content });
            }

            if (Array.isArray(delta.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                const existing = toolCallsByIndex.get(idx) ?? {
                  id: tc.id || `call_${idx}_${Date.now()}`,
                  type: 'function' as const,
                  function: { name: '', arguments: '' },
                };
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.function.name += tc.function.name;
                if (tc.function?.arguments) existing.function.arguments += tc.function.arguments;
                toolCallsByIndex.set(idx, existing);
              }
            }
          } catch {
            // Ignore partial SSE comment/keepalive frames
          }
        }
      }

      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }

      const assembledTools = [...toolCallsByIndex.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, val]) => val);

      onEvent({
        type: 'done',
        ok: true,
        message: {
          role: 'assistant',
          content: fullContent,
          ...(assembledTools.length > 0 ? { tool_calls: assembledTools } : {}),
        },
      });
      return;
    } catch (err) {
      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }
      const reason = err instanceof Error ? err.message : String(err);
      onEvent({ type: 'done', ok: false, error: `${label} 流式请求异常: ${reason}` });
      return;
    } finally {
      clearTimeout(timeout);
      cleanup();
    }
  }
}

/**
 * Persistent WebSocket pool for Qwen-Audio-3.1 / CosyVoice `tts_v2` synthesis.
 * Reuses warm TLS+WS connections across tasks (per Alibaba Cloud best practices)
 * to eliminate ~250-400ms handshake overhead on consecutive sentences.
 */
interface PooledWsEntry {
  ws: WebSocket;
  busy: boolean;
  idleTimer: NodeJS.Timeout | null;
}

class QwenWsTtsPool {
  private readonly entries = new Map<string, PooledWsEntry>();
  private readonly idleTtlMs = 45000;

  private makeKey(wsUrl: string, apiKey: string): string {
    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
    return `${wsUrl}|${keyHash}`;
  }

  private scheduleIdleClose(poolKey: string, entry: PooledWsEntry) {
    if (entry.idleTimer) clearTimeout(entry.idleTimer);
    entry.idleTimer = setTimeout(() => {
      if (!entry.busy && this.entries.get(poolKey) === entry) {
        this.entries.delete(poolKey);
        try {
          entry.ws.close();
        } catch {
          // ignore
        }
      }
    }, this.idleTtlMs);
  }

  async acquire(
    wsUrl: string,
    apiKey: string,
    forceFresh = false,
  ): Promise<{ ws: WebSocket; pooled: boolean; reused: boolean; poolKey: string; entry?: PooledWsEntry }> {
    const poolKey = this.makeKey(wsUrl, apiKey);
    const existing = this.entries.get(poolKey);

    if (!forceFresh && existing && !existing.busy && existing.ws.readyState === WebSocket.OPEN) {
      existing.busy = true;
      if (existing.idleTimer) {
        clearTimeout(existing.idleTimer);
        existing.idleTimer = null;
      }
      return { ws: existing.ws, pooled: true, reused: true, poolKey, entry: existing };
    }

    const ws = await new Promise<WebSocket>((resolve, reject) => {
      const sock = new WebSocket(wsUrl, {
        headers: {
          Authorization: `bearer ${apiKey}`,
          'X-DashScope-DataInspection': 'enable',
        },
        handshakeTimeout: 10000,
      });
      const onOpen = () => {
        sock.off('error', onErr);
        resolve(sock);
      };
      const onErr = (err: Error) => {
        sock.off('open', onOpen);
        reject(err);
      };
      sock.once('open', onOpen);
      sock.once('error', onErr);
    });

    // If pool slot is free, register this fresh socket for reuse after task completes
    if (!existing || existing.ws.readyState !== WebSocket.OPEN) {
      const entry: PooledWsEntry = { ws, busy: true, idleTimer: null };
      this.entries.set(poolKey, entry);
      ws.once('close', () => {
        if (this.entries.get(poolKey) === entry) {
          if (entry.idleTimer) clearTimeout(entry.idleTimer);
          this.entries.delete(poolKey);
        }
      });
      return { ws, pooled: true, reused: false, poolKey, entry };
    }

    return { ws, pooled: false, reused: false, poolKey };
  }

  release(
    handle: { ws: WebSocket; pooled: boolean; reused: boolean; poolKey: string; entry?: PooledWsEntry },
    healthy: boolean,
  ) {
    if (handle.pooled && handle.entry) {
      handle.entry.busy = false;
      if (healthy && handle.ws.readyState === WebSocket.OPEN) {
        this.scheduleIdleClose(handle.poolKey, handle.entry);
        return;
      }
      if (this.entries.get(handle.poolKey) === handle.entry) {
        this.entries.delete(handle.poolKey);
      }
    }
    try {
      if (handle.ws.readyState === WebSocket.OPEN || handle.ws.readyState === WebSocket.CONNECTING) {
        handle.ws.close();
      }
    } catch {
      // ignore
    }
  }
}

const qwenWsPool = new QwenWsTtsPool();

/**
 * DashScope tts_v2 WebSocket SpeechSynthesizer client with warm connection reuse
 * and transparent one-shot fallback to a fresh socket if a reused socket was closed by upstream.
 */
export async function callQwenAudioWsTts(
  payload: TtsRequestPayload,
  apiKey: string,
  forceFresh = false,
): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  reusedSocket?: boolean;
  error?: string;
}> {
  const { defaultWsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const wsUrl = (payload.settings.ttsWsUrl || defaultWsUrl).trim();
  const model = (payload.settings.ttsModel || 'qwen-audio-3.1-tts-flash').trim();
  const voice = normalizeTtsVoiceForModel(payload.settings.ttsVoiceId || 'anyuqing_v3.1', model);
  const cleanText = stripSpeechPerformanceTagsForQwen(payload.text).slice(0, 600);
  const taskId = crypto.randomUUID();

  let handle: Awaited<ReturnType<QwenWsTtsPool['acquire']>>;
  try {
    handle = await qwenWsPool.acquire(wsUrl, apiKey, forceFresh);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `千问 WebSocket TTS 连接失败: ${reason}` };
  }

  const ws = handle.ws;

  const attemptResult = await new Promise<{
    ok: boolean;
    audioDataUrl?: string;
    mimeType?: string;
    reusedSocket?: boolean;
    shouldRetryFresh?: boolean;
    error?: string;
  }>((resolve) => {
    let settled = false;
    const chunks: Buffer[] = [];

    const cleanupListeners = () => {
      ws.off('message', onMessage);
      ws.off('error', onError);
      ws.off('close', onClose);
    };

    const finish = (
      result: {
        ok: boolean;
        audioDataUrl?: string;
        mimeType?: string;
        reusedSocket?: boolean;
        shouldRetryFresh?: boolean;
        error?: string;
      },
      healthy: boolean,
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupListeners();
      qwenWsPool.release(handle, healthy);
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, error: '千问 WebSocket TTS 超时（> 20s）' }, false);
    }, 20000);

    const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
      if (isBinary) {
        if (Buffer.isBuffer(data)) {
          chunks.push(data);
        } else if (Array.isArray(data)) {
          chunks.push(Buffer.concat(data));
        } else {
          chunks.push(Buffer.from(data));
        }
        return;
      }

      try {
        const textMsg = typeof data === 'string' ? data : data.toString('utf-8');
        const msg = JSON.parse(textMsg) as {
          header?: { event?: string; task_id?: string; error_code?: string; error_message?: string };
          payload?: { message?: string };
        };
        if (msg?.header?.task_id && msg.header.task_id !== taskId) return;
        const event = msg?.header?.event;

        if (event === 'task-started') {
          const expressiveText = decorateTextWithQwenAudioTags(
            cleanText,
            model,
            payload.emotion,
            payload.settings.ttsEnableEmotionInstruction !== false && !payload.suppressEmotionTags,
          );
          ws.send(
            JSON.stringify({
              header: { action: 'continue-task', task_id: taskId, streaming: 'duplex' },
              payload: { input: { text: expressiveText } },
            }),
          );
          ws.send(
            JSON.stringify({
              header: { action: 'finish-task', task_id: taskId, streaming: 'duplex' },
              payload: { input: {} },
            }),
          );
        } else if (event === 'task-finished') {
          if (chunks.length === 0) {
            finish({ ok: false, error: '千问 WebSocket TTS 完成但未收到音频帧' }, true);
            return;
          }
          const audioBuf = Buffer.concat(chunks);
          finish(
            {
              ok: true,
              mimeType: 'audio/mpeg',
              reusedSocket: handle.reused,
              audioDataUrl: `data:audio/mpeg;base64,${audioBuf.toString('base64')}`,
            },
            true,
          );
        } else if (event === 'task-failed' || event === 'error') {
          const code = msg?.header?.error_code ? `[${msg.header.error_code}] ` : '';
          const errText =
            msg?.header?.error_message || msg?.payload?.message || '未知 WebSocket 合成错误';
          const fullErr = `千问 TTS 失败: ${code}${errText}`;
          finish(
            {
              ok: false,
              shouldRetryFresh:
                handle.reused && chunks.length === 0 && !isNonRetryableTtsError(fullErr),
              error: fullErr,
            },
            false,
          );
        }
      } catch {
        // Ignore malformed non-binary frame
      }
    };

    const onError = (err: Error) => {
      const fullErr = `千问 WebSocket TTS 连接错误: ${err.message}`;
      finish(
        {
          ok: false,
          shouldRetryFresh:
            handle.reused && chunks.length === 0 && !isNonRetryableTtsError(fullErr),
          error: fullErr,
        },
        false,
      );
    };

    const onClose = (code: number, reasonBuf: Buffer) => {
      if (settled) return;
      if (chunks.length > 0) {
        const audioBuf = Buffer.concat(chunks);
        finish(
          {
            ok: true,
            mimeType: 'audio/mpeg',
            reusedSocket: handle.reused,
            audioDataUrl: `data:audio/mpeg;base64,${audioBuf.toString('base64')}`,
          },
          false,
        );
      } else {
        const reason = reasonBuf?.toString('utf-8') || '';
        finish(
          {
            ok: false,
            shouldRetryFresh: handle.reused,
            error: `千问 WebSocket TTS 连接关闭 (${code}) ${reason}`.trim(),
          },
          false,
        );
      }
    };

    ws.on('message', onMessage);
    ws.on('error', onError);
    ws.on('close', onClose);

    try {
      const runTask = buildQwenWsRunTaskPayload({
        taskId,
        model,
        voice,
        emotion: payload.emotion,
        voiceStyle: payload.voiceStyle,
        enableInstruction: payload.settings.ttsEnableEmotionInstruction,
        speechRateMultiplier: payload.settings.ttsSpeechRate,
        pitchMultiplier: payload.settings.ttsPitch,
        stylePreset: payload.settings.ttsStylePreset,
        noiseTier: payload.noiseTier,
      });
      ws.send(JSON.stringify(runTask));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      finish(
        {
          ok: false,
          shouldRetryFresh: handle.reused,
          error: `发送 run-task 失败: ${reason}`,
        },
        false,
      );
    }
  });

  if (!attemptResult.ok && attemptResult.shouldRetryFresh && !forceFresh) {
    return callQwenAudioWsTts(payload, apiKey, true);
  }
  return attemptResult;
}

function detectAudioFormatFromMime(mime: string): string {
  const clean = mime.split(';')[0].trim().toLowerCase();
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('webm')) return 'webm';
  if (clean.includes('opus')) return 'opus';
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('flac')) return 'flac';
  return 'wav';
}

export async function callQwenAudioHttpTts(
  payload: TtsRequestPayload,
  apiKey: string,
): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  error?: string;
}> {
  const { qwenAudioHttpTtsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const model = normalizeTtsModelForKey(
    payload.settings.ttsModel || 'qwen-audio-3.0-tts-plus',
    apiKey,
  );
  const voice = normalizeTtsVoiceForModel(
    payload.settings.ttsVoiceId || 'qwen-audio-3.0-tts-plus-longlanlingying',
    model,
  );
  const cleanText = stripSpeechPerformanceTagsForQwen(payload.text).slice(0, 600);
  const buildBody = (targetVoice: string, includeInstruction: boolean) =>
    buildQwenAudioHttpTtsBody({
      text: cleanText,
      model,
      voice: targetVoice,
      emotion: payload.emotion,
      voiceStyle: payload.voiceStyle,
      enableInstruction: includeInstruction,
      enableEmotionTags:
        payload.settings.ttsEnableEmotionInstruction !== false && !payload.suppressEmotionTags,
      speechRateMultiplier: payload.settings.ttsSpeechRate,
      pitchMultiplier: payload.settings.ttsPitch,
      stylePreset: payload.settings.ttsStylePreset,
      format: 'mp3',
    });

  let activeVoice = voice;
  let withInstruction = Boolean(payload.settings.ttsEnableEmotionInstruction);
  let retriedWithoutInstruction = false;
  let retriedWithFallbackVoice = false;
  let reqBody = buildBody(activeVoice, withInstruction);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const canFallback30Voice =
      activeVoice.startsWith('qwen-audio-3.0-tts-plus-') && !retriedWithFallbackVoice;

    try {
      const resp = await fetch(qwenAudioHttpTtsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (!resp.ok) {
        const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
        if (resp.status === 400) {
          const errLower = `${data?.code || ''} ${data?.message || ''} ${data?.error?.message || ''}`.toLowerCase();
          if (
            canFallback30Voice &&
            (/voice|speaker|音色|invalid voice/.test(errLower) ||
              !reqBody.input.instruction ||
              retriedWithoutInstruction)
          ) {
            activeVoice = 'longanlingxin';
            retriedWithFallbackVoice = true;
            reqBody = buildBody(activeVoice, withInstruction);
            continue;
          }
          if (!retriedWithoutInstruction && reqBody.input.instruction) {
            retriedWithoutInstruction = true;
            withInstruction = false;
            const { instruction: _omit, ...restInput } = reqBody.input;
            reqBody = { ...reqBody, input: restInput };
            continue;
          }
        }
        const code = data?.code ? `[${data.code}] ` : '';
        const errMsg = data?.message || data?.error?.message || `HTTP ${resp.status}`;
        return { ok: false, error: `千问 TTS 失败: ${code}${errMsg}` };
      }

      if (contentType.startsWith('audio/') || contentType.includes('octet-stream')) {
        const mimeType = contentType.startsWith('audio/') ? contentType.split(';')[0] : 'audio/mpeg';
        const arrayBuf = await resp.arrayBuffer();
        if (arrayBuf.byteLength === 0) {
          return { ok: false, error: '千问 TTS 返回空音频流' };
        }
        return {
          ok: true,
          mimeType,
          audioDataUrl: `data:${mimeType};base64,${Buffer.from(arrayBuf).toString('base64')}`,
        };
      }

      const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
      const audioObj = data?.output?.audio;
      if (audioObj?.data && typeof audioObj.data === 'string' && audioObj.data.length > 0) {
        return {
          ok: true,
          mimeType: 'audio/mpeg',
          audioDataUrl: `data:audio/mpeg;base64,${audioObj.data}`,
        };
      }

      if (audioObj?.url && typeof audioObj.url === 'string') {
        const audioResp = await fetch(audioObj.url, { signal: controller.signal });
        if (!audioResp.ok) {
          return { ok: false, error: `下载合成音频失败: HTTP ${audioResp.status}` };
        }
        const dlType = audioResp.headers.get('content-type')?.split(';')[0] || 'audio/mpeg';
        const arrayBuf = await audioResp.arrayBuffer();
        return {
          ok: true,
          mimeType: dlType,
          audioDataUrl: `data:${dlType};base64,${Buffer.from(arrayBuf).toString('base64')}`,
        };
      }

      if (data?.code || data?.message) {
        const code = data?.code ? `[${data.code}] ` : '';
        const errText = `${code}${data.message || '未知错误'}`;
        if (
          canFallback30Voice &&
          /invalidparameter|voice|speaker|音色|not supported|unsupported/i.test(errText)
        ) {
          activeVoice = 'longanlingxin';
          retriedWithFallbackVoice = true;
          reqBody = buildBody(activeVoice, withInstruction);
          continue;
        }
        return { ok: false, error: `千问 TTS 失败: ${errText}` };
      }

      return { ok: false, error: '千问 TTS 未返回音频数据或 URL' };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `千问 TTS 请求异常: ${reason}` };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, error: '千问 TTS 调用失败' };
}

export async function callQwenAudioHttpSseTtsStream(
  payload: TtsRequestPayload,
  apiKey: string,
  onEvent: (ev: StreamTtsEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  const { qwenAudioHttpTtsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const model = normalizeTtsModelForKey(
    payload.settings.ttsModel || 'qwen-audio-3.0-tts-plus',
    apiKey,
  );
  const voice = normalizeTtsVoiceForModel(
    payload.settings.ttsVoiceId || 'qwen-audio-3.0-tts-plus-longlanlingying',
    model,
  );
  const cleanText = stripSpeechPerformanceTagsForQwen(payload.text).slice(0, 600);
  const buildBody = (targetVoice: string, includeInstruction: boolean) =>
    buildQwenAudioHttpTtsBody({
      text: cleanText,
      model,
      voice: targetVoice,
      emotion: payload.emotion,
      voiceStyle: payload.voiceStyle,
      enableInstruction: includeInstruction,
      enableEmotionTags:
        payload.settings.ttsEnableEmotionInstruction !== false && !payload.suppressEmotionTags,
      speechRateMultiplier: payload.settings.ttsSpeechRate,
      pitchMultiplier: payload.settings.ttsPitch,
      stylePreset: payload.settings.ttsStylePreset,
      noiseTier: payload.noiseTier,
      format: 'pcm',
    });

  let activeVoice = voice;
  let withInstruction = Boolean(payload.settings.ttsEnableEmotionInstruction);
  let retriedWithoutInstruction = false;
  let retriedWithFallbackVoice = false;
  let reqBody = buildBody(activeVoice, withInstruction);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }

    const controller = new AbortController();
    let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const { alreadyAborted, cleanup } = linkAbortSignal(controller, signal, () => {
      void activeReader?.cancel().catch(() => {});
    });
    if (alreadyAborted) {
      cleanup();
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const timeout = setTimeout(() => controller.abort(), 20000);
    const canFallback30Voice =
      activeVoice.startsWith('qwen-audio-3.0-tts-plus-') && !retriedWithFallbackVoice;

    try {
      const resp = await fetch(qwenAudioHttpTtsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-DashScope-SSE': 'enable',
        },
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
        if (resp.status === 400) {
          const errLower = `${data?.code || ''} ${data?.message || ''} ${data?.error?.message || ''}`.toLowerCase();
          if (
            canFallback30Voice &&
            (/voice|speaker|音色|invalid voice/.test(errLower) ||
              !reqBody.input.instruction ||
              retriedWithoutInstruction)
          ) {
            activeVoice = 'longanlingxin';
            retriedWithFallbackVoice = true;
            reqBody = buildBody(activeVoice, withInstruction);
            continue;
          }
          if (!retriedWithoutInstruction && reqBody.input.instruction) {
            retriedWithoutInstruction = true;
            withInstruction = false;
            const { instruction: _omit, ...restInput } = reqBody.input;
            reqBody = { ...reqBody, input: restInput };
            continue;
          }
        }
        const code = data?.code ? `[${data.code}] ` : '';
        const errMsg = data?.message || data?.error?.message || `HTTP ${resp.status}`;
        onEvent({ type: 'done', ok: false, error: `千问 TTS 失败: ${code}${errMsg}` });
        return;
      }

      let gotAudio = false;
      let streamError: string | undefined;
      let carry: Buffer | null = null;
      let fallbackAudioUrl = '';

      const emitPcmBuffer = (rawBuf: Buffer) => {
        let buf = rawBuf;
        if (
          !gotAudio &&
          buf.length > 44 &&
          buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buf.subarray(8, 12).toString('ascii') === 'WAVE'
        ) {
          buf = buf.subarray(44);
        }
        if (carry && carry.length > 0) {
          buf = Buffer.concat([carry, buf]);
          carry = null;
        }
        if (buf.length % 2 !== 0) {
          carry = buf.subarray(buf.length - 1);
          buf = buf.subarray(0, buf.length - 1);
        }
        if (buf.length > 0) {
          gotAudio = true;
          onEvent({
            type: 'chunk',
            pcmBase64: buf.toString('base64'),
            sampleRate: 24000,
          });
        }
      };

      const emitPcmBase64 = (b64: string) => {
        emitPcmBuffer(Buffer.from(b64, 'base64'));
      };

      const downloadFallbackAudioUrl = async (url: string) => {
        const dlResp = await fetch(url, { signal: controller.signal });
        if (!dlResp.ok) {
          streamError = `下载流式回退音频失败: HTTP ${dlResp.status}`;
          return;
        }
        const ab = await dlResp.arrayBuffer();
        if (ab.byteLength === 0) {
          streamError = '千问流式回退音频为空';
          return;
        }
        emitPcmBuffer(Buffer.from(ab));
      };

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
        const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
        if (signal?.aborted) {
          onEvent({ type: 'done', ok: false, error: 'ABORTED' });
          return;
        }
        const audioData = data?.output?.audio?.data;
        const audioUrl = data?.output?.audio?.url;
        if (typeof audioData === 'string' && audioData.length > 0) {
          emitPcmBase64(audioData);
        } else if (typeof audioUrl === 'string' && audioUrl) {
          await downloadFallbackAudioUrl(audioUrl);
        } else if (data?.code || data?.message) {
          const code = data?.code ? `[${data.code}] ` : '';
          streamError = `千问 TTS 失败: ${code}${data.message || '未知错误'}`;
        }
        if (signal?.aborted) {
          onEvent({ type: 'done', ok: false, error: 'ABORTED' });
          return;
        }
        if (
          !gotAudio &&
          streamError &&
          canFallback30Voice &&
          /invalidparameter|voice|speaker|音色|not supported|unsupported/i.test(streamError)
        ) {
          activeVoice = 'longanlingxin';
          retriedWithFallbackVoice = true;
          reqBody = buildBody(activeVoice, withInstruction);
          continue;
        }
        onEvent({
          type: 'done',
          ok: gotAudio,
          error: gotAudio ? undefined : streamError || '千问流式 TTS 未收到音频帧',
        });
        return;
      }

      const reader = resp.body.getReader();
      activeReader = reader;
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') return;
        try {
          const frame = JSON.parse(jsonStr) as Record<string, any>;
          if (typeof frame?.output?.audio?.url === 'string' && frame.output.audio.url) {
            fallbackAudioUrl = frame.output.audio.url;
          }
          const b64 = frame?.output?.audio?.data;
          if (typeof b64 === 'string' && b64.length > 0) {
            emitPcmBase64(b64);
          } else if (frame?.code || frame?.error?.message) {
            const code = frame?.code ? `[${frame.code}] ` : '';
            streamError = `千问 TTS 失败: ${code}${frame?.message || frame?.error?.message || ''}`.trim();
          }
        } catch {
          // Ignore malformed SSE keepalive/partial lines
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine(line);
        }
      }

      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) {
          processLine(line);
        }
      }

      if (!gotAudio && fallbackAudioUrl) {
        await downloadFallbackAudioUrl(fallbackAudioUrl);
      }

      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }

      if (
        !gotAudio &&
        streamError &&
        canFallback30Voice &&
        /invalidparameter|voice|speaker|音色|not supported|unsupported/i.test(streamError)
      ) {
        activeVoice = 'longanlingxin';
        retriedWithFallbackVoice = true;
        reqBody = buildBody(activeVoice, withInstruction);
        continue;
      }

      onEvent({
        type: 'done',
        ok: gotAudio,
        error: gotAudio ? undefined : streamError || '千问流式 TTS 未收到音频帧',
      });
      return;
    } catch (err) {
      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }
      const reason = err instanceof Error ? err.message : String(err);
      onEvent({ type: 'done', ok: false, error: `千问流式 TTS 请求异常: ${reason}` });
      return;
    } finally {
      clearTimeout(timeout);
      cleanup();
    }
  }

  onEvent({ type: 'done', ok: false, error: '千问流式 TTS 调用失败' });
}

/**
 * Streaming DashScope WebSocket tts_v2 client yielding raw 24kHz signed 16-bit LE PCM chunks
 * as binary WebSocket frames arrive, cutting time-to-first-audio in half over waiting for task-finished.
 */
export async function callQwenAudioWsTtsStream(
  payload: TtsRequestPayload,
  onEvent: (ev: StreamTtsEvent) => void,
  forceFresh = false,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  const apiKey = resolveQwenApiKeyWithEnv(payload.settings);
  if (!apiKey) {
    onEvent({ type: 'done', ok: false, error: 'NO_API_KEY' });
    return;
  }

  if (isTokenPlanApiKey(apiKey)) {
    return callQwenAudioHttpSseTtsStream(payload, apiKey, onEvent, signal);
  }

  const { defaultWsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const wsUrl = (payload.settings.ttsWsUrl || defaultWsUrl).trim();
  const model = (payload.settings.ttsModel || 'qwen-audio-3.1-tts-flash').trim();
  const voice = normalizeTtsVoiceForModel(payload.settings.ttsVoiceId || 'anyuqing_v3.1', model);
  const cleanText = stripSpeechPerformanceTagsForQwen(payload.text).slice(0, 600);
  const taskId = crypto.randomUUID();

  let handle: Awaited<ReturnType<QwenWsTtsPool['acquire']>>;
  try {
    handle = await qwenWsPool.acquire(wsUrl, apiKey, forceFresh);
  } catch (err) {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const reason = err instanceof Error ? err.message : String(err);
    onEvent({ type: 'done', ok: false, error: `千问 WebSocket TTS 连接失败: ${reason}` });
    return;
  }

  if (signal?.aborted) {
    qwenWsPool.release(handle, true);
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  const ws = handle.ws;
  let gotAudio = false;
  let carry: Buffer | null = null;

  const outcome = await new Promise<{
    doneSent: boolean;
    shouldRetryFresh?: boolean;
    error?: string;
  }>((resolve) => {
    let settled = false;

    const cleanupListeners = () => {
      ws.off('message', onMessage);
      ws.off('error', onError);
      ws.off('close', onClose);
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = (
      res: { ok: boolean; error?: string; shouldRetryFresh?: boolean },
      healthy: boolean,
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupListeners();
      qwenWsPool.release(handle, healthy);
      if (res.shouldRetryFresh) {
        resolve({ doneSent: false, shouldRetryFresh: true, error: res.error });
        return;
      }
      onEvent({
        type: 'done',
        ok: res.ok,
        reusedSocket: handle.reused,
        error: res.error,
      });
      resolve({ doneSent: true });
    };

    const onAbort = () => {
      finish({ ok: false, error: 'ABORTED' }, false);
    };

    const timer = setTimeout(() => {
      finish(
        { ok: gotAudio, error: gotAudio ? undefined : '千问 WebSocket 流式 TTS 超时（> 20s）' },
        false,
      );
    }, 20000);

    const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
      if (isBinary) {
        let buf = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.concat(data)
            : Buffer.from(data);
        if (carry && carry.length > 0) {
          buf = Buffer.concat([carry, buf]);
          carry = null;
        }
        if (buf.length % 2 !== 0) {
          carry = buf.subarray(buf.length - 1);
          buf = buf.subarray(0, buf.length - 1);
        }
        if (buf.length > 0) {
          gotAudio = true;
          onEvent({
            type: 'chunk',
            pcmBase64: buf.toString('base64'),
            sampleRate: 24000,
          });
        }
        return;
      }

      try {
        const textMsg = typeof data === 'string' ? data : data.toString('utf-8');
        const msg = JSON.parse(textMsg) as {
          header?: { event?: string; task_id?: string; error_code?: string; error_message?: string };
          payload?: { message?: string };
        };
        if (msg?.header?.task_id && msg.header.task_id !== taskId) return;
        const event = msg?.header?.event;

        if (event === 'task-started') {
          const expressiveText = decorateTextWithQwenAudioTags(
            cleanText,
            model,
            payload.emotion,
            payload.settings.ttsEnableEmotionInstruction !== false && !payload.suppressEmotionTags,
          );
          ws.send(
            JSON.stringify({
              header: { action: 'continue-task', task_id: taskId, streaming: 'duplex' },
              payload: { input: { text: expressiveText } },
            }),
          );
          ws.send(
            JSON.stringify({
              header: { action: 'finish-task', task_id: taskId, streaming: 'duplex' },
              payload: { input: {} },
            }),
          );
        } else if (event === 'task-finished') {
          finish(
            {
              ok: gotAudio,
              error: gotAudio ? undefined : '千问 WebSocket TTS 完成但未收到音频帧',
            },
            true,
          );
        } else if (event === 'task-failed' || event === 'error') {
          const code = msg?.header?.error_code ? `[${msg.header.error_code}] ` : '';
          const errText =
            msg?.header?.error_message || msg?.payload?.message || '未知 WebSocket 合成错误';
          const fullErr = `千问 TTS 失败: ${code}${errText}`;
          finish(
            {
              ok: false,
              shouldRetryFresh:
                handle.reused && !gotAudio && !forceFresh && !isNonRetryableTtsError(fullErr),
              error: fullErr,
            },
            false,
          );
        }
      } catch {
        // Ignore malformed non-binary frame
      }
    };

    const onError = (err: Error) => {
      const fullErr = `千问 WebSocket TTS 连接错误: ${err.message}`;
      finish(
        {
          ok: false,
          shouldRetryFresh:
            handle.reused && !gotAudio && !forceFresh && !isNonRetryableTtsError(fullErr),
          error: fullErr,
        },
        false,
      );
    };

    const onClose = (code: number, reasonBuf: Buffer) => {
      if (settled) return;
      if (gotAudio) {
        finish({ ok: true }, false);
      } else {
        const reason = reasonBuf?.toString('utf-8') || '';
        finish(
          {
            ok: false,
            shouldRetryFresh: handle.reused && !forceFresh,
            error: `千问 WebSocket TTS 连接关闭 (${code}) ${reason}`.trim(),
          },
          false,
        );
      }
    };

    ws.on('message', onMessage);
    ws.on('error', onError);
    ws.on('close', onClose);
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const runTask = buildQwenWsRunTaskPayload({
        taskId,
        model,
        voice,
        emotion: payload.emotion,
        voiceStyle: payload.voiceStyle,
        enableInstruction: payload.settings.ttsEnableEmotionInstruction,
        speechRateMultiplier: payload.settings.ttsSpeechRate,
        pitchMultiplier: payload.settings.ttsPitch,
        stylePreset: payload.settings.ttsStylePreset,
        format: 'pcm',
      });
      ws.send(JSON.stringify(runTask));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      finish(
        {
          ok: false,
          shouldRetryFresh: handle.reused && !forceFresh,
          error: `发送 run-task 失败: ${reason}`,
        },
        false,
      );
    }
  });

  if (!outcome.doneSent && outcome.shouldRetryFresh && !forceFresh && !signal?.aborted) {
    await callQwenAudioWsTtsStream(payload, onEvent, true, signal);
  }
}

/**
 * Open a single continuous DashScope WebSocket duplex TTS session so streamed LLM sentences
 * flow through one run-task -> continue-task* -> finish-task lifecycle with zero inter-sentence pause.
 */
export async function createQwenAudioWsDuplexSession(
  payload: QwenTtsDuplexStartPayload,
  onEvent: (ev: StreamTtsEvent) => void,
): Promise<{
  pushText: (text: string) => void;
  finish: () => void;
  cancel: () => void;
} | null> {
  const apiKey = resolveQwenApiKeyWithEnv(payload.settings);
  if (!apiKey || isTokenPlanApiKey(apiKey)) {
    return null;
  }

  const model = (payload.settings.ttsModel || 'qwen-audio-3.1-tts-flash').trim();
  if (!shouldUseQwenWsTts(model)) {
    return null;
  }

  const { defaultWsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const wsUrl = (payload.settings.ttsWsUrl || defaultWsUrl).trim();
  const voice = normalizeTtsVoiceForModel(payload.settings.ttsVoiceId || 'anyuqing_v3.1', model);
  const taskId = crypto.randomUUID();

  let handle: Awaited<ReturnType<QwenWsTtsPool['acquire']>>;
  try {
    handle = await qwenWsPool.acquire(wsUrl, apiKey, false);
  } catch {
    return null;
  }

  const ws = handle.ws;
  let gotAudio = false;
  let carry: Buffer | null = null;
  let taskStarted = false;
  let finishRequested = false;
  let finishSent = false;
  let sentAnyText = false;
  let settled = false;
  const pendingTexts: string[] = [];
  let timer: NodeJS.Timeout | null = null;

  const cleanupListeners = () => {
    ws.off('message', onMessage);
    ws.off('error', onError);
    ws.off('close', onClose);
  };

  const finishSession = (res: { ok: boolean; error?: string }, healthy: boolean) => {
    if (settled) return;
    settled = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    cleanupListeners();
    qwenWsPool.release(handle, healthy);
    onEvent({
      type: 'done',
      ok: res.ok,
      reusedSocket: handle.reused,
      error: res.error,
    });
  };

  const resetInactivityTimer = () => {
    if (timer) clearTimeout(timer);
    if (settled) return;
    timer = setTimeout(() => {
      finishSession(
        { ok: gotAudio, error: gotAudio ? undefined : '千问 WebSocket 双工 TTS 超时（> 30s）' },
        false,
      );
    }, 30000);
  };

  const sendTextChunk = (rawText: string) => {
    const cleanText = rawText.trim().slice(0, 600);
    if (!cleanText || settled) return;
    const expressiveText = sentAnyText
      ? cleanText
      : decorateTextWithQwenAudioTags(
          cleanText,
          model,
          payload.emotion,
          payload.settings.ttsEnableEmotionInstruction !== false,
        );
    sentAnyText = true;
    try {
      ws.send(
        JSON.stringify({
          header: { action: 'continue-task', task_id: taskId, streaming: 'duplex' },
          payload: { input: { text: expressiveText } },
        }),
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      finishSession({ ok: gotAudio, error: `发送 continue-task 失败: ${reason}` }, false);
    }
  };

  const maybeSendFinish = () => {
    if (settled || !taskStarted || !finishRequested || finishSent || pendingTexts.length > 0) {
      return;
    }
    finishSent = true;
    if (!sentAnyText) {
      finishSession({ ok: true }, true);
      return;
    }
    try {
      ws.send(
        JSON.stringify({
          header: { action: 'finish-task', task_id: taskId, streaming: 'duplex' },
          payload: { input: {} },
        }),
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      finishSession({ ok: gotAudio, error: `发送 finish-task 失败: ${reason}` }, false);
    }
  };

  const flushPending = () => {
    if (!taskStarted || settled) return;
    while (pendingTexts.length > 0 && !settled) {
      const next = pendingTexts.shift()!;
      sendTextChunk(next);
    }
    maybeSendFinish();
  };

  const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
    if (settled) return;
    if (isBinary) {
      let buf = Buffer.isBuffer(data)
        ? data
        : Array.isArray(data)
          ? Buffer.concat(data)
          : Buffer.from(data);
      if (carry && carry.length > 0) {
        buf = Buffer.concat([carry, buf]);
        carry = null;
      }
      if (buf.length % 2 !== 0) {
        carry = buf.subarray(buf.length - 1);
        buf = buf.subarray(0, buf.length - 1);
      }
      if (buf.length > 0) {
        gotAudio = true;
        resetInactivityTimer();
        onEvent({
          type: 'chunk',
          pcmBase64: buf.toString('base64'),
          sampleRate: 24000,
        });
      }
      return;
    }

    try {
      const textMsg = typeof data === 'string' ? data : data.toString('utf-8');
      const msg = JSON.parse(textMsg) as {
        header?: { event?: string; task_id?: string; error_code?: string; error_message?: string };
        payload?: { message?: string };
      };
      if (msg?.header?.task_id && msg.header.task_id !== taskId) return;
      const event = msg?.header?.event;

      if (event === 'task-started') {
        taskStarted = true;
        flushPending();
      } else if (event === 'task-finished') {
        finishSession(
          {
            ok: gotAudio,
            error: gotAudio ? undefined : '千问 WebSocket 双工 TTS 完成但未收到音频帧',
          },
          true,
        );
      } else if (event === 'task-failed' || event === 'error') {
        const code = msg?.header?.error_code ? `[${msg.header.error_code}] ` : '';
        const errText =
          msg?.header?.error_message || msg?.payload?.message || '未知 WebSocket 合成错误';
        finishSession({ ok: false, error: `千问 TTS 失败: ${code}${errText}` }, false);
      }
    } catch {
      // Ignore malformed non-binary frame
    }
  };

  const onError = (err: Error) => {
    finishSession({ ok: false, error: `千问 WebSocket TTS 连接错误: ${err.message}` }, false);
  };

  const onClose = (code: number, reasonBuf: Buffer) => {
    if (settled) return;
    if (gotAudio) {
      finishSession({ ok: true }, false);
    } else {
      const reason = reasonBuf?.toString('utf-8') || '';
      finishSession(
        {
          ok: false,
          error: `千问 WebSocket TTS 连接关闭 (${code}) ${reason}`.trim(),
        },
        false,
      );
    }
  };

  ws.on('message', onMessage);
  ws.on('error', onError);
  ws.on('close', onClose);
  resetInactivityTimer();

  try {
    const runTask = buildQwenWsRunTaskPayload({
      taskId,
      model,
      voice,
      emotion: payload.emotion,
      voiceStyle: payload.voiceStyle,
      enableInstruction: payload.settings.ttsEnableEmotionInstruction,
      speechRateMultiplier: payload.settings.ttsSpeechRate,
      pitchMultiplier: payload.settings.ttsPitch,
      stylePreset: payload.settings.ttsStylePreset,
      noiseTier: payload.noiseTier,
      format: 'pcm',
    });
    ws.send(JSON.stringify(runTask));
  } catch {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    settled = true;
    cleanupListeners();
    qwenWsPool.release(handle, false);
    return null;
  }

  return {
    pushText(text: string) {
      if (settled || finishRequested) return;
      const clean = stripSpeechPerformanceTagsForQwen(text);
      if (!clean) return;
      resetInactivityTimer();
      pendingTexts.push(clean);
      flushPending();
    },
    finish() {
      if (settled) return;
      finishRequested = true;
      maybeSendFinish();
    },
    cancel() {
      finishSession({ ok: gotAudio }, false);
    },
  };
}

/**
 * Call Alibaba Cloud DashScope Qwen TTS (auto-routes Token Plan HTTP vs PAYG WebSocket tts_v2 vs HTTP qwen3-tts).
 */
export async function callQwenTts(payload: TtsRequestPayload): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  reusedSocket?: boolean;
  error?: string;
}> {
  const apiKey = resolveQwenApiKeyWithEnv(payload.settings);
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY' };
  }

  if (isTokenPlanApiKey(apiKey)) {
    return callQwenAudioHttpTts(payload, apiKey);
  }

  const model = (payload.settings.ttsModel || 'qwen-audio-3.1-tts-flash').trim();
  if (shouldUseQwenWsTts(model)) {
    return callQwenAudioWsTts(payload, apiKey);
  }

  const { nativeTtsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const voice = normalizeTtsVoiceForModel(payload.settings.ttsVoiceId || 'Cherry', model);
  const cleanText = stripSpeechPerformanceTagsForQwen(payload.text).slice(0, 580);

  const inputObj: Record<string, unknown> = {
    text: cleanText,
    voice,
    language_type: 'Chinese',
  };

  if (
    payload.emotion &&
    (model.includes('instruct') || model.includes('vd')) &&
    EMOTION_VOICE_INSTRUCTIONS[payload.emotion]
  ) {
    inputObj.instructions = payload.voiceStyle
      ? `${payload.voiceStyle}。${EMOTION_VOICE_INSTRUCTIONS[payload.emotion]}`
      : EMOTION_VOICE_INSTRUCTIONS[payload.emotion];
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const resp = await fetch(nativeTtsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: inputObj,
      }),
      signal: controller.signal,
    });

    const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
    if (!resp.ok) {
      const errMsg = data?.message || data?.error?.message || `HTTP ${resp.status}`;
      return { ok: false, error: `千问 TTS 调用失败: ${errMsg}` };
    }

    const audioObj = data?.output?.audio;
    if (audioObj?.data && typeof audioObj.data === 'string' && audioObj.data.length > 0) {
      return {
        ok: true,
        mimeType: 'audio/wav',
        audioDataUrl: `data:audio/wav;base64,${audioObj.data}`,
      };
    }

    if (audioObj?.url && typeof audioObj.url === 'string') {
      const audioResp = await fetch(audioObj.url, { signal: controller.signal });
      if (!audioResp.ok) {
        return { ok: false, error: `下载合成音频失败: HTTP ${audioResp.status}` };
      }
      const contentType = audioResp.headers.get('content-type') || 'audio/wav';
      const arrayBuf = await audioResp.arrayBuffer();
      const b64 = Buffer.from(arrayBuf).toString('base64');
      return {
        ok: true,
        mimeType: contentType,
        audioDataUrl: `data:${contentType};base64,${b64}`,
      };
    }

    return { ok: false, error: '千问 TTS 未返回音频数据或 URL' };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `千问 TTS 请求异常: ${reason}` };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Call Alibaba Cloud DashScope Qwen ASR (routes Token Plan `qwen-audio-3.0-asr-flash`
 * multimodal-generation endpoint vs PAYG OpenAI-compatible `qwen3-asr-flash`).
 */
export async function callQwenAsr(payload: AsrRequestPayload): Promise<{
  ok: boolean;
  text?: string;
  error?: string;
}> {
  const apiKey = resolveQwenApiKeyWithEnv(payload.settings);
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY' };
  }

  const hosts = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const mime = payload.mimeType || 'audio/wav';
  const audioDataUri = payload.audioBase64.startsWith('data:')
    ? payload.audioBase64
    : `data:${mime};base64,${payload.audioBase64}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    if (isTokenPlanApiKey(apiKey)) {
      const configuredAsr = payload.settings.asrModel?.trim() || '';
      const model =
        configuredAsr && configuredAsr !== 'qwen3-asr-flash'
          ? configuredAsr
          : 'qwen-audio-3.0-asr-flash';
      const audioFormat = detectAudioFormatFromMime(mime);
      const resp = await fetch(hosts.nativeTtsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: {
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'input_audio',
                    input_audio: {
                      data: audioDataUri,
                    },
                  },
                ],
              },
            ],
          },
          parameters: {
            format: audioFormat,
            sample_rate: 16000,
            language_hints: ['zh'],
          },
        }),
        signal: controller.signal,
      });

      const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
      if (!resp.ok) {
        const errMsg = data?.message || data?.error?.message || `HTTP ${resp.status}`;
        return { ok: false, error: `千问 ASR 调用失败: ${errMsg}` };
      }

      const choiceContent = data?.output?.choices?.[0]?.message?.content;
      const choiceText = Array.isArray(choiceContent)
        ? choiceContent
            .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
            .join('')
            .trim()
        : typeof choiceContent === 'string'
          ? choiceContent.trim()
          : '';
      const rawTranscript =
        (typeof data?.output?.text === 'string' && data.output.text.trim()) ||
        (typeof data?.output?.sentence?.text === 'string' && data.output.sentence.text.trim()) ||
        choiceText ||
        '';
      return {
        ok: true,
        text: normalizeDeltaForceAsrTranscript(rawTranscript),
      };
    }

    const model = (payload.settings.asrModel || 'qwen3-asr-flash').trim();
    const hotwordsLine = (payload.hotwords ?? []).join('、');

    const resp = await fetch(hosts.compatibleChatUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: [
              {
                type: 'text',
                text: `这是《三角洲行动》玩家的语音输入，请优先准确识别以下游戏热词：${hotwordsLine}。注意“跑刀”（非“跑到”）、“卡战备”、“非洲之心”、“零号大坝”、“巴克什”、“杨齐家”、“金图纸一个宝贝”等黑话与名台词。只输出识别文本，不要附加解释。`,
              },
            ],
          },
          {
            role: 'user',
            content: [
              {
                type: 'input_audio',
                input_audio: {
                  data: audioDataUri,
                },
              },
            ],
          },
        ],
        asr_options: {
          language: 'zh',
          enable_itn: true,
        },
        stream: false,
      }),
      signal: controller.signal,
    });

    const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
    if (!resp.ok) {
      const errMsg = data?.error?.message || data?.message || `HTTP ${resp.status}`;
      return { ok: false, error: `千问 ASR 调用失败: ${errMsg}` };
    }

    const content = data?.choices?.[0]?.message?.content;
    const rawTranscript = typeof content === 'string' ? content.trim() : '';
    const transcript = normalizeDeltaForceAsrTranscript(rawTranscript);
    return {
      ok: true,
      text: transcript,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `千问 ASR 请求异常: ${reason}` };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Lightweight post-ASR homophone normalization for high-frequency Delta Force slang & streamer names.
 */
export function normalizeDeltaForceAsrTranscript(text: string): string {
  return text
    .replace(/跑到(?=零号大坝|大坝|长弓|航天|巴克什|潮汐|监狱|机密|绝密|摸金|出红|两把|一把)/g, '跑刀')
    .replace(/卡站备|卡战倍/g, '卡战备')
    .replace(/海爪|害爪/g, '骇爪')
    .replace(/巴克十|巴克斯/g, '巴克什')
    .replace(/杨起家/g, '杨齐家');
}

function resolveVoiceCustomizationApiKey(
  settings: VoiceCustomRequestPayload['settings'],
): string {
  const directPayg = settings.dashscopeApiKey?.trim() || '';
  if (directPayg && !isTokenPlanApiKey(directPayg)) {
    return directPayg;
  }
  const envDs = process.env.DASHSCOPE_API_KEY?.trim() || '';
  if (envDs && !isTokenPlanApiKey(envDs)) {
    return envDs;
  }
  return '';
}

function normalizeVoiceAudioInput(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^data:audio\/x-wav;/i, 'data:audio/wav;')
    .replace(/^data:audio\/mp3;/i, 'data:audio/mpeg;')
    .replace(/^data:audio\/x-m4a;/i, 'data:audio/mp4;');
}

/**
 * Create, design, query, list, or delete custom cloned/designed voices via DashScope / Qianwen
 * `services/audio/tts/customization` (`voice-enrollment`).
 */
export async function callQwenVoiceCustomization(
  payload: VoiceCustomRequestPayload,
): Promise<VoiceCustomResponse> {
  const apiKey = resolveVoiceCustomizationApiKey(payload.settings);
  if (!apiKey) {
    return {
      ok: false,
      error:
        '音色复刻/设计需要按量 API Key（sk-ws-... 或 sk-...），请先在上方填写「3.1 按量 API Key」或在 .env.local 配置 DASHSCOPE_API_KEY',
    };
  }

  const { voiceCustomizationUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );

  const lang = payload.languageHints?.[0]?.trim() || 'zh';
  let body: Record<string, unknown>;

  if (payload.action === 'create_voice') {
    const targetModel = payload.targetModel?.trim() || 'cosyvoice-v3.5-plus';
    const audio = normalizeVoiceAudioInput(payload.audio);
    if (!audio || (!/^https?:\/\//i.test(audio) && !/^data:audio\//i.test(audio))) {
      return {
        ok: false,
        error: '请上传本地干声音频（WAV / MP3 / M4A 等）或填写公网可访问的音频直链（http/https）',
      };
    }
    const inputObj: Record<string, unknown> = {
      action: 'create_voice',
      target_model: targetModel,
      prefix: sanitizeVoicePrefix(payload.prefix),
      audio,
      language_hints: [lang],
    };
    if (payload.enablePreprocess) {
      inputObj.enable_preprocess = true;
    }
    body = {
      model: 'voice-enrollment',
      input: inputObj,
    };
  } else if (payload.action === 'design_voice') {
    const targetModel = payload.targetModel?.trim() || 'cosyvoice-v3.5-plus';
    const voicePrompt = (payload.voicePrompt || '').trim();
    const previewText = (payload.previewText || '').trim();
    if (!voicePrompt || voicePrompt.length > 500) {
      return {
        ok: false,
        error: '请填写 1～500 字的声音描述文本（例如声线年龄、性格与说话方式）',
      };
    }
    if (previewText.length < 15 || previewText.length > 200) {
      return {
        ok: false,
        error: '预览试听文本长度需在 15～200 字符之间，便于模型试听输出',
      };
    }
    body = {
      model: 'voice-enrollment',
      input: {
        action: 'create_voice',
        target_model: targetModel,
        prefix: sanitizeVoicePrefix(payload.prefix),
        voice_prompt: voicePrompt,
        preview_text: previewText,
        language_hints: [lang],
      },
      parameters: {
        sample_rate: 24000,
        response_format: 'wav',
      },
    };
  } else if (payload.action === 'query_voice') {
    const voiceId = (payload.voiceId || '').trim();
    if (!voiceId) {
      return { ok: false, error: '缺少要查询的 voiceId' };
    }
    body = {
      model: 'voice-enrollment',
      input: {
        action: 'query_voice',
        voice_id: voiceId,
      },
    };
  } else if (payload.action === 'list_voice') {
    const inputObj: Record<string, unknown> = {
      action: 'list_voice',
      page_index: payload.pageIndex ?? 0,
      page_size: payload.pageSize ?? 20,
    };
    if (payload.prefix?.trim()) {
      inputObj.prefix = sanitizeVoicePrefix(payload.prefix);
    }
    body = {
      model: 'voice-enrollment',
      input: inputObj,
    };
  } else if (payload.action === 'delete_voice') {
    const voiceId = (payload.voiceId || '').trim();
    if (!voiceId) {
      return { ok: false, error: '缺少要删除的 voiceId' };
    }
    body = {
      model: 'voice-enrollment',
      input: {
        action: 'delete_voice',
        voice_id: voiceId,
      },
    };
  } else {
    return { ok: false, error: `不支持的音色定制操作: ${String(payload.action)}` };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const resp = await fetch(voiceCustomizationUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
    if (!resp.ok || data?.code) {
      const codePrefix = data?.code ? `[${data.code}] ` : '';
      const errMsg = data?.message || data?.error?.message || `HTTP ${resp.status}`;
      return {
        ok: false,
        requestId: data?.request_id,
        error: `音色定制接口失败: ${codePrefix}${errMsg}`,
      };
    }

    const out = (data?.output || {}) as Record<string, any>;
    const rawList = Array.isArray(out.voice_list) ? (out.voice_list as Array<Record<string, any>>) : null;
    const voices: VoiceCustomItem[] | undefined = rawList
      ? rawList
          .filter((item) => typeof item?.voice_id === 'string' && item.voice_id.trim())
          .map((item) => ({
            voiceId: String(item.voice_id),
            targetModel:
              (typeof item.target_model === 'string' && item.target_model) ||
              inferTargetModelFromCustomVoiceId(item.voice_id) ||
              undefined,
            status: typeof item.status === 'string' ? item.status : 'OK',
            gmtCreate: typeof item.gmt_create === 'string' ? item.gmt_create : undefined,
            gmtModified: typeof item.gmt_modified === 'string' ? item.gmt_modified : undefined,
            resourceLink: typeof item.resource_link === 'string' ? item.resource_link : undefined,
            voicePrompt: typeof item.voice_prompt === 'string' ? item.voice_prompt : undefined,
            previewText: typeof item.preview_text === 'string' ? item.preview_text : undefined,
          }))
      : undefined;

    const returnedVoiceId =
      (typeof out.voice_id === 'string' && out.voice_id) || payload.voiceId?.trim() || undefined;
    const returnedTargetModel =
      (typeof out.target_model === 'string' && out.target_model) ||
      inferTargetModelFromCustomVoiceId(returnedVoiceId) ||
      payload.targetModel?.trim() ||
      undefined;
    const returnedStatus = typeof out.status === 'string' ? out.status : undefined;

    let previewAudioDataUrl: string | undefined;
    if (typeof out.preview_audio?.data === 'string' && out.preview_audio.data) {
      const fmtRaw = String(out.preview_audio.response_format || 'wav').toLowerCase();
      const mime = fmtRaw === 'mp3' ? 'mpeg' : fmtRaw;
      previewAudioDataUrl = `data:audio/${mime};base64,${out.preview_audio.data}`;
    }

    const singleVoice: VoiceCustomItem | undefined =
      returnedVoiceId && (returnedStatus || payload.action === 'query_voice')
        ? {
            voiceId: returnedVoiceId,
            targetModel: returnedTargetModel,
            status: returnedStatus || 'DEPLOYING',
            gmtCreate: typeof out.gmt_create === 'string' ? out.gmt_create : undefined,
            gmtModified: typeof out.gmt_modified === 'string' ? out.gmt_modified : undefined,
            resourceLink: typeof out.resource_link === 'string' ? out.resource_link : undefined,
            voicePrompt: typeof out.voice_prompt === 'string' ? out.voice_prompt : undefined,
            previewText: typeof out.preview_text === 'string' ? out.preview_text : undefined,
          }
        : undefined;

    return {
      ok: true,
      requestId: typeof data?.request_id === 'string' ? data.request_id : undefined,
      voiceId: returnedVoiceId,
      targetModel: returnedTargetModel,
      status: returnedStatus,
      voice: singleVoice,
      voices,
      previewAudioDataUrl,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `音色定制请求异常: ${reason}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// MiniMax Speech 2.8 (`t2a_v2`) TTS Client & Protocol Helpers
// ============================================================================

export const DEFAULT_MINIMAX_BASE_URL = 'https://api.minimaxi.com';
export const DEFAULT_MINIMAX_MODEL = 'speech-2.8-hd';
export const DEFAULT_MINIMAX_TURBO_MODEL = 'speech-2.8-turbo';
export const DEFAULT_MINIMAX_VOICE_ID = 'Chinese (Mandarin)_Crisp_Girl';

export const MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS = [
  'happy',
  'sad',
  'angry',
  'fearful',
  'disgusted',
  'surprised',
  'calm',
] as const;

export type MinimaxSpeech28Emotion = (typeof MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS)[number];

export const MINIMAX_DELTA_PRONUNCIATION_DICT: readonly string[] = [
  '长弓/(chang2)(gong1)',
  '长弓溪谷/(chang2)(gong1)(xi1)(gu3)',
  '特勤处/(te4)(qin2)(chu4)',
  '藏匿物/(cang2)(ni4)(wu4)',
  '重伤/(zhong4)(shang1)',
  '载具/(zai4)(ju4)',
  '弹匣/(dan4)(xia2)',
  '卡战备/(ka3)(zhan4)(bei4)',
  '露娜/(lu4)(na4)',
  '骇爪/(hai4)(zhao3)',
  '干员/(gan4)(yuan2)',
  '刷卡/(shua1)(ka3)',
  '跑刀/(pao3)(dao1)',
];

export function resolveMinimaxBaseUrl(baseUrl?: string | null): string {
  const cleaned = (baseUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/v1(?:\/t2a_v2)?$/i, '');
  return cleaned || DEFAULT_MINIMAX_BASE_URL;
}

export function resolveMinimaxApiKeyWithEnv(settings?: { minimaxApiKey?: string }): string {
  return settings?.minimaxApiKey?.trim() || process.env.MINIMAX_API_KEY?.trim() || '';
}

export function resolveMinimaxTtsModel(
  configuredModel?: string | null,
  noiseTier?: CompanionNoiseTier,
): string {
  const model = (configuredModel || DEFAULT_MINIMAX_MODEL).trim() || DEFAULT_MINIMAX_MODEL;
  if (model === DEFAULT_MINIMAX_MODEL && noiseTier === 'S1_combat_brief') {
    return DEFAULT_MINIMAX_TURBO_MODEL;
  }
  return model;
}

export function mapEmotionToMinimax(
  emotion?: EmotionId,
  enableEmotion = true,
): MinimaxSpeech28Emotion | undefined {
  // Rely on MiniMax Speech 2.8's text-driven natural conversational prosody instead of
  // forcing exaggerated theatrical acting labels (and strictly never emit whisper/fluent).
  void emotion;
  void enableEmotion;
  return undefined;
}

export function resolveMinimaxPitchSemitones(
  emotion?: EmotionId,
  pitchMultiplier?: number,
): number {
  void emotion;
  const baseSemitones = 1;
  const safeMul =
    typeof pitchMultiplier === 'number' && Number.isFinite(pitchMultiplier)
      ? Math.max(0.5, Math.min(2, pitchMultiplier))
      : 1;
  const userSemitones = 12 * Math.log2(safeMul);
  const rounded = Math.round(baseSemitones + userSemitones);
  const clamped = Math.max(-2, Math.min(2, rounded));
  return clamped === 0 ? 0 : clamped;
}

export function resolveMinimaxSpeed(
  emotion?: EmotionId,
  speechRateMultiplier?: number,
  noiseTier?: CompanionNoiseTier,
): number {
  let base = 1.06;
  if (noiseTier === 'S1_combat_brief') {
    base = 1.1;
  } else if (emotion === 'ecstatic' || emotion === 'excited') {
    base = 1.08;
  } else if (
    emotion === 'sad' ||
    emotion === 'empathetic' ||
    emotion === 'quiet' ||
    emotion === 'sleepy' ||
    emotion === 'bored'
  ) {
    base = 1.04;
  }

  const userRate =
    typeof speechRateMultiplier === 'number' && Number.isFinite(speechRateMultiplier)
      ? Math.max(0.5, Math.min(2, speechRateMultiplier))
      : 1.0;
  const adjusted = base + (userRate - 1.0) * 0.4;
  const clamped = Math.max(0.96, Math.min(1.15, adjusted));
  return Number(clamped.toFixed(2));
}

const QWEN_STRAY_AUDIO_TAG_RE =
  /\[(?:gasp|excited|giggles|mischievously|whispers|sighing|empathetic|snorts|tired|bored|amazed|laughing)[a-z\s]*\]/gi;

const MINIMAX_INLINE_TAG_GLOBAL_RE = new RegExp(
  `\\(\\s*(?:${MINIMAX_INTERJECTION_TAG_NAMES.join('|')})\\s*\\)`,
  'gi',
);

export const defaultMinimaxTagCooldown = new ParalinguisticTagCooldown(MINIMAX_TAG_COOLDOWN_TURNS);

export function resetMinimaxTagCooldown(): void {
  defaultMinimaxTagCooldown.reset();
}

/**
 * Prepares spoken text for MiniMax Speech 2.8 right before synthesis without mutating UI text:
 * - Never injects Qwen `[tag]` strings (and strips any accidental ones).
 * - Never auto-prepends `(gasps)`/`(sighs)`/`(chuckle)`/`(snorts)` to plain prose so speech stays natural.
 * - Clamps LLM-authored `<#x#>` pauses to `[0.15, 1.0]` seconds and converts mid-sentence `…` to `<#0.35#>`.
 * - Preserves at most 1 LLM-authored native parenthetical interjection tag when enabled and off cooldown; otherwise strips it cleanly.
 */
export function formatTextForMinimaxSpeech(
  text: string,
  emotion?: EmotionId,
  enableEmotionTags = true,
  cooldown?: ParalinguisticTagCooldown,
): string {
  void emotion;
  let out = text.replace(QWEN_STRAY_AUDIO_TAG_RE, '').trim();
  if (!out) {
    cooldown?.recordTurn(false);
    return '';
  }

  // Clamp any LLM-written pause durations to [0.15, 1.0] seconds (max 2 decimals)
  out = out.replace(/<#(\d+(?:\.\d+)?)#>/g, (_whole, secStr: string) => {
    const sec = Number(secStr);
    if (!Number.isFinite(sec)) return '<#0.35#>';
    const clamped = Math.max(0.15, Math.min(1.0, sec));
    return `<#${Number(clamped.toFixed(2))}#>`;
  });

  // Convert mid-sentence hesitation ellipses between speakable characters into <#0.35#>
  out = out.replace(
    /([\u4e00-\u9fa5A-Za-z0-9])\s*(?:…+|\.{3,})[，,\s]*(?=(?:[\u4e00-\u9fa5A-Za-z0-9]|<#))/g,
    '$1<#0.35#>',
  );
  // Collapse adjacent pause markers and ensure no dangling start/end <#...#>
  out = out
    .replace(/(<#\d+(?:\.\d+)?#>)(?:\s*<#\d+(?:\.\d+)?#>)+/g, '$1')
    .replace(/^(?:<#\d+(?:\.\d+)?#>\s*)+|(?:\s*<#\d+(?:\.\d+)?#>)+$/g, '');

  // Keep at most 1 MiniMax native interjection tag per utterance
  let seenInterjection = false;
  out = out
    .replace(MINIMAX_INLINE_TAG_GLOBAL_RE, (whole) => {
      if (!seenInterjection) {
        seenInterjection = true;
        return whole;
      }
      return '';
    })
    .replace(/\s{2,}/g, ' ')
    .trim();

  const hasExistingParenTag =
    hasMinimaxInterjectionTag(out) || /\([a-z][a-z-]{1,20}\)/i.test(out);

  if (hasExistingParenTag) {
    if (!enableEmotionTags || (cooldown && !cooldown.canInjectTag())) {
      out = out
        .replace(MINIMAX_INLINE_TAG_GLOBAL_RE, '')
        .replace(/\([a-z][a-z-]{1,20}\)/gi, '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+([，。！？、；：…,.!?])/g, '$1')
        .replace(/^(?:<#\d+(?:\.\d+)?#>\s*)+|(?:\s*<#\d+(?:\.\d+)?#>)+$/g, '')
        .trim();
      cooldown?.recordTurn(false);
      return out;
    }
    cooldown?.recordTurn(true);
    return out;
  }

  cooldown?.recordTurn(false);
  return out;
}

export interface MinimaxT2aRequestBody {
  model: string;
  text: string;
  stream: boolean;
  stream_options: {
    exclude_aggregated_audio: boolean;
  };
  output_format: 'hex';
  voice_setting: {
    voice_id: string;
    speed: number;
    vol: number;
    pitch: number;
    emotion?: MinimaxSpeech28Emotion;
  };
  audio_setting: {
    format: 'pcm';
    sample_rate: 24000;
    channel: 1;
  };
  pronunciation_dict: {
    tone: string[];
  };
  text_normalization_mode: 'basic';
  language_boost: 'Chinese';
}

export function buildMinimaxT2aRequestBody(
  payload: TtsRequestPayload,
  options?: { cooldown?: ParalinguisticTagCooldown },
): MinimaxT2aRequestBody {
  const model = resolveMinimaxTtsModel(payload.settings.minimaxModel, payload.noiseTier);
  const voiceId =
    (payload.settings.minimaxVoiceId || DEFAULT_MINIMAX_VOICE_ID).trim() || DEFAULT_MINIMAX_VOICE_ID;
  const enableEmotion = payload.settings.ttsEnableEmotionInstruction !== false;
  const enableInterjectionTag =
    enableEmotion && !payload.suppressEmotionTags && payload.noiseTier !== 'S1_combat_brief';

  const rawText = payload.text.trim().slice(0, 2000);
  const formattedText = formatTextForMinimaxSpeech(
    rawText,
    payload.emotion,
    enableInterjectionTag,
    options?.cooldown,
  );
  const mappedEmotion = mapEmotionToMinimax(payload.emotion, enableEmotion);
  const pitch = resolveMinimaxPitchSemitones(payload.emotion, payload.settings.ttsPitch);
  const speed = resolveMinimaxSpeed(
    payload.emotion,
    payload.settings.ttsSpeechRate,
    payload.noiseTier,
  );

  const voice_setting: MinimaxT2aRequestBody['voice_setting'] = {
    voice_id: voiceId,
    speed,
    vol: 1,
    pitch,
  };
  if (mappedEmotion) {
    voice_setting.emotion = mappedEmotion;
  }

  return {
    model,
    text: formattedText,
    stream: true,
    stream_options: {
      exclude_aggregated_audio: true,
    },
    output_format: 'hex',
    voice_setting,
    audio_setting: {
      format: 'pcm',
      sample_rate: 24000,
      channel: 1,
    },
    pronunciation_dict: {
      tone: [...MINIMAX_DELTA_PRONUNCIATION_DICT],
    },
    text_normalization_mode: 'basic',
    language_boost: 'Chinese',
  };
}

export function wrapPcm16AsWavBuffer(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM linear
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export async function callMinimaxTtsStream(
  payload: TtsRequestPayload,
  onEvent: (ev: StreamTtsEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  const apiKey = resolveMinimaxApiKeyWithEnv(payload.settings);
  if (!apiKey) {
    onEvent({ type: 'done', ok: false, error: 'NO_API_KEY' });
    return;
  }

  const reqBody = buildMinimaxT2aRequestBody(
    payload,
    payload.suppressEmotionTags === undefined
      ? { cooldown: defaultMinimaxTagCooldown }
      : undefined,
  );
  if (!reqBody.text) {
    onEvent({ type: 'done', ok: false, error: 'MiniMax TTS 输入文本为空' });
    return;
  }

  const endpoint = `${resolveMinimaxBaseUrl(payload.settings.minimaxBaseUrl)}/v1/t2a_v2`;
  const controller = new AbortController();
  let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const { alreadyAborted, cleanup } = linkAbortSignal(controller, signal, () => {
    void activeReader?.cancel().catch(() => {});
  });
  if (alreadyAborted) {
    cleanup();
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }
  const timeout = setTimeout(() => controller.abort(), 25000);

  let gotAudio = false;
  let streamError: string | undefined;
  let hexCarry = '';
  let byteCarry: Buffer | null = null;

  const emitHexAudio = (hexStr: string) => {
    const cleanHex = hexStr.replace(/\s+/g, '');
    if (!cleanHex) return;
    const combinedHex = hexCarry + cleanHex;
    const evenHexLen = combinedHex.length - (combinedHex.length % 2);
    hexCarry = combinedHex.slice(evenHexLen);
    if (evenHexLen <= 0) return;
    const decoded = Buffer.from(combinedHex.slice(0, evenHexLen), 'hex');
    if (decoded.length === 0) return;

    const merged = byteCarry && byteCarry.length > 0 ? Buffer.concat([byteCarry, decoded]) : decoded;
    byteCarry = null;
    const usableLen = merged.length - (merged.length % 2);
    if (usableLen < merged.length) {
      byteCarry = merged.subarray(usableLen);
    }
    if (usableLen > 0) {
      gotAudio = true;
      onEvent({
        type: 'chunk',
        pcmBase64: merged.subarray(0, usableLen).toString('base64'),
        sampleRate: 24000,
      });
    }
  };

  const processFrame = (frame: Record<string, any> | null) => {
    if (!frame || typeof frame !== 'object') return;
    const baseResp = frame.base_resp;
    if (
      baseResp &&
      typeof baseResp.status_code === 'number' &&
      baseResp.status_code !== 0
    ) {
      const msg = baseResp.status_msg || frame.message || '未知错误';
      streamError = `MiniMax TTS 失败: [${baseResp.status_code}] ${msg}`;
      return;
    }

    const data = frame.data;
    if (!data || typeof data !== 'object') return;
    // 防复读保护：若已收到前置增量分片且尾包带 status===2 聚合音频，跳过重复数据
    if (data.status === 2 && gotAudio) return;
    if (typeof data.audio === 'string' && data.audio.trim().length > 0) {
      emitHexAudio(data.audio);
    }
  };

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(reqBody),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errData = (await resp.json().catch(() => null)) as Record<string, any> | null;
      const code = errData?.base_resp?.status_code
        ? `[${errData.base_resp.status_code}] `
        : errData?.code
          ? `[${errData.code}] `
          : '';
      const errMsg =
        errData?.base_resp?.status_msg ||
        errData?.error?.message ||
        errData?.message ||
        `HTTP ${resp.status}`;
      onEvent({ type: 'done', ok: false, error: `MiniMax TTS 失败: ${code}${errMsg}` });
      return;
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
      const jsonFrame = (await resp.json().catch(() => null)) as Record<string, any> | null;
      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }
      processFrame(jsonFrame);
      onEvent({
        type: 'done',
        ok: gotAudio && !streamError,
        error: streamError || (gotAudio ? undefined : 'MiniMax TTS 未返回音频数据'),
      });
      return;
    }

    if (!resp.body) {
      onEvent({ type: 'done', ok: false, error: 'MiniMax SSE 响应体为空' });
      return;
    }

    const reader = resp.body.getReader();
    activeReader = reader;
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') return;
      try {
        const frame = JSON.parse(jsonStr) as Record<string, any>;
        processFrame(frame);
      } catch {
        // Ignore partial SSE keepalive or incomplete frames
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }

    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processLine(line);
      }
    }

    onEvent({
      type: 'done',
      ok: gotAudio && !streamError,
      error: streamError || (gotAudio ? undefined : 'MiniMax 流式 TTS 未收到音频帧'),
    });
  } catch (err) {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const reason = err instanceof Error ? err.message : String(err);
    onEvent({ type: 'done', ok: false, error: `MiniMax TTS 请求异常: ${reason}` });
  } finally {
    clearTimeout(timeout);
    cleanup();
  }
}

export async function callMinimaxTts(payload: TtsRequestPayload): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  error?: string;
}> {
  const pcmChunks: Buffer[] = [];
  let doneOk = false;
  let doneError: string | undefined;

  await callMinimaxTtsStream(payload, (ev) => {
    if (ev.type === 'chunk') {
      pcmChunks.push(Buffer.from(ev.pcmBase64, 'base64'));
    } else if (ev.type === 'done') {
      doneOk = ev.ok;
      doneError = ev.error;
    }
  });

  if (!doneOk || pcmChunks.length === 0) {
    return {
      ok: false,
      error: doneError || 'MiniMax TTS 未返回音频数据',
    };
  }

  const pcmBuf = Buffer.concat(pcmChunks);
  const wavBuf = wrapPcm16AsWavBuffer(pcmBuf, 24000, 1);
  return {
    ok: true,
    mimeType: 'audio/wav',
    audioDataUrl: `data:audio/wav;base64,${wavBuf.toString('base64')}`,
  };
}

export async function callTts(payload: TtsRequestPayload): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  reusedSocket?: boolean;
  error?: string;
}> {
  const provider = payload.settings.ttsProvider ?? 'minimax';
  if (provider === 'minimax') {
    return callMinimaxTts(payload);
  }
  return callQwenTts(payload);
}

export async function callTtsStream(
  payload: TtsRequestPayload,
  onEvent: (ev: StreamTtsEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const provider = payload.settings.ttsProvider ?? 'minimax';
  if (provider === 'minimax') {
    return callMinimaxTtsStream(payload, onEvent, signal);
  }
  return callQwenAudioWsTtsStream(payload, onEvent, false, signal);
}

