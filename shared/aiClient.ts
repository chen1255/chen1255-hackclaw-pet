import crypto from 'node:crypto';
import WebSocket from 'ws';
import type {
  AsrRequestPayload,
  ChatRequestPayload,
  EmotionId,
  StreamChatEvent,
  StreamTtsEvent,
  TtsRequestPayload,
} from './types';
import { isNonRetryableTtsError, shouldUseQwenWsTts } from './ttsError';
export { shouldUseQwenWsTts };

export const DEFAULT_QWEN_AUDIO_WS_URL = 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference';

export function resolveDashScopeHosts(
  region: 'beijing' | 'singapore' | 'custom',
  customUrl?: string,
  apiKey?: string,
): {
  nativeTtsUrl: string;
  compatibleChatUrl: string;
  defaultWsUrl: string;
} {
  if (region === 'custom' && customUrl?.trim()) {
    const clean = customUrl.trim().replace(/\/+$/, '');
    const wsClean = clean.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return {
      nativeTtsUrl: `${clean}/api/v1/services/aigc/multimodal-generation/generation`,
      compatibleChatUrl: `${clean}/compatible-mode/v1/chat/completions`,
      defaultWsUrl: wsClean.includes('/api-ws/') ? wsClean : `${wsClean}/api-ws/v1/inference`,
    };
  }
  const isQianwenPlatformKey = Boolean(apiKey?.trim().startsWith('sk-ws-'));
  const host = isQianwenPlatformKey
    ? region === 'singapore'
      ? 'https://maas.qwencloudapi.com'
      : 'https://cn-beijing.maas.qianwenaiapi.com'
    : region === 'singapore'
      ? 'https://dashscope-intl.aliyuncs.com'
      : 'https://dashscope.aliyuncs.com';
  const wsHost = isQianwenPlatformKey
    ? region === 'singapore'
      ? 'wss://maas.qwencloudapi.com/api-ws/v1/inference'
      : DEFAULT_QWEN_AUDIO_WS_URL
    : region === 'singapore'
      ? 'wss://dashscope-intl.aliyuncs.com/api-ws/v1/inference'
      : DEFAULT_QWEN_AUDIO_WS_URL;
  return {
    nativeTtsUrl: `${host}/api/v1/services/aigc/multimodal-generation/generation`,
    compatibleChatUrl: `${host}/compatible-mode/v1/chat/completions`,
    defaultWsUrl: wsHost,
  };
}

