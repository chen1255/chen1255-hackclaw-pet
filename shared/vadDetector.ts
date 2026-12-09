/**
 * Zero-dependency adaptive energy + zero-crossing Voice Activity Detector (VAD)
 * for hands-free voice wake, mechanical-keyboard rejection, barge-in interruption,
 * and automatic screenshot attachment heuristics.
 */

import type { VadTelemetry } from './types';

export type VadSensitivity = 'low' | 'normal' | 'high';

export type VadEvent =
  | { type: 'speech_start' }
  | { type: 'barge_in' }
  | { type: 'speech_end'; chunks: Float32Array[]; durationMs: number };

interface SensitivityProfile {
  minRms: number;
  snrMul: number;
  bargeInMinRms: number;
}

const SENSITIVITY_PROFILES: Record<VadSensitivity, SensitivityProfile> = {
  high: { minRms: 0.012, snrMul: 2.2, bargeInMinRms: 0.042 },
  normal: { minRms: 0.018, snrMul: 2.6, bargeInMinRms: 0.052 },
  low: { minRms: 0.028, snrMul: 3.1, bargeInMinRms: 0.068 },
};

const FRAME_MS = 30;
const PRE_ROLL_FRAMES = 10; // 300ms
const ONSET_FRAMES = 6; // 180ms (rejects <100ms keyboard clicks)
const BARGE_IN_FRAMES = 8; // 240ms
const HANGOVER_FRAMES = 26; // 780ms
const POST_SPEECH_GUARD_FRAMES = 14; // 420ms echo tail guard after TTS finishes
const MIN_UTTERANCE_MS = 420;
const MAX_UTTERANCE_MS = 12000;

export class AdaptiveVoiceDetector {
  private readonly sampleRate: number;
  private readonly frameSamples: number;
  private sensitivity: VadSensitivity;
  private allowBargeIn: boolean;
  private thresholdScale = 1.0;
  private lastRms = 0;

  private pending = new Float32Array(0);
  private noiseFloor = 0.008;
  private preRoll: Float32Array[] = [];
  private candidateFrames: Float32Array[] = [];
  private activeFrames: Float32Array[] = [];

  private state: 'idle' | 'speaking' = 'idle';
  private speechStreak = 0;
  private bargeInStreak = 0;
  private silenceStreak = 0;
  private postSpeechGuardFrames = 0;
  private wasAssistantSpeaking = false;

  constructor(
    sampleRate = 16000,
    sensitivity: VadSensitivity = 'normal',
    allowBargeIn = true,
    thresholdScale = 1.0,
  ) {
    this.sampleRate = Math.max(8000, Math.round(sampleRate));
    this.frameSamples = Math.round((this.sampleRate * FRAME_MS) / 1000);
    this.sensitivity = sensitivity;
    this.allowBargeIn = allowBargeIn;
    this.setThresholdScale(thresholdScale);
  }

  setSensitivity(s: VadSensitivity) {
    this.sensitivity = s;
  }

  setAllowBargeIn(enabled: boolean) {
    this.allowBargeIn = enabled;
  }

  setThresholdScale(scale: number) {
    if (!Number.isFinite(scale)) {
      this.thresholdScale = 1.0;
      return;
    }
    this.thresholdScale = Math.max(0.65, Math.min(1.8, scale));
  }

  calibrateNoiseFloor(floorRms: number) {
    if (!Number.isFinite(floorRms)) return;
    this.noiseFloor = Math.max(0.003, Math.min(0.045, floorRms));
    this.speechStreak = 0;
    this.bargeInStreak = 0;
  }

  getSpeechThreshold(): number {
    const profile = SENSITIVITY_PROFILES[this.sensitivity];
    return Math.max(
      profile.minRms * this.thresholdScale,
      this.noiseFloor * profile.snrMul * this.thresholdScale,
    );
  }

  getBargeInThreshold(): number {
    const profile = SENSITIVITY_PROFILES[this.sensitivity];
    return Math.max(
      profile.bargeInMinRms * this.thresholdScale,
      this.noiseFloor * 4.2 * this.thresholdScale,
    );
  }

  getTelemetry(source: 'hands_free' | 'mic_test' = 'hands_free'): VadTelemetry {
    return {
      rms: this.lastRms,
      noiseFloor: this.noiseFloor,
      speechThreshold: this.getSpeechThreshold(),
      bargeInThreshold: this.getBargeInThreshold(),
      isSpeaking: this.state === 'speaking',
      source,
    };
  }

  reset() {
    this.pending = new Float32Array(0);
    this.noiseFloor = 0.008;
    this.lastRms = 0;
    this.preRoll = [];
    this.candidateFrames = [];
    this.activeFrames = [];
    this.state = 'idle';
    this.speechStreak = 0;
    this.bargeInStreak = 0;
    this.silenceStreak = 0;
    this.postSpeechGuardFrames = 0;
    this.wasAssistantSpeaking = false;
  }

  push(pcm: Float32Array, isAssistantSpeaking: boolean): VadEvent[] {
    const events: VadEvent[] = [];
    if (!pcm || pcm.length === 0) return events;

    const combined = new Float32Array(this.pending.length + pcm.length);
    combined.set(this.pending, 0);
    combined.set(pcm, this.pending.length);

    let offset = 0;
    while (offset + this.frameSamples <= combined.length) {
      const frame = combined.slice(offset, offset + this.frameSamples);
      offset += this.frameSamples;
      this.processFrame(frame, isAssistantSpeaking, events);
    }

    this.pending = combined.slice(offset);
    return events;
  }

