import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CompanionNoiseTier, EmotionId } from '../shared/types';
import {
  MINIMAX_DELTA_PRONUNCIATION_DICT,
  MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS,
  buildMinimaxT2aRequestBody,
  callMinimaxTts,
  callMinimaxTtsStream,
  formatTextForMinimaxSpeech,
  mapEmotionToMinimax,
  resolveMinimaxPitchSemitones,
  resolveMinimaxSpeed,
  resolveMinimaxTtsModel,
} from '../shared/aiClient';
import {
  E_VOICE,
  normalizeTtsModelForKey,
  normalizeTtsVoiceForModel,
} from '../shared/qwenProfile';
import { isNonRetryableTtsError, isQuotaExhaustedTtsError } from '../shared/ttsError';
import { DEFAULT_SETTINGS } from '../src/services/defaults';
import {
  buildTtsCacheKey,
  formatSpokenDeltaTextForTts,
  sanitizeTextForNaturalTts,
  smoothLowEmotionPausesForTts,
} from '../src/services/voiceEngine';

const ALL_EMOTIONS: EmotionId[] = [
  'energetic',
  'smug',
  'excited',
  'quiet',
  'happy',
  'ecstatic',
  'sad',
  'worried',
  'empathetic',
  'caring',
  'sleepy',
  'bored',
  'annoyed',
  'expectant',
];

