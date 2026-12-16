import type {
  CompanionNoiseTier,
  EmotionId,
  SceneId,
  StreamTtsEvent,
  UserSettings,
  VadTelemetry,
} from '@shared/types';
import { isTokenPlanApiKey, resolveActiveQwenApiKey } from '@shared/qwenProfile';
import {
  MINIMAX_TAG_COOLDOWN_TURNS,
  ParalinguisticTagCooldown,
  hasMinimaxInterjectionTag,
  stripSpeechPerformanceTagsForDisplay,
  stripSpeechPerformanceTagsForQwen,
} from '@shared/speechTags';
import { isNonRetryableTtsError, shouldUseQwenWsTts } from '@shared/ttsError';
import { DELTA_FORCE_ASR_HOTWORDS } from '../data/gameKnowledge';
import { matchOfflineVoicePack } from '../data/offlineVoicePack';
import { SCENE_MATRIX, pickSceneLine } from '../data/scenes';
import { runtimeBridge } from './bridge';

type LipSyncCallback = (amplitude: number, isSpeaking: boolean) => void;

import { E_VOICE } from "@shared/qwenProfile";

export function ePhrases(text: string) {
  const result: string[] = [];
  for (const part of text.split(/(?<=[。？！；!?])|(?<=[，,])(?=快|赶紧|别急|慢慢|手别抖|不着急)/u)) {
    if (!part) continue;
    const last = result.length - 1;
    if (last >= 0 && (result[last].replace(/[。？！；!?，,]/g, "").trim().length < 2 || result.length >= 4 || !/[a-zA-Z0-9一-龥]/.test(part))) result[last] += part;
    else result.push(part);
  }
  return result;
}

export function pace(s: UserSettings, text: string, mood?: EmotionId, tier?: CompanionNoiseTier) {
  if (s.ttsVoiceId !== E_VOICE) return s;
  const target = /手别抖|不着急|别急|没事|慢慢|别难过/.test(text) ? .94 :
    /快撤|快跑|快塞|赶紧|小心|快点/.test(text) || tier === "S1_combat_brief" ? 1.15 :
    /困了|晚安|睡觉/.test(text) || mood === "sleepy" ? .89 :
    /撒娇|好嘛|好不好嘛|拜托啦/.test(text) ? .96 :
    /^(empathetic|sad|quiet|worried)$/.test(mood ?? "") ? .95 :
    /[？?]$/.test(text) ? 1 :
    /^(excited|ecstatic)$/.test(mood ?? "") || /[！!]$/.test(text) ? 1.11 :
    mood === "smug" ? 1.07 : 1.02;
  const rate = target * (s.ttsSpeechRate ?? 1.05) / 1.05;
  return { ...s, ttsSpeechRate: Number(Math.min(1.18, Math.max(.85, rate)).toFixed(2)) };
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const sampleCount = Math.floor(binary.length / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    const signed = ((hi << 8) | lo) << 16 >> 16;
    out[i] = signed / 32768;
  }
  return out;
}

/**
 * Clean markdown formatting, repeated exclamation marks, and stiff em-dashes/ellipses
 * into smooth conversational pauses so Qwen, MiniMax (`<#0.35#>` / `(gasps)`), and Windows speech read naturally.
 */
export function sanitizeTextForNaturalTts(text: string): string {
  return text
    .replace(/[（(]\s*([一-龥]{1,6})\s*[）)]/gu, (whole, note: string) =>
      /^(?:轻轻|微微|小声|低声|偷偷|无奈地?|忍不住)?(?:笑|轻笑|偷笑|苦笑|冷笑|坏笑|大笑|微笑|叹气|叹息|撇嘴|小声|低声|摇头|点头|摊手|耸肩|眨眼|捂脸|咳嗽|清嗓|哽咽|撒娇|害羞|无奈|停顿|沉默|深呼吸|翻白眼|嘟嘴|委屈|兴奋|惊讶|生气|开心|得意|调侃)(?:着|了一下|一声)?$/.test(note) ? "" : whole,
    )
    .replace(/\*\*|__|`/g, '')
    .replace(/[【】「」『』\[\]]/g, ' ')
    .replace(/[—–]{2,}|--+/g, '，')
    .replace(/…+|\.{3,}/g, '…')
    .replace(/！{2,}|!{2,}/g, '！')
    .replace(/？{2,}|\?{2,}/g, '？')
    .replace(/~{2,}|～{2,}/g, '～')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPOKEN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

function toSpokenDigits(code: string): string {
  return code
    .split('')
    .map((ch) => {
      const idx = Number(ch);
      return Number.isInteger(idx) && ch >= '0' && ch <= '9' ? SPOKEN_DIGITS[idx] : ch;
    })
    .join('');
}

const HIGH_EMOTION_TTS_SET = new Set<EmotionId>([
  'ecstatic',
  'excited',
  'sad',
  'worried',
  'annoyed',
  'quiet',
  'sleepy',
]);

export function isLowEmotionUtterance(text: string, emotion?: EmotionId): boolean {
  if (emotion && HIGH_EMOTION_TTS_SET.has(emotion)) {
    return false;
  }
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    /[！!].*[！!]|卧槽|哇塞|我趣|出大红了|出了个.{0,6}红|非洲之心|海洋之泪|起飞|红温|疯了/.test(
      trimmed,
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Collapses choppy comma/ellipsis micro-pauses on calm / low-emotion spoken sentences
 * so CosyVoice / Qwen TTS delivers everyday lines in a smooth conversational flow.
 */
export function smoothLowEmotionPausesForTts(text: string, emotion?: EmotionId): string {
  if (!isLowEmotionUtterance(text, emotion)) {
    return text;
  }

  let out = text
    .replace(/[…～~]+$/g, '')
    .replace(
      /^(对了|行|行吧|行行行|来啦|早呀|上线了|上线啦|没事|别急|嗯|好吧|刚下班|今天|另外|其实|那)[，,]\s*/g,
      '$1',
    )
    .replace(/[；;]\s*/g, '，')
    .trim();

  const segments = out.split(/([。！？!?])/);
  const smoothedSegments: string[] = [];
  for (let s = 0; s < segments.length; s += 2) {
    const body = segments[s];
    const punct = segments[s + 1] ?? '';
    if (!body) {
      if (punct) smoothedSegments.push(punct);
      continue;
    }
    const clauses = body
      .split(/[，,]\s*/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (clauses.length <= 1) {
      smoothedSegments.push((clauses[0] ?? '') + punct);
      continue;
    }
    const merged: string[] = [];
    let cur = clauses[0];
    for (let i = 1; i < clauses.length; i += 1) {
      const next = clauses[i];
      const hasCodeBoundary = /\d$/.test(cur) || /[零一二三四五六七八九]{4}$/.test(cur);
      const hasEchoCollision = cur.length >= 2 && next.length >= 2 && cur.slice(-2) === next.slice(0, 2);
      if (!hasCodeBoundary && !hasEchoCollision && cur.length <= 11 && next.length <= 10 && cur.length + next.length <= 20) {
        cur = `${cur}${next}`;
      } else {
        merged.push(cur);
        cur = next;
      }
    }
    merged.push(cur);
    smoothedSegments.push(merged.join('，') + punct);
  }

  return smoothedSegments.join('');
}

/**
 * Formats Delta Force domain shorthand (dimensions, thresholds, ranges, and 4-digit door codes)
 * into natural spoken Chinese right before TTS synthesis while leaving UI display text untouched.
 * When `emotion` is passed, also smooths excessive pauses on calm/low-emotion utterances.
 */
export function formatSpokenDeltaTextForTts(text: string, emotion?: EmotionId): string {
  let out = sanitizeTextForNaturalTts(text);
  if (!out) return '';
  out = out
    .replace(/真·/g, '真是')
    .replace(
      /(?:(?:复制这个|改枪码|枪码|代码)[：:]\s*)?[A-Za-z0-9\u4e00-\u9fa5_-]+-烽火地带-[A-Za-z0-9]{8,}/g,
      '改枪码发聊天栏了，直接复制就行',
    )
    .replace(/(?<![A-Za-z0-9])(\d+)\s*[×xX*]\s*(\d+)(?![A-Za-z0-9])/g, '$1乘$2')
    .replace(/11(?:万25|\.25万)/g, '十一万两千五')
    .replace(/18(?:万75|\.75万)/g, '十八万七千五')
    .replace(/(\d+(?:\.\d+)?)\s*[~～]\s*(\d+(?:\.\d+)?)\s*(万|米|秒|分钟|发|把|人|套|%)/g, '$1到$2$3')
    .replace(/(?<!\d)(0\d{3})(?!\d|[万块元年秒分米]|哈夫币)/g, (_, code: string) => toSpokenDigits(code))
    .replace(
      /(密码(?:门)?(?:是|为)?\s*[:：]?\s*)(\d{4})(?!\d|[万块元年秒分米]|哈夫币)/g,
      (_, prefix: string, code: string) => `${prefix}${toSpokenDigits(code)}`,
    )
    .replace(
      /((?:大坝|长弓|溪谷|巴克什|航天|监狱|核电站)[^，。！？\n]{0,8}?(?:是|为)\s*)(\d{4})(?!\d|[万块元年秒分米]|哈夫币)/g,
      (_, prefix: string, code: string) => `${prefix}${toSpokenDigits(code)}`,
    );
  if (emotion !== undefined) {
    out = smoothLowEmotionPausesForTts(out, emotion);
  }
  return out;
}

/**
 * Split only longer multi-sentence replies into natural Chinese sentence chunks.
 * Replies <= 52 chars stay single-shot so intonation and pauses sound completely fluid.
 */
export function splitIntoSpeakChunks(text: string): string[] {
  const clean = sanitizeTextForNaturalTts(text);
  if (!clean) return [];
  if (clean.length <= 52) return [clean];

  const rawParts = clean.match(/[^。！？!?\n;；]+[。！？!?\n;；]*/g) || [clean];
  const merged: string[] = [];
  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (merged.length > 0 && merged[merged.length - 1].length < 10) {
      merged[merged.length - 1] += trimmed;
    } else {
      merged.push(trimmed);
    }
  }
  return merged.slice(0, 5);
}

/**
 * Incrementally extracts the next naturally speakable Chinese clause/sentence from a streaming
 * SSE partial string so TTS begins synthesizing sentence #1 while remaining tokens stream in.
 */
export function extractNextStreamableSentence(
  fullPartialText: string,
  consumedLength: number,
): { sentence: string; nextConsumed: number } | null {
  if (!fullPartialText || fullPartialText.startsWith('破译器正在检索')) {
    return null;
  }
  const safeOffset = Math.max(0, Math.min(consumedLength, fullPartialText.length));
  const remaining = fullPartialText.slice(safeOffset);
  if (!remaining) return null;

  for (let i = 0; i < remaining.length; i += 1) {
    const ch = remaining[i];
    const len = i + 1;
    const isTerminal = /[。！？!?\n;；]/.test(ch);
    const isStrongExclaim = /[！？!?]/.test(ch);
    const isCommaPause = /[，,]/.test(ch);
    const isTilde = /[～~]/.test(ch);

    if (!isTerminal && !isStrongExclaim && !isCommaPause && !isTilde) {
      continue;
    }

    const candidate = remaining.slice(0, len).trim();
    if (/<#[\d.]*$/.test(candidate) || /\(\s*[a-z-]{0,14}$/i.test(candidate)) {
      continue;
    }
    const visibleText = stripSpeechPerformanceTagsForDisplay(candidate);
    const visibleLen = [...visibleText].length;

    if (
      (isStrongExclaim && visibleLen >= 5) ||
      (isTerminal && visibleLen >= 8) ||
      (isCommaPause && visibleLen >= 28) ||
      (isTilde && visibleLen >= 12 && len < remaining.length)
    ) {
      if (sanitizeTextForNaturalTts(visibleText).length >= 4) {
        return {
          sentence: candidate,
          nextConsumed: safeOffset + len,
        };
      }
    }
  }

  return null;
}

const TRAILING_PUNCT_RE =
  /^[\s，,。\.！？!?、；;：:…~～「」『』“”"'（）()【】\[\]]+/;

/**
 * Normalizes a sentence/utterance into comparable alphanumeric/CJK characters for stream deduplication.
 */
export function normalizeSpokenForDedup(text: string): string {
  const cleaned = stripSpeechPerformanceTagsForDisplay(sanitizeTextForNaturalTts(text || ''));
  return cleaned
    .replace(/<#[\d.]+#>/g, '')
    .replace(/\([a-z-]+\)/gi, '')
    .replace(/[\s，,。\.！？!?、；;：:…~～「」『』“”"'（）()【】\[\]—–\-_+*/=<>@#$%^&|\\`]/g, '')
    .toLowerCase();
}

