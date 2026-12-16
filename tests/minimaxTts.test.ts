import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CompanionNoiseTier, EmotionId } from '../shared/types';
import {
  MINIMAX_DELTA_PRONUNCIATION_DICT,
  MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS,
  ParalinguisticTagCooldown,
  buildMinimaxT2aRequestBody,
  callMinimaxTts,
  callMinimaxTtsStream,
  formatTextForMinimaxSpeech,
  mapEmotionToMinimax,
  resetMinimaxTagCooldown,
  resolveMinimaxPitchSemitones,
  resolveMinimaxSpeed,
  resolveMinimaxTtsModel,
} from '../shared/aiClient';
import {
  E_VOICE,
  normalizeTtsModelForKey,
  normalizeTtsVoiceForModel,
} from '../shared/qwenProfile';
import {
  MINIMAX_TAG_COOLDOWN_TURNS,
  detectParalinguisticTagCooldown,
  stripSpeechPerformanceTagsForDisplay,
  stripSpeechPerformanceTagsForQwen,
} from '../shared/speechTags';
import { isNonRetryableTtsError, isQuotaExhaustedTtsError } from '../shared/ttsError';
import { buildHackclawSystemPrompt } from '../src/data/persona';
import { DEFAULT_SLANG_DICTIONARY } from '../src/data/slang';
import { DEFAULT_SETTINGS, createEmptyDailyMemory } from '../src/services/defaults';
import { detectFirstSentence } from '../src/services/orchestrator';
import {
  buildTtsCacheKey,
  extractNextStreamableSentence,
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
    expect(DEFAULT_SETTINGS.minimaxVoiceId).toBe('Chinese (Mandarin)_Crisp_Girl');
    expect(DEFAULT_SETTINGS.ttsVoiceId).toBe(E_VOICE);
  });

  it('never resets MiniMax model or voice back to Qwen defaults in normalizeTts helpers', () => {
    expect(normalizeTtsModelForKey('speech-2.8-hd', 'sk-sp-tokenplan-key')).toBe('speech-2.8-hd');
    expect(normalizeTtsModelForKey('speech-2.8-turbo', 'sk-sp-tokenplan-key', 'minimax')).toBe(
      'speech-2.8-turbo',
    );
    expect(normalizeTtsModelForKey('', 'sk-sp-tokenplan-key', 'minimax')).toBe('speech-2.8-hd');

    expect(normalizeTtsVoiceForModel('Chinese (Mandarin)_Crisp_Girl', 'speech-2.8-hd')).toBe(
      'Chinese (Mandarin)_Crisp_Girl',
    );
    expect(
      normalizeTtsVoiceForModel('custom_minimax_voice_01', 'qwen-audio-3.0-tts-plus', 'minimax'),
    ).toBe('custom_minimax_voice_01');
    expect(normalizeTtsVoiceForModel('', 'speech-2.8-hd', 'minimax')).toBe(
      'Chinese (Mandarin)_Crisp_Girl',
    );
  });

  it('routes S1_combat_brief to speech-2.8-turbo when speech-2.8-hd is active', () => {
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S1_combat_brief')).toBe('speech-2.8-turbo');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S2_loot_highlight')).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', 'S4_lobby_chat')).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-hd', undefined)).toBe('speech-2.8-hd');
    expect(resolveMinimaxTtsModel('speech-2.8-turbo', 'S4_lobby_chat')).toBe('speech-2.8-turbo');
  });

  it('omits forced emotion labels across all 14 emotions for natural text-driven intonation', () => {
    expect(MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS).not.toContain('whisper');
    expect(MINIMAX_SPEECH_28_SUPPORTED_EMOTIONS).not.toContain('fluent');

    for (const emotion of ALL_EMOTIONS) {
      expect(mapEmotionToMinimax(emotion, true)).toBeUndefined();
      expect(mapEmotionToMinimax(emotion, false)).toBeUndefined();

      const body = buildMinimaxT2aRequestBody({
        text: '走，看看这把大坝怎么说。',
        emotion,
        settings: DEFAULT_SETTINGS,
      });
      expect('emotion' in body.voice_setting).toBe(false);
    }
  });

  it('applies +1 semitone base pitch and faster conversational speed while honoring bounds', () => {
    for (const emotion of ALL_EMOTIONS) {
      expect(resolveMinimaxPitchSemitones(emotion, 1.0)).toBe(1);
      for (const pitchMul of [0.5, 0.85, 0.94, 1.0, 1.06, 1.15, 1.5]) {
        const pitch = resolveMinimaxPitchSemitones(emotion, pitchMul);
        expect(Number.isInteger(pitch)).toBe(true);
        expect(pitch).toBeGreaterThanOrEqual(-2);
        expect(pitch).toBeLessThanOrEqual(2);
      }
      for (const tier of ALL_TIERS) {
        for (const rateMul of [0.5, 0.85, 1.0, 1.05, 1.18, 2.0]) {
          const speed = resolveMinimaxSpeed(emotion, rateMul, tier);
          expect(speed).toBeGreaterThanOrEqual(0.96);
          expect(speed).toBeLessThanOrEqual(1.15);
        }
      }
    }

    expect(resolveMinimaxPitchSemitones('ecstatic', 1.15)).toBe(2);
    expect(resolveMinimaxPitchSemitones('sad', 0.85)).toBe(-2);
    expect(Object.is(resolveMinimaxPitchSemitones('happy', 0.94), 0)).toBe(true);
    expect(resolveMinimaxSpeed('energetic', 1.0, 'S4_lobby_chat')).toBe(1.06);
    expect(resolveMinimaxSpeed('energetic', 1.0, 'S1_combat_brief')).toBe(1.1);
    expect(resolveMinimaxSpeed('smug', DEFAULT_SETTINGS.ttsSpeechRate, 'S4_lobby_chat')).toBe(1.08);
  });

  it('builds t2a_v2 payload with exclude_aggregated_audio, 24kHz PCM, pronunciation dict, and zero Qwen/auto tags', () => {
    const body = buildMinimaxT2aRequestBody({
      text: '[gasp]长弓溪谷特勤处等会儿…我先架枪！',
      emotion: 'ecstatic',
      noiseTier: 'S2_loot_highlight',
      settings: {
        ...DEFAULT_SETTINGS,
        minimaxModel: 'speech-2.8-hd',
        minimaxVoiceId: 'Chinese (Mandarin)_Crisp_Girl',
        ttsPitch: 1.0,
        ttsSpeechRate: 1.0,
      },
    });

    expect(body.model).toBe('speech-2.8-hd');
    expect(body.voice_setting.voice_id).toBe('Chinese (Mandarin)_Crisp_Girl');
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
    expect(body.text).toBe('长弓溪谷特勤处等会儿<#0.35#>我先架枪！');
    expect(body.text).not.toMatch(/\[(gasp|giggles|excited|whispers|sighing|snorts)\]/i);

    const combatBody = buildMinimaxT2aRequestBody({
      text: '右后楼梯两个(snorts)，先封烟！',
      emotion: 'annoyed',
      noiseTier: 'S1_combat_brief',
      settings: DEFAULT_SETTINGS,
    });
    expect(combatBody.model).toBe('speech-2.8-turbo');
    expect(combatBody.text).toBe('右后楼梯两个，先封烟！');
  });

  it('converts mid-sentence ellipsis to <#0.35#>, avoids auto-injecting tags, and strips Qwen [tags]', () => {
    expect(formatTextForMinimaxSpeech('等会儿…先别冲', 'energetic')).toBe('等会儿<#0.35#>先别冲');
    expect(formatTextForMinimaxSpeech('那个……我看一眼包…', 'sad')).toBe(
      '那个<#0.35#>我看一眼包…',
    );
    expect(formatTextForMinimaxSpeech('(chuckle)哈哈这把赚麻了', 'smug')).toBe(
      '(chuckle)哈哈这把赚麻了',
    );
    expect(formatTextForMinimaxSpeech('[giggles]摸到金表啦', 'happy')).toBe('摸到金表啦');
    expect(formatTextForMinimaxSpeech('别老戳我啦', 'annoyed')).toBe('别老戳我啦');
    expect(formatTextForMinimaxSpeech('这把出大红了', 'ecstatic')).toBe('这把出大红了');
    expect(formatTextForMinimaxSpeech('右后楼梯两个(chuckle)，先封烟', 'happy', false)).toBe(
      '右后楼梯两个，先封烟',
    );
    expect(formatTextForMinimaxSpeech('a…<#0.35#>b', 'energetic')).toBe('a<#0.35#>b');
  });

  it('relaxes smoothLowEmotionPausesForTts and keeps <#0.35#> and native tags safe through sanitizeTextForNaturalTts', () => {
    const smoothed = smoothLowEmotionPausesForTts('等会儿…先去普坝，摸两把吧～', 'energetic');
    expect(smoothed).toContain('等会儿…先去普坝');
    expect(formatTextForMinimaxSpeech(smoothed, 'happy')).toBe('等会儿<#0.35#>先去普坝摸两把吧');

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

    expect(hdKey).toContain('minimax|speech-2.8-hd|Chinese (Mandarin)_Crisp_Girl|ecstatic|r1.05|p1|');
    expect(turboKey).toContain(
      'minimax|speech-2.8-turbo|Chinese (Mandarin)_Crisp_Girl|ecstatic|r1.05|p1|',
    );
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

  it('enforces 3-turn cooldown across consecutive LLM inline tags without auto-prepending', () => {
    expect(MINIMAX_TAG_COOLDOWN_TURNS).toBe(3);

    // Plain prose never receives auto-prepended interjection tags
    const plainCooldown = new ParalinguisticTagCooldown(3);
    expect(formatTextForMinimaxSpeech('纯文本没有气口词。', 'ecstatic', true, plainCooldown)).toBe(
      '纯文本没有气口词。',
    );

    const cooldown = new ParalinguisticTagCooldown(3);
    const t1 = formatTextForMinimaxSpeech('这把稳了(chuckle)，直接去撤离点。', 'happy', true, cooldown);
    expect(t1).toContain('(chuckle)');
    expect(t1.match(/\(chuckle\)/g)?.length ?? 0).toBe(1);

    const t2 = formatTextForMinimaxSpeech('前面箱子(sighs)我先摸一下。', 'happy', true, cooldown);
    expect(t2).toBe('前面箱子我先摸一下。');

    const t3 = formatTextForMinimaxSpeech('包里装满了(chuckle)，走吧。', 'happy', true, cooldown);
    expect(t3).toBe('包里装满了，走吧。');

    const t4 = formatTextForMinimaxSpeech('哈哈，今天手感真不错(chuckle)！', 'happy', true, cooldown);
    expect(t4).toContain('(chuckle)');
  });

  it('enforces server-side cooldown across consecutive callMinimaxTtsStream calls with LLM tags', async () => {
    resetMinimaxTagCooldown();
    const prevFetch = globalThis.fetch;
    const prevKey = process.env.MINIMAX_API_KEY;
    process.env.MINIMAX_API_KEY = 'test-minimax-key';

    const sentTexts: string[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof init?.body === 'string') {
        const parsed = JSON.parse(init.body) as { text?: string };
        sentTexts.push(parsed.text ?? '');
      }
      const sseBody =
        'data: {"data":{"audio":"00000000","status":1},"base_resp":{"status_code":0,"status_msg":"success"}}\n\n' +
        'data: {"data":{"audio":"","status":2},"base_resp":{"status_code":0,"status_msg":"success"}}\n\n';
      return new Response(sseBody, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof fetch;

    try {
      const payloads = [
        '刚开局手感不错呀(chuckle)。',
        '再摸个保险箱试试(chuckle)。',
        '这局稳得很(chuckle)，继续走。',
      ];
      for (const text of payloads) {
        const events: string[] = [];
        await callMinimaxTtsStream(
          {
            text,
            emotion: 'happy',
            suppressEmotionTags: undefined,
            settings: {
              ...DEFAULT_SETTINGS,
              ttsProvider: 'minimax',
              minimaxModel: 'speech-2.8-hd',
              minimaxVoiceId: 'Chinese (Mandarin)_Crisp_Girl',
            },
          },
          (ev) => events.push(ev.type),
        );
        expect(events).toContain('chunk');
        expect(events).toContain('done');
      }

      expect(sentTexts).toHaveLength(3);
      expect(sentTexts[0]).toContain('(chuckle)');
      expect(sentTexts[1]).not.toContain('(chuckle)');
      expect(sentTexts[2]).not.toContain('(chuckle)');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey !== undefined) {
        process.env.MINIMAX_API_KEY = prevKey;
      } else {
        delete process.env.MINIMAX_API_KEY;
      }
      resetMinimaxTagCooldown();
    }
  });

  it('strips performance tags for display/streaming and converts pauses for Qwen', () => {
    expect(stripSpeechPerformanceTagsForDisplay('等会儿<#0.35#>我看看(chuckle)这包不错')).toBe(
      '等会儿…我看看这包不错',
    );
    expect(stripSpeechPerformanceTagsForDisplay('等会儿<#0.', true)).toBe('等会儿');
    expect(stripSpeechPerformanceTagsForDisplay('等会儿(chuc', true)).toBe('等会儿');

    const qwenText = stripSpeechPerformanceTagsForQwen('等会儿<#0.35#>我看看(chuckle)这包不错');
    expect(qwenText).toBe('等会儿，我看看这包不错');
    expect(qwenText).not.toContain('(chuckle)');
    expect(qwenText).not.toContain('<#0.35#>');
  });

  it('preserves valid LLM tags, clamps pause durations, and deduplicates multiple paren tags', () => {
    const kept = formatTextForMinimaxSpeech('等会儿<#0.4#>让我看看(chuckle)好东西。', 'happy', true);
    expect(kept).toContain('<#0.4#>');
    expect(kept).toContain('(chuckle)');

    const clamped = formatTextForMinimaxSpeech('快停<#9.5#>等等<#0.02#>好了。', 'quiet', true);
    expect(clamped).toContain('<#1#>');
    expect(clamped).toContain('<#0.15#>');
    expect(clamped).not.toContain('<#9.5#>');
    expect(clamped).not.toContain('<#0.02#>');

    const deduped = formatTextForMinimaxSpeech('哎呀(chuckle)真行(sighs)算了。', 'smug', true);
    const parenTags = deduped.match(/\([a-z-]+\)/gi) ?? [];
    expect(parenTags).toHaveLength(1);
    expect(parenTags[0]).toBe('(chuckle)');
  });

  it('includes MiniMax choreography rules only for minimax provider and injects cooldown note', () => {
    expect(detectParalinguisticTagCooldown(['(chuckle)这把赚麻了'])).toEqual({
      inCooldown: true,
      recentHits: 1,
    });

    const minimaxPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, ttsProvider: 'minimax' },
      activeScene: 'in_game',
      activeEmotion: 'happy',
      battleMemory: createEmptyDailyMemory(),
      userText: '这把去哪摸金',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentAssistantTtsTexts: ['(chuckle)这把赚麻了'],
    });
    expect(minimaxPrompt).toContain('MiniMax Speech 2.8');
    expect(minimaxPrompt).toContain('<#0.3#>');
    expect(minimaxPrompt).toContain('气口标签冷却');

    const qwenPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, ttsProvider: 'qwen' },
      activeScene: 'in_game',
      activeEmotion: 'happy',
      battleMemory: createEmptyDailyMemory(),
      userText: '这把去哪摸金',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
    });
    expect(qwenPrompt).not.toContain('MiniMax Speech 2.8');
    expect(qwenPrompt).not.toContain('<#0.3#>');
  });

  it('waits for visible sentence length rather than splitting prematurely on tags', () => {
    expect(detectFirstSentence('(chuckle)嗨！')).toBeNull();
    const first = detectFirstSentence('(chuckle)等会儿，我先帮你架着点位！再往前推。');
    expect(first).not.toBeNull();
    expect(first!.sentence).toContain('(chuckle)等会儿，我先帮你架着点位！');

    expect(extractNextStreamableSentence('(chuckle)嗨！', 0)).toBeNull();
    const next = extractNextStreamableSentence('(chuckle)等会儿，我先帮你架着点位！再往前推。', 0);
    expect(next).not.toBeNull();
    expect(next!.sentence).toContain('(chuckle)等会儿，我先帮你架着点位！');
  });

  it('enforces 3-turn cooldown inside VoiceEngine.resolveMinimaxTurnTagSuppression even with consecutive inline tags', async () => {
    const { voiceEngine } = await import('../src/services/voiceEngine');
    voiceEngine.resetMinimaxTagCooldown();

    const settings = { ...DEFAULT_SETTINGS, ttsProvider: 'minimax' as const };
    // Turn 1 with tag: allowed (suppress = false)
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('这把稳了(chuckle)，先摸保险。', 'happy', settings, 'S4_lobby_chat')).toBe(false);
    // Turn 2 with tag: suppressed (suppress = true)
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('前面箱子(gasps)出大红了！', 'ecstatic', settings, 'S2_loot_highlight')).toBe(true);
    // Turn 3 with tag: still in cooldown (suppress = true)
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('包里装满了(sighs)，走吧。', 'sad', settings, 'S4_lobby_chat')).toBe(true);
    // Turn 4 with tag: 3 turns elapsed, allowed again (suppress = false)
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('撤出来了(chuckle)美滋滋！', 'happy', settings, 'S3_settlement')).toBe(false);

    // Plain prose never consumes cooldown turns once cooled down
    voiceEngine.resetMinimaxTagCooldown();
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('大坝今天密码0713。', 'ecstatic', settings, 'S4_lobby_chat')).toBe(true);
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('哇(gasps)非洲之心！', 'ecstatic', settings, 'S2_loot_highlight')).toBe(false);

    // Combat brief / disabled emotion always suppresses
    voiceEngine.resetMinimaxTagCooldown();
    expect(voiceEngine.resolveMinimaxTurnTagSuppression('小心(gasps)楼梯！', 'ecstatic', settings, 'S1_combat_brief')).toBe(true);
    voiceEngine.resetMinimaxTagCooldown();
    expect(
      voiceEngine.resolveMinimaxTurnTagSuppression(
        '小心(gasps)楼梯！',
        'ecstatic',
        { ...settings, ttsEnableEmotionInstruction: false },
        'S4_lobby_chat',
      ),
    ).toBe(true);
  });

  it('propagates mid-stream MiniMax SSE business errors even after partial audio chunks arrive', async () => {
    const prevKey = process.env.MINIMAX_API_KEY;
    delete process.env.MINIMAX_API_KEY;
    try {
      const encoder = new TextEncoder();
      const partialHex = Buffer.from([0x10, 0x20, 0x30, 0x40]).toString('hex');
      const ssePayload = [
        `data: ${JSON.stringify({ data: { audio: partialHex, status: 1 }, base_resp: { status_code: 0 } })}\n\n`,
        `data: ${JSON.stringify({ data: null, base_resp: { status_code: 1008, status_msg: 'insufficient balance' } })}\n\n`,
      ].join('');

      const fetchMock = vi.fn().mockResolvedValue(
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
      vi.stubGlobal('fetch', fetchMock);

      const events: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callMinimaxTtsStream(
        {
          text: '这局先撤了。',
          settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'mm-key' },
        },
        (ev) => events.push(ev),
      );

      expect(events.some((e) => e.type === 'chunk')).toBe(true);
      const done = events[events.length - 1];
      expect(done.type).toBe('done');
      expect(done.ok).toBe(false);
      expect(done.error).toContain('[1008]');
      expect(isQuotaExhaustedTtsError(done.error)).toBe(true);
      expect(isNonRetryableTtsError(done.error)).toBe(true);
    } finally {
      if (prevKey !== undefined) {
        process.env.MINIMAX_API_KEY = prevKey;
      } else {
        delete process.env.MINIMAX_API_KEY;
      }
    }
  });

  it('aborts upstream HTTP fetch and reader immediately when AbortSignal triggers on MiniMax TTS and Hy4 chat streams', async () => {
    const { callHy4FlashChatStream } = await import('../shared/aiClient');
    const prevMinimax = process.env.MINIMAX_API_KEY;
    delete process.env.MINIMAX_API_KEY;

    try {
      // 1. Pre-aborted signal never fires fetch
      const neverFetch = vi.fn();
      vi.stubGlobal('fetch', neverFetch);
      const preAborted = new AbortController();
      preAborted.abort();

      const mmPreEvents: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callMinimaxTtsStream(
        { text: '测试取消', settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'mm-key' } },
        (ev) => mmPreEvents.push(ev),
        preAborted.signal,
      );
      expect(neverFetch).not.toHaveBeenCalled();
      expect(mmPreEvents[mmPreEvents.length - 1]).toEqual({ type: 'done', ok: false, error: 'ABORTED' });

      const chatPreEvents: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callHy4FlashChatStream(
        {
          messages: [{ role: 'user', content: '你好' }],
          settings: {
            llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
            llmApiKey: 'th-test-key',
            llmModel: 'hy4-flash',
            disableThinking: true,
            dashscopeApiKey: '',
            dashscopeRegion: 'beijing',
            dashscopeCustomUrl: '',
          },
        },
        (ev) => chatPreEvents.push(ev),
        preAborted.signal,
      );
      expect(neverFetch).not.toHaveBeenCalled();
      expect(chatPreEvents[chatPreEvents.length - 1]).toEqual({
        type: 'done',
        ok: false,
        error: 'ABORTED',
      });

      // 2. Mid-stream abort cancels both fetch signal / reader and stops retry
      let fetchSignalRef: AbortSignal | undefined;
      const slowFetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        fetchSignalRef = init?.signal ?? undefined;
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ data: { audio: '10203040', status: 1 }, base_resp: { status_code: 0 } })}\n\n`,
              ),
            );
            init?.signal?.addEventListener('abort', () => {
              try {
                controller.error(new DOMException('Aborted', 'AbortError'));
              } catch {
                // ignore if already closed
              }
            });
          },
        });
        return Promise.resolve(
          new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
        );
      });
      vi.stubGlobal('fetch', slowFetchMock);

      const midAbort = new AbortController();
      const midEvents: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callMinimaxTtsStream(
        { text: '正在播报时闭麦', settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'mm-key' } },
        (ev) => {
          midEvents.push(ev);
          if (ev.type === 'chunk') {
            midAbort.abort();
          }
        },
        midAbort.signal,
      );

      expect(slowFetchMock).toHaveBeenCalledTimes(1);
      expect(fetchSignalRef?.aborted).toBe(true);
      expect(midEvents[midEvents.length - 1]).toEqual({ type: 'done', ok: false, error: 'ABORTED' });

      // 3. Internal timeout/abort (when external signal is NOT aborted) must report real error, not ABORTED
      const activeExternal = new AbortController();
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'AbortError')),
      );
      const timeoutEvents: Array<{ type: string; ok?: boolean; error?: string }> = [];
      await callMinimaxTtsStream(
        { text: '超时测试', settings: { ...DEFAULT_SETTINGS, minimaxApiKey: 'mm-key' } },
        (ev) => timeoutEvents.push(ev),
        activeExternal.signal,
      );
      const timeoutDone = timeoutEvents[timeoutEvents.length - 1];
      expect(timeoutDone.ok).toBe(false);
      expect(timeoutDone.error).toContain('MiniMax TTS 请求异常');
      expect(timeoutDone.error).not.toBe('ABORTED');
    } finally {
      if (prevMinimax !== undefined) {
        process.env.MINIMAX_API_KEY = prevMinimax;
      } else {
        delete process.env.MINIMAX_API_KEY;
      }
    }
  });
});