const ALL_TIERS: CompanionNoiseTier[] = [
  'S0_silent',
  'S1_combat_brief',
  'S2_loot_highlight',
  'S3_settlement',
  'S4_lobby_chat',
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MiniMax speech-2.8-hd Default Integration & Protocol Compliance', () => {
  it('sets MiniMax speech-2.8-hd as default TTS provider while preserving E_VOICE Qwen fallback', () => {
    expect(DEFAULT_SETTINGS.ttsProvider).toBe('minimax');
    expect(DEFAULT_SETTINGS.minimaxBaseUrl).toBe('https://api.minimaxi.com');
    expect(DEFAULT_SETTINGS.minimaxModel).toBe('speech-2.8-hd');
    expect(DEFAULT_SETTINGS.minimaxVoiceId).toBe('female-shaonv');
    expect(DEFAULT_SETTINGS.ttsVoiceId).toBe(E_VOICE);
  });

  it('never resets MiniMax model or voice back to Qwen defaults in normalizeTts helpers', () => {
    expect(normalizeTtsModelForKey('speech-2.8-hd', 'sk-sp-tokenplan-key')).toBe('speech-2.8-hd');
    expect(normalizeTtsModelForKey('speech-2.8-turbo', 'sk-sp-tokenplan-key', 'minimax')).toBe(
      'speech-2.8-turbo',
    );
    expect(normalizeTtsModelForKey('', 'sk-sp-tokenplan-key', 'minimax')).toBe('speech-2.8-hd');

    expect(normalizeTtsVoiceForModel('female-shaonv', 'speech-2.8-hd')).toBe('female-shaonv');
    expect(
      normalizeTtsVoiceForModel('custom_minimax_voice_01', 'qwen-audio-3.0-tts-plus', 'minimax'),
    ).toBe('custom_minimax_voice_01');
    expect(normalizeTtsVoiceForModel('', 'speech-2.8-hd', 'minimax')).toBe('female-shaonv');
  });

  it('routes S1_combat_brief to speech-2.8-turbo when speech-2.8-hd is active', () => {
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S1_combat_brief')).toBe('speech-2.8-turbo');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S2_loot_highlight')).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S4_lobby_chat')).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', undefined)).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-turbo', 'S4_lobby_chat')).toBe('speech-2.8-turbo');
  });

  it('maps all 14 emotions cleanly without whisper or fluent and omits neutral ones', () => {
    const expected: Record<EmotionId, string | undefined> = {
      ecstatic: 'surprised',
      excited: 'happy',
      happy: 'happy',
      sad: 'sad',
      empathetic: 'sad',
      annoyed: 'angry',
      worried: 'fearful',
      quiet: 'calm',
      sleepy: 'calm',
      smug: undefined,
      energetic: undefined,
      caring: undefined,
      bored: undefined,
      expectant: undefined,
    };

    for (const emotion of ALL_EMOTIONS) {
      const mapped = mapEmotionToMinimax(emotion, true);
      expect(mapped).toBe(expected[emotion]);
      expect(mapped).not.toBe('whisper');
      expect(mapped).not.toBe('fluent');
      if (mapped !== undefined) {
        expect(MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS).toContain(mapped);
      }

      const body = buildMinimaxT2aRequestBody({
        text: '走，看看这把大坝怎么说。',
        emotion,
        settings: DEFAULT_SETTINGS,
      });
      if (expected[emotion]) {
        expect(body.voice_setting.emotion).toBe(expected[emotion]);
      } else {
        expect('emotion' in body.voice_setting).toBe(false);
      }
      expect(String(body.voice_setting.emotion ?? '')).not.toMatch(/whisper|fluent/i);
    }
  });

  it('computes integer semitone pitch in [-2, 2] and bounded speed in [0.94, 1.06]', () => {
    expect(Object.is(resolveMinimaxPitchSemitones('energetic', 1.0), 0)).toBe(true);
    expect(resolveMinimaxPitchSemitones('ecstatic', 1.0)).toBe(1);
    expect(resolveMinimaxPitchSemitones('sad', 1.0)).toBe(-1);
    expect(resolveMinimaxPitchSemitones('sleepy', 1.0)).toBe(-1);
    expect(resolveMinimaxPitchSemitones('quiet', 1.0)).toBe(-1);

    for (const emotion of ALL_EMOTIONS) {
      for (const pitchMul of [0.5, 0.85, 0.94, 1.0, 1.06, 1.15, 1.5]) {
        const pitch = resolveMinimaxPitchSemitones(emotion, pitchMul);
        expect(Number.isInteger(pitch)).toBe(true);
        expect(pitch).toBeGreaterThanOrEqual(-2);
        expect(pitch).toBeLessThanOrEqual(2);
      }
      for (const tier of ALL_TIERS) {
        for (const rateMul of [0.5, 0.85, 1.0, 1.05, 1.18, 2.0]) {
          const speed = resolveMinimaxSpeed(emotion, rateMul, tier);
          expect(speed).toBeGreaterThanOrEqual(0.94);
          expect(speed).toBeLessThanOrEqual(1.06);
        }
      }
    }
  });

  it('builds t2a_v2 payload with exclude_aggregated_audio, 24kHz PCM, pronunciation dict, and zero Qwen tags', () => {
    const body = buildMinimaxT2aRequestBody({
      text: '[gasp]长弓溪谷特勤处等会儿…我先架枪！',
      emotion: 'ecstatic',
      noiseTier: 'S2_loot_highlight',
      settings: {
        ...DEFAULT_SETTINGS,
        minimaxModel: 'speech-2.8-hd',
        minimaxVoiceId: 'female-shaonv',
        ttsPitch: 1.0,
        ttsSpeechRate: 1.0,
      },
    });

    expect(body.model).toBe('speech-2.8-hd');
    expect(body.stream).toBe(true);
    expect(body.stream_options).toEqual({ exclude_aggregated_audio: true });
    expect(body.output_format).toBe('hex');
    expect(body.audio_setting).toEqual({
      format: 'pcm',
      sample_rate: 24000,
      channel: 1,
    });
    expect(body.text_normalization_mode).toBe('basic');
    expect(body.pronunciation_dict.tone).toEqual(MINIMAX_DELTA_PRONUNCIATION_DICT);
    expect(body.pronunciation_dict.tone).toContain('长弓/(chang2)(gong1)');
    expect(body.text).toBe('(gasps)长弓溪谷特勤处等会儿<#0.35#>我先架枪！');
    expect(body.text).not.toMatch(/\[(gasp|giggles|excited|whispers|sighing|snorts)\]/i);

    const combatBody = buildMinimaxT2aRequestBody({
      text: '右后楼梯两个，先封烟！',
      emotion: 'annoyed',
      noiseTier: 'S1_combat_brief',
      settings: DEFAULT_SETTINGS,
    });
    expect(combatBody.model).toBe('speech-2.8-turbo');
    expect(combatBody.text).toBe('右后楼梯两个，先封烟！');
  });

  it('converts mid-sentence ellipsis to <#0.35#> and applies restrained native tags without duplicating or keeping Qwen [tags]', () => {
    expect(formatTextForMinimaxSpeech('等会儿…先别冲', 'energetic')).toBe('等会儿<#0.35#>先别冲');
    expect(formatTextForMinimaxSpeech('那个……我看一眼包…', 'sad')).toBe(
      '(sighs)那个<#0.35#>我看一眼包…',
    );
    expect(formatTextForMinimaxSpeech('(chuckle)哈哈这把赚麻了', 'smug')).toBe(
      '(chuckle)哈哈这把赚麻了',
    );
    expect(formatTextForMinimaxSpeech('[giggles]摸到金表啦', 'happy')).toBe(
      '(chuckle)摸到金表啦',
    );
    expect(formatTextForMinimaxSpeech('别老戳我啦', 'annoyed')).toBe('(snorts)别老戳我啦');
    expect(formatTextForMinimaxSpeech('这把出大红了', 'ecstatic')).toBe('(gasps)这把出大红了');
    expect(formatTextForMinimaxSpeech('a…<#0.35#>b', 'energetic')).toBe('a<#0.35#>b');
  });

  it('relaxes smoothLowEmotionPausesForTts and keeps <#0.35#> and native tags safe through sanitizeTextForNaturalTts', () => {
    const smoothed = smoothLowEmotionPausesForTts('等会儿…先去普坝，摸两把吧～', 'energetic');
    expect(smoothed).toContain('等会儿…先去普坝');
    expect(formatTextForMinimaxSpeech(smoothed, 'happy')).toBe(
      '(chuckle)等会儿<#0.35#>先去普坝摸两把吧',
    );

    expect(sanitizeTextForNaturalTts('(gasps)卧槽<#0.35#>出大红了！')).toBe(
      '(gasps)卧槽<#0.35#>出大红了！',
    );
    expect(formatSpokenDeltaTextForTts('那个…大坝今天密码是0713', 'energetic')).toContain('那个…大坝');
  });

  it('builds cache keys containing provider, model, voice, emotion, speed, and pitch', () => {
    const hdKey = buildTtsCacheKey('开打', 'ecstatic', DEFAULT_SETTINGS, false, 'S2_loot_highlight');
    const turboKey = buildTtsCacheKey('开打', 'ecstatic', DEFAULT_SETTINGS, false, 'S1_combat_brief');
    const qwenKey = buildTtsCacheKey(
      '开打',
      'ecstatic',
      { ...DEFAULT_SETTINGS, ttsProvider: 'qwen' },
      false,
      'S2_loot_highlight',
    );

    expect(hdKey).toContain('minimax|speech-2.8-hd|female-shaonv|ecstatic|r1.05|p1|');
    expect(turboKey).toContain('minimax|speech-2.8-turbo|female-shaonv|ecstatic|r1.05|p1|');
    expect(qwenKey).toContain(`qwen|${DEFAULT_SETTINGS.ttsModel}|${E_VOICE}|ecstatic|r1.05|p1|`);
    expect(hdKey).not.toBe(turboKey);
    expect(hdKey).not.toBe(qwenKey);
  });

  it('streams SSE hex chunks to 24kHz PCM, skips null/status===2 duplicates, and catches business errors', async () => {
    const prevKey = process.env.MINIMAX_API_KEY;
    delete process.env.MINIMAX_API_KEY;
    try {
      const pcmChunk1 = Buffer.from([0x10, 0x20, 0x30, 0x40]);
      const pcmChunk2 = Buffer.from([0x50, 0x60]);
      const hex1 = pcmChunk1.toString('hex'); // 10203040
      const hex2 = pcmChunk2.toString('hex'); // 5060
      const aggregatedHex = Buffer.concat([pcmChunk1, pcmChunk2]).toString('hex');

      const encoder = new TextEncoder();
      const ssePayload = [
        `data: ${JSON.stringify({ data: null, base_resp: { status_code: 0, status_msg: 'success' } })}\n\n`,
        `data: ${JSON.stringify({ data: { audio: hex1.slice(0, 5), status: 1 }, base_resp: { status_code: 0 } })}\n\n`,
        `data: ${JSON.stringify({ data: { audio: hex1.slice(5) + hex2, status: 1 }, base_resp: { status_code: 0 } })}\n\n`,
        `data: ${JSON.stringify({ data: { audio: '', status: 2 }, base_resp: { status_code: 0 } })}\n\n`,
        // Even if proxy returns status===2 aggregated audio, anti-replay guard must skip it
        `data: ${JSON.stringify({ data: { audio: aggregatedHex, status: 2 }, base_resp: { status_code: 0 } })}\n\n`,
      ].join('');

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(ssePayload));
              controller.close();
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const events: Array<{ type: string; pcmBase64?: string; sampleRate?: number; ok?: boolean }> = [];
      await callMinimaxTtsStream(
        {
          text: '等会儿…准备撤离！',
          emotion: 'happy',
          settings: {
            ...DEFAULT_SETTINGS,
            minimaxApiKey: 'mm-secret-test',
          },
        },
        (ev) => events.push(ev),
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.minimaxi.com/v1/t2a_v2');
      expect((init as RequestInit).method).toBe('POST');
      expect((init as RequestInit).headers).toMatchObject({
        Authorization: 'Bearer mm-secret-test',
      });

      const chunkEvents = events.filter((e) => e.type === 'chunk');
      const combinedPcm = Buffer.concat(
        chunkEvents.map((c) => Buffer.from(c.pcmBase64!, 'base64')),
      );
      expect(combinedPcm.equals(Buffer.concat([pcmChunk1, pcmChunk2]))).toBe(true);
      expect(chunkEvents[0].sampleRate).toBe(24000);
      expect(events[events.length - 1]).toEqual({ type: 'done', ok: true, error: undefined });

      // Non-streaming wrapper wraps PCM in valid 24kHz mono WAV data URL
      fetchMock.mockResolvedValueOnce(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(ssePayload));
              controller.close();
            },
          }),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        ),
      );
      const wavRes = await callMinimaxTts({
        text: '测试音频头',
        settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'mm-secret-test' },
      });
      expect(wavRes.ok).toBe(true);
      expect(wavRes.audioDataUrl?.startsWith('data:audio/wav;base64,')).toBe(true);
      const wavBuf = Buffer.from(wavRes.audioDataUrl!.split(',')[1], 'base64');
      expect(wavBuf.toString('ascii', 0, 4)).toBe('RIFF');
      expect(wavBuf.readUInt32LE(24)).toBe(24000);
      expect(wavBuf.subarray(44).equals(Buffer.concat([pcmChunk1, pcmChunk2]))).toBe(true);

      // Business error code in base_resp
      fetchMock.mockResolvedValueOnce(
        new Response(
          `data: ${JSON.stringify({ data: null, base_resp: { status_code: 1004, status_msg: 'login fail' } })}\n\n`,
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        ),
      );
      const errEvents: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callMinimaxTtsStream(
        {
          text: '鉴权失败测试',
          settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'bad-key' },
        },
        (ev) => errEvents.push(ev),
      );
      const doneErr = errEvents[errEvents.length - 1];
      expect(doneErr.ok).toBe(false);
      expect(doneErr.error).toContain('1004');
      expect(isNonRetryableTtsError(doneErr.error)).toBe(true);
      expect(isNonRetryableTtsError('MiniMax TTS 失败: [1008] insufficient balance')).toBe(true);
      expect(isQuotaExhaustedTtsError('MiniMax TTS 失败: [1008] insufficient balance')).toBe(true);
    } finally {
      if (prevKey !== undefined) {
        process.env.MINIMAX_API_KEY = prevKey;
      } else {
        delete process.env.MINIMAX_API_KEY;
      }
    }
  });
});
