import { describe, expect, it, vi } from 'vitest';

import { describeRoute, routeScene } from '../src/services/sceneRouter';
import {
  detectFirstSentence,
  isPassiveUnreadableReply,
  runStreamingRound,
  sendHackclawMessage,
} from '../src/services/orchestrator';
import { runtimeBridge } from '../src/services/bridge';
import type { DailyBattleMemory } from '@shared/types';

const calmMemory: DailyBattleMemory = {
  date: '2026-12-11',
  extractions: 2,
  redLoots: 1,
  deaths: 0,
  consecutiveDeaths: 0,
  heavyLosses: 0,
  records: [],
};

const fragileMemory: DailyBattleMemory = {
  ...calmMemory,
  deaths: 3,
  consecutiveDeaths: 3,
  heavyLosses: 2,
};

describe('sceneRouter 四类场景前置路由', () => {
  it('局内报点 → combat_brief，并下发极简硬配置', () => {
    const route = routeScene({
      scene: 'in_game',
      userText: '倒了倒了，等拉救我',
      battleMemory: calmMemory,
      isGameFullscreen: true,
    });
    expect(route.category).toBe('combat_brief');
    expect(route.maxTokens).toBe(120);
    expect(route.injectMemes).toBe(false);
    expect(route.memeCount).toBe(0);
    expect(route.injectLongTermMemory).toBe(false);
    expect(route.exampleCount).toBe(1);
    expect(route.exampleMaxChars).toBe(28);
    expect(route.allowFollowUpQuestion).toBe(false);
  });

  it('结算/出大红 → settlement_emotion：挂战报、2 组示范 + 1 条热梗', () => {
    const route = routeScene({
      scene: 'red_loot',
      userText: '卧槽真出了非洲之心',
      battleMemory: calmMemory,
    });
    expect(route.category).toBe('settlement_emotion');
    expect(route.injectMatchReport).toBe(true);
    expect(route.exampleCount).toBe(2);
    expect(route.injectMemes).toBe(true);
    expect(route.memeCount).toBe(1);
    expect(route.firstSentenceShort).toBe(true);
  });

  it('连跪/重亏 → isFragile=true 且热梗强制「先损后拉」', () => {
    const route = routeScene({
      scene: 'kia',
      userText: '又白给了，心态崩了',
      battleMemory: fragileMemory,
    });
    expect(route.category).toBe('settlement_emotion');
    expect(route.isFragile).toBe(true);
    expect(route.preferMemeStyle).toBe('roast_then_lift');
  });

  it('查密码/改枪/地图 → intel_query：保留工具与地图知识，放宽 max_tokens', () => {
    const route = routeScene({
      scene: 'greeting',
      userText: '长弓溪谷列车撤离怎么拉闸？M4 怎么改',
      battleMemory: calmMemory,
    });
    expect(route.category).toBe('intel_query');
    expect(route.maxTokens).toBe(480);
    expect(route.injectMapKnowledge).toBe(true);
    expect(route.allowFollowUpQuestion).toBe(false);
  });

  it('复合句「又白给了，顺便问下 M4 怎么改」必须归 intel_query（先给准确结论）', () => {
    const route = routeScene({
      scene: 'kia',
      userText: '又白给了，顺便问下 M4 怎么改',
      battleMemory: fragileMemory,
    });
    expect(route.category).toBe('intel_query');
    expect(route.injectMapKnowledge).toBe(true);
    expect(route.scores.intel_query).toBe(9);
    expect(route.scores.settlement_emotion).toBe(8);
    expect(route.scores.intel_query).toBeGreaterThan(route.scores.settlement_emotion);
  });

  it('大厅闲聊 → lobby_chat：全开热梗 + 长期记忆 + 3 组示范，允许反问', () => {
    const route = routeScene({
      scene: 'greeting',
      userText: '来了来了，刚上线',
      battleMemory: calmMemory,
    });
    expect(route.category).toBe('lobby_chat');
    expect(route.injectMemes).toBe(true);
    expect(route.memeCount).toBe(2);
    expect(route.injectLongTermMemory).toBe(true);
    expect(route.exampleCount).toBe(3);
    expect(route.allowFollowUpQuestion).toBe(true);
  });

  it('结算截图视觉模式优先归 settlement_emotion', () => {
    const route = routeScene({
      scene: 'greeting',
      userText: '（检测到疑似对局结算画面）',
      visionMode: 'settlement',
      battleMemory: calmMemory,
    });
    expect(route.category).toBe('settlement_emotion');
  });

  it('describeRoute 输出可验收的参数摘要', () => {
    const route = routeScene({ scene: 'in_game', userText: '架枪', battleMemory: calmMemory });
    const summary = describeRoute(route);
    expect(summary).toContain('路由=combat_brief');
    expect(summary).toContain('max_tokens=120');
    expect(summary).toContain('热梗=关');
    expect(summary).toContain('反问=禁止');
  });
});