/**
 * Extracts only the portion of `fullText` that was not already queued via streaming segments,
 * preferring normalized spoken-prefix alignment so trim/whitespace differences never replay spoken text.
 */
export function extractUnspokenTail(
  fullText: string,
  consumedLength: number,
  spokenMergedNorm: string,
): string {
  if (!fullText) return '';
  if (spokenMergedNorm) {
    const fullNorm = normalizeSpokenForDedup(fullText);
    if (!fullNorm || fullNorm === spokenMergedNorm || spokenMergedNorm.endsWith(fullNorm)) {
      return '';
    }
    if (fullNorm.startsWith(spokenMergedNorm)) {
      let idx = 0;
      while (idx < fullText.length) {
        if (normalizeSpokenForDedup(fullText.slice(0, idx)).length >= spokenMergedNorm.length) {
          break;
        }
        idx += 1;
      }
      const rest = fullText.slice(idx).replace(TRAILING_PUNCT_RE, '').trim();
      return rest;
    }
  }
  const safeConsumed = Math.max(0, Math.min(consumedLength, fullText.length));
  const tail = fullText.slice(safeConsumed).trim();
  if (!tail) return '';
  const tailNorm = normalizeSpokenForDedup(tail);
  if (spokenMergedNorm && (!tailNorm || spokenMergedNorm.endsWith(tailNorm))) {
    return '';
  }
  return tail;
}