const EMOTION_VOICE_INSTRUCTIONS: Record<EmotionId, string> = {
  energetic: '语调轻快活泼，带着少女黑客的自信与朝气，语速略快。',
  smug: '带着一点小得意和战术播报感，清晰利落，尾音微微上扬。',
  excited: '语调兴奋有冲劲，像拉着队友冲锋开黑一样充满干劲。',
  quiet: '压低声音、轻声细语，像是对局中在耳麦里小声提醒。',
  happy: '开心雀跃，带着笑意和庆祝的喜悦感。',
  ecstatic: '极度惊喜高亢，像爆出顶级大红藏品一样激动欢呼。',
  sad: '先略带心疼和低落，再迅速转成温和安慰的语气。',
  worried: '语气温柔关切，放慢语速安抚对方不要上头。',
  empathetic: '带着一点无奈和自嘲的共情语气，轻松陪伴。',
  caring: '温柔体贴，像好朋友提醒休息喝水一样自然。',
  sleepy: '慵懒微困，语速稍慢，带着夜深打哈欠的松弛感。',
  bored: '百无聊赖地嘟囔着，轻声自言自语。',
  annoyed: '略带嗔怒和傲娇，语速快一点但并无恶意。',
  expectant: '充满期待和播报感，清脆明亮。',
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

const VOICE_STYLE_PRESET_HINTS: Record<'natural' | 'lively' | 'cool' | 'sweet', string> = {
  natural: '请用自然流畅的中文表达，像真人朋友在语音频道日常聊天一样自然松弛，不要播音腔，停顿呼吸自然。',
  lively: '请用自然流畅的中文表达，灵动活泼、语调轻快有少女感，像爱接梗开玩笑的元气开黑搭子。',
  cool: '请用自然流畅的中文表达，微酷微哑、声线偏稳重冷静，像专业黑客干员在耳麦里淡定报点。',
  sweet: '请用自然流畅的中文表达，软萌温柔、尾音略带笑意与撒娇感，亲切粘人。',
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
  format?: 'mp3' | 'pcm';
}) {
  const prosody = params.emotion ? EMOTION_PROSODY[params.emotion] : { rate: 1, pitch: 1 };
  const userRateMul =
    typeof params.speechRateMultiplier === 'number' && Number.isFinite(params.speechRateMultiplier)
      ? Math.max(0.8, Math.min(1.2, params.speechRateMultiplier))
      : 1;
  const userPitchMul =
    typeof params.pitchMultiplier === 'number' && Number.isFinite(params.pitchMultiplier)
      ? Math.max(0.85, Math.min(1.15, params.pitchMultiplier))
      : 1;
  const presetPitchBias =
    params.stylePreset === 'cool' ? 0.96 : params.stylePreset === 'sweet' ? 1.03 : 1.0;
  const finalRate = Number(Math.max(0.75, Math.min(1.25, prosody.rate * userRateMul)).toFixed(2));
  const finalPitch = Number(
    Math.max(0.8, Math.min(1.2, prosody.pitch * userPitchMul * presetPitchBias)).toFixed(2),
  );
  const format = params.format ?? 'mp3';
  const isQwenAudioModel = params.model.trim().toLowerCase().startsWith('qwen-audio-');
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
  }

  if (params.enableInstruction) {
    const presetHint = VOICE_STYLE_PRESET_HINTS[params.stylePreset ?? 'natural'];
    const emoHint = params.emotion ? EMOTION_VOICE_INSTRUCTIONS[params.emotion] : '';
    const combined = [presetHint, params.voiceStyle, emoHint].filter(Boolean).join(' ');
    if (combined) {
      parameters.instruction = combined;
    }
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
  const dsKey =
    payload.settings.dashscopeApiKey?.trim() || process.env.DASHSCOPE_API_KEY?.trim();
  if (dsKey) {
    const hosts = resolveDashScopeHosts(
      payload.settings.dashscopeRegion || 'beijing',
      payload.settings.dashscopeCustomUrl,
      dsKey,
    );
    const isQianwenPlatformKey = dsKey.startsWith('sk-ws-');
    return {
      provider: 'dashscope',
      apiKey: dsKey,
      baseUrl: hosts.compatibleChatUrl.replace(/\/chat\/completions$/, ''),
      model: hasImage ? (isQianwenPlatformKey ? 'qwen3-vl-plus' : 'qwen-vl-plus') : 'qwen-plus',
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
    max_tokens: 512,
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
          activeConfig.hasImage &&
          attempt === 0 &&
          isModelNotFoundError(resp.status, errMsg)
        ) {
          const fallbackModel = activeConfig.model === 'qwen3-vl-plus' ? 'qwen3.5-flash' : 'qwen3-vl-plus';
          activeConfig = { ...activeConfig, model: fallbackModel };
          body = buildHy4RequestBody(payload, false, activeConfig);
          continue;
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

/**
 * Streaming SSE LLM chat completion (`stream: true`, Hy4 flash or DashScope single-key).
 */
export async function callHy4FlashChatStream(
  payload: ChatRequestPayload,
  onEvent: (ev: StreamChatEvent) => void,
): Promise<void> {
  const initialConfig = resolveEffectiveLlmConfig(payload);
  if (!initialConfig) {
    onEvent({ type: 'done', ok: false, error: 'NO_API_KEY' });
    return;
  }

  let activeConfig: ResolvedLlmConfig = initialConfig;
  const label = activeConfig.provider === 'dashscope' ? '千问对话' : 'Hy4 flash';
  let body = buildHy4RequestBody(payload, true, activeConfig);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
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
          activeConfig.hasImage &&
          attempt === 0 &&
          isModelNotFoundError(resp.status, errMsg)
        ) {
          const fallbackModel = activeConfig.model === 'qwen3-vl-plus' ? 'qwen3.5-flash' : 'qwen3-vl-plus';
          activeConfig = { ...activeConfig, model: fallbackModel };
          body = buildHy4RequestBody(payload, true, activeConfig);
          continue;
        }
        onEvent({ type: 'done', ok: false, error: `${label} 流式调用失败: ${errMsg}` });
        return;
      }

    const reader = resp.body.getReader();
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
      const reason = err instanceof Error ? err.message : String(err);
      onEvent({ type: 'done', ok: false, error: `${label} 流式请求异常: ${reason}` });
      return;
    } finally {
      clearTimeout(timeout);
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
  const voice = (payload.settings.ttsVoiceId || 'longanhuan_v3.1').trim();
  const cleanText = payload.text.trim().slice(0, 600);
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
            payload.settings.ttsEnableEmotionInstruction !== false,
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

/**
 * Streaming DashScope WebSocket tts_v2 client yielding raw 24kHz signed 16-bit LE PCM chunks
 * as binary WebSocket frames arrive, cutting time-to-first-audio in half over waiting for task-finished.
 */
export async function callQwenAudioWsTtsStream(
  payload: TtsRequestPayload,
  onEvent: (ev: StreamTtsEvent) => void,
  forceFresh = false,
): Promise<void> {
  const apiKey = payload.settings.dashscopeApiKey?.trim() || process.env.DASHSCOPE_API_KEY?.trim();
  if (!apiKey) {
    onEvent({ type: 'done', ok: false, error: 'NO_API_KEY' });
    return;
  }

  const { defaultWsUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const wsUrl = (payload.settings.ttsWsUrl || defaultWsUrl).trim();
  const model = (payload.settings.ttsModel || 'qwen-audio-3.1-tts-flash').trim();
  const voice = (payload.settings.ttsVoiceId || 'longanhuan_v3.1').trim();
  const cleanText = payload.text.trim().slice(0, 600);
  const taskId = crypto.randomUUID();

  let handle: Awaited<ReturnType<QwenWsTtsPool['acquire']>>;
  try {
    handle = await qwenWsPool.acquire(wsUrl, apiKey, forceFresh);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    onEvent({ type: 'done', ok: false, error: `千问 WebSocket TTS 连接失败: ${reason}` });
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
            payload.settings.ttsEnableEmotionInstruction !== false,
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

  if (!outcome.doneSent && outcome.shouldRetryFresh && !forceFresh) {
    await callQwenAudioWsTtsStream(payload, onEvent, true);
  }
}

/**
 * Call Alibaba Cloud DashScope Qwen TTS (auto-routes WebSocket tts_v2 vs HTTP qwen3-tts).
 */
export async function callQwenTts(payload: TtsRequestPayload): Promise<{
  ok: boolean;
  audioDataUrl?: string;
  mimeType?: string;
  reusedSocket?: boolean;
  error?: string;
}> {
  const apiKey = payload.settings.dashscopeApiKey?.trim() || process.env.DASHSCOPE_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY' };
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
  const voice = (payload.settings.ttsVoiceId || 'Cherry').trim();
  const cleanText = payload.text.trim().slice(0, 580);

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
 * Call Alibaba Cloud DashScope Qwen ASR (`qwen3-asr-flash`) via OpenAI-compatible multimodal chat endpoint.
 */
export async function callQwenAsr(payload: AsrRequestPayload): Promise<{
  ok: boolean;
  text?: string;
  error?: string;
}> {
  const apiKey = payload.settings.dashscopeApiKey?.trim() || process.env.DASHSCOPE_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY' };
  }

  const { compatibleChatUrl } = resolveDashScopeHosts(
    payload.settings.dashscopeRegion || 'beijing',
    payload.settings.dashscopeCustomUrl,
    apiKey,
  );
  const model = (payload.settings.asrModel || 'qwen3-asr-flash').trim();
  const mime = payload.mimeType || 'audio/wav';
  const audioDataUri = payload.audioBase64.startsWith('data:')
    ? payload.audioBase64
    : `data:${mime};base64,${payload.audioBase64}`;

  const hotwordsLine = (payload.hotwords ?? []).join('、');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const resp = await fetch(compatibleChatUrl, {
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