describe('Prompt Cache 前缀稳定性', () => {
  it('4 类路由下静态人设与规则前缀完全一致（只改动态段）', async () => {
    const { buildHackclawSystemPrompt } = await import('../src/data/persona');
    const { DEFAULT_SETTINGS, createEmptyDailyMemory } = await import('../src/services/defaults');

    const base = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting' as const,
      activeEmotion: 'energetic' as const,
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText: '来了来了，刚上线',
      slangDictionary: [],
    };
    const inputs = [
      { scene: 'in_game' as const, userText: '倒了，等拉' },
      { scene: 'red_loot' as const, userText: '卧槽真出了' },
      { scene: 'greeting' as const, userText: 'M4 怎么改' },
      { scene: 'greeting' as const, userText: '来了来了' },
    ];
    const prefixes = inputs.map((input) => {
      const route = routeScene({ scene: input.scene, userText: input.userText, battleMemory: calmMemory });
      const prompt = buildHackclawSystemPrompt({ ...base, ...input, route });
      const idx = prompt.indexOf('【当前上下文】');
      expect(idx).toBeGreaterThan(0);
      return prompt.slice(0, idx);
    });

    // 四类路由的稳定前缀必须逐字相同，才能命中 hy4-flash 的 Prompt Cache
    for (const prefix of prefixes) {
      expect(prefix).toBe(prefixes[0]);
    }
    // 首句抢播引导已写进稳定前缀（固定文本，不随轮次变化）
    expect(prefixes[0]).toContain('首句抢播');
  });
});