const PCM_CAPTURE_WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor('hackclaw-pcm-capture', PcmCaptureProcessor);
`;

export function buildTtsCacheKey(
  text: string,
  emotion: EmotionId | undefined,
  settings: Pick<
    UserSettings,
    | 'ttsProvider'
    | 'minimaxModel'
    | 'minimaxVoiceId'
    | 'ttsModel'
    | 'ttsVoiceId'
    | 'ttsEnableEmotionInstruction'
    | 'ttsStylePreset'
    | 'ttsSpeechRate'
    | 'ttsPitch'
  >,
  suppressEmotionTags = false,
  noiseTier?: CompanionNoiseTier,
): string {
  const provider = settings.ttsProvider ?? 'minimax';
  const baseMinimaxModel = (settings.minimaxModel || 'speech-2.8-hd').trim() || 'speech-2.8-hd';
  const resolvedModel =
    provider === 'minimax'
      ? baseMinimaxModel === 'speech-2.8-hd' && noiseTier === 'S1_combat_brief'
        ? 'speech-2.8-turbo'
        : baseMinimaxModel
      : settings.ttsModel;
  const resolvedVoice =
    provider === 'minimax'
      ? (settings.minimaxVoiceId || 'Chinese (Mandarin)_Crisp_Girl').trim() ||
        'Chinese (Mandarin)_Crisp_Girl'
      : settings.ttsVoiceId;
  const speed = settings.ttsSpeechRate ?? 1.05;
  const pitch = settings.ttsPitch ?? 1;
  return `${provider}|${resolvedModel}|${resolvedVoice}|${emotion || 'neutral'}|r${speed}|p${pitch}|${settings.ttsEnableEmotionInstruction ? 'ins' : 'std'}|${settings.ttsStylePreset ?? 'lively'}${suppressEmotionTags ? '|notag' : ''}|${noiseTier ?? 'any'}|${text}`;
}

class VoiceEngine {
  private audioCtx: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentAudioEl: HTMLAudioElement | null = null;
  private scheduledPcmSources = new Set<AudioBufferSourceNode>();
  private activePlaybackDepth = 0;
  private rafId: number | null = null;
  private simTimer: number | null = null;
  private lipSyncListeners = new Set<LipSyncCallback>();
  private currentLipSync = { amplitude: 0, isSpeaking: false };
  private vadTelemetryListeners = new Set<(telemetry: VadTelemetry | null) => void>();
  private latestVadTelemetry: VadTelemetry | null = null;
  private speakGeneration = 0;
  /** 全局一键闭麦：true 时立即打断当前播报并拒绝后续合成（伴看主动插嘴由上层暂停） */
  private quickMuted = false;
  /** 最近一次首句进入 TTS 的耗时（ms），供性能对比 */
  private lastFirstChunkMs: number | null = null;

  // Circuit-breaker for Qwen TTS quota/arrearage/auth errors so we never keep hammering DashScope
  private qwenCircuitBrokenSig: string | null = null;
  private qwenCircuitReason: string | null = null;
  private minimaxTagCooldown = new ParalinguisticTagCooldown(MINIMAX_TAG_COOLDOWN_TURNS);
  private offlineAudioBufferCache = new Map<string, AudioBuffer>();
  private activeTtsStreamControllers = new Set<AbortController>();

  // PTT Recording state (AudioWorkletNode with fallback)
  private mediaStream: MediaStream | null = null;
  private recAudioCtx: AudioContext | null = null;
  private recWorkletNode: AudioWorkletNode | null = null;
  private recLegacyNode: ScriptProcessorNode | null = null;
  private recMuteNode: GainNode | null = null;
  private recChunks: Float32Array[] = [];
  private recSampleRate = 16000;

  private getQwenKeySig(settings: UserSettings): string {
    const provider = settings.ttsProvider ?? 'minimax';
    if (provider === 'minimax') {
      return `minimax|${settings.minimaxApiKey?.trim() || ''}|${(settings.minimaxBaseUrl || 'https://api.minimaxi.com').trim()}|${(settings.minimaxModel || 'speech-2.8-hd').trim()}|${(settings.minimaxVoiceId || 'Chinese (Mandarin)_Crisp_Girl').trim()}`;
    }
    return `qwen|${settings.qwenVoiceProfile ?? 'train_30_plan'}|${resolveActiveQwenApiKey(settings)}|${settings.ttsWsUrl.trim()}|${settings.ttsModel.trim()}|${settings.ttsVoiceId.trim()}`;
  }

  getQwenCircuitStatus(settings: UserSettings): { broken: boolean; reason: string | null } {
    const sig = this.getQwenKeySig(settings);
    if (this.qwenCircuitBrokenSig && this.qwenCircuitBrokenSig === sig) {
      return { broken: true, reason: this.qwenCircuitReason };
    }
    return { broken: false, reason: null };
  }

  resetQwenCircuit() {
    this.qwenCircuitBrokenSig = null;
    this.qwenCircuitReason = null;
  }

  resetMinimaxTagCooldown() {
    this.minimaxTagCooldown.reset();
  }

  resolveMinimaxTurnTagSuppression(
    text: string,
    emotion: EmotionId | undefined,
    settings: UserSettings,
    noiseTier?: CompanionNoiseTier,
    cacheable = false,
  ): boolean {
    void emotion;
    if (cacheable || (settings.ttsProvider ?? 'minimax') !== 'minimax') {
      return false;
    }
    if (settings.ttsEnableEmotionInstruction === false || noiseTier === 'S1_combat_brief') {
      this.minimaxTagCooldown.recordTurn(false);
      return true;
    }
    const hasTag = hasMinimaxInterjectionTag(text) || /\([a-z][a-z-]{1,20}\)/i.test(text);
    if (hasTag) {
      const allowed = this.minimaxTagCooldown.canInjectTag();
      this.minimaxTagCooldown.recordTurn(allowed);
      return !allowed;
    }
    this.minimaxTagCooldown.recordTurn(false);
    return true;
  }

  isCurrentlySpeaking(): boolean {
    return Boolean(
      this.currentLipSync.isSpeaking ||
        this.currentSource ||
        this.currentAudioEl ||
        this.scheduledPcmSources.size > 0 ||
        this.activePlaybackDepth > 0,
    );
  }

  /**
   * Play a crisp resonant wooden-fish "TOK!" percussion knock via Web Audio API (0ms, 0 API cost).
   */
  playWoodenFishKnock(volume = 0.65) {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.085);

      const peak = Math.max(0.05, Math.min(0.6, volume * 0.45));
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // ignore audio context restrictions
    }
  }

  /**
   * Play a crisp 2-note crystalline chime (~220ms, 0 API cost) for instant red-loot reflex feedback.
   */
  playRedLootChime(volume = 0.65) {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      const peak = Math.max(0.04, Math.min(0.45, volume * 0.34));
      const notes: Array<{ freq: number; start: number; dur: number }> = [
        { freq: 880, start: now, dur: 0.11 },
        { freq: 1318.5, start: now + 0.085, dur: 0.14 },
      ];
      for (const note of notes) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, note.start);
        gain.gain.setValueAtTime(0.001, note.start);
        gain.gain.linearRampToValueAtTime(peak, note.start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, note.start + note.dur);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(note.start);
        osc.stop(note.start + note.dur + 0.015);
      }
    } catch {
      // ignore audio context restrictions
    }
  }

  private getOrResumeAudioCtx(): AudioContext | null {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /**
   * Soft warm ascending chime (~160ms, 0 API cost) for headpat / rubbing.
   */
  playHeadpatPurr(volume = 0.65) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const peak = Math.max(0.03, Math.min(0.3, volume * 0.28));
      const notes = [
        { freq: 523.25, start: now, dur: 0.085 },
        { freq: 659.25, start: now + 0.065, dur: 0.11 },
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, n.start);
        gain.gain.setValueAtTime(0.001, n.start);
        gain.gain.linearRampToValueAtTime(peak, n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(n.start);
        osc.stop(n.start + n.dur + 0.015);
      }
    } catch {
      // ignore audio restrictions
    }
  }

  /**
   * Bouncy Q-jelly squish pitch bend (~140ms, 0 API cost) for cheek pinching & foot taps.
   */
  playCheekSquish(volume = 0.65) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const peak = Math.max(0.03, Math.min(0.28, volume * 0.26));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.065);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.145);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // ignore audio restrictions
    }
  }

  /**
   * Playful descending double pip (~150ms, 0 API cost) for tsundere spam-poke anger.
   */
  playTsundereBoop(volume = 0.65) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const peak = Math.max(0.03, Math.min(0.28, volume * 0.26));
      const pips = [
        { freq: 640, start: now, dur: 0.07 },
        { freq: 460, start: now + 0.078, dur: 0.075 },
      ];
      for (const p of pips) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(p.freq, p.start);
        gain.gain.setValueAtTime(0.001, p.start);
        gain.gain.linearRampToValueAtTime(peak, p.start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, p.start + p.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(p.start);
        osc.stop(p.start + p.dur + 0.012);
      }
    } catch {
      // ignore audio restrictions
    }
  }

  /**
   * Crisp tactical metallic tick + coin chime (~160ms, 0 API cost) for gear / safebox.
   */
  playSafeboxLatch(volume = 0.65) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const peak = Math.max(0.03, Math.min(0.25, volume * 0.24));

      const latchOsc = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latchOsc.type = 'square';
      latchOsc.frequency.setValueAtTime(1180, now);
      latchGain.gain.setValueAtTime(0.001, now);
      latchGain.gain.linearRampToValueAtTime(peak * 0.55, now + 0.004);
      latchGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.036);
      latchOsc.connect(latchGain);
      latchGain.connect(ctx.destination);
      latchOsc.start(now);
      latchOsc.stop(now + 0.045);

      const coinOsc = ctx.createOscillator();
      const coinGain = ctx.createGain();
      coinOsc.type = 'sine';
      coinOsc.frequency.setValueAtTime(1568, now + 0.04);
      coinGain.gain.setValueAtTime(0.001, now + 0.04);
      coinGain.gain.linearRampToValueAtTime(peak, now + 0.048);
      coinGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.155);
      coinOsc.connect(coinGain);
      coinGain.connect(ctx.destination);
      coinOsc.start(now + 0.04);
      coinOsc.stop(now + 0.17);
    } catch {
      // ignore audio restrictions
    }
  }

  /**
   * Soothing double water-drop sine (~170ms, 0 API cost) for tea heal.
   */
  playTeaSip(volume = 0.65) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const peak = Math.max(0.03, Math.min(0.25, volume * 0.24));
      const drops = [
        { freq: 440, start: now, dur: 0.075 },
        { freq: 587.33, start: now + 0.085, dur: 0.095 },
      ];
      for (const d of drops) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(d.freq, d.start);
        osc.frequency.exponentialRampToValueAtTime(d.freq * 1.12, d.start + d.dur);
        gain.gain.setValueAtTime(0.001, d.start);
        gain.gain.linearRampToValueAtTime(peak, d.start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, d.start + d.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(d.start);
        osc.stop(d.start + d.dur + 0.015);
      }
    } catch {
      // ignore audio restrictions
    }
  }

  subscribeLipSync(cb: LipSyncCallback): () => void {
    this.lipSyncListeners.add(cb);
    cb(this.currentLipSync.amplitude, this.currentLipSync.isSpeaking);
    return () => {
      this.lipSyncListeners.delete(cb);
    };
  }

  private emitLipSync(amplitude: number, isSpeaking: boolean) {
    this.currentLipSync = { amplitude, isSpeaking };
    for (const cb of this.lipSyncListeners) {
      cb(amplitude, isSpeaking);
    }
  }

  subscribeVadTelemetry(cb: (telemetry: VadTelemetry | null) => void): () => void {
    this.vadTelemetryListeners.add(cb);
    cb(this.latestVadTelemetry);
    return () => {
      this.vadTelemetryListeners.delete(cb);
    };
  }

  emitVadTelemetry(telemetry: VadTelemetry | null) {
    this.latestVadTelemetry = telemetry;
    for (const cb of this.vadTelemetryListeners) {
      cb(telemetry);
    }
  }

  /**
   * 全局一键闭麦开关。
   * 开启时立刻打断正在播报的 TTS（含 duplex/PCM 流），并在恢复前拒绝一切新合成。
   */
  setQuickMuted(muted: boolean): void {
    this.quickMuted = muted;
    if (muted) {
      this.stopSpeaking();
    }
  }

  isQuickMuted(): boolean {
    return this.quickMuted;
  }

  /** 记录「发出请求 → 首句进入 TTS」的耗时，供实测对比 */
  recordFirstChunkLatency(ms: number): void {
    this.lastFirstChunkMs = ms;
  }

  getLastFirstChunkLatency(): number | null {
    return this.lastFirstChunkMs;
  }

  private cancelCue?: () => void;

  async playActionCue(action: string, settings: UserSettings, fullscreen = false) {
    if (!settings.ttsEnabled || settings.ttsMuted || this.quickMuted || settings.actionSfxEnabled === false ||
        settings.ttsVolume <= 0 || (fullscreen && settings.muteInGame)) return;
    const notes = action === 'harmonica' ? [[0, 523, .22], [.2, 659, .30]] :
      action === 'gun_shake' ? [[0, 1750, .07], [.14, 720, .08], [.31, 1140, .1]] :
      action === 'heal_medkit' ? [[0, 880, .14], [.24, 1175, .2]] : [];
    if (!notes.length) return;
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;
    this.stopSpeaking();
    const generation = this.speakGeneration;
    const bus = ctx.createGain();
    bus.gain.value = settings.ttsVolume * .055;
    bus.connect(ctx.destination);
    try {
      const start = ctx.currentTime;
      for (const [offset, hz, duration] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = start + offset;
        osc.type = action === 'harmonica' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(hz, t);
        if (action === 'gun_shake') osc.frequency.exponentialRampToValueAtTime(160, t + duration);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(1, t + .006);
        gain.gain.exponentialRampToValueAtTime(.001, t + duration);
        osc.connect(gain).connect(bus);
        osc.start(t);
        osc.stop(t + duration);
      }
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 500);
        this.cancelCue = () => { clearTimeout(timer); bus.disconnect(); resolve(); };
      });
    } finally {
      bus.disconnect();
      if (generation === this.speakGeneration) this.cancelCue = undefined;
    }
    return generation === this.speakGeneration;
  }

  stopSpeaking() {
    this.cancelCue?.();
    this.cancelCue = undefined;
    for (const controller of this.activeTtsStreamControllers) {
      controller.abort();
    }
    this.activeTtsStreamControllers.clear();
    this.speakGeneration += 1;
    this.activePlaybackDepth = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.simTimer !== null) {
      window.clearInterval(this.simTimer);
      this.simTimer = null;
    }
    for (const src of this.scheduledPcmSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.scheduledPcmSources.clear();
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        // ignore
      }
      this.currentSource = null;
    }
    if (this.currentAudioEl) {
      this.currentAudioEl.pause();
      this.currentAudioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.emitLipSync(0, false);
  }

  private makeCacheKey(
    text: string,
    emotion: EmotionId | undefined,
    settings: UserSettings,
    suppressEmotionTags = false,
    noiseTier?: CompanionNoiseTier,
  ): string {
    return buildTtsCacheKey(text, emotion, settings, suppressEmotionTags, noiseTier);
  }

  private async fetchOrCacheChunk(
    chunkText: string,
    emotion: EmotionId | undefined,
    voiceStyle: string | undefined,
    cacheable: boolean,
    settings: UserSettings,
    suppressEmotionTags = false,
    noiseTier?: CompanionNoiseTier,
  ): Promise<{
    ok: boolean;
    audioDataUrl?: string;
    cached?: boolean;
    error?: string;
    circuitOpen?: boolean;
    trippedCircuit?: boolean;
  }> {
    const cacheKey = this.makeCacheKey(chunkText, emotion, settings, suppressEmotionTags, noiseTier);
    if (cacheable) {
      const cached = await runtimeBridge.audioCacheGet(cacheKey);
      if (cached) {
        return { ok: true, audioDataUrl: cached, cached: true };
      }
    }

    const sig = this.getQwenKeySig(settings);
    if (this.qwenCircuitBrokenSig && this.qwenCircuitBrokenSig === sig) {
      return {
        ok: false,
        error: this.qwenCircuitReason || '语音额度已熔断，已暂停调用',
        circuitOpen: true,
      };
    }

    const res = await runtimeBridge.synthesizeTts({
      text: chunkText,
      emotion,
      voiceStyle,
      noiseTier,
      suppressEmotionTags,
      settings: this.buildTtsSettingsPayload(settings),
    });

    if (res.ok && res.audioDataUrl) {
      if (cacheable) {
        await runtimeBridge.audioCacheSet(cacheKey, res.audioDataUrl);
      }
      return { ok: true, audioDataUrl: res.audioDataUrl, cached: false };
    }

    if (res.error && isNonRetryableTtsError(res.error)) {
      const wasOpen = this.qwenCircuitBrokenSig === sig;
      this.qwenCircuitBrokenSig = sig;
      this.qwenCircuitReason = res.error;
      return {
        ok: false,
        error: res.error,
        circuitOpen: true,
        trippedCircuit: !wasOpen,
      };
    }

    return { ok: false, error: res.error };
  }

  /**
   * Pre-synthesize high-frequency core preset lines into local cache for 0ms instant playback.
   * Runs with concurrency 2 so all 5 presets finish quickly while keeping connection usage light.
   */
  async prewarmCorePresets(
    settings: UserSettings,
    onProgress?: (progress: {
      done: number;
      total: number;
      warmed: number;
      skipped: number;
      failed: number;
    }) => void,
  ): Promise<{ warmed: number; skipped: number; failed: number; lastError?: string }> {
    const coreScenes: SceneId[] = ['greeting', 'extract_success', 'red_loot', 'kia', 'poked'];
    const total = coreScenes.length;
    let done = 0;
    let warmed = 0;
    let skipped = 0;
    let failed = 0;
    let abortFatal = false;
    let lastError: string | undefined;

    const pending: Array<{ sceneId: SceneId; line: string; emotion: EmotionId; voiceStyle: string }> = [];
    for (const sceneId of coreScenes) {
      const def = SCENE_MATRIX[sceneId];
      const line = pickSceneLine(sceneId, settings.toxicLevel, settings.userTitle, 0);
      if (matchOfflineVoicePack(line, settings)) {
        skipped += 1;
        done += 1;
        onProgress?.({ done, total, warmed, skipped, failed });
        continue;
      }
      const cacheKey = this.makeCacheKey(line, def.emotion, settings);
      const existing = await runtimeBridge.audioCacheGet(cacheKey);
      if (existing) {
        skipped += 1;
        done += 1;
        onProgress?.({ done, total, warmed, skipped, failed });
      } else {
        pending.push({ sceneId, line, emotion: def.emotion, voiceStyle: def.voiceStyle });
      }
    }

    let cursor = 0;
    const worker = async () => {
      while (!abortFatal) {
        const idx = cursor;
        cursor += 1;
        if (idx >= pending.length) break;
        const item = pending[idx];
        const res = await this.fetchOrCacheChunk(
          item.line,
          item.emotion,
          item.voiceStyle,
          true,
          settings,
        );
        if (res.ok) {
          warmed += 1;
        } else {
          failed += 1;
          lastError = res.error;
          if (res.error === 'NO_API_KEY' || res.circuitOpen || isNonRetryableTtsError(res.error)) {
            abortFatal = true;
          }
        }
        done += 1;
        onProgress?.({ done, total, warmed, skipped, failed });
      }
    };

    const concurrency = Math.min(2, pending.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    return { warmed, skipped, failed, lastError };
  }

  private async loadOfflinePackBuffer(assetUrl: string): Promise<AudioBuffer | null> {
    const cached = this.offlineAudioBufferCache.get(assetUrl);
    if (cached) return cached;
    try {
      const ctx = this.getOrResumeAudioCtx();
      if (!ctx) return null;
      const response = await fetch(assetUrl);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      this.offlineAudioBufferCache.set(assetUrl, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  private async decodeAudioDataUrl(dataUrl: string): Promise<AudioBuffer | null> {
    try {
      const ctx = this.getOrResumeAudioCtx();
      if (!ctx) return null;
      const response = await fetch(dataUrl);
      const arrayBuffer = await response.arrayBuffer();
      return await ctx.decodeAudioData(arrayBuffer);
    } catch {
      return null;
    }
  }

  private buildTtsSettingsPayload(settings: UserSettings) {
    return {
      ttsProvider: settings.ttsProvider ?? 'minimax',
      minimaxApiKey: settings.minimaxApiKey,
      minimaxBaseUrl: settings.minimaxBaseUrl,
      minimaxModel: settings.minimaxModel,
      minimaxVoiceId: settings.minimaxVoiceId,
      qwenVoiceProfile: settings.qwenVoiceProfile,
      dashscopeApiKey: settings.dashscopeApiKey,
      dashscopeTokenPlanApiKey: settings.dashscopeTokenPlanApiKey,
      dashscopeRegion: settings.dashscopeRegion,
      dashscopeCustomUrl: settings.dashscopeCustomUrl,
      ttsWsUrl: settings.ttsWsUrl,
      ttsModel: settings.ttsModel,
      ttsVoiceId: settings.ttsVoiceId,
      ttsEnableEmotionInstruction: settings.ttsEnableEmotionInstruction,
      ttsSpeechRate: settings.ttsSpeechRate ?? 1.05,
      ttsPitch: settings.ttsPitch ?? 1.0,
      ttsStylePreset: settings.ttsStylePreset ?? 'lively',
    };
  }

  private createPcmStreamPlaybackSession(volume: number, generation: number) {
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return null;

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1, volume));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.connect(gainNode);
    gainNode.connect(ctx.destination);

    let nextStartTime = 0;
    let smoothedAmp = 0;
    let rafActive = false;
    let closed = false;
    let hasScheduledAny = false;
    const drainWaiters: Array<() => void> = [];
    const timeData = new Uint8Array(analyser.fftSize);
    let pendingArrays: Float32Array[] = [];
    let pendingSampleCount = 0;
    let pendingSampleRate = 24000;
    let pendingMinGapSec = 0;

    const resolveWaitersIfDrained = () => {
      if (this.scheduledPcmSources.size === 0 || generation !== this.speakGeneration) {
        if (this.rafId !== null && generation === this.speakGeneration) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        rafActive = false;
        if (generation === this.speakGeneration && this.scheduledPcmSources.size === 0) {
          this.emitLipSync(0, false);
        }
        while (drainWaiters.length > 0) {
          drainWaiters.shift()?.();
        }
      }
    };

    const startLipSyncLoop = () => {
      if (rafActive || generation !== this.speakGeneration) return;
      rafActive = true;
      const tick = () => {
        if (generation !== this.speakGeneration || this.scheduledPcmSources.size === 0) {
          resolveWaitersIfDrained();
          return;
        }
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const rawAmp = Math.min(1, rms * 4.2);
        smoothedAmp = smoothedAmp * 0.42 + rawAmp * 0.58;
        this.emitLipSync(smoothedAmp, true);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    };

    const emitBuffer = (samples: Float32Array, sampleRate: number, minGapSec: number) => {
      if (closed || generation !== this.speakGeneration || samples.length === 0) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const isRecoveringFromUnderrun = hasScheduledAny && ctx.currentTime + 0.015 > nextStartTime;
      const buffer = ctx.createBuffer(1, samples.length, sampleRate);
      if (isRecoveringFromUnderrun) {
        const ramped = new Float32Array(samples);
        const fadeSamples = Math.min(72, ramped.length);
        for (let i = 0; i < fadeSamples; i += 1) {
          ramped[i] *= i / fadeSamples;
        }
        buffer.getChannelData(0).set(ramped);
      } else {
        buffer.getChannelData(0).set(samples);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(analyser);

      const startAt = Math.max(ctx.currentTime + 0.02, nextStartTime + minGapSec);
      nextStartTime = startAt + buffer.duration;
      hasScheduledAny = true;

      this.scheduledPcmSources.add(source);
      source.onended = () => {
        this.scheduledPcmSources.delete(source);
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        resolveWaitersIfDrained();
      };
      source.start(startAt);
      startLipSyncLoop();
    };

    const flush = (extraMinGapSec = 0) => {
      if (closed || pendingSampleCount === 0) return;
      const merged =
        pendingArrays.length === 1
          ? pendingArrays[0]
          : (() => {
              const out = new Float32Array(pendingSampleCount);
              let offset = 0;
              for (const arr of pendingArrays) {
                out.set(arr, offset);
                offset += arr.length;
              }
              return out;
            })();
      const rate = pendingSampleRate;
      const gap = Math.max(pendingMinGapSec, extraMinGapSec);
      pendingArrays = [];
      pendingSampleCount = 0;
      pendingMinGapSec = 0;
      emitBuffer(merged, rate, gap);
    };

    const schedulePcm = (samples: Float32Array, sampleRate = 24000, minGapSec = 0) => {
      if (closed || generation !== this.speakGeneration || samples.length === 0) return;
      if (pendingSampleCount > 0 && (pendingSampleRate !== sampleRate || minGapSec > 0)) {
        flush();
      }
      if (pendingSampleCount === 0) {
        pendingSampleRate = sampleRate;
        pendingMinGapSec = minGapSec;
      }
      pendingArrays.push(samples);
      pendingSampleCount += samples.length;
      if (pendingSampleCount >= 2304) {
        flush();
      }
    };

    const waitForDrain = async () => {
      flush();
      if (generation !== this.speakGeneration || this.scheduledPcmSources.size === 0) return;
      await new Promise<void>((resolve) => {
        drainWaiters.push(resolve);
      });
    };

    const dispose = () => {
      closed = true;
      pendingArrays = [];
      pendingSampleCount = 0;
      resolveWaitersIfDrained();
      try {
        analyser.disconnect();
        gainNode.disconnect();
      } catch {
        // ignore
      }
    };

    return { schedulePcm, flush, waitForDrain, dispose };
  }

  /**
   * Create a turn-scoped streaming speaker that starts synthesizing & playing sentence #1
   * over WebSocket / Token Plan SSE 24kHz PCM while LLM tokens are still streaming in.
   */
  createStreamSpeaker(params: {
    emotion?: EmotionId;
    voiceStyle?: string;
    settings: UserSettings;
    isGameFullscreen?: boolean;
    hasEnvDashscopeKey?: boolean;
    hasEnvMinimaxKey?: boolean;
    noiseTier?: CompanionNoiseTier;
  }) {
    const {
      emotion,
      voiceStyle,
      settings,
      isGameFullscreen,
      hasEnvDashscopeKey,
      hasEnvMinimaxKey,
    } = params;
    // 档位可能在首句之后才解析出来，所以用可变变量而不是常量快照
    let activeNoiseTier = params.noiseTier;
    // 闭麦可能在本轮播报中途被按下，所以必须每次读取而不是启动时快照
    const muted = () =>
      this.quickMuted ||
      !settings.ttsEnabled ||
      settings.ttsMuted ||
      (isGameFullscreen && settings.muteInGame);
    const isMinimax = (settings.ttsProvider ?? 'minimax') === 'minimax';
    const activeQwenKey = resolveActiveQwenApiKey(settings);
    const hasQwenKey = Boolean(activeQwenKey || hasEnvDashscopeKey);
    const hasMinimaxKey = Boolean(settings.minimaxApiKey?.trim() || hasEnvMinimaxKey);
    const hasActiveTtsKey = isMinimax ? hasMinimaxKey : hasQwenKey;
    const circuit = this.getQwenCircuitStatus(settings);
    const canStreamTts = () => !muted() && hasActiveTtsKey && !circuit.broken;
    const useWsPcm = () => canStreamTts() && (isMinimax || shouldUseQwenWsTts(settings.ttsModel));
    const wantsDuplexWs = () =>
      !isMinimax &&
      useWsPcm() &&
      !isTokenPlanApiKey(activeQwenKey) &&
      settings.qwenVoiceProfile === 'prod_31_flash' &&
      typeof runtimeBridge.openQwenTtsDuplexSession === 'function';

    let started = false;
    let cancelled = false;
    let failedStream = false;
    let releasedDepth = false;
    let sessionGen = -1;
    let chunkCount = 0;
    let playbackChain: Promise<void> = Promise.resolve();
    let pcmSession: ReturnType<VoiceEngine['createPcmStreamPlaybackSession']> = null;
    let duplexPromise: ReturnType<typeof runtimeBridge.openQwenTtsDuplexSession> | null = null;
    let duplexGotAudio = false;
    let trippedCircuit = false;
    let circuitError: string | undefined;
    let lastPushedNorm = '';
    let spokenMergedNorm = '';
    let spokenRawMergedNorm = '';
    const speakerStreamControllers = new Set<AbortController>();

    const releaseDepth = () => {
      if (!releasedDepth && started) {
        releasedDepth = true;
        this.activePlaybackDepth = Math.max(0, this.activePlaybackDepth - 1);
      }
    };

    const dynamic = !isMinimax && settings.ttsVoiceId === E_VOICE;
    let previousGap = .04;
    let turnTagDecisionDone = false;
    let turnFirstChunkSuppressTags = false;
    const resolveSegmentTagSuppression = (
      currentIdx: number,
      segText: string,
      segEmotion?: EmotionId,
      segTier?: CompanionNoiseTier,
    ): boolean => {
      if (currentIdx > 0) return true;
      if (!turnTagDecisionDone) {
        turnTagDecisionDone = true;
        turnFirstChunkSuppressTags = this.resolveMinimaxTurnTagSuppression(
          segText,
          segEmotion,
          settings,
          segTier,
          false,
        );
      }
      return turnFirstChunkSuppressTags;
    };

    const runPerSentenceWsStream = (
      clean: string,
      currentIdx: number,
      overrideEmotion?: EmotionId,
      overrideVoiceStyle?: string,
      overrideNoiseTier?: CompanionNoiseTier,
    ) => {
      if (!pcmSession || cancelled || failedStream || sessionGen !== this.speakGeneration) return;
      const activePcmSession = pcmSession;
      const segmentGap = previousGap;
      if (dynamic) previousGap = /[？?。]$/.test(clean) ? .15 : /[！!]$/.test(clean) ? .09 : .055;
      const segmentSettings = isMinimax
        ? settings
        : pace(settings, clean, overrideEmotion ?? emotion, overrideNoiseTier ?? activeNoiseTier);
      const bufferedPcm: Array<{ samples: Float32Array; sampleRate: number }> = [];
      let turnToPlay = currentIdx === 0;
      let firstSentenceGapApplied = currentIdx === 0;
      let gotAnyPcm = false;
      let streamDone = false;
      let doneRes: { ok: boolean; error?: string } = { ok: false };
      const waiters: Array<() => void> = [];

      const notifyDone = () => {
        streamDone = true;
        while (waiters.length > 0) waiters.shift()?.();
      };

      const targetEmotion = overrideEmotion ?? emotion;
      const targetTier = overrideNoiseTier ?? activeNoiseTier;
      const suppressEmotionTags = resolveSegmentTagSuppression(
        currentIdx,
        clean,
        targetEmotion,
        targetTier,
      );

      const startLiveStream = () => {
        if (cancelled || failedStream || sessionGen !== this.speakGeneration) {
          notifyDone();
          return;
        }
        const segController = new AbortController();
        this.activeTtsStreamControllers.add(segController);
        speakerStreamControllers.add(segController);
        void runtimeBridge
          .synthesizeTtsStream(
            {
              text: isMinimax ? clean : stripSpeechPerformanceTagsForQwen(clean),
              emotion: targetEmotion,
              voiceStyle: overrideVoiceStyle ?? voiceStyle,
              noiseTier: targetTier,
              suppressEmotionTags,
              settings: this.buildTtsSettingsPayload(segmentSettings),
            },
            (ev: StreamTtsEvent) => {
              if (cancelled || failedStream || sessionGen !== this.speakGeneration) return;
              if (ev.type === 'chunk') {
                const samples = pcm16Base64ToFloat32(ev.pcmBase64);
                if (samples.length === 0) return;
                gotAnyPcm = true;
                if (turnToPlay) {
                  const gap = firstSentenceGapApplied ? 0 : segmentGap;
                  firstSentenceGapApplied = true;
                  activePcmSession.schedulePcm(samples, ev.sampleRate || 24000, gap);
                } else {
                  bufferedPcm.push({ samples, sampleRate: ev.sampleRate || 24000 });
                }
              } else if (ev.type === 'done') {
                const aborted = ev.error === 'ABORTED';
                doneRes = { ok: ev.ok || (gotAnyPcm && !ev.error), error: ev.error };
                if (!aborted && !ev.ok && ev.error && isNonRetryableTtsError(ev.error)) {
                  const sig = this.getQwenKeySig(settings);
                  const wasOpen = this.qwenCircuitBrokenSig === sig;
                  this.qwenCircuitBrokenSig = sig;
                  this.qwenCircuitReason = ev.error;
                  if (!wasOpen) trippedCircuit = true;
                  circuitError = ev.error;
                }
                notifyDone();
              }
            },
            segController.signal,
          )
          .catch((err) => {
            doneRes = { ok: gotAnyPcm, error: String(err) };
            notifyDone();
          })
          .finally(() => {
            this.activeTtsStreamControllers.delete(segController);
            speakerStreamControllers.delete(segController);
          });
      };

      const offlineHit = matchOfflineVoicePack(clean, segmentSettings);
      if (offlineHit) {
        void this.loadOfflinePackBuffer(offlineHit.assetUrl).then((buf) => {
          if (cancelled || failedStream || sessionGen !== this.speakGeneration) {
            notifyDone();
            return;
          }
          if (buf && buf.length > 0) {
            const samples = new Float32Array(buf.getChannelData(0));
            gotAnyPcm = true;
            if (turnToPlay) {
              const gap = firstSentenceGapApplied ? 0 : segmentGap;
              firstSentenceGapApplied = true;
              activePcmSession.schedulePcm(samples, buf.sampleRate || 24000, gap);
            } else {
              bufferedPcm.push({ samples, sampleRate: buf.sampleRate || 24000 });
            }
            doneRes = { ok: true };
            notifyDone();
            return;
          }
          startLiveStream();
        });
      } else {
        startLiveStream();
      }

      playbackChain = playbackChain.then(async () => {
        if (cancelled || failedStream || sessionGen !== this.speakGeneration) return;
        turnToPlay = true;
        if (bufferedPcm.length > 0) {
          for (const item of bufferedPcm.splice(0, bufferedPcm.length)) {
            const gap = firstSentenceGapApplied ? 0 : segmentGap;
            firstSentenceGapApplied = true;
            activePcmSession.schedulePcm(item.samples, item.sampleRate, gap);
          }
        }
        if (!streamDone) {
          await new Promise<void>((resolve) => waiters.push(resolve));
        }
        if (cancelled || sessionGen !== this.speakGeneration) return;
        if (!doneRes.ok && !gotAnyPcm && currentIdx === 0) {
          failedStream = true;
        }
      });
    };

    const pushSegment = (
      chunkText: string,
      overrideEmotion?: EmotionId,
      overrideVoiceStyle?: string,
      overrideNoiseTier?: CompanionNoiseTier,
    ) => {
      if (overrideNoiseTier) activeNoiseTier = overrideNoiseTier;
      // 一键闭麦：按下后不再合成任何新句子
      if (muted() || !canStreamTts() || cancelled || failedStream || (!dynamic && chunkCount >= 6)) return;
      const rawClean = formatSpokenDeltaTextForTts(chunkText, overrideEmotion ?? emotion ?? 'energetic');
      const clean = isMinimax ? rawClean : stripSpeechPerformanceTagsForQwen(rawClean);
      if (!clean) return;
      const rawSegNorm = normalizeSpokenForDedup(chunkText);
      const segNorm = normalizeSpokenForDedup(clean);
      if (
        !segNorm ||
        segNorm === lastPushedNorm ||
        (segNorm.length >= 4 && spokenMergedNorm.endsWith(segNorm)) ||
        (rawSegNorm.length >= 4 && spokenRawMergedNorm.endsWith(rawSegNorm))
      ) {
        return;
      }
      lastPushedNorm = segNorm;
      spokenMergedNorm += segNorm;
      if (rawSegNorm) spokenRawMergedNorm += rawSegNorm;

      if (!started) {
        this.stopSpeaking();
        sessionGen = this.speakGeneration;
        started = true;
        releasedDepth = false;
        this.activePlaybackDepth += 1;
        if (useWsPcm()) {
          pcmSession = this.createPcmStreamPlaybackSession(settings.ttsVolume, sessionGen);
        }
      }

      const currentIdx = chunkCount;
      chunkCount += 1;

      if (useWsPcm() && pcmSession) {
        const activePcmSession = pcmSession;
        if (!dynamic && wantsDuplexWs()) {
          if (!duplexPromise) {
            duplexPromise = runtimeBridge.openQwenTtsDuplexSession(
              {
                emotion: overrideEmotion ?? emotion,
                voiceStyle: overrideVoiceStyle ?? voiceStyle,
                noiseTier: activeNoiseTier,
                settings: this.buildTtsSettingsPayload(settings),
              },
              (ev: StreamTtsEvent) => {
                if (cancelled || failedStream || sessionGen !== this.speakGeneration) return;
                if (ev.type === 'chunk') {
                  const samples = pcm16Base64ToFloat32(ev.pcmBase64);
                  if (samples.length === 0) return;
                  duplexGotAudio = true;
                  activePcmSession.schedulePcm(samples, ev.sampleRate || 24000, 0);
                } else if (ev.type === 'done') {
                  const aborted = ev.error === 'ABORTED';
                  if (!aborted && !ev.ok && ev.error && isNonRetryableTtsError(ev.error)) {
                    const sig = this.getQwenKeySig(settings);
                    const wasOpen = this.qwenCircuitBrokenSig === sig;
                    this.qwenCircuitBrokenSig = sig;
                    this.qwenCircuitReason = ev.error;
                    if (!wasOpen) trippedCircuit = true;
                    circuitError = ev.error;
                  }
                  if (!ev.ok && !duplexGotAudio) {
                    failedStream = true;
                  }
                }
              },
            );
          }

          void duplexPromise.then((session) => {
            if (cancelled || failedStream || sessionGen !== this.speakGeneration) {
              session?.cancel();
              return;
            }
            if (session) {
              session.pushText(clean);
            } else {
              runPerSentenceWsStream(
                clean,
                currentIdx,
                overrideEmotion,
                overrideVoiceStyle,
                activeNoiseTier,
              );
            }
          });
          return;
        }

        runPerSentenceWsStream(clean, currentIdx, overrideEmotion, overrideVoiceStyle, activeNoiseTier);
        return;
      }

      // HTTP TTS / non-WS models: fetch + pre-decode audio buffer concurrently
      const targetEmotion = overrideEmotion ?? emotion;
      const suppressTags = resolveSegmentTagSuppression(
        currentIdx,
        clean,
        targetEmotion,
        activeNoiseTier,
      );
      const fetchAndDecodePromise = this.fetchOrCacheChunk(
        clean,
        targetEmotion,
        overrideVoiceStyle ?? voiceStyle,
        false,
        settings,
        suppressTags,
        activeNoiseTier,
      ).then(async (res) => {
        if (!res.ok || !res.audioDataUrl) return { res, decoded: null as AudioBuffer | null };
        const decoded = await this.decodeAudioDataUrl(res.audioDataUrl);
        return { res, decoded };
      });

      playbackChain = playbackChain.then(async () => {
        if (cancelled || failedStream || sessionGen !== this.speakGeneration) return;
        const { res, decoded } = await fetchAndDecodePromise;
        if (cancelled || sessionGen !== this.speakGeneration) return;
        if (res.ok && res.audioDataUrl) {
          if (decoded) {
            await this.playAudioBufferWithLipSync(decoded, settings.ttsVolume, sessionGen);
          } else {
            await this.playAudioDataUrlWithLipSync(res.audioDataUrl, settings.ttsVolume, sessionGen);
          }
        } else {
          if (res.trippedCircuit) {
            trippedCircuit = true;
            circuitError = res.error;
          }
          if (currentIdx === 0) {
            failedStream = true;
          }
        }
      });
    };

    const pushChunk = (text: string, mood?: EmotionId, style?: string, tier?: CompanionNoiseTier) => {
      for (const part of dynamic ? ePhrases(text) : [text]) pushSegment(part, mood, style, tier);
    };

    const cancel = () => {
      cancelled = true;
      for (const controller of speakerStreamControllers) {
        this.activeTtsStreamControllers.delete(controller);
        controller.abort();
      }
      speakerStreamControllers.clear();
      releaseDepth();
      if (duplexPromise) {
        void duplexPromise.then((session) => session?.cancel());
      }
      pcmSession?.dispose();
      pcmSession = null;
      if (started && sessionGen === this.speakGeneration) {
        this.stopSpeaking();
      }
    };

    const finish = async (
      finalFullText: string,
      consumedLength: number,
      finalEmotion?: EmotionId,
      finalVoiceStyle?: string,
      finalNoiseTier?: CompanionNoiseTier,
    ): Promise<{
      mode:
        | 'minimax_cached'
        | 'minimax_live'
        | 'qwen_cached'
        | 'qwen_live'
        | 'browser_tts'
        | 'visual_only'
        | 'muted';
      error?: string;
      trippedCircuit?: boolean;
      circuitOpen?: boolean;
    }> => {
      if (finalNoiseTier) activeNoiseTier = finalNoiseTier;
      try {
        if (muted() || cancelled) {
          return { mode: 'muted' };
        }

        if (dynamic && !started && !failedStream && canStreamTts()) {
          pushChunk(finalFullText, finalEmotion, finalVoiceStyle, finalNoiseTier);
          consumedLength = finalFullText.length;
        }
        if (!started || failedStream) {
          releaseDepth();
          if (duplexPromise) {
            void duplexPromise.then((session) => session?.cancel());
            duplexPromise = null;
          }
          pcmSession?.dispose();
          pcmSession = null;
          return this.speak({
            text: finalFullText,
            emotion: finalEmotion ?? emotion,
            voiceStyle: finalVoiceStyle ?? voiceStyle,
            noiseTier: activeNoiseTier,
            cacheable: false,
            settings,
            isGameFullscreen,
          });
        }

        const tail = extractUnspokenTail(finalFullText, consumedLength, spokenRawMergedNorm);
        if (sanitizeTextForNaturalTts(tail).length >= 2) {
          pushChunk(tail, finalEmotion, finalVoiceStyle);
        }

        if (duplexPromise) {
          const session = await duplexPromise;
          if (session && !cancelled && !failedStream) {
            session.finish();
            await session.done;
          }
        }

        await playbackChain;
        if (pcmSession) {
          pcmSession.flush();
          await pcmSession.waitForDrain();
          pcmSession.dispose();
          pcmSession = null;
        }

        if (failedStream) {
          releaseDepth();
          return this.speak({
            text: finalFullText,
            emotion: finalEmotion ?? emotion,
            voiceStyle: finalVoiceStyle ?? voiceStyle,
            noiseTier: activeNoiseTier,
            cacheable: false,
            settings,
            isGameFullscreen,
          });
        }

        return {
          mode: isMinimax ? 'minimax_live' : 'qwen_live',
          trippedCircuit,
          error: circuitError,
        };
      } finally {
        releaseDepth();
      }
    };

    return { pushChunk, cancel, finish };
  }

  /**
   * Play speech using configured TTS provider (MiniMax Speech 2.8 default or Qwen TTS fallback) with:
   * - Local preset audio cache (0ms playback for cached scenes)
   * - Automatic quota/auth circuit-breaker falling back to free local Windows/browser neural voice
   * - Sentence-chunked 1-ahead fetch + AudioBuffer pre-decode pipeline
   * - Real-time Web Audio AnalyserNode lip-sync
   */
  async speak(params: {
    text: string;
    emotion?: EmotionId;
    voiceStyle?: string;
    cacheable?: boolean;
    settings: UserSettings;
    isGameFullscreen?: boolean;
    noiseTier?: CompanionNoiseTier;
  }): Promise<{
    mode:
      | 'minimax_cached'
      | 'minimax_live'
      | 'qwen_cached'
      | 'qwen_live'
      | 'browser_tts'
      | 'visual_only'
      | 'muted';
    error?: string;
    trippedCircuit?: boolean;
    circuitOpen?: boolean;
  }> {
    const { text, emotion, voiceStyle, cacheable = false, settings, isGameFullscreen, noiseTier } =
      params;

    if (
      this.quickMuted ||
      !settings.ttsEnabled ||
      settings.ttsMuted ||
      (isGameFullscreen && settings.muteInGame)
    ) {
      return { mode: 'muted' };
    }

    this.stopSpeaking();
    const myGen = this.speakGeneration;

    const rawWhole = formatSpokenDeltaTextForTts(text, emotion ?? 'energetic');
    const isMinimax = (settings.ttsProvider ?? 'minimax') === 'minimax';
    const cleanWhole = isMinimax ? rawWhole : stripSpeechPerformanceTagsForQwen(rawWhole);
    if (!cleanWhole) return { mode: 'visual_only' };

    const offlineWholeHit = matchOfflineVoicePack(cleanWhole, settings);
    if (offlineWholeHit) {
      const offlineBuf = await this.loadOfflinePackBuffer(offlineWholeHit.assetUrl);
      if (myGen !== this.speakGeneration) {
        return { mode: 'muted' };
      }
      if (offlineBuf && offlineBuf.length > 0) {
        this.activePlaybackDepth += 1;
        try {
          await this.playAudioBufferWithLipSync(offlineBuf, settings.ttsVolume, myGen);
          return { mode: 'minimax_cached' };
        } finally {
          this.activePlaybackDepth = Math.max(0, this.activePlaybackDepth - 1);
        }
      }
    }

    const dynamic = !isMinimax && settings.ttsVoiceId === E_VOICE;
    const segments = dynamic ? ePhrases(cleanWhole) : [cleanWhole];
    const cacheWhole = cacheable && segments.length === 1;
    const firstSettings = isMinimax
      ? settings
      : pace(settings, segments[0] ?? cleanWhole, emotion, noiseTier);
    // For cacheable preset single-lines, check whole-line cache first for 0ms playback
    if (cacheWhole) {
      const wholeHit = await runtimeBridge.audioCacheGet(
        this.makeCacheKey(cleanWhole, emotion, firstSettings, false, noiseTier),
      );
      if (wholeHit) {
        this.activePlaybackDepth += 1;
        try {
          await this.playAudioDataUrlWithLipSync(wholeHit, settings.ttsVolume, myGen);
          return { mode: isMinimax ? 'minimax_cached' : 'qwen_cached' };
        } finally {
          this.activePlaybackDepth = Math.max(0, this.activePlaybackDepth - 1);
        }
      }
    }

    const chunks = dynamic ? segments : cacheable ? [cleanWhole] : splitIntoSpeakChunks(cleanWhole);
    if (chunks.length === 0) return { mode: 'visual_only' };

    const firstChunkSuppressTags = isMinimax
      ? this.resolveMinimaxTurnTagSuppression(cleanWhole, emotion, settings, noiseTier, cacheWhole)
      : false;

    // Kick off first chunk immediately; prefetch & pre-decode next chunk 1-ahead once first succeeds
    const firstRes = await this.fetchOrCacheChunk(
      chunks[0],
      emotion,
      voiceStyle,
      cacheWhole,
      firstSettings,
      firstChunkSuppressTags,
      noiseTier,
    );
    if (myGen !== this.speakGeneration) {
      return { mode: 'muted' };
    }

    if (firstRes.ok && firstRes.audioDataUrl) {
      this.activePlaybackDepth += 1;
      try {
        let currentAudioUrl: string | undefined = firstRes.audioDataUrl;
        let currentDecodedPromise: Promise<AudioBuffer | null> | null = this.decodeAudioDataUrl(
          firstRes.audioDataUrl,
        );

        for (let i = 0; i < chunks.length; i += 1) {
          if (myGen !== this.speakGeneration) break;
          const nextPrefetch =
            i + 1 < chunks.length
              ? this.fetchOrCacheChunk(
                  chunks[i + 1],
                  emotion,
                  voiceStyle,
                  false,
                  isMinimax ? settings : pace(settings, chunks[i + 1], emotion, noiseTier),
                  true,
                  noiseTier,
                ).then(
                  async (res) => ({
                    res,
                    decoded:
                      res.ok && res.audioDataUrl
                        ? await this.decodeAudioDataUrl(res.audioDataUrl)
                        : null,
                  }),
                )
              : null;

          if (currentAudioUrl) {
            const decoded = currentDecodedPromise ? await currentDecodedPromise : null;
            if (myGen !== this.speakGeneration) break;
            if (decoded) {
              await this.playAudioBufferWithLipSync(decoded, settings.ttsVolume, myGen);
            } else {
              await this.playAudioDataUrlWithLipSync(currentAudioUrl, settings.ttsVolume, myGen);
            }
          }

          if (!nextPrefetch || myGen !== this.speakGeneration) break;
          const nextChunk = await nextPrefetch;
          if (myGen !== this.speakGeneration) break;
          currentAudioUrl = nextChunk.res.ok ? nextChunk.res.audioDataUrl : undefined;
          currentDecodedPromise = nextChunk.decoded ? Promise.resolve(nextChunk.decoded) : null;
        }

        return {
          mode: firstRes.cached
            ? isMinimax
              ? 'minimax_cached'
              : 'qwen_cached'
            : isMinimax
              ? 'minimax_live'
              : 'qwen_live',
        };
      } finally {
        this.activePlaybackDepth = Math.max(0, this.activePlaybackDepth - 1);
      }
    }

    const isUnconfigured = firstRes.error === 'NO_API_KEY';
    const allowLocalFallback = settings.useBrowserSpeechFallback || Boolean(firstRes.circuitOpen);

    if (allowLocalFallback && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.speakWithBrowserSynthesis(
        cleanWhole,
        emotion,
        settings.ttsVolume,
        settings.ttsSpeechRate ?? 1.05,
        settings.ttsPitch ?? 1.0,
        settings.ttsStylePreset ?? 'lively',
      );
      return {
        mode: 'browser_tts',
        error: isUnconfigured ? undefined : firstRes.error,
        trippedCircuit: firstRes.trippedCircuit,
        circuitOpen: firstRes.circuitOpen,
      };
    }

    this.runVisualLipSyncPulse(text.length);
    return {
      mode: 'visual_only',
      error: isUnconfigured ? undefined : firstRes.error,
      trippedCircuit: firstRes.trippedCircuit,
      circuitOpen: firstRes.circuitOpen,
    };
  }

  private async playAudioBufferWithLipSync(
    audioBuffer: AudioBuffer,
    volume: number,
    generation: number,
  ): Promise<void> {
    if (generation !== this.speakGeneration) return;
    const ctx = this.getOrResumeAudioCtx();
    if (!ctx) return;

    await new Promise<void>((resolve) => {
      if (generation !== this.speakGeneration) {
        resolve();
        return;
      }
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;

      const gainNode = ctx.createGain();
      gainNode.gain.value = Math.max(0, Math.min(1, volume));

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      source.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(ctx.destination);

      this.currentSource = source;
      const timeData = new Uint8Array(analyser.fftSize);
      let smoothedAmp = 0;

      const updateMouth = () => {
        if (this.currentSource !== source || generation !== this.speakGeneration) return;
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const rawAmp = Math.min(1, rms * 4.2);
        smoothedAmp = smoothedAmp * 0.42 + rawAmp * 0.58;
        this.emitLipSync(smoothedAmp, true);
        this.rafId = requestAnimationFrame(updateMouth);
      };

      source.onended = () => {
        if (this.currentSource === source) {
          this.currentSource = null;
          if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
          }
          this.emitLipSync(0, false);
        }
        resolve();
      };

      source.start(0);
      this.rafId = requestAnimationFrame(updateMouth);
    });
  }

  private async playAudioDataUrlWithLipSync(
    dataUrl: string,
    volume: number,
    generation: number,
  ): Promise<void> {
    if (generation !== this.speakGeneration) return;
    try {
      const audioBuffer = await this.decodeAudioDataUrl(dataUrl);
      if (!audioBuffer || generation !== this.speakGeneration) return;
      await this.playAudioBufferWithLipSync(audioBuffer, volume, generation);
    } catch {
      if (generation !== this.speakGeneration) return;
      await new Promise<void>((resolve) => {
        const audio = new Audio(dataUrl);
        audio.volume = Math.max(0, Math.min(1, volume));
        this.currentAudioEl = audio;
        this.runVisualLipSyncPulse(28, false);
        audio.onended = () => {
          this.emitLipSync(0, false);
          resolve();
        };
        audio.onerror = () => {
          this.emitLipSync(0, false);
          resolve();
        };
        audio.play().catch(() => resolve());
      });
    }
  }

  private speakWithBrowserSynthesis(
    text: string,
    emotion: EmotionId | undefined,
    volume: number,
    speechRate = 1.05,
    speechPitch = 1.0,
    stylePreset: 'natural' | 'lively' | 'cool' | 'sweet' = 'natural',
  ) {
    const cleanText = stripSpeechPerformanceTagsForQwen(text) || text;
    try {
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'zh-CN';
      utter.volume = Math.max(0, Math.min(1, volume));
      try {
        const voices = window.speechSynthesis.getVoices?.() || [];
        const zhVoices = voices.filter((v) => /zh[-_]?cn|cmn/i.test(v.lang));
        const preferred =
          zhVoices.find((v) => /xiaoxiao|晓晓/i.test(v.name)) ||
          zhVoices.find((v) => /xiaoyi|晓伊/i.test(v.name)) ||
          zhVoices.find((v) => /huihui|yaoyao|tingting|meijia|female|女/i.test(v.name)) ||
          zhVoices[0];
        if (preferred) {
          utter.voice = preferred;
        }
      } catch {
        // ignore voice enumeration errors
      }
      const rateMul = Math.max(0.8, Math.min(1.18, speechRate || 1.05));
      const presetRateBias =
        stylePreset === 'lively' ? 1.03 : stylePreset === 'cool' ? 0.96 : 1.0;
      const presetPitchBias =
        stylePreset === 'cool' ? 0.94 : stylePreset === 'sweet' ? 1.04 : stylePreset === 'lively' ? 1.02 : 1.0;
      const basePitch = Math.max(0.85, Math.min(1.15, speechPitch || 1.0)) * presetPitchBias;

      let emoRate = 1.0;
      let emoPitch = 1.0;
      if (emotion === 'ecstatic' || emotion === 'excited') {
        emoRate = 1.03;
        emoPitch = 1.02;
      } else if (emotion === 'sad' || emotion === 'sleepy' || emotion === 'worried') {
        emoRate = 0.95;
        emoPitch = 0.98;
      } else if (emotion === 'annoyed') {
        emoRate = 1.02;
        emoPitch = 1.01;
      }

      utter.rate = Math.max(0.8, Math.min(1.18, emoRate * rateMul * presetRateBias));
      utter.pitch = Math.max(0.8, Math.min(1.2, emoPitch * basePitch));

      utter.onstart = () => this.runVisualLipSyncPulse(cleanText.length, false);
      utter.onend = () => this.stopSpeaking();
      utter.onerror = () => this.stopSpeaking();
      window.speechSynthesis.speak(utter);
    } catch {
      this.runVisualLipSyncPulse(cleanText.length);
    }
  }

  private runVisualLipSyncPulse(charCount: number, autoEnd = true) {
    const durationMs = Math.min(4500, Math.max(1200, charCount * 75));
    const start = Date.now();
    let tick = 0;
    this.simTimer = window.setInterval(() => {
      tick += 1;
      const elapsed = Date.now() - start;
      if (autoEnd && elapsed >= durationMs) {
        if (this.simTimer !== null) {
          window.clearInterval(this.simTimer);
          this.simTimer = null;
        }
        this.emitLipSync(0, false);
        return;
      }
      const wave = Math.abs(Math.sin(tick * 0.95)) * 0.72 + (tick % 3 === 0 ? 0.2 : 0.08);
      this.emitLipSync(Math.min(1, wave), true);
    }, 85);
  }

  private async releaseRecordingResources() {
    if (this.recWorkletNode) {
      try {
        this.recWorkletNode.disconnect();
      } catch {
        // ignore
      }
      this.recWorkletNode = null;
    }
    if (this.recLegacyNode) {
      try {
        this.recLegacyNode.disconnect();
      } catch {
        // ignore
      }
      this.recLegacyNode = null;
    }
    if (this.recMuteNode) {
      try {
        this.recMuteNode.disconnect();
      } catch {
        // ignore
      }
      this.recMuteNode = null;
    }
    if (this.recAudioCtx) {
      await this.recAudioCtx.close().catch(() => {});
      this.recAudioCtx = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) track.stop();
      this.mediaStream = null;
    }
  }

  /**
   * Push-to-Talk microphone capture using modern AudioWorkletNode (with ScriptProcessor fallback).
   */
  async startPttRecording(preferredDeviceId?: string): Promise<{ ok: boolean; error?: string }> {
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: '当前环境不支持麦克风录音，请使用文字输入。' };
    }
    await this.releaseRecordingResources();
    try {
      const cleanDevice = preferredDeviceId?.trim();
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(cleanDevice ? { deviceId: { ideal: cleanDevice } } : {}),
        },
      });
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      this.recAudioCtx = new AudioContextCtor({ sampleRate: 16000 });
      this.recSampleRate = this.recAudioCtx.sampleRate;
      const source = this.recAudioCtx.createMediaStreamSource(this.mediaStream);
      const silentSink = this.recAudioCtx.createGain();
      silentSink.gain.value = 0;
      silentSink.connect(this.recAudioCtx.destination);
      this.recMuteNode = silentSink;
      this.recChunks = [];

      if (this.recAudioCtx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        const blob = new Blob([PCM_CAPTURE_WORKLET_CODE], { type: 'application/javascript' });
        const moduleUrl = URL.createObjectURL(blob);
        try {
          await this.recAudioCtx.audioWorklet.addModule(moduleUrl);
          this.recWorkletNode = new AudioWorkletNode(this.recAudioCtx, 'hackclaw-pcm-capture');
          this.recWorkletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
            if (ev.data && ev.data.length > 0) {
              this.recChunks.push(new Float32Array(ev.data));
            }
          };
          source.connect(this.recWorkletNode);
          this.recWorkletNode.connect(silentSink);
          return { ok: true };
        } finally {
          URL.revokeObjectURL(moduleUrl);
        }
      }

      // Legacy fallback for older webviews without AudioWorklet
      this.recLegacyNode = this.recAudioCtx.createScriptProcessor(4096, 1, 1);
      this.recLegacyNode.onaudioprocess = (ev) => {
        const input = ev.inputBuffer.getChannelData(0);
        this.recChunks.push(new Float32Array(input));
      };
      source.connect(this.recLegacyNode);
      this.recLegacyNode.connect(silentSink);
      return { ok: true };
    } catch (err) {
      await this.releaseRecordingResources();
      this.recChunks = [];
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `无法打开麦克风：${msg}` };
    }
  }

  async transcribePcmChunks(
    chunks: Float32Array[],
    sampleRate: number,
    settings: UserSettings,
  ): Promise<{ ok: boolean; text?: string; error?: string }> {
    if (!chunks || chunks.length === 0) {
      return { ok: false, error: '未采集到有效语音' };
    }
    const wavBase64 = encodeFloat32ChunksToWavBase64(chunks, sampleRate);
    const res = await runtimeBridge.transcribeQwenAsr({
      audioBase64: wavBase64,
      mimeType: 'audio/wav',
      hotwords: DELTA_FORCE_ASR_HOTWORDS,
      settings: {
        qwenVoiceProfile: settings.qwenVoiceProfile,
        dashscopeApiKey: settings.dashscopeApiKey,
        dashscopeTokenPlanApiKey: settings.dashscopeTokenPlanApiKey,
        dashscopeRegion: settings.dashscopeRegion,
        dashscopeCustomUrl: settings.dashscopeCustomUrl,
        asrModel: settings.asrModel,
      },
    });
    if (!res.ok && res.error === 'NO_API_KEY') {
      const targetHint =
        (settings.qwenVoiceProfile || 'train_30_plan') === 'train_30_plan'
          ? '3.0 套餐 Key (sk-sp-...)'
          : '3.1 按量 Key (sk-ws-...)';
      return {
        ok: false,
        error: `请先在「设置 → 千问语音」中填写${targetHint}（或配置环境变量）以启用 Qwen ASR。`,
      };
    }
    return res;
  }

  async stopPttAndTranscribe(settings: UserSettings): Promise<{ ok: boolean; text?: string; error?: string }> {
    try {
      await this.releaseRecordingResources();

      if (this.recChunks.length === 0) {
        return { ok: false, error: '未采集到有效语音，请按住按钮说话 1 秒以上。' };
      }

      const chunks = this.recChunks;
      this.recChunks = [];
      return await this.transcribePcmChunks(chunks, this.recSampleRate, settings);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}

export function encodeFloat32ChunksToWavBase64(chunks: Float32Array[], sampleRate: number): string {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  const buffer = new ArrayBuffer(44 + merged.length * 2);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + merged.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, merged.length * 2, true);

  let samplePos = 44;
  for (let i = 0; i < merged.length; i++) {
    const clamped = Math.max(-1, Math.min(1, merged[i]));
    view.setInt16(samplePos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    samplePos += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export const voiceEngine = new VoiceEngine();