  private computeFrameStats(frame: Float32Array): { rms: number; zcr: number } {
    let sumSq = 0;
    let crossings = 0;
    let prevSign = frame[0] >= 0;
    for (let i = 0; i < frame.length; i += 1) {
      const v = frame[i];
      sumSq += v * v;
      if (i > 0) {
        const sign = v >= 0;
        if (sign !== prevSign) {
          crossings += 1;
          prevSign = sign;
        }
      }
    }
    return {
      rms: Math.sqrt(sumSq / frame.length),
      zcr: crossings / Math.max(1, frame.length - 1),
    };
  }

  private processFrame(frame: Float32Array, isAssistantSpeaking: boolean, events: VadEvent[]) {
    if (this.wasAssistantSpeaking && !isAssistantSpeaking) {
      this.postSpeechGuardFrames = POST_SPEECH_GUARD_FRAMES;
      this.speechStreak = 0;
      this.bargeInStreak = 0;
      this.candidateFrames = [];
      this.preRoll = [];
    }
    this.wasAssistantSpeaking = isAssistantSpeaking;

    const { rms, zcr } = this.computeFrameStats(frame);
    this.lastRms = rms;
    const zcrValid = zcr >= 0.012 && zcr <= 0.36;
    const speechThreshold = this.getSpeechThreshold();
    const isSpeech = rms >= speechThreshold && zcrValid;

    if (this.state === 'idle') {
      if (!isSpeech && !isAssistantSpeaking) {
        this.noiseFloor = Math.max(0.003, Math.min(0.045, this.noiseFloor * 0.96 + rms * 0.04));
      }

      if (isAssistantSpeaking) {
        if (!this.allowBargeIn) {
          this.bargeInStreak = 0;
          this.candidateFrames = [];
          this.preRoll = [];
          return;
        }
        const isBargeFrame = rms >= this.getBargeInThreshold() && zcrValid;
        if (isBargeFrame) {
          this.bargeInStreak += 1;
          this.candidateFrames.push(frame);
          if (this.bargeInStreak >= BARGE_IN_FRAMES) {
            this.state = 'speaking';
            this.silenceStreak = 0;
            this.speechStreak = 0;
            this.bargeInStreak = 0;
            this.activeFrames = [...this.preRoll, ...this.candidateFrames];
            this.candidateFrames = [];
            this.preRoll = [];
            events.push({ type: 'barge_in' });
            events.push({ type: 'speech_start' });
          }
        } else {
          this.bargeInStreak = 0;
          this.candidateFrames = [];
          this.pushPreRoll(frame);
        }
        return;
      }

      if (this.postSpeechGuardFrames > 0) {
        this.postSpeechGuardFrames -= 1;
        this.speechStreak = 0;
        this.bargeInStreak = 0;
        this.candidateFrames = [];
        this.preRoll = [];
        return;
      }

      this.bargeInStreak = 0;
      if (isSpeech) {
        this.speechStreak += 1;
        this.candidateFrames.push(frame);
        if (this.speechStreak >= ONSET_FRAMES) {
          this.state = 'speaking';
          this.silenceStreak = 0;
          this.speechStreak = 0;
          this.activeFrames = [...this.preRoll, ...this.candidateFrames];
          this.candidateFrames = [];
          this.preRoll = [];
          events.push({ type: 'speech_start' });
        }
      } else {
        if (this.candidateFrames.length > 0) {
          for (const f of this.candidateFrames) this.pushPreRoll(f);
          this.candidateFrames = [];
        }
        this.speechStreak = 0;
        this.pushPreRoll(frame);
      }
      return;
    }

    // state === 'speaking'
    this.activeFrames.push(frame);
    if (isSpeech) {
      this.silenceStreak = 0;
    } else {
      this.silenceStreak += 1;
    }

    const totalMs = this.activeFrames.length * FRAME_MS;
    if (this.silenceStreak >= HANGOVER_FRAMES || totalMs >= MAX_UTTERANCE_MS) {
      const keepCount =
        this.silenceStreak >= HANGOVER_FRAMES
          ? Math.max(1, this.activeFrames.length - (HANGOVER_FRAMES - 6))
          : this.activeFrames.length;
      const kept = this.activeFrames.slice(0, keepCount);
      const durationMs = kept.length * FRAME_MS;

      this.state = 'idle';
      this.activeFrames = [];
      this.silenceStreak = 0;
      this.speechStreak = 0;
      this.bargeInStreak = 0;
      this.candidateFrames = [];
      this.preRoll = [];

      if (durationMs >= MIN_UTTERANCE_MS) {
        events.push({ type: 'speech_end', chunks: kept, durationMs });
      }
    }
  }

  private pushPreRoll(frame: Float32Array) {
    this.preRoll.push(frame);
    if (this.preRoll.length > PRE_ROLL_FRAMES) {
      this.preRoll.shift();
    }
  }
}

export function parseCustomWakeWords(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,，、;；\s]+/)) {
    const token = part.trim();
    if (token.length < 2 || token.length > 16) continue;
    const key = token.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(token);
      if (out.length >= 12) break;
    }
  }
  return out;
}

export function matchesWakeWord(text: string, customWakeWords?: string[]): boolean {
  if (/(?:小麦|骇爪|麦晓雯|小迈|海爪|骇抓)/.test(text)) {
    return true;
  }
  if (!customWakeWords || customWakeWords.length === 0) {
    return false;
  }
  const lower = text.toLowerCase();
  return customWakeWords.some((w) => {
    const clean = w.trim().toLowerCase();
    return clean.length > 0 && lower.includes(clean);
  });
}

export function shouldAttachScreenForUtterance(text: string): boolean {
  return /(?:看|画面|屏幕|这把|出红|大红|金条|非洲之心|呼吸机|笔记本|撤离|死了|倒了|老六|箱子|保险箱|包里|背包|安全箱|多少钱|值不值|哪里|怎么打|啥东西|这是啥|快看)/.test(
    text,
  );
}