describe('流式首句抢播', () => {
  it('detectFirstSentence 只在攒够一句时返回', () => {
    expect(detectFirstSentence('卧槽')).toBeNull();
    expect(detectFirstSentence('卧槽真出了？')).toEqual({
      sentence: '卧槽真出了？',
      nextConsumed: 6,
    });
    // 逗号太短不切
    expect(detectFirstSentence('行，又扶贫了？')).toEqual({
      sentence: '行，又扶贫了？',
      nextConsumed: 7,
    });
  });

  it('JSON 还没吐完就回调首句，且记录耗时', async () => {
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S3_settlement","silent":false,"emotion":"ecstatic","action_id":"cheer_coins","text":"卧槽真出了？这波血赚，赶紧塞安全箱。","need_tts":true}';
      // 逐字符推送：首句在 text 尚未完整时就应该触发
      for (const ch of full) {
        onEvent({ type: 'delta', content: ch } as never);
      }
      onEvent({ type: 'done', ok: true, message: { role: 'assistant', content: full } } as never);
    };

    const onFirstSentence = vi.fn();
    try {
      await runStreamingRound(
        { messages: [], settings: {} as never, enableTools: false },
        undefined,
        { onFirstSentence, requestStartedAt: performance.now() },
      );
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }

    expect(onFirstSentence).toHaveBeenCalledTimes(1);
    const [sentence, meta] = onFirstSentence.mock.calls[0];
    expect(sentence).toBe('卧槽真出了？');
    expect(meta.nextConsumed).toBe(6);
    expect(typeof meta.elapsedMs).toBe('number');
    expect(meta.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('silent:true 时不抢播', async () => {
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}';
      for (const ch of full) onEvent({ type: 'delta', content: ch } as never);
      onEvent({ type: 'done', ok: true, message: { role: 'assistant', content: full } } as never);
    };

    const onFirstSentence = vi.fn();
    try {
      await runStreamingRound(
        { messages: [], settings: {} as never, enableTools: false },
        undefined,
        { onFirstSentence, requestStartedAt: performance.now() },
      );
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
    expect(onFirstSentence).not.toHaveBeenCalled();
  });

  it('need_tts:false 时事后回调打断（协议里 need_tts 排在 text 之后）', async () => {
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S4_lobby_chat","silent":false,"emotion":"happy","action_id":"wave","text":"行，又扶贫了？","need_tts":false}';
      for (const ch of full) onEvent({ type: 'delta', content: ch } as never);
      onEvent({ type: 'done', ok: true, message: { role: 'assistant', content: full } } as never);
    };

    const onTtsDisabled = vi.fn();
    try {
      await runStreamingRound(
        { messages: [], settings: {} as never, enableTools: false },
        undefined,
        { onTtsDisabled, requestStartedAt: performance.now() },
      );
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
    expect(onTtsDisabled).toHaveBeenCalled();
  });
});

describe('全局一键闭麦', () => {
  it('setQuickMuted 立即生效并可恢复', async () => {
    const { voiceEngine } = await import('../src/services/voiceEngine');
    const { DEFAULT_SETTINGS } = await import('../src/services/defaults');
    expect(voiceEngine.isQuickMuted()).toBe(false);

    voiceEngine.setQuickMuted(true);
    expect(voiceEngine.isQuickMuted()).toBe(true);

    // 闭麦期间 speak 直接返回 muted，不合成
    const res = await voiceEngine.speak({
      text: '这句不该被播出来',
      emotion: 'happy',
      settings: { ...DEFAULT_SETTINGS, ttsEnabled: true, ttsMuted: false, muteInGame: false },
    });
    expect(res.mode).toBe('muted');

    voiceEngine.setQuickMuted(false);
    expect(voiceEngine.isQuickMuted()).toBe(false);
  });

  it('闭麦期间流式分句一律不入队', async () => {
    const { voiceEngine } = await import('../src/services/voiceEngine');
    const { DEFAULT_SETTINGS } = await import('../src/services/defaults');
    voiceEngine.setQuickMuted(true);
    const speaker = voiceEngine.createStreamSpeaker({
      settings: { ...DEFAULT_SETTINGS, ttsEnabled: true, ttsMuted: false, muteInGame: false },
    });
    // 不抛错、不合成
    speaker.pushChunk('这句不该播', 'happy', undefined);
    const result = await speaker.finish('这句不该播', 0, 'happy', undefined);
    expect(result.mode).toBe('muted');
    voiceEngine.setQuickMuted(false);
  });

  it('记录首句进入 TTS 的耗时', async () => {
    const { voiceEngine } = await import('../src/services/voiceEngine');
    voiceEngine.recordFirstChunkLatency(187);
    expect(voiceEngine.getLastFirstChunkLatency()).toBe(187);
  });
});

describe('被动看屏/结算模糊画面静默过滤', () => {
  it('isPassiveUnreadableReply 能识别看不清/先不下结论/画面模糊话术并放行正常点评', () => {
    expect(isPassiveUnreadableReply('看不清结算页，先不下结论。是绿撤还是红淘汰？')).toBe(true);
    expect(isPassiveUnreadableReply('画面太暗看不清，无法判断是不是撤离了')).toBe(true);
    expect(isPassiveUnreadableReply('太糊了，先不做评价')).toBe(true);
    expect(isPassiveUnreadableReply('绿撤出来了，这一把带出八十万！')).toBe(false);
    expect(isPassiveUnreadableReply('摸出个大红坦克模型，赶紧塞安全箱！')).toBe(false);
  });

  it('settlement 被动识别吐出“看不清结算页”时强制静默、不抢播 TTS 并回调 onTtsDisabled', async () => {
    const { DEFAULT_SETTINGS, createEmptyDailyMemory } = await import('../src/services/defaults');
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    const onFirstSentence = vi.fn();
    const onTtsDisabled = vi.fn();
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S3_settlement","silent":false,"emotion":"quiet","action_id":"decode","text":"看不清结算页，先不下结论。是绿撤还是红淘汰？","need_tts":true}';
      for (const ch of full) {
        onEvent({ type: 'delta', content: ch });
      }
      onEvent({
        type: 'done',
        ok: true,
        message: { role: 'assistant', content: full },
      });
    };

    try {
      const reply = await sendHackclawMessage({
        userText: '（检测到疑似对局结算画面）判断撤离结果',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        visionMode: 'settlement',
        ctx: {
          settings: { ...DEFAULT_SETTINGS, llmApiKey: 'test-key' },
          hasEnvLlmKey: true,
          activeScene: 'in_game',
          activeEmotion: 'quiet',
          battleMemory: createEmptyDailyMemory('2026-12-15'),
          passwordBundle: null,
          marketPrices: [],
          blackSiteProfits: [],
          gunBuilds: [],
          slangDictionary: [],
          recentMessages: [],
        },
        onFirstSentence,
        onTtsDisabled,
      });

      expect(onFirstSentence).not.toHaveBeenCalled();
      expect(onTtsDisabled).toHaveBeenCalled();
      expect(reply.silent).toBe(true);
      expect(reply.noise_tier).toBe('S0_silent');
      expect(reply.need_tts).toBe(false);
      expect(reply.text).toBe('');
      expect(reply.battle_outcome).toBeUndefined();
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
  });

  it('live_watch 被动伴看吐出模糊无法判断时同样静默', async () => {
    const { DEFAULT_SETTINGS, createEmptyDailyMemory } = await import('../src/services/defaults');
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    const onFirstSentence = vi.fn();
    const onTtsDisabled = vi.fn();
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S3_settlement","silent":false,"emotion":"quiet","action_id":"decode","text":"画面模糊看不清，无法判断是不是结算页。","need_tts":true}';
      for (const ch of full) {
        onEvent({ type: 'delta', content: ch });
      }
      onEvent({
        type: 'done',
        ok: true,
        message: { role: 'assistant', content: full },
      });
    };

    try {
      const reply = await sendHackclawMessage({
        userText: '（伴看抓帧）',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        visionMode: 'live_watch',
        ctx: {
          settings: { ...DEFAULT_SETTINGS, llmApiKey: 'test-key' },
          hasEnvLlmKey: true,
          activeScene: 'in_game',
          activeEmotion: 'quiet',
          battleMemory: createEmptyDailyMemory('2026-12-15'),
          passwordBundle: null,
          marketPrices: [],
          blackSiteProfits: [],
          gunBuilds: [],
          slangDictionary: [],
          recentMessages: [],
        },
        onFirstSentence,
        onTtsDisabled,
      });

      expect(onFirstSentence).not.toHaveBeenCalled();
      expect(onTtsDisabled).toHaveBeenCalled();
      expect(reply.silent).toBe(true);
      expect(reply.noise_tier).toBe('S0_silent');
      expect(reply.text).toBe('');
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
  });

  it('玩家主动 screenshot 截图哪怕回复看不清也照常保留播报', async () => {
    const { DEFAULT_SETTINGS, createEmptyDailyMemory } = await import('../src/services/defaults');
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    const onFirstSentence = vi.fn();
    const onTtsDisabled = vi.fn();
    runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
      const full =
        '{"noise_tier":"S4_lobby_chat","silent":false,"emotion":"quiet","action_id":"decode","text":"这图有点糊看不清，再截一张！","need_tts":true}';
      for (const ch of full) {
        onEvent({ type: 'delta', content: ch });
      }
      onEvent({
        type: 'done',
        ok: true,
        message: { role: 'assistant', content: full },
      });
    };

    try {
      const reply = await sendHackclawMessage({
        userText: '帮我看下这张截图',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        visionMode: 'screenshot',
        ctx: {
          settings: { ...DEFAULT_SETTINGS, llmApiKey: 'test-key' },
          hasEnvLlmKey: true,
          activeScene: 'in_game',
          activeEmotion: 'quiet',
          battleMemory: createEmptyDailyMemory('2026-12-15'),
          passwordBundle: null,
          marketPrices: [],
          blackSiteProfits: [],
          gunBuilds: [],
          slangDictionary: [],
          recentMessages: [],
        },
        onFirstSentence,
        onTtsDisabled,
      });

      expect(Boolean(reply.silent)).toBe(false);
      expect(reply.text).toBe('这图有点糊看不清，再截一张！');
      expect(onFirstSentence).toHaveBeenCalled();
      expect(onTtsDisabled).not.toHaveBeenCalled();
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
  });

  it('live_watch 与 live_screen 视觉提示词包含 战局总收益 与红品示例，避免把局内背包误判为仓库', async () => {
    const { DEFAULT_SETTINGS, createEmptyDailyMemory } = await import('../src/services/defaults');
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    let capturedPromptText = '';
    runtimeBridge.chatStreamWithHy4Flash = async (payload, onEvent) => {
      const lastUser = [...payload.messages].reverse().find((m) => m.role === 'user');
      if (Array.isArray(lastUser?.content)) {
        const textPart = lastUser.content.find((p: { type: string }) => p.type === 'text') as
          | { type: string; text?: string }
          | undefined;
        capturedPromptText = textPart?.text || '';
      }
      const full =
        '{"noise_tier":"S2_loot_highlight","silent":false,"emotion":"ecstatic","action_id":"hug_red_loot","battle_outcome":"red_loot","text":"卧槽火箭燃料大红！三百万赶紧塞保险撤！","need_tts":true}';
      onEvent({
        type: 'done',
        ok: true,
        message: { role: 'assistant', content: full },
      });
    };

    try {
      const reply = await sendHackclawMessage({
        userText: '',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        visionMode: 'live_watch',
        ctx: {
          settings: { ...DEFAULT_SETTINGS, llmApiKey: 'test-key' },
          hasEnvLlmKey: true,
          activeScene: 'in_game',
          activeEmotion: 'quiet',
          battleMemory: createEmptyDailyMemory('2026-12-15'),
          passwordBundle: null,
          marketPrices: [],
          blackSiteProfits: [],
          gunBuilds: [],
          slangDictionary: [],
          recentMessages: [],
        },
      });

      expect(capturedPromptText).toContain('战局总收益');
      expect(capturedPromptText).toContain('火箭燃料');
      expect(reply.battle_outcome).toBe('red_loot');
      expect(Boolean(reply.silent)).toBe(false);
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
  });
});

describe('流式 TTS 防复读与尾段对齐', () => {
  it('runStreamingRound 同一 delta 中先触发 onFirstSentence 再触发 onPartialText，双回调联合模拟首句只入队一次', async () => {
    const {
      extractNextStreamableSentence,
      extractUnspokenTail,
      normalizeSpokenForDedup,
    } = await import('../src/services/voiceEngine');
    const orig = runtimeBridge.chatStreamWithHy4Flash;
    const cases = [
      '我查一下实时价。大红价格这段时间浮动不小，直接看交易行最准。',
      '撤离失败了，两分钟就没了，这把亏得有点快。',
    ];

    try {
      for (const targetText of cases) {
        const rawJson = JSON.stringify({
          noise_tier: 'S4_lobby_chat',
          silent: false,
          emotion: 'quiet',
          action_id: 'decode',
          text: targetText,
          need_tts: true,
        });

        runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
          for (let i = 0; i < rawJson.length; i += 4) {
            onEvent({ type: 'delta', content: rawJson.slice(i, i + 4) } as never);
          }
          onEvent({
            type: 'done',
            ok: true,
            message: { role: 'assistant', content: rawJson },
          } as never);
        };

        const callOrder: string[] = [];
        const queuedSegments: string[] = [];
        let streamConsumedLen = 0;
        let firstSentencePushed = false;

        await runStreamingRound(
          { messages: [], settings: {} as never, enableTools: false },
          (partial) => {
            callOrder.push('partial');
            while (true) {
              const next = extractNextStreamableSentence(partial, streamConsumedLen);
              if (!next) break;
              streamConsumedLen = next.nextConsumed;
              firstSentencePushed = true;
              queuedSegments.push(next.sentence);
            }
          },
          {
            requestStartedAt: performance.now(),
            onFirstSentence: (sentence, meta) => {
              callOrder.push('first');
              if (firstSentencePushed || streamConsumedLen >= meta.nextConsumed) return;
              firstSentencePushed = true;
              streamConsumedLen = Math.max(streamConsumedLen, meta.nextConsumed);
              queuedSegments.push(sentence);
            },
          },
        );

        const firstIdx = callOrder.indexOf('first');
        expect(firstIdx).toBeGreaterThanOrEqual(0);
        // 在同一轮 delta 回调里，first 应先于紧随其后的 partial 触发
        expect(callOrder[firstIdx + 1]).toBe('partial');

        const tail = extractUnspokenTail(
          targetText,
          streamConsumedLen,
          normalizeSpokenForDedup(queuedSegments.join('')),
        );
        if (tail) queuedSegments.push(tail);
        // 合起来等价于完整文本，绝不重复首句
        expect(queuedSegments[0]).toBeTruthy();
        expect(queuedSegments.filter((s) => s === queuedSegments[0]).length).toBe(1);
        expect(queuedSegments.join('')).toContain('我查一下实时价'.includes(targetText.slice(0, 6)) ? '最准' : '有点快');
      }
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = orig;
    }
  });

  it('extractUnspokenTail 即使前缀空白或性能标签存在差异也不会切回已播段', async () => {
    const { extractUnspokenTail, normalizeSpokenForDedup } = await import(
      '../src/services/voiceEngine'
    );

    const spokenNorm = normalizeSpokenForDedup('我查一下实时价。');
    expect(
      extractUnspokenTail('  我查一下实时价。直接看交易行最准！', 4, spokenNorm),
    ).toBe('直接看交易行最准！');

    const fullNorm = normalizeSpokenForDedup('(sighs) 撤离失败了，两分钟就没了。');
    expect(
      extractUnspokenTail('  (sighs) 撤离失败了，两分钟就没了。', 2, fullNorm),
    ).toBe('');
  });

  it('createStreamSpeaker 对重复 pushChunk 及 finish 尾包严格去重不复读', async () => {
    const { voiceEngine } = await import('../src/services/voiceEngine');
    const { DEFAULT_SETTINGS } = await import('../src/services/defaults');
    const origSynth = runtimeBridge.synthesizeTts;
    const origCacheGet = runtimeBridge.audioCacheGet;
    const origCacheSet = runtimeBridge.audioCacheSet;
    const synthTexts: string[] = [];

    runtimeBridge.audioCacheGet = async () => null;
    runtimeBridge.audioCacheSet = async () => {};
    runtimeBridge.synthesizeTts = async (payload) => {
      synthTexts.push(payload.text);
      return { ok: true, audioDataUrl: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEA' };
    };
    const playSpy = vi
      .spyOn(voiceEngine as unknown as { playAudioDataUrlWithLipSync: () => Promise<void> }, 'playAudioDataUrlWithLipSync')
      .mockResolvedValue(undefined);

    try {
      const speaker = voiceEngine.createStreamSpeaker({
        settings: {
          ...DEFAULT_SETTINGS,
          ttsEnabled: true,
          ttsMuted: false,
          muteInGame: false,
          ttsProvider: 'minimax',
          minimaxApiKey: 'test-minimax-key',
        },
      });

      speaker.pushChunk('我查一下实时价。', 'quiet', undefined);
      speaker.pushChunk('我查一下实时价。', 'quiet', undefined);
      speaker.pushChunk('直接看交易行最准。', 'quiet', undefined);
      await speaker.finish('我查一下实时价。直接看交易行最准。', 0, 'quiet', undefined);

      expect(synthTexts).toEqual(['我查一下实时价。', '直接看交易行最准。']);
    } finally {
      playSpy.mockRestore();
      runtimeBridge.synthesizeTts = origSynth;
      runtimeBridge.audioCacheGet = origCacheGet;
      runtimeBridge.audioCacheSet = origCacheSet;
    }
  });
});

describe('看屏加速与便携军用雷达及 2D 下拉菜单移除回归', () => {
  it('live_watch 内部提示词含 守撤离点倒计时/装备价值 时不会误命中 intel_query', () => {
    const route = routeScene({
      scene: 'greeting',
      userText:
        '（伴看抓帧）先判场景层级：第一人称交火/倒地/守撤离点倒计时/跑图/加载、局外装备价值仓库',
      visionMode: 'live_watch',
      hasImage: true,
      battleMemory: calmMemory,
    });
    expect(route.category).toBe('settlement_emotion');
    expect(route.maxTokens).toBeLessThanOrEqual(200);
    expect(route.injectMapKnowledge).toBe(false);
    expect(route.injectLongTermMemory).toBe(false);
  });

  it('live_screen 与 settlement 模式均走精简系统提示词并包含便携军用雷达与防瞎猜约束', async () => {
    const { buildHackclawSystemPrompt } = await import('../src/data/persona');
    const { DEFAULT_SETTINGS } = await import('../src/services/defaults');
    const { DEFAULT_SLANG_DICTIONARY } = await import('../src/data/slang');
    const base = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting' as const,
      activeEmotion: 'energetic' as const,
      battleMemory: calmMemory,
      userText: '看看当前画面',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
    };
    const fullPrompt = buildHackclawSystemPrompt({ ...base, promptMode: 'full' });
    const screenPrompt = buildHackclawSystemPrompt({ ...base, promptMode: 'live_screen' });
    const settlementPrompt = buildHackclawSystemPrompt({ ...base, promptMode: 'settlement' });

    expect(screenPrompt.length).toBeLessThan(fullPrompt.length * 0.55);
    expect(settlementPrompt.length).toBeLessThan(fullPrompt.length * 0.55);
    expect(screenPrompt).toContain('便携军用雷达');
    expect(screenPrompt).toContain('S1_combat_brief');
    expect(settlementPrompt).toContain('S3_settlement');
  });

  it('REFERENCE_MARKET_PRICES 收录 便携军用雷达 且 PetShell 不再渲染 2D 形象垂直下拉菜单', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { REFERENCE_MARKET_PRICES } = await import('../src/data/gameKnowledge');

    expect(REFERENCE_MARKET_PRICES.some((item) => item.name === '便携军用雷达')).toBe(true);

    const petShellSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/PetShell.tsx'),
      'utf8',
    );
    expect(petShellSrc).not.toContain('pet-context-menu');
    expect(petShellSrc).not.toContain('pet-mini-trigger');
  });
});
