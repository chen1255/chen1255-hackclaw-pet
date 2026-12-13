import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadLocalEnvFiles } from '../shared/envLoader';
import { DELTA_MAPS, crossValidatePasswords } from '../shared/dataAggregator';
import { SCENE_LIST, SCENE_MATRIX, pickSceneLine } from '../src/data/scenes';
import {
  DEFAULT_SLANG_DICTIONARY,
  buildSlangContextNote,
  detectExplainIntent,
  detectSlangInText,
  recallSlangForScene,
} from '../src/data/slang';
import {
  buildHackclawSystemPrompt,
  filterInputSafety,
  filterOutputSafety,
} from '../src/data/persona';
import {
  diversifyActionId,
  extractPartialJsonText,
  extractPartialStructuredReply,
  inferEmotionFromPartialText,
  looksLikeLeakedReasoning,
  parseStructuredReply,
  runOfflinePersonaReply,
  sanitizeHistoryForLlm,
  selectToolsForTurn,
  sendHackclawMessage,
  stripLeakedReasoningText,
  type OrchestratorContext,
} from '../src/services/orchestrator';
import { runtimeBridge } from '../src/services/bridge';
import { ANIMATION_SEQUENCES } from '../src/data/animationManifest';
import {
  extractNextStreamableSentence,
  formatSpokenDeltaTextForTts,
  isLowEmotionUtterance,
  smoothLowEmotionPausesForTts,
  splitIntoSpeakChunks,
} from '../src/services/voiceEngine';
import { DEFAULT_KID1_VOICE_ID, DEFAULT_SETTINGS, createEmptyDailyMemory } from '../src/services/defaults';
import {
  GEAR_VALUE_THRESHOLDS,
  META_GUN_BUILDS,
  REFERENCE_BLACKSITE_PROFITS,
  REFERENCE_MARKET_PRICES,
} from '../src/data/gameKnowledge';
import { DEFAULT_STREAMER_QUOTES } from '../src/data/streamerQuotes';
import {
  buildQwenAudioHttpTtsBody,
  buildQwenWsRunTaskPayload,
  callQwenAsr,
  callQwenAudioWsTtsStream,
  callQwenTts,
  decorateTextWithQwenAudioTags,
  resolveDashScopeHosts,
  shouldUseQwenWsTts,
} from '../shared/aiClient';
import {
  QWEN_VOICE_PROFILES,
  buildQwenProfileSwitchPatch,
  hasActiveQwenEnvKey,
  inferTargetModelFromCustomVoiceId,
  normalizeTtsVoiceForModel,
  resolveActiveQwenApiKey,
  sanitizeVoicePrefix,
} from '../shared/qwenProfile';
import { analyzeDeltaForceFrameBgra, rgbToHsv } from '../shared/visualTrigger';
import {
  AdaptiveVoiceDetector,
  matchesWakeWord,
  parseCustomWakeWords,
  shouldAttachScreenForUtterance,
} from '../shared/vadDetector';
import {
  computeRelativeCursorTilt,
  isLateNightHour,
  pickAutonomousMiniShow,
  pickDailyLootFortune,
} from '../shared/petBehavior';
import {
  buildMatchArchiveInsightPrompt,
  computeMapPerformanceStats,
  mergeLongTermMemoryNotes,
} from '../src/data/memory';
import {
  resolveSpeakingMouthFrame,
  resolveSpeakingMouthFrameWithHysteresis,
} from '../src/components/HackclawAvatar';
import { OUTFIT_SCENE_SPRITES } from '../src/data/spriteManifest';
import { MAP_INTEL_GUIDES } from '../src/data/mapKnowledge';
import {
  AUTO_WATCH_SPEAK_COOLDOWN_MS,
  COMBAT_QUIET_HOLD_MS,
} from '../src/hooks/useLiveScreenWatch';
import type { StructuredMatchRecord } from '../shared/types';

describe('Multi-source Daily Password Cross-Validation (PRD §8.2)', () => {
  it('marks password verified when >= 2 sources agree and preserves door location hints', () => {
    const entries = crossValidatePasswords({
      coolxi: { 零号大坝: '1842', 长弓溪谷: '5930' },
      eleven: { 零号大坝: '1842', 长弓溪谷: '0000' },
      tmini: { 零号大坝: '1842', AZ3核电站: '8662' },
      locationHints: {
        零号大坝: '图示位置下去后往前走就能看见',
        AZ3核电站: '外围控制室下方通道',
      },
    });

    const dam = entries.find((e) => e.mapName === '零号大坝')!;
    expect(dam.password).toBe('1842');
    expect(dam.status).toBe('verified');
    expect(dam.sources.length).toBeGreaterThanOrEqual(2);
    expect(dam.locationHint).toBe('图示位置下去后往前走就能看见');

    const layali = entries.find((e) => e.mapName === '长弓溪谷')!;
    expect(layali.password).toBe('5930'); // Primary source wins on conflict
    expect(layali.status).toBe('unverified');
    expect(layali.conflictNote).toContain('多源结果不一致');

    const az3 = entries.find((e) => e.mapName === 'AZ3核电站')!;
    expect(az3.password).toBe('8662');
    expect(az3.locationHint).toBe('外围控制室下方通道');
  });

  it('never fabricates passwords when all sources fail', () => {
    const entries = crossValidatePasswords({
      coolxi: null,
      eleven: null,
      tmini: null,
    });
    expect(entries.length).toBe(DELTA_MAPS.length);
    expect(entries.length).toBe(6);
    for (const entry of entries) {
      expect(entry.password).toBeNull();
      expect(entry.status).toBe('unavailable');
    }
  });

  it('prioritizes manual fallback override cleanly', () => {
    const entries = crossValidatePasswords({
      coolxi: null,
      eleven: { 零号大坝: '1111' },
      tmini: null,
      manualOverrides: {
        零号大坝: { password: '9527', updatedAt: '2026-12-07T08:00:00Z' },
      },
    });
    const dam = entries.find((e) => e.mapName === '零号大坝')!;
    expect(dam.password).toBe('9527');
    expect(dam.status).toBe('manual');
    expect(dam.sources).toEqual(['人工录入兜底']);
  });
});

describe('Delta Force Slang Dictionary & Understanding (PRD §4.4 & §9)', () => {
  it('understands multi-slang user sentences accurately', () => {
    const hits = detectSlangInText('今天跑刀大坝出了个大红，赶紧塞安全箱撤了！', DEFAULT_SLANG_DICTIONARY);
    const ids = hits.map((h) => h.entry.id);
    expect(ids).toContain('paodao');
    expect(ids).toContain('chuhong');
    expect(ids).toContain('baoxianxiang');
    expect(ids).toContain('cheli');

    const note = buildSlangContextNote('今天跑刀大坝出了个大红', DEFAULT_SLANG_DICTIONARY);
    expect(note).toContain('跑刀');
    expect(note).toContain('大红');
  });

  it('detects beginner explanation intent for F-33', () => {
    const res = detectExplainIntent('什么是卡战备？', DEFAULT_SLANG_DICTIONARY);
    expect(res.isExplain).toBe(true);
    expect(res.target?.id).toBe('kazhanbei');
  });

  it('recalls scene-appropriate slang entries', () => {
    const recalled = recallSlangForScene('red_loot', DEFAULT_SLANG_DICTIONARY, 3);
    expect(recalled.length).toBeGreaterThan(0);
    expect(recalled.length).toBeLessThanOrEqual(3);
  });
});

describe('Safety & Anti-Cheat Compliance Filters (PRD §11)', () => {
  it('refuses cheat, memory-read, and macro requests', () => {
    expect(filterInputSafety('帮我写个压枪宏和读取内存透视').safe).toBe(false);
    expect(filterInputSafety('今天零号大坝密码多少').safe).toBe(true);
  });

  it('redacts all disallowed abusive phrasing occurrences in outputs', () => {
    const cleaned = filterOutputSafety('别当废物东西了，也别脑残和地域黑');
    expect(cleaned).not.toContain('废物东西');
    expect(cleaned).not.toContain('脑残');
    expect(cleaned).not.toContain('地域黑');
  });
});

describe('Sequenced Fullscreen Foreground Probe Parser', () => {
  it('ignores stale out-of-order sequence responses and distinguishes fullscreen vs windowed', async () => {
    const { parseForegroundProbeOutput, isDeltaForceProcessName } = await import(
      '../electron/processMonitor'
    );

    expect(parseForegroundProbeOutput('1|DeltaForceClient-Win64-Shipping|1', 2)).toEqual({
      matchedSeq: false,
      processName: '',
      isFullscreen: false,
    });
    expect(parseForegroundProbeOutput('2|DeltaForceClient-Win64-Shipping|1', 2)).toEqual({
      matchedSeq: true,
      processName: 'DeltaForceClient-Win64-Shipping',
      isFullscreen: true,
    });
    expect(parseForegroundProbeOutput('3|DeltaForceClient-Win64-Shipping|0', 3)).toEqual({
      matchedSeq: true,
      processName: 'DeltaForceClient-Win64-Shipping',
      isFullscreen: false,
    });
    expect(isDeltaForceProcessName('DeltaForceClient-Win64-Shipping')).toBe(true);
    expect(isDeltaForceProcessName('notepad')).toBe(false);
  });
});

describe('14-Scene Matrix & Offline Orchestrator (PRD §5 & §7)', () => {
  it('defines all 14 scenes with complete toxic-tier dialogues', () => {
    expect(SCENE_LIST.length).toBe(14);
    for (const scene of SCENE_LIST) {
      expect(SCENE_MATRIX[scene.id]).toBeDefined();
      expect(scene.lines.gentle.length).toBeGreaterThan(0);
      expect(scene.lines.normal.length).toBeGreaterThan(0);
      expect(scene.lines.spicy.length).toBeGreaterThan(0);
      const rendered = pickSceneLine(scene.id, 'normal', '指挥官', 0);
      expect(rendered.length).toBeGreaterThan(4);
      expect(rendered).not.toContain('{title}');
    }
  });

  it('returns verified map password without hallucination and reports unavailable honestly', () => {
    const baseCtx: OrchestratorContext = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-07'),
      passwordBundle: {
        date: '2026-12-07',
        fetchedAt: '2026-12-07T08:00:00Z',
        entries: crossValidatePasswords({
          coolxi: { 零号大坝: '4821' },
          eleven: { 零号大坝: '4821' },
          tmini: null,
        }),
        sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'error' },
      },
      marketPrices: REFERENCE_MARKET_PRICES,
      blackSiteProfits: REFERENCE_BLACKSITE_PROFITS,
      gunBuilds: META_GUN_BUILDS,
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentMessages: [],
    };

    const damReply = runOfflinePersonaReply('今天大坝密码多少？', baseCtx);
    expect(damReply.text).toContain('4821');
    expect(damReply.action_id).toBe('decode');

    const spaceReply = runOfflinePersonaReply('航天基地今天密码是多少', baseCtx);
    expect(spaceReply.text).toContain('暂未更新');
    expect(spaceReply.text).not.toMatch(/\b\d{4}\b/);

    const explainReply = runOfflinePersonaReply('什么是卡战备？', baseCtx);
    expect(explainReply.text).toContain('卡战备');
    expect(explainReply.text).toContain('战备值');

    const redReply = runOfflinePersonaReply('刚跑刀大坝摸出非洲之心了！', baseCtx);
    expect(redReply.emotion).toBe('ecstatic');
    expect(redReply.action_id).toBe('takeoff');
  });
});

describe('Qwen-Audio-3.1 WebSocket TTS Protocol (tts_v2)', () => {
  it('routes qwen-audio-3.1 and cosyvoice models to WebSocket and qwen3-tts to HTTP', () => {
    expect(shouldUseQwenWsTts('qwen-audio-3.1-tts-plus')).toBe(true);
    expect(shouldUseQwenWsTts('qwen-audio-3.1-tts-flash')).toBe(true);
    expect(shouldUseQwenWsTts('cosyvoice-v3-plus')).toBe(true);
    expect(shouldUseQwenWsTts('qwen3-tts-flash')).toBe(false);
    expect(shouldUseQwenWsTts('qwen3-tts-vc-flash')).toBe(false);
  });

  it('builds valid DashScope tts_v2 run-task frame with emotion prosody and optional instruction', () => {
    const standardFrame = buildQwenWsRunTaskPayload({
      taskId: 'task-123',
      model: 'qwen-audio-3.1-tts-plus',
      voice: 'longanhuan_v3.1',
      emotion: 'ecstatic',
      enableInstruction: false,
    });
    expect(standardFrame.header.action).toBe('run-task');
    expect(standardFrame.header.task_id).toBe('task-123');
    expect(standardFrame.payload.model).toBe('qwen-audio-3.1-tts-plus');
    expect(standardFrame.payload.parameters.voice).toBe('longanhuan_v3.1');
    expect(standardFrame.payload.parameters.format).toBe('mp3');
    expect(standardFrame.payload.parameters.rate).toBeGreaterThan(1);
    expect(standardFrame.payload.parameters.instruction).toBeUndefined();

    const instructedFrame = buildQwenWsRunTaskPayload({
      taskId: 'task-456',
      model: 'qwen-audio-3.1-tts-plus',
      voice: 'longanhuan_v3.1',
      emotion: 'sad',
      voiceStyle: '低沉转安慰',
      enableInstruction: true,
    });
    expect(instructedFrame.payload.parameters.rate).toBeLessThan(1);
    expect(String(instructedFrame.payload.parameters.instruction)).toContain('低沉转安慰');
  });

  it('sanitizes chat history so turns start with user and alternate cleanly for Hy4 flash', () => {
    const cleaned = sanitizeHistoryForLlm([
      { id: '1', role: 'assistant', text: '长官早！', timestamp: 1 },
      { id: '2', role: 'user', text: '今天大坝密码多少？', timestamp: 2 },
      { id: '3', role: 'assistant', text: '大坝 0928！', timestamp: 3 },
      { id: '4', role: 'assistant', text: '出大红啦！', timestamp: 4 },
      { id: '5', role: 'user', text: '未完成消息', timestamp: 5 },
    ]);
    expect(cleaned).toEqual([
      { role: 'user', content: '今天大坝密码多少？' },
      { role: 'assistant', content: '大坝 0928！\n出大红啦！' },
    ]);
  });
});

describe('Streaming JSON Extraction, Hardened Reply Parser & Pipelined TTS Chunking', () => {
  it('extracts growing text smoothly from partial JSON chunks', () => {
    expect(extractPartialJsonText('{"text": "破译完成！大坝')).toBe('破译完成！大坝');
    expect(extractPartialJsonText('```json\n{"text": "第一行\\n\\"引用\\"测试", "emotion": "smug"}')).toBe(
      '第一行\n"引用"测试',
    );
    expect(extractPartialJsonText('纯文本流式片段')).toBe('纯文本流式片段');
    expect(extractPartialJsonText('{"emo')).toBe('');
  });

  it('salvages non-standard JSON shapes and extracts battle_outcome for screenshot auto-accounting', () => {
    const slangObj = parseStructuredReply(
      '{"term": "卡战备", "meaning": "把配装价值刚好卡在进图门槛。", "detail": "省哈夫币必备！"}',
      'energetic',
      'wave',
    );
    expect(slangObj.text).toContain('卡战备');
    expect(slangObj.text).toContain('省哈夫币必备');

    const screenshotObj = parseStructuredReply(
      '{"text": "卧槽出非洲之心了！长官原地起飞！", "emotion": "ecstatic", "action_id": "takeoff", "need_tts": true, "battle_outcome": "red_loot"}',
      'excited',
      'cheer_coins',
    );
    expect(screenshotObj.emotion).toBe('ecstatic');
    expect(screenshotObj.action_id).toBe('takeoff');
    expect(screenshotObj.battle_outcome).toBe('red_loot');
  });

  it('splits long replies into natural Chinese chunks while keeping short utterances whole', () => {
    expect(splitIntoSpeakChunks('长官早，大坝密码 0928！')).toEqual(['长官早，大坝密码 0928！']);

    const chunks = splitIntoSpeakChunks(
      '破译完成！零号大坝今日密码是0928，快去管道门摸金。长弓溪谷密码0019，记得塞安全箱别被老六蹲了！祝你今天出大红！',
    );
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.length).toBeLessThanOrEqual(5);
    expect(chunks.join('')).toContain('0928');
    expect(chunks.join('')).toContain('0019');
  });
});

it('blocks medkit when downed even if the reply proposes healing', async () => {
  const { pickCompanionClip } = await import('../src/data/animationManifest');
  expect(pickCompanionClip('我还站着残血，现在倒地等拉', '打手术包')).toBeNull();
  expect(pickCompanionClip('倒了，黑腿', '还站着打药')).toBeNull();
  expect(pickCompanionClip('残血')).toBeNull();
  expect(pickCompanionClip('我还站着，黑胸残血')).toBe('heal_medkit');
  expect(pickCompanionClip('鼠鼠暗号两长三短')).toBe('harmonica');
});

it('routes Jiahao banter to a four-frame loop without matching explanations', async () => {
  const { isGunShakeBanter, ANIMATION_SEQUENCES } = await import('../src/data/animationManifest');
  for (const line of ['嘉豪', '老赛甲', '五套', 'M14 大弹鼓', '猛攻整活', '撤离摇枪']) expect(isGunShakeBanter(line)).toBe(true);
  expect(isGunShakeBanter('嘉豪是什么意思')).toBe(false);
  expect(isGunShakeBanter('撤离成功')).toBe(false);
  for (const line of ['出红了', '出货炫耀', '撤离整活', 'M140']) expect(isGunShakeBanter(line)).toBe(false);
  expect(ANIMATION_SEQUENCES.gun_shake.loop).toBe(true);
  expect(ANIMATION_SEQUENCES.gun_shake.steps.map(s => s.durationMs)).toEqual([115, 95, 105, 145]);
  expect(ANIMATION_SEQUENCES.jiahao_shake.loop).toBe(true);
  expect(ANIMATION_SEQUENCES.jiahao_shake.steps.map(s => s.durationMs)).toEqual([85, 75, 85, 110]);
});

describe('2D Photo-Scene Sprite Manifest (1 Outfit x 14 Scenes)', () => {
  it('resolves every outfit x scene action to an existing transparent PNG sprite on disk', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { OUTFIT_LIST, OUTFIT_SCENE_SPRITES, resolveSceneSprite } = await import(
      '../src/data/spriteManifest'
    );

    expect(OUTFIT_LIST.map((o) => o.id)).toEqual(['ai_unified']);
    expect(resolveSceneSprite('tactical' as never, 'wave').src).toBe('./sprites/anim/idle_0.webp');

    const spritesDir = path.resolve(process.cwd(), 'public', 'sprites');
    for (const outfit of OUTFIT_LIST) {
      for (const scene of SCENE_LIST) {
        const spec = resolveSceneSprite(outfit.id, scene.actionId);
        expect(OUTFIT_SCENE_SPRITES[outfit.id][scene.actionId]).toBeDefined();
        const filePath = path.join(spritesDir, spec.fileName);
        expect(fs.existsSync(filePath), `Missing sprite file: ${filePath}`).toBe(true);
      }
    }

    // Verify all 14 AI-unified scenes have distinct bespoke sprite files
    const aiFiles = new Set(SCENE_LIST.map((s) => resolveSceneSprite('ai_unified', s.actionId).fileName));
    expect(aiFiles.size).toBe(14);

    // Verify all interactive chibi sprites (tactical main, red loot hug, crocodile ride) exist on disk
    const { INTERACTION_SPRITES } = await import('../src/data/spriteManifest');
    for (const relSrc of Object.values(INTERACTION_SPRITES)) {
      const fileName = relSrc.replace(/^\.\/sprites\//, '');
      expect(fs.existsSync(path.join(spritesDir, fileName)), `Missing interaction sprite: ${fileName}`).toBe(true);
    }

    // Verify all multi-frame 2D animation sequence PNGs exist on disk
    const { ANIMATION_SEQUENCES, getAllAnimationFramePaths } = await import(
      '../src/data/animationManifest'
    );
    expect(Object.keys(ANIMATION_SEQUENCES).length).toBeGreaterThanOrEqual(11);
    const framePaths = getAllAnimationFramePaths();
    expect(framePaths.length).toBeGreaterThanOrEqual(32);
    for (const relSrc of framePaths) {
      const relFromSprites = relSrc.replace(/^\.\/sprites\//, '');
      const fullPath = path.join(spritesDir, relFromSprites);
      expect(fs.existsSync(fullPath), `Missing animation frame: ${fullPath}`).toBe(true);
    }
  });
});

describe('P2 Features: Long-Term Memory (F-16), Map RAG (F-26) & Unknown Slang (F-34)', () => {
  it('extracts long-term user preferences and rolls 7-day battle history', async () => {
    const { extractLongTermMemoryFromText, upsertBattleHistory } = await import('../src/data/memory');
    const learned = extractLongTermMemoryFromText('以后叫我阿哲，我主玩航天基地，最近爱用K416！');
    expect(learned.settingsPatch.userTitle).toBe('阿哲');
    expect(learned.settingsPatch.favoriteMap).toBe('航天基地');
    expect(learned.settingsPatch.favoriteWeapon).toBe('K416');
    expect(learned.notes.length).toBeGreaterThanOrEqual(3);

    const history = upsertBattleHistory(
      [{ date: '2026-12-06', extractions: 2, redLoots: 0, deaths: 1, heavyLosses: 0 }],
      {
        date: '2026-12-07',
        extractions: 3,
        redLoots: 1,
        deaths: 0,
        consecutiveDeaths: 0,
        heavyLosses: 0,
        records: [],
      },
    );
    expect(history.length).toBe(2);
    expect(history[1].redLoots).toBe(1);
  });

  it('retrieves accurate map key-room and extraction intel for all 6 maps and flags unknown slang', async () => {
    const { MAP_INTEL_GUIDES, searchMapKnowledge } = await import('../src/data/mapKnowledge');
    const { detectUnknownSlangCandidate } = await import('../src/data/memory');

    expect(MAP_INTEL_GUIDES.length).toBe(6);
    const spaceGuides = searchMapKnowledge('航天基地总裁室怎么撤离');
    expect(spaceGuides[0].mapName).toBe('航天基地');
    expect(spaceGuides[0].keyRooms.some((r) => r.name.includes('总裁室'))).toBe(true);

    expect(detectUnknownSlangCandidate('什么是卡战备？', DEFAULT_SLANG_DICTIONARY)).toBeNull();
    expect(detectUnknownSlangCandidate('什么是飞升车？', DEFAULT_SLANG_DICTIONARY)).toBe('飞升车');
  });

  it('normalizes Delta Force ASR homophones and extracts casual map phrasing', async () => {
    const { normalizeDeltaForceAsrTranscript } = await import('../shared/aiClient');
    const { extractLongTermMemoryFromText } = await import('../src/data/memory');

    expect(
      normalizeDeltaForceAsrTranscript('我刚才跑到零号大坝摸出非洲之心，卡站备差点在巴克十阵亡，杨起家真强'),
    ).toBe('我刚才跑刀零号大坝摸出非洲之心，卡战备差点在巴克什阵亡，杨齐家真强');
    expect(normalizeDeltaForceAsrTranscript('我刚才跑到超市买水')).toBe('我刚才跑到超市买水');

    const casual = extractLongTermMemoryFromText('我最喜欢跑零号大坝，常用M4A1');
    expect(casual.settingsPatch.favoriteMap).toBe('零号大坝');
    expect(casual.settingsPatch.favoriteWeapon).toBe('M4A1');
  });
});

describe('Delta Force Streamer Catchphrases & Community Meme Quotes', () => {
  it('matches Yang Qijia gold blueprint catchphrase on loot trigger and supports both spellings', async () => {
    const {
      DEFAULT_STREAMER_QUOTES,
      detectStreamerQuoteInText,
      renderQuoteDelivery,
    } = await import('../src/data/streamerQuotes');

    expect(DEFAULT_STREAMER_QUOTES.length).toBeGreaterThanOrEqual(16);
    for (const q of DEFAULT_STREAMER_QUOTES) {
      expect(q.quote.length).toBeGreaterThan(2);
      expect(q.triggerKeywords.length).toBeGreaterThan(0);
      expect(renderQuoteDelivery(q, '阿哲')).not.toContain('{title}');
    }

    const hits = detectStreamerQuoteInText('刚在大坝摸出金图纸了！', DEFAULT_STREAMER_QUOTES);
    expect(hits[0]?.entry.id).toBe('yqj-gold-blueprint');
    expect(hits[0]?.entry.quote).toContain('金图纸一个宝贝');

    const aliasHits = detectStreamerQuoteInText('杨起家有什么台词', DEFAULT_STREAMER_QUOTES);
    expect(aliasHits[0]?.entry.streamer).toBe('杨齐家');
    expect(aliasHits[0]?.entry.id).toBe('yqj-gold-blueprint');
  });

  it('triggers in-character streamer catchphrases and origin explanations in offline orchestrator & prompt', async () => {
    const { DEFAULT_STREAMER_QUOTES } = await import('../src/data/streamerQuotes');
    const { buildHackclawSystemPrompt } = await import('../src/data/persona');

    const ctx: OrchestratorContext = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-07'),
      passwordBundle: null,
      marketPrices: REFERENCE_MARKET_PRICES,
      blackSiteProfits: REFERENCE_BLACKSITE_PROFITS,
      gunBuilds: META_GUN_BUILDS,
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
      recentMessages: [],
    };

    const goldReply = runOfflinePersonaReply('兄弟我摸出金图纸了！', ctx);
    expect(goldReply.text).toContain('金图纸一个宝贝');
    expect(goldReply.emotion).toBe('ecstatic');
    expect(goldReply.action_id).toBe('takeoff');
    expect(goldReply.toolUsed).toContain('lookup_streamer_quote');

    const streamerAsk = runOfflinePersonaReply('杨起家有什么知名台词？', ctx);
    expect(streamerAsk.text).toContain('杨齐家');
    expect(streamerAsk.text).toContain('金图纸一个宝贝');

    const originReply = runOfflinePersonaReply('「花来」是什么梗？', ctx);
    expect(originReply.text).toContain('苏醒游戏解说');
    expect(originReply.text).toContain('花来');

    const promptWithQuotes = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, enableStreamerQuotes: true },
      activeScene: 'red_loot',
      activeEmotion: 'ecstatic',
      battleMemory: createEmptyDailyMemory('2026-12-07'),
      userText: '摸出金图纸了',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
    });
    expect(promptWithQuotes).toContain('金图纸一个宝贝');

    const promptWithoutQuotes = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, enableStreamerQuotes: false },
      activeScene: 'red_loot',
      activeEmotion: 'ecstatic',
      battleMemory: createEmptyDailyMemory('2026-12-07'),
      userText: '摸出金图纸了',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
    });
    expect(promptWithoutQuotes).not.toContain('命中的三角洲主播名台词');
  });
});

describe('Live Screen Watch Frame Diff Detection (shared/frameDiff)', () => {
  it('extracts BT.601 grayscale luma from BGRA buffers and skips static or near-static frames', async () => {
    const {
      extractGrayscaleLumaFromBgra,
      computeFrameDiffScore,
      isFrameSignificantlyChanged,
    } = await import('../shared/frameDiff');

    // 2 BGRA pixels: pure red (B=0,G=0,R=255,A=255) and pure green (B=0,G=255,R=0,A=255)
    const bgra = new Uint8Array([0, 0, 255, 255, 0, 255, 0, 255]);
    const luma = extractGrayscaleLumaFromBgra(bgra, 144);
    expect(luma).toEqual([76, 150]);

    // First frame (prev is null) must always trigger
    expect(computeFrameDiffScore(null, luma)).toBe(255);
    expect(isFrameSignificantlyChanged(null, luma, 7)).toBe(true);

    // Identical or slight compression noise stays below threshold
    expect(computeFrameDiffScore([100, 120, 140], [100, 120, 140])).toBe(0);
    expect(isFrameSignificantlyChanged([100, 120, 140], [102, 118, 143], 7)).toBe(false);

    // Scene cut / new video frame exceeds threshold
    expect(computeFrameDiffScore([40, 40, 40], [120, 100, 80])).toBe(60);
    expect(isFrameSignificantlyChanged([40, 40, 40], [120, 100, 80], 7)).toBe(true);

    // Mismatched lengths safely trigger refresh
    expect(isFrameSignificantlyChanged([10, 20], [10, 20, 30], 7)).toBe(true);
  });
});

describe('Qwen TTS Quota & Auth Circuit-Breaker Classifier (shared/ttsError)', () => {
  it('classifies quota exhaustion, arrearage, and auth errors as non-retryable while allowing transient network retries', async () => {
    const { isNonRetryableTtsError, isQuotaExhaustedTtsError } = await import('../shared/ttsError');

    expect(
      isNonRetryableTtsError(
        '千问 TTS 失败: [AllocationQuota.FreeTierOnly] Allocation quota exhausted',
      ),
    ).toBe(true);
    expect(
      isQuotaExhaustedTtsError(
        '千问 TTS 失败: [AllocationQuota.FreeTierOnly] 免费额度已用完',
      ),
    ).toBe(true);
    expect(isNonRetryableTtsError('千问 TTS 调用失败: HTTP 403 Arrearage')).toBe(true);
    expect(isNonRetryableTtsError('InvalidApiKey')).toBe(true);

    // Transient errors remain retryable
    expect(isNonRetryableTtsError('千问 WebSocket TTS 连接关闭 (1006)')).toBe(false);
    expect(isNonRetryableTtsError('ETIMEDOUT')).toBe(false);
    expect(isQuotaExhaustedTtsError('千问 WebSocket TTS 连接关闭 (1006)')).toBe(false);
  });

  it('smooths stiff punctuation for natural TTS pauses and applies custom pitch & voice style presets', async () => {
    const { sanitizeTextForNaturalTts } = await import('../src/services/voiceEngine');
    expect(sanitizeTextForNaturalTts('**太爽了！！**【大红】——快塞安全箱……')).toBe(
      '太爽了！ 大红 ，快塞安全箱…',
    );

    const coolFrame = buildQwenWsRunTaskPayload({
      taskId: 'task-cool',
      model: 'qwen-audio-3.1-tts-plus',
      voice: 'longanhuan_v3.1',
      emotion: 'energetic',
      enableInstruction: true,
      speechRateMultiplier: 0.95,
      pitchMultiplier: 0.94,
      stylePreset: 'cool',
    });
    expect(coolFrame.payload.parameters.pitch).toBeLessThan(0.95);
    expect(String(coolFrame.payload.parameters.instruction)).toContain('老练队友');
  });

  it('resolves DashScope Single-Key mode cleanly across text and vision payloads', async () => {
    const { resolveEffectiveLlmConfig } = await import('../shared/aiClient');
    const baseSettings = {
      llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
      llmApiKey: '',
      llmModel: 'hy4-flash',
      disableThinking: true,
      dashscopeApiKey: '',
      dashscopeRegion: 'beijing' as const,
      dashscopeCustomUrl: '',
    };

    const hy4 = resolveEffectiveLlmConfig({
      messages: [{ role: 'user', content: '你好' }],
      settings: { ...baseSettings, llmApiKey: 'th-key', dashscopeApiKey: 'ds-key' },
    });
    expect(hy4?.provider).toBe('hy4');
    expect(hy4?.model).toBe('hy4-flash');

    const dsText = resolveEffectiveLlmConfig({
      messages: [{ role: 'user', content: '今天密码多少？' }],
      settings: { ...baseSettings, dashscopeApiKey: 'ds-only-key' },
    });
    expect(dsText?.provider).toBe('dashscope');
    expect(dsText?.model).toBe('qwen-plus');
    expect(dsText?.baseUrl).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');

    const dsVision = resolveEffectiveLlmConfig({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看看结算图' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,abc' } },
          ],
        },
      ],
      settings: { ...baseSettings, dashscopeApiKey: 'ds-only-key' },
    });
    expect(dsVision?.provider).toBe('dashscope');
    expect(dsVision?.model).toBe('qwen-vl-plus');

    const prevTokenhub = process.env.TOKENHUB_API_KEY;
    const prevHy4 = process.env.HY4_API_KEY;
    const prevDash = process.env.DASHSCOPE_API_KEY;
    const prevTokenPlan = process.env.TOKEN_PLAN_API_KEY;
    delete process.env.TOKENHUB_API_KEY;
    delete process.env.HY4_API_KEY;
    delete process.env.DASHSCOPE_API_KEY;
    delete process.env.TOKEN_PLAN_API_KEY;
    try {
      expect(
        resolveEffectiveLlmConfig({
          messages: [{ role: 'user', content: '离线测试' }],
          settings: baseSettings,
        }),
      ).toBeNull();
    } finally {
      if (prevTokenhub !== undefined) process.env.TOKENHUB_API_KEY = prevTokenhub;
      if (prevHy4 !== undefined) process.env.HY4_API_KEY = prevHy4;
      if (prevDash !== undefined) process.env.DASHSCOPE_API_KEY = prevDash;
      if (prevTokenPlan !== undefined) process.env.TOKEN_PLAN_API_KEY = prevTokenPlan;
    }
  });

  it('starts from legacy 3.0 train_30_plan profile and switches cleanly to 3.1 prod_31_flash with independent keys', async () => {
    const { resolveEffectiveLlmConfig } = await import('../shared/aiClient');

    const legacySettings = { ...DEFAULT_SETTINGS, qwenVoiceProfile: "train_30_plan" as const,
      ttsModel: "qwen-audio-3.0-tts-plus", ttsVoiceId: DEFAULT_SETTINGS.ttsVoiceId30,
      ttsModel31: "cosyvoice-v3.5-plus", ttsVoiceId31: (await import("../src/services/defaults")).DEFAULT_KID1_VOICE_ID,
      customVoiceId: "", asrModel: "qwen-audio-3.0-asr-flash" };
    expect(legacySettings.qwenVoiceProfile).toBe('train_30_plan');
    expect(legacySettings.ttsModel).toBe('qwen-audio-3.0-tts-plus');
    expect(legacySettings.ttsVoiceId).toBe('qwen-audio-3.0-tts-plus-longlanlingying');
    expect(legacySettings.ttsVoiceId30).toBe('qwen-audio-3.0-tts-plus-longlanlingying');
    expect(legacySettings.ttsVoiceId31).toBe(DEFAULT_KID1_VOICE_ID);
    expect(legacySettings.ttsModel31).toBe('cosyvoice-v3.5-plus');
    expect(legacySettings.ttsStylePreset).toBe('lively');
    expect(legacySettings.asrModel).toBe('qwen-audio-3.0-asr-flash');
    expect(legacySettings.ttsWsUrl).toBe('wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference');

    expect(QWEN_VOICE_PROFILES.train_30_plan.ttsModel).toBe('qwen-audio-3.0-tts-plus');
    expect(QWEN_VOICE_PROFILES.prod_31_flash.ttsModel).toBe('qwen-audio-3.1-tts-flash');

    const to31Patch = buildQwenProfileSwitchPatch(
      {
        qwenVoiceProfile: 'train_30_plan',
        ttsVoiceId: 'longanlufeng',
        ttsVoiceId30: 'qwen-audio-3.0-tts-plus-longlanlingying',
        ttsVoiceId31: 'anyuqing_v3.1',
      },
      'prod_31_flash',
    );
    expect(to31Patch.qwenVoiceProfile).toBe('prod_31_flash');
    expect(to31Patch.ttsModel).toBe('qwen-audio-3.1-tts-flash');
    expect(to31Patch.asrModel).toBe('qwen3-asr-flash');
    expect(to31Patch.ttsVoiceId).toBe('anyuqing_v3.1');
    expect(to31Patch.ttsVoiceId30).toBe('longanlufeng');
    expect(to31Patch.ttsVoiceId31).toBe('anyuqing_v3.1');

    const backTo30Patch = buildQwenProfileSwitchPatch(
      {
        qwenVoiceProfile: 'prod_31_flash',
        ttsVoiceId: 'qiaoxiaojiao_v3.1',
        ttsVoiceId30: to31Patch.ttsVoiceId30 ?? 'longanlufeng',
        ttsVoiceId31: to31Patch.ttsVoiceId31 ?? 'anyuqing_v3.1',
      },
      'train_30_plan',
    );
    expect(backTo30Patch.qwenVoiceProfile).toBe('train_30_plan');
    expect(backTo30Patch.ttsModel).toBe('qwen-audio-3.0-tts-plus');
    expect(backTo30Patch.asrModel).toBe('qwen-audio-3.0-asr-flash');
    expect(backTo30Patch.ttsVoiceId).toBe('longanlufeng');
    expect(backTo30Patch.ttsVoiceId31).toBe('qiaoxiaojiao_v3.1');

    expect(
      normalizeTtsVoiceForModel('longanlingxi', 'qwen-audio-3.0-tts-plus'),
    ).toBe('qwen-audio-3.0-tts-plus-longlanlingying');
    expect(
      normalizeTtsVoiceForModel('longanhuan_v3.1', 'qwen-audio-3.0-tts-plus'),
    ).toBe('qwen-audio-3.0-tts-plus-longlanlingying');
    expect(
      normalizeTtsVoiceForModel(
        'qwen-audio-3.0-tts-plus-longlanlingying',
        'qwen-audio-3.0-tts-plus',
      ),
    ).toBe('qwen-audio-3.0-tts-plus-longlanlingying');
    expect(
      normalizeTtsVoiceForModel('longanlingxin', 'qwen-audio-3.0-tts-plus'),
    ).toBe('longanlingxin');
    expect(
      normalizeTtsVoiceForModel('longanlufeng', 'qwen-audio-3.0-tts-plus'),
    ).toBe('longanlufeng');
    expect(
      normalizeTtsVoiceForModel('longanhuan_v3.1', 'qwen-audio-3.0-tts-flash'),
    ).toBe('longanhuan_v3.6');
    expect(
      normalizeTtsVoiceForModel('longanlingxin', 'qwen-audio-3.1-tts-flash'),
    ).toBe('longanlingxin_v3.1');
    expect(
      normalizeTtsVoiceForModel('longanhuan_v3.6', 'qwen-audio-3.1-tts-flash'),
    ).toBe('longanhuan_v3.1');
    expect(
      normalizeTtsVoiceForModel('longanlufeng', 'qwen-audio-3.1-tts-flash'),
    ).toBe('anyuqing_v3.1');
    expect(
      normalizeTtsVoiceForModel(
        'qwen-audio-3.0-tts-plus-longlanlingying',
        'qwen-audio-3.1-tts-flash',
      ),
    ).toBe('anyuqing_v3.1');
    expect(
      normalizeTtsVoiceForModel('qiaoxiaojiao_v3.1', 'qwen-audio-3.1-tts-plus'),
    ).toBe('longanhuan_v3.1');

    expect(
      resolveActiveQwenApiKey({
        qwenVoiceProfile: 'prod_31_flash',
        dashscopeApiKey: '',
        dashscopeTokenPlanApiKey: 'sk-sp-only-train',
      }),
    ).toBe('');
    expect(
      resolveActiveQwenApiKey({
        qwenVoiceProfile: 'train_30_plan',
        dashscopeApiKey: 'sk-ws-only-prod',
        dashscopeTokenPlanApiKey: '',
      }),
    ).toBe('');
    expect(
      resolveActiveQwenApiKey({
        qwenVoiceProfile: 'train_30_plan',
        dashscopeApiKey: 'sk-ws-only-prod',
        dashscopeTokenPlanApiKey: 'sk-sp-only-train',
      }),
    ).toBe('sk-sp-only-train');

    const flashFrame = buildQwenWsRunTaskPayload({
      taskId: 'task-flash',
      model: 'qwen-audio-3.1-tts-flash',
      voice: 'longanhuan_v3.1',
      emotion: 'energetic',
      enableInstruction: true,
    });
    expect(flashFrame.payload.parameters.sample_rate).toBe(24000);
    expect(flashFrame.payload.parameters.bit_rate).toBe(128);
    expect(flashFrame.payload.parameters.language_hints).toEqual(['zh']);
    expect(flashFrame.payload.parameters.enable_markdown_filter).toBe(true);

    const cosyFrame = buildQwenWsRunTaskPayload({
      taskId: 'task-cosy',
      model: 'cosyvoice-v3-plus',
      voice: 'longanyang',
      emotion: 'energetic',
    });
    expect(cosyFrame.payload.parameters.sample_rate).toBe(24000);
    expect(cosyFrame.payload.parameters.bit_rate).toBeUndefined();
    expect(cosyFrame.payload.parameters.language_hints).toBeUndefined();
    expect(cosyFrame.payload.parameters.enable_markdown_filter).toBeUndefined();

    const bjWsHosts = resolveDashScopeHosts('beijing', '', 'sk-ws-test-key');
    expect(bjWsHosts.compatibleChatUrl).toBe(
      'https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1/chat/completions',
    );
    expect(bjWsHosts.defaultWsUrl).toBe('wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference');

    const sgWsHosts = resolveDashScopeHosts('singapore', '', 'sk-ws-test-key');
    expect(sgWsHosts.compatibleChatUrl).toBe(
      'https://maas.qwencloudapi.com/compatible-mode/v1/chat/completions',
    );
    expect(sgWsHosts.defaultWsUrl).toBe('wss://maas.qwencloudapi.com/api-ws/v1/inference');
    expect(bjWsHosts.voiceCustomizationUrl).toBe(
      'https://cn-beijing.maas.qianwenaiapi.com/api/v1/services/audio/tts/customization',
    );
    expect(sgWsHosts.voiceCustomizationUrl).toBe(
      'https://maas.qwencloudapi.com/api/v1/services/audio/tts/customization',
    );

    expect(sanitizeVoicePrefix('Hack_Claw!01')).toBe('hackclaw01');
    expect(sanitizeVoicePrefix('___')).toBe('hackclaw');
    expect(inferTargetModelFromCustomVoiceId('cosyvoice-v3.5-plus-myvoice-123abc')).toBe(
      'cosyvoice-v3.5-plus',
    );
    expect(inferTargetModelFromCustomVoiceId('qwen-audio-3.1-tts-plus-vd-hack-xyz')).toBe(
      'qwen-audio-3.1-tts-plus',
    );
    expect(inferTargetModelFromCustomVoiceId('anyuqing_v3.1')).toBeNull();

    expect(
      normalizeTtsVoiceForModel('cosyvoice-v3.5-plus-myvoice-123abc', 'cosyvoice-v3.5-plus'),
    ).toBe('cosyvoice-v3.5-plus-myvoice-123abc');
    expect(
      normalizeTtsVoiceForModel('qwen-audio-3.1-tts-plus-vd-hack-xyz', 'qwen-audio-3.1-tts-plus'),
    ).toBe('qwen-audio-3.1-tts-plus-vd-hack-xyz');
    expect(normalizeTtsVoiceForModel('anyuqing_v3.1', 'cosyvoice-v3.5-plus')).toBe('longanyang');

    const cosy35Frame = buildQwenWsRunTaskPayload({
      taskId: 'task-cosy35',
      model: 'cosyvoice-v3.5-plus',
      voice: 'cosyvoice-v3.5-plus-myvoice-123abc',
      emotion: 'excited',
      format: 'mp3',
    });
    expect(cosy35Frame.payload.parameters.sample_rate).toBe(24000);
    expect(cosy35Frame.payload.parameters.bit_rate).toBe(256);

    const switchFromCosyTo30 = buildQwenProfileSwitchPatch(
      {
        qwenVoiceProfile: 'prod_31_flash',
        ttsModel: 'cosyvoice-v3.5-plus',
        ttsModel31: 'cosyvoice-v3.5-plus',
        ttsVoiceId: 'cosyvoice-v3.5-plus-myvoice-123abc',
        ttsVoiceId30: 'qwen-audio-3.0-tts-plus-longlanlingying',
        ttsVoiceId31: 'cosyvoice-v3.5-plus-myvoice-123abc',
      },
      'train_30_plan',
    );
    expect(switchFromCosyTo30.ttsModel).toBe('qwen-audio-3.0-tts-plus');
    expect(switchFromCosyTo30.ttsModel31).toBe('cosyvoice-v3.5-plus');
    expect(switchFromCosyTo30.ttsVoiceId31).toBe('cosyvoice-v3.5-plus-myvoice-123abc');

    const switchBackToCosy = buildQwenProfileSwitchPatch(
      {
        qwenVoiceProfile: 'train_30_plan',
        ttsModel: 'qwen-audio-3.0-tts-plus',
        ttsModel31: switchFromCosyTo30.ttsModel31,
        ttsVoiceId: switchFromCosyTo30.ttsVoiceId ?? 'qwen-audio-3.0-tts-plus-longlanlingying',
        ttsVoiceId30: switchFromCosyTo30.ttsVoiceId30 ?? 'qwen-audio-3.0-tts-plus-longlanlingying',
        ttsVoiceId31: switchFromCosyTo30.ttsVoiceId31 ?? 'cosyvoice-v3.5-plus-myvoice-123abc',
      },
      'prod_31_flash',
    );
    expect(switchBackToCosy.ttsModel).toBe('cosyvoice-v3.5-plus');
    expect(switchBackToCosy.ttsVoiceId).toBe('cosyvoice-v3.5-plus-myvoice-123abc');

    const bjTokenPlanHosts = resolveDashScopeHosts('beijing', '', 'sk-sp-test-key');
    expect(bjTokenPlanHosts.compatibleChatUrl).toBe(
      'https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1/chat/completions',
    );
    expect(bjTokenPlanHosts.qwenAudioHttpTtsUrl).toBe(
      'https://token-plan.maas.qianwenaiapi.com/api/v1/services/audio/tts/SpeechSynthesizer',
    );
    expect(bjTokenPlanHosts.nativeTtsUrl).toBe(
      'https://token-plan.maas.qianwenaiapi.com/api/v1/services/aigc/multimodal-generation/generation',
    );

    const sgTokenPlanHosts = resolveDashScopeHosts('singapore', '', 'sk-sp-test-key');
    expect(sgTokenPlanHosts.compatibleChatUrl).toBe(
      'https://token-plan.maas.qwencloudapi.com/compatible-mode/v1/chat/completions',
    );
    expect(sgTokenPlanHosts.qwenAudioHttpTtsUrl).toBe(
      'https://token-plan.maas.qwencloudapi.com/api/v1/services/audio/tts/SpeechSynthesizer',
    );

    const legacyHosts = resolveDashScopeHosts('beijing', '', 'sk-legacy');
    expect(legacyHosts.compatibleChatUrl).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    );

    const tokenPlanLlm = resolveEffectiveLlmConfig({
      messages: [{ role: 'user', content: '测试TokenPlan文本路由' }],
      settings: {
        llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
        llmApiKey: '',
        llmModel: 'hy4-flash',
        disableThinking: true,
        qwenVoiceProfile: 'train_30_plan',
        dashscopeTokenPlanApiKey: 'sk-sp-test-key',
        dashscopeApiKey: 'sk-ws-test-key',
        dashscopeRegion: 'beijing',
        dashscopeCustomUrl: '',
      },
    });
    expect(tokenPlanLlm?.provider).toBe('dashscope');
    expect(tokenPlanLlm?.model).toBe('qwen3.8-flash');
    expect(tokenPlanLlm?.baseUrl).toBe('https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1');

    const tokenPlanVision = resolveEffectiveLlmConfig({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看看结算图' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,abc' } },
          ],
        },
      ],
      settings: {
        llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
        llmApiKey: '',
        llmModel: 'hy4-flash',
        disableThinking: true,
        qwenVoiceProfile: 'train_30_plan',
        dashscopeTokenPlanApiKey: 'sk-sp-test-key',
        dashscopeApiKey: '',
        dashscopeRegion: 'beijing',
        dashscopeCustomUrl: '',
      },
    });
    expect(tokenPlanVision?.provider).toBe('dashscope');
    expect(tokenPlanVision?.model).toBe('qwen3.8-flash');
    expect(tokenPlanVision?.baseUrl).toBe('https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1');

    const wsLlm = resolveEffectiveLlmConfig({
      messages: [{ role: 'user', content: '测试路由' }],
      settings: {
        llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
        llmApiKey: '',
        llmModel: 'hy4-flash',
        disableThinking: true,
        qwenVoiceProfile: 'prod_31_flash',
        dashscopeApiKey: 'sk-ws-test-key',
        dashscopeRegion: 'beijing',
        dashscopeCustomUrl: '',
      },
    });
    expect(wsLlm?.provider).toBe('dashscope');
    expect(wsLlm?.baseUrl).toBe('https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1');

    const wsVision = resolveEffectiveLlmConfig({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看看结算图' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,abc' } },
          ],
        },
      ],
      settings: {
        llmBaseUrl: 'https://tokenhub.tencentmaas.com/v1',
        llmApiKey: '',
        llmModel: 'hy4-flash',
        disableThinking: true,
        qwenVoiceProfile: 'prod_31_flash',
        dashscopeApiKey: 'sk-ws-test-key',
        dashscopeRegion: 'beijing',
        dashscopeCustomUrl: '',
      },
    });
    expect(wsVision?.provider).toBe('dashscope');
    expect(wsVision?.model).toBe('qwen3-vl-plus');
  });

  it('builds Token Plan HTTP TTS payload and handles HTTP TTS 400 retry, SSE PCM streaming, sync URL PCM fallback, and 3.0 ASR', async () => {
    const httpBody = buildQwenAudioHttpTtsBody({
      model: 'qwen-audio-3.0-tts-plus',
      text: '撤离点已开放，准备走。',
      voice: 'longanlingxin',
      format: 'pcm',
      emotion: 'excited',
      speechRateMultiplier: 1.08,
      pitchMultiplier: 1.0,
      enableInstruction: true,
    });
    expect(httpBody.model).toBe('qwen-audio-3.0-tts-plus');
    expect(httpBody.input.voice).toBe('longanlingxin');
    expect(httpBody.input.format).toBe('pcm');
    expect(httpBody.input.sample_rate).toBe(24000);
    expect(httpBody.input.instruction).toBeTruthy();

    const baseSettings = {
      qwenVoiceProfile: 'train_30_plan' as const,
      dashscopeTokenPlanApiKey: 'sk-sp-test-key',
      dashscopeApiKey: '',
      dashscopeRegion: 'beijing' as const,
      dashscopeCustomUrl: '',
      ttsModel: 'qwen-audio-3.0-tts-plus',
      ttsVoiceId: 'longanlingxin',
      ttsEnableEmotionInstruction: true,
      ttsSpeechRate: 1.05,
      ttsPitch: 1.0,
      ttsWsUrl: 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference',
      asrModel: 'qwen-audio-3.0-asr-flash',
    };

    const ttsCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockMp3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x01]);
    const fetchMock1 = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/SpeechSynthesizer')) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        ttsCalls.push({ url, body: parsed });
        if (ttsCalls.length === 1) {
          return new Response(JSON.stringify({ code: 'InvalidParameter', message: 'instruction unsupported' }), {
            status: 400,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({ output: { audio: { url: 'https://cdn.example.test/audio.mp3' } } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === 'https://cdn.example.test/audio.mp3') {
        return new Response(mockMp3Bytes, {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock1);
    try {
      const ttsRes = await callQwenTts({
        text: '收到信号，先拉烟。',
        emotion: 'excited',
        settings: baseSettings,
      });
      expect(ttsRes.ok).toBe(true);
      expect(ttsCalls).toHaveLength(2);
      expect(ttsCalls[0].url).toBe(
        'https://token-plan.maas.qianwenaiapi.com/api/v1/services/audio/tts/SpeechSynthesizer',
      );
      expect((ttsCalls[0].body.input as Record<string, unknown>).instruction).toBeTruthy();
      expect((ttsCalls[1].body.input as Record<string, unknown>).instruction).toBeUndefined();
      expect(ttsRes.audioDataUrl).toBe(
        `data:audio/mpeg;base64,${Buffer.from(mockMp3Bytes).toString('base64')}`,
      );
    } finally {
      vi.unstubAllGlobals();
    }

    const pcmChunk1 = Buffer.from([1, 2, 3, 4]).toString('base64');
    const pcmChunk2 = Buffer.from([5, 6, 7, 8]).toString('base64');
    let sseHeader = '';
    let sseFormat = '';
    const fetchMock2 = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toBe(
        'https://token-plan.maas.qianwenaiapi.com/api/v1/services/audio/tts/SpeechSynthesizer',
      );
      const headers = new Headers(init?.headers);
      sseHeader = headers.get('X-DashScope-SSE') ?? '';
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { input?: { format?: string } };
      sseFormat = parsed.input?.format ?? '';

      const sseText = [
        `data: ${JSON.stringify({ output: { audio: { data: pcmChunk1 } } })}\n\n`,
        `data: ${JSON.stringify({ output: { audio: { data: pcmChunk2 } } })}\n\n`,
        `data: ${JSON.stringify({ output: { finish_reason: 'stop' } })}\n\n`,
      ].join('');
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(sseText));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    });

    vi.stubGlobal('fetch', fetchMock2);
    try {
      const events: Array<{ type: string; pcmBase64?: string; sampleRate?: number; ok?: boolean }> = [];
      await callQwenAudioWsTtsStream(
        {
          text: '流式测试开始。',
          emotion: 'caring',
          settings: baseSettings,
        },
        (evt) => events.push(evt),
      );
      expect(sseHeader).toBe('enable');
      expect(sseFormat).toBe('pcm');
      const chunkEvents = events.filter((e) => e.type === 'chunk');
      expect(chunkEvents).toEqual([
        { type: 'chunk', pcmBase64: pcmChunk1, sampleRate: 24000 },
        { type: 'chunk', pcmBase64: pcmChunk2, sampleRate: 24000 },
      ]);
      expect(events[events.length - 1]).toEqual({ type: 'done', ok: true });
    } finally {
      vi.unstubAllGlobals();
    }

    const fallbackRawPcm = new Uint8Array([10, 20, 30, 40, 50, 60]);
    const fetchMock2b = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/SpeechSynthesizer')) {
        return new Response(
          JSON.stringify({ output: { audio: { data: '', url: 'https://cdn.example.test/out.pcm' } } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === 'https://cdn.example.test/out.pcm') {
        return new Response(fallbackRawPcm, {
          status: 200,
          headers: { 'content-type': 'audio/pcm' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock2b);
    try {
      const events: Array<{ type: string; pcmBase64?: string; sampleRate?: number; ok?: boolean }> = [];
      await callQwenAudioWsTtsStream(
        {
          text: '同步JSON回退测试。',
          emotion: 'happy',
          settings: baseSettings,
        },
        (evt) => events.push(evt),
      );
      expect(events).toEqual([
        { type: 'chunk', pcmBase64: Buffer.from(fallbackRawPcm).toString('base64'), sampleRate: 24000 },
        { type: 'done', ok: true },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }

    let asrUrl = '';
    let asrModelUsed = '';
    const fetchMock3 = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      asrUrl = String(input);
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
      asrModelUsed = parsed.model ?? '';
      return new Response(
        JSON.stringify({ output: { text: '海爪 跑到零号大坝 卡站备' } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    vi.stubGlobal('fetch', fetchMock3);
    try {
      const asrRes = await callQwenAsr({
        audioBase64: 'UklGRg==',
        mimeType: 'audio/wav',
        hotwords: ['骇爪', '跑刀'],
        settings: baseSettings,
      });
      expect(asrUrl).toBe(
        'https://token-plan.maas.qianwenaiapi.com/api/v1/services/aigc/multimodal-generation/generation',
      );
      expect(asrModelUsed).toBe('qwen-audio-3.0-asr-flash');
      expect(asrRes.ok).toBe(true);
      expect(asrRes.text).toBe('骇爪 跑刀零号大坝 卡战备');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('loads .env and .env.local with .env.local precedence and preserves pre-existing process.env vars', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hackclaw-env-'));
    const envVarPre = 'HACKCLAW_TEST_PREEXISTING_ENV';
    const envVarOverride = 'HACKCLAW_TEST_OVERRIDE_ENV';
    const envVarQuoted = 'HACKCLAW_TEST_QUOTED_ENV';

    const prevPre = process.env[envVarPre];
    const prevOverride = process.env[envVarOverride];
    const prevQuoted = process.env[envVarQuoted];

    process.env[envVarPre] = 'keep-preexisting-value';
    delete process.env[envVarOverride];
    delete process.env[envVarQuoted];

    try {
      fs.writeFileSync(
        path.join(tmpDir, '.env'),
        [
          '# comment line',
          `${envVarPre}=should-not-overwrite`,
          `${envVarOverride}=from-dotenv`,
          `export ${envVarQuoted}="quoted-from-dotenv"`,
        ].join('\n'),
        'utf-8',
      );
      fs.writeFileSync(
        path.join(tmpDir, '.env.local'),
        `${envVarOverride}='from-dotenv-local'`,
        'utf-8',
      );

      const loaded = loadLocalEnvFiles([tmpDir]);
      expect(loaded).toHaveLength(2);
      expect(process.env[envVarPre]).toBe('keep-preexisting-value');
      expect(process.env[envVarOverride]).toBe('from-dotenv-local');
      expect(process.env[envVarQuoted]).toBe('quoted-from-dotenv');
    } finally {
      if (prevPre === undefined) delete process.env[envVarPre];
      else process.env[envVarPre] = prevPre;
      if (prevOverride === undefined) delete process.env[envVarOverride];
      else process.env[envVarOverride] = prevOverride;
      if (prevQuoted === undefined) delete process.env[envVarQuoted];
      else process.env[envVarQuoted] = prevQuoted;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Step 1: Edge Visual Trigger (PRD §Real-Time Step 1)', () => {
  const makeBgra = (w: number, h: number, b: number, g: number, r: number): Uint8Array => {
    const buf = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const off = i * 4;
      buf[off] = b;
      buf[off + 1] = g;
      buf[off + 2] = r;
      buf[off + 3] = 255;
    }
    return buf;
  };

  it('rejects orange/brown crate tones without false red_loot_flash triggers', () => {
    const bgra = makeBgra(160, 90, 30, 85, 190); // |g - b| = 55 > 16
    const sig = analyzeDeltaForceFrameBgra(bgra, 160, 90, 10);
    expect(sig.event).toBe('none');
    expect(sig.isInventoryOpen).toBe(false);
  });

  it('detects red_loot_flash when dark inventory ROI contains crimson loot pixels', () => {
    const w = 160;
    const h = 90;
    const bgra = makeBgra(w, h, 35, 34, 34); // dark inventory slate UI
    // Paint a 16x10 crimson loot card inside inventory ROI [58..131, 11..83]
    for (let y = 30; y < 40; y += 1) {
      for (let x = 70; x < 86; x += 1) {
        const off = (y * w + x) * 4;
        bgra[off] = 32;
        bgra[off + 1] = 32;
        bgra[off + 2] = 192;
      }
    }
    const sig = analyzeDeltaForceFrameBgra(bgra, w, h, 5);
    expect(sig.isInventoryOpen).toBe(true);
    expect(sig.crimsonLootRatio).toBeGreaterThanOrEqual(0.0095);
    expect(sig.event).toBe('red_loot_flash');
    expect(sig.confidence).toBeGreaterThan(0);
  });

  it('rejects thin right-side container header bars and dark failure banners', () => {
    const w = 160;
    const h = 90;
    // 1. Open slate UI with ONLY container header strip in top-right (x >= 58%, y < 16.5%)
    const invOnlyHeader = makeBgra(w, h, 35, 34, 34);
    for (let y = 10; y < 14; y += 1) {
      for (let x = 100; x < 126; x += 1) {
        const off = (y * w + x) * 4;
        invOnlyHeader[off] = 40;
        invOnlyHeader[off + 1] = 40;
        invOnlyHeader[off + 2] = 125;
      }
    }
    const sigHeader = analyzeDeltaForceFrameBgra(invOnlyHeader, w, h, 5);
    expect(sigHeader.isInventoryOpen).toBe(true);
    expect(sigHeader.event).toBe('none');

    // 2. Pitch-black KIA/failure screen with red banner text (not uniform slate UI)
    const deathScreen = makeBgra(w, h, 8, 8, 8);
    for (let y = 35; y < 52; y += 1) {
      for (let x = 60; x < 105; x += 1) {
        const off = (y * w + x) * 4;
        deathScreen[off] = 30;
        deathScreen[off + 1] = 30;
        deathScreen[off + 2] = 190;
      }
    }
    const sigDeath = analyzeDeltaForceFrameBgra(deathScreen, w, h, 5);
    expect(sigDeath.isInventoryOpen).toBe(false);
    expect(sigDeath.event).toBe('none');
  });

  it('detects low_hp_danger from red vignette border outside inventory', () => {
    const w = 160;
    const h = 90;
    const bgra = makeBgra(w, h, 120, 128, 125); // bright normal scene center
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (y < 6 || y >= h - 6 || x < 8 || x >= w - 8) {
          const off = (y * w + x) * 4;
          bgra[off] = 20;
          bgra[off + 1] = 20;
          bgra[off + 2] = 185;
        }
      }
    }
    const sig = analyzeDeltaForceFrameBgra(bgra, w, h, 12);
    expect(sig.isInventoryOpen).toBe(false);
    expect(sig.edgeDangerRatio).toBeGreaterThanOrEqual(0.075);
    expect(sig.event).toBe('low_hp_danger');
  });

  it('rejects single-sided red walls/containers without symmetric vignette', () => {
    const w = 160;
    const h = 90;
    const bgra = makeBgra(w, h, 120, 128, 125);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const off = (y * w + x) * 4;
        bgra[off] = 25;
        bgra[off + 1] = 25;
        bgra[off + 2] = 190;
      }
    }
    const sig = analyzeDeltaForceFrameBgra(bgra, w, h, 12);
    expect(sig.event).toBe('none');
  });

  it('detects high_action_combat when non-inventory motionScore >= 36', () => {
    const bgra = makeBgra(160, 90, 110, 115, 112);
    const sig = analyzeDeltaForceFrameBgra(bgra, 160, 90, 40);
    expect(sig.isInventoryOpen).toBe(false);
    expect(sig.event).toBe('high_action_combat');
  });
});

describe('Step 1: Adaptive VAD Voice Wake & Intent Heuristics', () => {
  const makeTone = (samples: number, amp: number, freq = 333, sampleRate = 16000): Float32Array => {
    const out = new Float32Array(samples);
    for (let i = 0; i < samples; i += 1) {
      out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
    return out;
  };

  it('rejects transient <100ms mechanical keyboard clicks without triggering speech_start', () => {
    const vad = new AdaptiveVoiceDetector(16000, 'normal');
    const click = makeTone(480 * 2, 0.25); // 60ms click
    const silence = makeTone(480 * 30, 0.001);
    const events = [
      ...vad.push(click, false),
      ...vad.push(silence, false),
    ];
    expect(events.some((e) => e.type === 'speech_start')).toBe(false);
    expect(events.some((e) => e.type === 'speech_end')).toBe(false);
  });

  it('emits speech_start and speech_end for valid voiced utterance with hangover', () => {
    const vad = new AdaptiveVoiceDetector(16000, 'normal');
    const preSilence = makeTone(480 * 10, 0.002);
    const speech = makeTone(480 * 24, 0.08); // 720ms
    const postSilence = makeTone(480 * 30, 0.002); // 900ms hangover
    const events = [
      ...vad.push(preSilence, false),
      ...vad.push(speech, false),
      ...vad.push(postSilence, false),
    ];
    const starts = events.filter((e) => e.type === 'speech_start');
    const ends = events.filter((e) => e.type === 'speech_end');
    expect(starts.length).toBe(1);
    expect(ends.length).toBe(1);
    if (ends[0]?.type === 'speech_end') {
      expect(ends[0].durationMs).toBeGreaterThanOrEqual(420);
    }
  });

  it('emits barge_in and speech_start when loud speech interrupts active TTS playback', () => {
    const vad = new AdaptiveVoiceDetector(16000, 'normal');
    const bargeVoice = makeTone(480 * 10, 0.14); // 300ms > 240ms barge-in threshold
    const events = vad.push(bargeVoice, true);
    expect(events.some((e) => e.type === 'barge_in')).toBe(true);
    expect(events.some((e) => e.type === 'speech_start')).toBe(true);
  });

  it('matches wake words and detects screen-context utterances accurately', () => {
    expect(matchesWakeWord('小麦快看我包里是不是出红了')).toBe(true);
    expect(matchesWakeWord('骇爪这波怎么打')).toBe(true);
    expect(matchesWakeWord('前面房子里有脚步声')).toBe(false);

    expect(shouldAttachScreenForUtterance('快看屏幕我好像出大红了')).toBe(true);
    expect(shouldAttachScreenForUtterance('安全箱里这个金条值多少钱')).toBe(true);
    expect(shouldAttachScreenForUtterance('辛苦了喝口水休息一下')).toBe(false);
  });

  it('decorates Qwen-Audio-3.1 text with native nonverbal emotion tags only when enabled and untagged', () => {
    expect(
      decorateTextWithQwenAudioTags('出大红啦！！', 'qwen-audio-3.1-tts-flash', 'ecstatic', true),
    ).toBe('[gasp][excited]出大红啦！！');
    expect(
      decorateTextWithQwenAudioTags('摸摸头呀', 'qwen-audio-3.1-tts-flash', 'happy', true),
    ).toBe('[giggles]摸摸头呀');
    expect(
      decorateTextWithQwenAudioTags('前方有脚步声', 'qwen-audio-3.1-tts-plus', 'quiet', true),
    ).toBe('[whispers]前方有脚步声');
    expect(
      decorateTextWithQwenAudioTags('下把赢回来', 'qwen-audio-3.1-tts-flash', 'sad', true),
    ).toBe('[sighing][empathetic]下把赢回来');
    expect(
      decorateTextWithQwenAudioTags('别老戳我啦', 'qwen-audio-3.1-tts-flash', 'annoyed', true),
    ).toBe('[snorts]别老戳我啦');
    expect(
      decorateTextWithQwenAudioTags('早上好', 'qwen-audio-3.1-tts-flash', 'energetic', true),
    ).toBe('早上好');

    // Do not double-tag already annotated lines, disabled instruction toggle, or non-3.x models
    expect(
      decorateTextWithQwenAudioTags('[laughing]哈哈太肥了', 'qwen-audio-3.1-tts-flash', 'happy', true),
    ).toBe('[laughing]哈哈太肥了');
    expect(
      decorateTextWithQwenAudioTags('摸摸头', 'qwen-audio-3.1-tts-flash', 'happy', false),
    ).toBe('摸摸头');
    expect(
      decorateTextWithQwenAudioTags('摸摸头', 'cosyvoice-v3-plus', 'happy', true),
    ).toBe('摸摸头');
    expect(
      decorateTextWithQwenAudioTags('摸摸头', 'qwen3-tts-flash', 'happy', true),
    ).toBe('摸摸头');
  });
});

describe('Step 2: Relative Cursor Look-At, Silent Mini-Theater & Daily Fortune (shared/petBehavior)', () => {
  it('classifies late-night sleepy hours between 00:00 and 05:59 accurately', () => {
    expect(isLateNightHour(0)).toBe(true);
    expect(isLateNightHour(3)).toBe(true);
    expect(isLateNightHour(5)).toBe(true);
    expect(isLateNightHour(6)).toBe(false);
    expect(isLateNightHour(14)).toBe(false);
    expect(isLateNightHour(23)).toBe(false);
  });

  it('computes relative cursor look-at tilt toward cursor and detects proximity', () => {
    const petRect = { left: 1120, top: 18, width: 148, height: 152 }; // center (1194, 94)

    // Cursor to bottom-left of top-right pet
    const farBottomLeft = computeRelativeCursorTilt(400, 700, petRect);
    expect(farBottomLeft.leanDeg).toBeLessThan(0);
    expect(farBottomLeft.ry).toBeLessThan(0);
    expect(farBottomLeft.rx).toBeLessThan(0);
    expect(farBottomLeft.isNear).toBe(false);

    // Cursor directly near the pet
    const nearRight = computeRelativeCursorTilt(1240, 60, petRect);
    expect(nearRight.isNear).toBe(true);
    expect(nearRight.ry).toBeGreaterThan(0);
  });

  it('picks non-repeating daytime mini-shows and sleepy_doze late at night', () => {
    const dayPick = pickAutonomousMiniShow({ hour: 15, lastInteraction: 'bush_peek', random: 0 });
    expect(dayPick.interaction).not.toBe('bush_peek');

    const nightPick = pickAutonomousMiniShow({ hour: 2, lastInteraction: 'tea_heal', random: 0.25 });
    expect(nightPick.interaction).toBe('sleepy_doze');
  });

  it('returns valid Delta Force daily loot fortunes across the range', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
      const fortune = pickDailyLootFortune(r);
      expect(fortune.luck.length).toBeGreaterThan(0);
      expect(fortune.tag.length).toBeGreaterThan(0);
      expect(fortune.line.length).toBeGreaterThan(0);
    }
  });

  it('diversifies repetitive actions while allowing spin_dagger_sleep when sleepy or bored', () => {
    // Awake emotion should remap spin_dagger_sleep away from sleeping idle loop
    expect(diversifyActionId('spin_dagger_sleep', 'excited', [])).not.toBe('spin_dagger_sleep');
    // Sleepy/bored keeps spin_dagger_sleep unless repeated 3+ times
    expect(diversifyActionId('spin_dagger_sleep', 'sleepy', ['yawn'])).toBe('spin_dagger_sleep');
    // Three identical actions in a row get diversified
    expect(diversifyActionId('wave', 'happy', ['wave', 'wave'])).not.toBe('wave');
    // Normal varied actions stay intact
    expect(diversifyActionId('decode', 'smug', ['wave', 'cheer_coins'])).toBe('decode');
  });

  it('injects single-match rolling timeline context into system prompt when non-empty', () => {
    const promptWithTimeline = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-08'),
      userText: '直升机来了准备撤',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      matchTimeline: ['12:04 航天基地摸出101万+红底稀有滑膛枪', '12:06 正往直升机撤离点冲刺'],
    });
    expect(promptWithTimeline).toContain('【本局连麦画面脉络');
    expect(promptWithTimeline).toContain('101万+红底稀有滑膛枪');
  });

  it('extracts complete SSE streaming clauses incrementally without premature short fragments', () => {
    // Interjection alone (<8 chars) waits for real substance
    expect(extractNextStreamableSentence('哇靠！', 0)).toBeNull();
    // Placeholder status stays silent
    expect(extractNextStreamableSentence('破译器正在检索实时情报……', 0)).toBeNull();

    // Terminal punctuation >= 8 chars flushes immediately
    const first = extractNextStreamableSentence('哇靠！159万哈夫币！长官你太秀了吧，这把稳了！', 0);
    expect(first).toEqual({ sentence: '哇靠！159万哈夫币！', nextConsumed: 11 });

    // Short/medium comma clause (< 28 chars) waits for terminal punctuation to keep natural intonation
    const mediumPartial = '哇靠！159万哈夫币！长官你刚才行政楼这波操作太丝滑了，对面';
    expect(extractNextStreamableSentence(mediumPartial, first!.nextConsumed)).toBeNull();

    // Long comma pause >= 28 chars flushes cleanly
    const longClauseFull =
      '哇靠！159万哈夫币！长官你刚才在零号大坝行政楼二楼东侧这波穿烟反杀操作太丝滑，对面完全没反应过来！';
    const second = extractNextStreamableSentence(longClauseFull, first!.nextConsumed);
    expect(second).toEqual({
      sentence: '长官你刚才在零号大坝行政楼二楼东侧这波穿烟反杀操作太丝滑，',
      nextConsumed: longClauseFull.indexOf('对面'),
    });
    expect(longClauseFull.slice(second!.nextConsumed)).toBe('对面完全没反应过来！');
  });
});

describe('Structured Match Archive & Memory Reflection Helpers', () => {
  it('parses and sanitizes optional match_detail fields from structured assistant JSON', () => {
    const raw = JSON.stringify({
      text: '零号大坝大胜撤离！',
      emotion: 'ecstatic',
      action_id: 'cheer_coins',
      need_tts: true,
      battle_outcome: 'extract_success',
      match_detail: {
        map_name: '零号大坝',
        loot_value: 1591354,
        kills: 7,
        red_loot_item: '非洲之心',
      },
    });
    const parsed = parseStructuredReply(raw, 'happy', 'wave');
    expect(parsed.battle_outcome).toBe('extract_success');
    expect(parsed.match_detail).toEqual({
      mapName: '零号大坝',
      lootValue: 1591354,
      kills: 7,
      redLootItem: '非洲之心',
    });

    const sanitizedNulls = parseStructuredReply(
      JSON.stringify({
        text: '没事下把打回来。',
        emotion: 'worried',
        action_id: 'pass_water',
        battle_outcome: 'kia',
        match_detail: {
          mapName: '航天基地',
          lootValue: -10,
          kills: '999',
          causeOfDeath: '桥头被满编架死（超长截断测试超过二十四个字符的尾巴）',
          redLootItem: '未知',
        },
      }),
      'worried',
      'pass_water',
    );
    expect(sanitizedNulls.match_detail?.mapName).toBe('航天基地');
    expect(sanitizedNulls.match_detail?.lootValue).toBeUndefined();
    expect(sanitizedNulls.match_detail?.kills).toBeUndefined();
    expect(sanitizedNulls.match_detail?.redLootItem).toBeUndefined();
    expect(sanitizedNulls.match_detail?.causeOfDeath?.length).toBe(24);
  });

  it('computes per-map win rates, averages, top death causes and injects archive insights into system prompt', () => {
    const archive: StructuredMatchRecord[] = [
      {
        id: 'r1',
        date: '2026-12-08',
        outcome: 'extract_success',
        mapName: '零号大坝',
        lootValue: 1_590_000,
        kills: 7,
        timestamp: 4,
      },
      {
        id: 'r2',
        date: '2026-12-08',
        outcome: 'red_loot',
        mapName: '零号大坝',
        lootValue: 2_100_000,
        kills: 3,
        redLootItem: '非洲之心',
        timestamp: 3,
      },
      {
        id: 'r3',
        date: '2026-12-08',
        outcome: 'kia',
        mapName: '航天基地',
        causeOfDeath: '桥头老六架死',
        timestamp: 2,
      },
      {
        id: 'r4',
        date: '2026-12-08',
        outcome: 'heavy_loss',
        mapName: '航天基地',
        causeOfDeath: '桥头老六架死',
        timestamp: 1,
      },
    ];

    const stats = computeMapPerformanceStats(archive);
    const dam = stats.find((s) => s.mapName === '零号大坝')!;
    const space = stats.find((s) => s.mapName === '航天基地')!;
    expect(dam.winRatePct).toBe(100);
    expect(dam.extractions).toBe(2);
    expect(dam.total).toBe(2);
    expect(dam.avgLootValue).toBe(1845000);
    expect(space.winRatePct).toBe(0);
    expect(space.topCauses[0]).toContain('桥头老六架死');

    const insight = buildMatchArchiveInsightPrompt(archive);
    expect(insight).toContain('零号大坝');
    expect(insight).toContain('航天基地');
    expect(insight).toContain('桥头老六架死');

    const prompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-08'),
      userText: '下把去哪张图比较稳？',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      matchArchive: archive,
    });
    expect(prompt).toContain('零号大坝');
    expect(prompt).toContain('桥头老六架死');
  });

  it('deduplicates and caps merged long-term memory notes cleanly', () => {
    const existing = [
      { id: 'm1', category: 'map' as const, content: '主玩零号大坝行政楼', createdAt: 10 },
      { id: 'm2', category: 'weapon' as const, content: '爱用满改K416配五级弹', createdAt: 9 },
    ];
    const { merged, added } = mergeLongTermMemoryNotes(
      existing,
      [
        { category: 'map', content: '主玩零号大坝行政楼！' },
        { category: 'style', content: '连败后喜欢换半装跑刀回血' },
      ],
      20,
    );
    expect(added).toHaveLength(1);
    expect(added[0].content).toBe('连败后喜欢换半装跑刀回血');
    expect(merged).toHaveLength(3);

    const capped = mergeLongTermMemoryNotes(
      existing,
      Array.from({ length: 10 }, (_, idx) => ({
        category: 'note' as const,
        content: `新增习惯第${idx + 1}条记忆样本`,
      })),
      4,
    );
    expect(capped.merged).toHaveLength(4);
  });
});

describe('Voice & 2D Avatar P0/P1 Optimizations', () => {
  it('extracts emotion & action_id ahead of text cleanly and infers emotion from partial clauses', () => {
    const earlyOnlyMeta = '{"emotion":"ecstatic","action_id":"takeoff","text":"哇靠';
    expect(extractPartialStructuredReply(earlyOnlyMeta)).toEqual({
      text: '哇靠',
      emotion: 'ecstatic',
      actionId: 'takeoff',
    });

    const plainText = '先喝口水稳住心态，下把再打！';
    expect(extractPartialStructuredReply(plainText)).toEqual({ text: plainText });

    expect(inferEmotionFromPartialText('哇靠！爆出非洲之心了！', 'energetic')).toBe('ecstatic');
    expect(inferEmotionFromPartialText('连倒三把先喝口水深呼吸。', 'energetic')).toBe('worried');
    expect(inferEmotionFromPartialText('被偷背身阵亡亏麻了。', 'energetic')).toBe('sad');
    expect(inferEmotionFromPartialText('嘘小声点有老六！', 'energetic')).toBe('quiet');
    expect(inferEmotionFromPartialText('别乱摸发型会乱！', 'energetic')).toBe('annoyed');
    expect(inferEmotionFromPartialText('太晚了哈欠好困呀', 'energetic')).toBe('sleepy');
    expect(inferEmotionFromPartialText('嘿嘿恭喜撤离成功！', 'energetic')).toBe('happy');
    expect(inferEmotionFromPartialText('普通战术汇报内容', 'smug')).toBe('smug');
  });

  it('enforces 420ms post-TTS echo-tail guard and respects allowBargeIn: false in AdaptiveVoiceDetector', () => {
    const sampleRate = 16000;
    const frameSamples = 480; // 30ms
    const makeTone = (amp: number) => {
      const buf = new Float32Array(frameSamples);
      for (let i = 0; i < buf.length; i += 1) {
        buf[i] = amp * Math.sin((2 * Math.PI * 320 * i) / sampleRate);
      }
      return buf;
    };

    // Case 1: allowBargeIn = false suppresses barge_in while assistant is speaking
    const noBargeDetector = new AdaptiveVoiceDetector(sampleRate, 'normal', false);
    const loudSpeech = makeTone(0.16);
    const whileSpeakingEvents: string[] = [];
    for (let i = 0; i < 15; i += 1) {
      for (const ev of noBargeDetector.push(loudSpeech, true)) {
        whileSpeakingEvents.push(ev.type);
      }
    }
    expect(whileSpeakingEvents).toEqual([]);

    // Transitioning assistant speaking true -> false triggers 14-frame (420ms) post-speech guard
    const duringGuardEvents: string[] = [];
    for (let i = 0; i < 14; i += 1) {
      for (const ev of noBargeDetector.push(loudSpeech, false)) {
        duringGuardEvents.push(ev.type);
      }
    }
    expect(duringGuardEvents).toEqual([]);

    // After the 14-frame echo guard finishes, normal speech wakes within onset frames (6 frames)
    const afterGuardEvents: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      for (const ev of noBargeDetector.push(loudSpeech, false)) {
        afterGuardEvents.push(ev.type);
      }
    }
    expect(afterGuardEvents).toContain('speech_start');
  });

  it('builds valid PCM WebSocket payloads without bit_rate and keeps battle 4-frame clips complete', () => {
    const pcmPayload = buildQwenWsRunTaskPayload({
      taskId: 'tid-pcm',
      model: 'qwen-audio-3.1-tts-flash',
      voice: 'longanhuan_v3.1',
      emotion: 'excited',
      format: 'pcm',
    });
    expect(pcmPayload.payload.parameters.format).toBe('pcm');
    expect(pcmPayload.payload.parameters.sample_rate).toBe(24000);
    expect(pcmPayload.payload.parameters.bit_rate).toBeUndefined();

    for (const clipId of ['cheer_coins', 'hold_head', 'pass_water'] as const) {
      const clip = ANIMATION_SEQUENCES[clipId];
      expect(clip).toBeDefined();
      expect(clip.steps).toHaveLength(4);
      for (const step of clip.steps) {
        expect(step.src).toMatch(/^\.\/sprites\/anim\/.+\.webp$/);
        expect(step.durationMs).toBeGreaterThan(0);
      }
    }
  });

  it('maps speaking amplitude to 4 talk frames and verifies Mai Xiaoshu sprite assets exist', () => {
    expect(resolveSpeakingMouthFrame(0)).toBe(0);
    expect(resolveSpeakingMouthFrame(0.15)).toBe(1);
    expect(resolveSpeakingMouthFrame(0.4)).toBe(2);
    expect(resolveSpeakingMouthFrame(0.75)).toBe(3);

    const talkClip = ANIMATION_SEQUENCES.talk;
    expect(talkClip).toBeDefined();
    expect(talkClip.steps).toHaveLength(4);
    for (const step of talkClip.steps) {
      expect(step.src).toMatch(/^\.\/sprites\/anim\/.+\.webp$/);
    }

    const sleepyClip = ANIMATION_SEQUENCES.sleepy_doze;
    expect(sleepyClip).toBeDefined();
    expect(sleepyClip.steps.length).toBeGreaterThanOrEqual(2);

    const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
    const assetPaths = new Set<string>();
    for (const scene of Object.values(OUTFIT_SCENE_SPRITES.ai_unified)) {
      assetPaths.add(scene.src);
    }
    for (const clip of Object.values(ANIMATION_SEQUENCES)) {
      for (const step of clip.steps) {
        assetPaths.add(step.src);
      }
    }
    for (const relSrc of assetPaths) {
      const resolved = path.resolve(publicDir, relSrc.replace(/^\.\//, ''));
      expect(fs.existsSync(resolved), `Missing sprite on disk: ${relSrc}`).toBe(true);
    }
  });
});

describe('P0/P1 Screen Feedback, Voice Pipeline & Env Key Guards', () => {
  it('checks active Qwen profile strictly against matching Token Plan vs PAYG env key status', () => {
    expect(
      hasActiveQwenEnvKey('train_30_plan', {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: true,
        hasEnvTokenPlanKey: true,
        hasEnvPaygKey: false,
      }),
    ).toBe(true);
    expect(
      hasActiveQwenEnvKey('prod_31_flash', {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: true,
        hasEnvTokenPlanKey: true,
        hasEnvPaygKey: false,
      }),
    ).toBe(false);

    expect(
      hasActiveQwenEnvKey('prod_31_flash', {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: true,
        hasEnvTokenPlanKey: false,
        hasEnvPaygKey: true,
      }),
    ).toBe(true);
    expect(
      hasActiveQwenEnvKey('train_30_plan', {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: true,
        hasEnvTokenPlanKey: false,
        hasEnvPaygKey: true,
      }),
    ).toBe(false);

    // Fallback to hasEnvDashscopeKey when granular fields are omitted
    expect(
      hasActiveQwenEnvKey('prod_31_flash', {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: true,
      }),
    ).toBe(true);
  });

  it('converts RGB to HSV and handles 21:9 ultrawide HUD red loot while rejecting scattered 1px red noise', () => {
    const crimson = rgbToHsv(200, 30, 30);
    expect(crimson.h).toBeLessThan(15);
    expect(crimson.s).toBeGreaterThan(0.7);
    expect(crimson.v).toBeGreaterThan(0.7);

    const orange = rgbToHsv(200, 100, 30);
    expect(orange.h).toBeGreaterThan(20);

    // Build a 21:9 ultrawide 252x108 BGRA frame (centered 16:9 HUD box: hudW=192, hudX0=30)
    const width = 252;
    const height = 108;
    const ultrawideRed = Buffer.alloc(width * height * 4, 30);
    for (let i = 0; i < width * height; i += 1) {
      ultrawideRed[i * 4 + 3] = 255;
    }
    // Paint a dense 14x10 crimson block inside centered inventory ROI (x in 155..169, y in 45..55)
    for (let y = 45; y < 55; y += 1) {
      for (let x = 155; x < 169; x += 1) {
        const idx = (y * width + x) * 4;
        ultrawideRed[idx] = 30; // B
        ultrawideRed[idx + 1] = 30; // G
        ultrawideRed[idx + 2] = 200; // R
        ultrawideRed[idx + 3] = 255;
      }
    }
    const redTrigger = analyzeDeltaForceFrameBgra(ultrawideRed, width, height);
    expect(redTrigger.event).toBe('red_loot_flash');

    // Scattered 1px crimson noise spaced every 10x10 pixels across inventory ROI so no cell reaches cluster threshold
    const scatteredNoise = Buffer.alloc(width * height * 4, 30);
    for (let i = 0; i < width * height; i += 1) {
      scatteredNoise[i * 4 + 3] = 255;
    }
    for (let y = Math.floor(height * 0.25); y < Math.floor(height * 0.75); y += 10) {
      for (let x = 30 + Math.floor(192 * 0.45); x < 30 + Math.floor(192 * 0.9); x += 10) {
        const idx = (y * width + x) * 4;
        scatteredNoise[idx] = 30;
        scatteredNoise[idx + 1] = 30;
        scatteredNoise[idx + 2] = 200;
        scatteredNoise[idx + 3] = 255;
      }
    }
    const noiseResult = analyzeDeltaForceFrameBgra(scatteredNoise, width, height);
    expect(noiseResult.event).toBe('none');
  });

  it('builds compact live_watch system prompt while keeping persona, battle_outcome rules & JSON spec', () => {
    const common = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting' as const,
      activeEmotion: 'energetic' as const,
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '帮我看一下战利品和行政楼怎么打',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      matchTimeline: ['12:04 搜索保险箱', '12:06 发现红色物品'],
    };
    const fullPrompt = buildHackclawSystemPrompt(common);
    const livePrompt = buildHackclawSystemPrompt({ ...common, promptMode: 'live_watch' });

    expect(livePrompt.length).toBeLessThan(fullPrompt.length * 0.55);
    expect(livePrompt).toContain('骇爪');
    expect(livePrompt).toContain('battle_outcome');
    expect(livePrompt).toContain('"emotion"');
    expect(livePrompt).toContain('"action_id"');
  });

  it('flushes 5-char exclamation clause immediately while keeping 3-char interjection buffered', () => {
    expect(extractNextStreamableSentence('哇靠！', 0)).toBeNull();
    expect(extractNextStreamableSentence('出大红了！快塞保险箱！', 0)).toEqual({
      sentence: '出大红了！',
      nextConsumed: 5,
    });
  });
});

describe('P2 Multi-Display, VAD Calibration & Hysteresis Lip-Sync', () => {
  it('supports threshold scaling, ambient noise floor calibration, and live telemetry on AdaptiveVoiceDetector', () => {
    const base = new AdaptiveVoiceDetector(16000, 'normal', true, 1.0);
    const raised = new AdaptiveVoiceDetector(16000, 'normal', true, 1.5);

    expect(raised.getSpeechThreshold()).toBeCloseTo(base.getSpeechThreshold() * 1.5, 5);
    expect(raised.getBargeInThreshold()).toBeCloseTo(base.getBargeInThreshold() * 1.5, 5);

    base.calibrateNoiseFloor(0.02);
    const calibratedTelemetry = base.getTelemetry('mic_test');
    expect(calibratedTelemetry.source).toBe('mic_test');
    expect(calibratedTelemetry.noiseFloor).toBeCloseTo(0.02, 4);
    expect(calibratedTelemetry.speechThreshold).toBeCloseTo(0.02 * 2.6, 4);

    // Push a 400Hz sine frame (480 samples at 16kHz = 30ms) and verify RMS telemetry updates
    const sr = 16000;
    const frame = new Float32Array(480);
    for (let i = 0; i < frame.length; i += 1) {
      frame[i] = 0.08 * Math.sin((2 * Math.PI * 400 * i) / sr);
    }
    base.push(frame, false);
    const afterFrame = base.getTelemetry('mic_test');
    expect(afterFrame.rms).toBeGreaterThan(0.05);
  });

  it('parses custom wake words and matches user transcripts only when configured', () => {
    const tokens = parseCustomWakeWords('晓雯, 鼠鼠； 老铁  a');
    expect(tokens).toEqual(['晓雯', '鼠鼠', '老铁']);

    expect(matchesWakeWord('晓雯帮我看看这把')).toBe(false);
    expect(matchesWakeWord('晓雯帮我看看这把', tokens)).toBe(true);
    expect(matchesWakeWord('麦晓雯看看保险箱')).toBe(true);
  });

  it('applies hysteresis bands around mouth frame boundaries to eliminate rapid fluttering', () => {
    // From frame 1 (0.11..0.28): 0.29 stays at 1 inside +0.035 deadband, 0.33 advances to 2
    expect(resolveSpeakingMouthFrameWithHysteresis(0.29, 1)).toBe(1);
    expect(resolveSpeakingMouthFrameWithHysteresis(0.33, 1)).toBe(2);

    // From frame 2 (0.28..0.52): 0.26 stays at 2 inside -0.035 deadband, 0.23 drops to 1
    expect(resolveSpeakingMouthFrameWithHysteresis(0.26, 2)).toBe(2);
    expect(resolveSpeakingMouthFrameWithHysteresis(0.23, 2)).toBe(1);

    // Silence <= 0.02 snaps back to frame 0
    expect(resolveSpeakingMouthFrameWithHysteresis(0.015, 3)).toBe(0);
    expect(resolveSpeakingMouthFrameWithHysteresis(Number.NaN, 2)).toBe(0);
  });

  it('registers all V2 Style A animated clips and standalone sprites with non-empty files on disk', () => {
    const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
    const v2Clips = [
      'idle',
      'talk',
      'headpat',
      'cheek_pinch',
      'empty_pockets',
      'unbox',
      'safebox_stuff',
      'show_chess',
      'show_ventilator',
      'feed_red',
      'cheer_coins',
      'hold_head',
      'pass_water',
      'tea_heal',
      'wooden_fish',
      'dagger_trick',
      'bush_peek',
      'croc_ride',
      'sleepy_doze',
    ] as const;

    for (const clipId of v2Clips) {
      const clip = ANIMATION_SEQUENCES[clipId];
      expect(clip).toBeDefined();
      expect(clip.steps.length).toBeGreaterThanOrEqual(4);
      for (const step of clip.steps) {
        expect(step.src).toMatch(/^\.\/sprites\/.+\.webp$/);
        expect(step.durationMs).toBeGreaterThan(0);
        const resolved = path.resolve(publicDir, step.src.replace(/^\.\//, ''));
        expect(fs.existsSync(resolved), `Missing frame on disk: ${step.src}`).toBe(true);
        expect(fs.statSync(resolved).size, `Empty frame on disk: ${step.src}`).toBeGreaterThan(1000);
      }
    }

    const v2StandaloneSprites = [
      'sprites/ms_decode.webp',
      'sprites/ms_headphones.webp',
      'sprites/ms_corner_hide.webp',
      'sprites/ms_dodge.webp',
      'sprites/ms_yawn.webp',
      'sprites/ms_sleep.webp',
    ] as const;
    for (const rel of v2StandaloneSprites) {
      const resolved = path.resolve(publicDir, rel);
      expect(fs.existsSync(resolved), `Missing standalone V2 sprite: ${rel}`).toBe(true);
      expect(fs.statSync(resolved).size, `Empty standalone V2 sprite: ${rel}`).toBeGreaterThan(1000);
    }

    for (const [actionKey, spec] of Object.entries(OUTFIT_SCENE_SPRITES.ai_unified)) {
      expect(spec.offsetY ?? 0, `Unexpected non-zero offsetY on ai_unified.${actionKey}`).toBe(0);
      expect(spec.scale, `Expected uniform scale 1.06 on ai_unified.${actionKey}`).toBe(1.06);
      const resolved = path.resolve(publicDir, spec.src.replace(/^\.\//, ''));
      expect(fs.existsSync(resolved), `Missing ai_unified sprite on disk: ${spec.src}`).toBe(true);
    }
  });
});

describe('V2 Style A Companion Polish & Delta Force Memes', () => {
  it('suppresses duplicate emotion tags on non-first chunks and lifts lively pitch gently for 3.0 voice', () => {
    const firstChunk = buildQwenAudioHttpTtsBody({
      text: '出大红啦！',
      model: 'qwen-audio-3.0-tts-plus',
      voice: 'longanlingxin',
      emotion: 'happy',
      enableInstruction: true,
      enableEmotionTags: true,
      stylePreset: 'lively',
    });
    expect(String(firstChunk.input.text)).toContain('[giggles]');
    expect(Number(firstChunk.input.pitch)).toBeGreaterThan(1.0);
    expect(String(firstChunk.input.instruction)).toContain('女性游戏好友');

    const followUpChunk = buildQwenAudioHttpTtsBody({
      text: '赶紧塞安全箱！',
      model: 'qwen-audio-3.0-tts-plus',
      voice: 'qwen-audio-3.0-tts-plus-longlanlingying',
      emotion: 'happy',
      enableInstruction: true,
      enableEmotionTags: false,
      stylePreset: 'lively',
    });
    expect(String(followUpChunk.input.text)).toBe('赶紧塞安全箱！');
    expect(Number(followUpChunk.input.pitch)).toBeGreaterThan(1.0);
  });

  it('auto-falls back to longanlingxin when Token Plan rejects extended 3.0 girl voice on HTTP 400', async () => {
    const calls: Array<Record<string, unknown>> = [];
    const mockMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x01]);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push(parsed);
      if (calls.length === 1) {
        return new Response(
          JSON.stringify({
            code: 'InvalidParameter',
            message: 'voice qwen-audio-3.0-tts-plus-longlanlingying is not supported',
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(mockMp3, {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const res = await callQwenTts({
        text: '牢二复活先溜啦！',
        emotion: 'energetic',
        settings: {
          qwenVoiceProfile: 'train_30_plan',
          dashscopeTokenPlanApiKey: 'sk-sp-fallback-test',
          dashscopeApiKey: '',
          dashscopeRegion: 'beijing',
          dashscopeCustomUrl: '',
          ttsModel: 'qwen-audio-3.0-tts-plus',
          ttsVoiceId: 'qwen-audio-3.0-tts-plus-longlanlingying',
          ttsEnableEmotionInstruction: true,
          ttsStylePreset: 'lively',
          ttsWsUrl: 'wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference',
        },
      });
      expect(res.ok).toBe(true);
      expect(calls).toHaveLength(2);
      expect((calls[0].input as Record<string, unknown>).voice).toBe(
        'qwen-audio-3.0-tts-plus-longlanlingying',
      );
      expect((calls[1].input as Record<string, unknown>).voice).toBe('longanlingxin');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('recognizes mainstream Douyin/Bilibili Delta Force slang, 12 viral meme quotes, and enriched context notes', async () => {
    const {
      DEFAULT_STREAMER_QUOTES,
      detectStreamerQuoteInText,
      recallStreamerQuotesForScene,
    } = await import('../src/data/streamerQuotes');

    const slangHits = detectSlangInText(
      '普坝攒钱去绝航穿吴涛带仙丹，结果碰上哈基蜂保洁部部长、嘉豪打法、盾构浮力战神、邪恶猫猫头和幽默静步男，还被中控典狱长锁牢区，简直曼波了！今天各地彦祖上线八宝粥渔民赶海，遇到大漏勺捡时尚小垃圾坐飞鼠撤离！',
      DEFAULT_SLANG_DICTIONARY,
    );
    const slangIds = slangHits.map((h) => h.entry.id);
    for (const expectedId of [
      'ditu_jiancheng',
      'wutao_liutao',
      'wujidan_xiandan',
      'hajifeng',
      'jiahao_weilong',
      'dungou_fuli',
      'xiee_maomaotou',
      'youmo_jingbunan',
      'zhongkong_dianyuzhang',
      'manbo_jizhua',
      'babaozhou',
      'ganhai_feishu',
      'daloushao',
      'shishang_xiaolaji',
    ]) {
      expect(slangIds, `Missing mainstream slang detection: ${expectedId}`).toContain(expectedId);
    }

    const helmHits = detectSlangInText('自闭头听力头玻璃大炮鸟兽兽套狗师傅', DEFAULT_SLANG_DICTIONARY).map(
      (h) => h.entry.id,
    );
    expect(helmHits).toContain('zibitou_tinglitou');
    expect(helmHits).toContain('bolidapao');
    expect(helmHits).toContain('niaoshoushou_yayi');
    expect(helmHits).toContain('fenggou_taogou');

    const slangNote = buildSlangContextNote('穿刘涛带仙丹打绝航', DEFAULT_SLANG_DICTIONARY);
    expect(slangNote).toContain('六套');
    expect(slangNote).toContain('用法提示');

    const quoteCases: Array<[string, string]> = [
      ['保洁部部长哈基蜂扫光小垃圾', 'meme-hajifeng-cleaner'],
      ['冷知识威龙是龙，龙会飞', 'meme-weilong-dragon'],
      ['这把13抖枪实在太嘉豪了', 'meme-jiahao-style'],
      ['转角撞见剥蒜的情谊双拉', 'meme-peel-garlic'],
      ['绝航遭遇航天公式化过就死', 'meme-space-formula'],
      ['前面那队纯纯大漏勺', 'meme-big-colander'],
      ['大声喊出天空属于哈夫克', 'meme-sky-haavk'],
      ['今天中控典狱长发力了', 'meme-central-warden'],
      ['跟我的盾牌说去吧盾构来了', 'meme-shield-buoyancy'],
      ['今天八宝粥只办三件事猛攻', 'meme-babaozhou-menggong'],
      ['大保险开出一袋水泥气死了', 'meme-dashabi'],
    ];
    for (const [utterance, expectedQuoteId] of quoteCases) {
      expect(
        detectStreamerQuoteInText(utterance, DEFAULT_STREAMER_QUOTES)[0]?.entry.id,
        `Failed meme match for "${utterance}"`,
      ).toBe(expectedQuoteId);
    }

    // Deterministic without seed, rotating across distinct seeds
    expect(recallSlangForScene('game_start', DEFAULT_SLANG_DICTIONARY, 3).map((s) => s.id)).toEqual(
      recallSlangForScene('game_start', DEFAULT_SLANG_DICTIONARY, 3).map((s) => s.id),
    );
    const rotA = recallSlangForScene('game_start', DEFAULT_SLANG_DICTIONARY, 3, 0).map((s) => s.id);
    const rotB = recallSlangForScene('game_start', DEFAULT_SLANG_DICTIONARY, 3, 2).map((s) => s.id);
    expect(rotA).not.toEqual(rotB);

    const qRotA = recallStreamerQuotesForScene('game_start', DEFAULT_STREAMER_QUOTES, 2, 0).map((q) => q.id);
    const qRotB = recallStreamerQuotesForScene('game_start', DEFAULT_STREAMER_QUOTES, 2, 3).map((q) => q.id);
    expect(qRotA).not.toEqual(qRotB);
  });

  it('understands mainstream Delta Force memes in offline replies and persona prompt anchors', async () => {
    const { DEFAULT_STREAMER_QUOTES } = await import('../src/data/streamerQuotes');
    const ctx: OrchestratorContext = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      passwordBundle: null,
      marketPrices: REFERENCE_MARKET_PRICES,
      blackSiteProfits: REFERENCE_BLACKSITE_PROFITS,
      gunBuilds: META_GUN_BUILDS,
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
      recentMessages: [],
    };

    const peelExplain = runOfflinePersonaReply('剥蒜的情谊是什么梗？', ctx);
    expect(peelExplain.text).toContain('双拉');
    expect(peelExplain.toolUsed).toContain('lookup_streamer_quote');

    const wutaoExplain = runOfflinePersonaReply('什么是吴涛和仙丹？', ctx);
    expect(wutaoExplain.text).toMatch(/吴涛|五套|仙丹/);
    expect(wutaoExplain.toolUsed).toContain('lookup_slang');

    const casualBanter = runOfflinePersonaReply('今天穿刘涛带仙丹去绝航', ctx);
    expect(casualBanter.text).toContain('六套');
    expect(casualBanter.toolUsed).toContain('lookup_slang');

    const fullPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, enableStreamerQuotes: true },
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '这把穿吴涛去绝航',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
    });
    expect(fullPrompt).toContain('吴涛/刘涛');
    expect(fullPrompt).toContain('中控典狱长');
    expect(fullPrompt).toContain('剥蒜的情谊');
    expect(fullPrompt).toContain('八宝粥');

    const livePrompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '看看画面',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      promptMode: 'live_watch',
    });
    expect(livePrompt.length).toBeLessThan(fullPrompt.length * 0.55);
    expect(livePrompt).toContain('当前战局消耗');
    expect(livePrompt).toContain('装备价值');
    expect(fullPrompt).toContain('当前战局消耗');
    expect(fullPrompt).toContain('装备价值');
    expect(fullPrompt).toContain('用户问的是');
  });

  it('strips leaked reasoning blocks and handles multi-term explain intents cleanly', async () => {
    const { DEFAULT_STREAMER_QUOTES } = await import('../src/data/streamerQuotes');

    expect(
      stripLeakedReasoningText(
        '用户问的是今日大坝密码，我有实时快照数据，零号大坝是0713。需要按麦晓雯风格回答。嘿嘿，今天零号大坝是 0713！',
      ),
    ).toBe('嘿嘿，今天零号大坝是 0713！');

    const withThink =
      '<think>先判断结构</think>\n{"emotion":"smug","action_id":"decode","text":"用户问的是今日大坝密码，我有实时快照数据，零号大坝是0713。需要按麦晓雯风格回答。嘿嘿，黑进密码门扫了一眼～今天零号大坝是 0713！"}';
    const parsedThink = parseStructuredReply(withThink, 'energetic', 'wave');
    expect(parsedThink.emotion).toBe('smug');
    expect(parsedThink.text).toBe('嘿嘿，黑进密码门扫了一眼～今天零号大坝是 0713！');

    expect(extractPartialJsonText('<think>内部推演中')).toBe('');
    expect(extractPartialJsonText('用户问的是两个黑话的含义，我需要先调用lookup_slang')).toBe('');
    expect(extractPartialJsonText('【调用工具】{"tool":"lookup_slang"')).toBe('');
    expect(
      stripLeakedReasoningText(
        '【调用工具】{"tool":"lookup_slang"}\n【工具结果】中控典狱长指中控架狙。',
      ),
    ).toBe('中控典狱长指中控架狙。');
    expect(extractPartialJsonText('<think>完成</think>{"text": "破译成功')).toBe('破译成功');

    const multiIntent = detectExplainIntent('什么是中控典狱长和哈基蜂保洁部部长？', DEFAULT_SLANG_DICTIONARY);
    expect(multiIntent.isExplain).toBe(true);
    expect(multiIntent.targets?.length).toBeGreaterThanOrEqual(2);

    const ctx: OrchestratorContext = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      passwordBundle: null,
      marketPrices: REFERENCE_MARKET_PRICES,
      blackSiteProfits: REFERENCE_BLACKSITE_PROFITS,
      gunBuilds: META_GUN_BUILDS,
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
      recentMessages: [],
    };
    const multiOffline = runOfflinePersonaReply('什么是中控典狱长和哈基蜂保洁部部长？', ctx);
    expect(multiOffline.text).toContain('中控典狱长');
    expect(multiOffline.text).toContain('保洁部部长');
  });

  it('supports combat silent:true outputs and injects anti-repeat & player number focus notes', () => {
    const silentParsed = parseStructuredReply(
      '{"silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}',
      'energetic',
      'wave',
    );
    expect(silentParsed.silent).toBe(true);
    expect(silentParsed.text).toBe('');
    expect(silentParsed.need_tts).toBe(false);
    expect(silentParsed.emotion).toBe('quiet');
    expect(silentParsed.action_id).toBe('headphones');

    const partialSilent = extractPartialStructuredReply('{"silent":true,"emotion":"quiet","text":""}');
    expect(partialSilent).toEqual({ text: '', emotion: 'quiet', actionId: 'headphones' });

    const promptAntiRepeat = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'in_game',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '看看这波装备',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentAssistantTexts: [
        '长官！这把肥得流油啊！',
        '长官赶紧塞死安全箱吧，先丢个破译器！',
      ],
    });
    expect(promptAntiRepeat).toContain('肥得流油');
    expect(promptAntiRepeat).toContain('破译器');
    expect(promptAntiRepeat).toContain('绝不复读');
    expect(promptAntiRepeat).toContain('86.1/84kg');

    const liveSilentPrompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'in_game',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '（伴看抓帧）',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentAssistantTexts: ['这波肥得流油！'],
      promptMode: 'live_watch',
    });
    expect(liveSilentPrompt).toContain('"silent":true');
    expect(liveSilentPrompt).toContain('86.1/84千克');
    expect(liveSilentPrompt).toContain('肥得流油');
  });

  it('enforces 5-tier scene noise reduction and fixes Delta Force wording, tense & game-logic errors', () => {
    // 1. Runtime cooldowns
    expect(COMBAT_QUIET_HOLD_MS).toBeGreaterThanOrEqual(10_000);
    expect(AUTO_WATCH_SPEAK_COOLDOWN_MS).toBeGreaterThanOrEqual(25_000);

    // 2. noise_tier parsing & S0_silent streaming suppression
    const s0Parsed = parseStructuredReply(
      '{"noise_tier":"S0_silent","emotion":"quiet","action_id":"headphones","text":"不应该说出来"}',
      'energetic',
      'wave',
    );
    expect(s0Parsed.silent).toBe(true);
    expect(s0Parsed.noise_tier).toBe('S0_silent');
    expect(s0Parsed.text).toBe('');
    expect(s0Parsed.need_tts).toBe(false);

    expect(extractPartialJsonText('{"noise_tier":"S0_silent","text":"不输出')).toBe('');
    expect(extractPartialStructuredReply('{"noise_tier":"S0_silent","text":"静默')).toEqual({
      text: '',
      emotion: 'quiet',
      actionId: 'headphones',
    });

    const s3Parsed = parseStructuredReply(
      '{"noise_tier":"S3_settlement","silent":false,"emotion":"happy","action_id":"cheer_coins","text":"绝航这一千三百多万稳稳带出来了！","need_tts":true,"battle_outcome":"extract_success"}',
      'energetic',
      'wave',
    );
    expect(s3Parsed.noise_tier).toBe('S3_settlement');
    expect(s3Parsed.battle_outcome).toBe('extract_success');

    // 3. Static game data corrections (scenes.ts, gameKnowledge.ts, mapKnowledge.ts, slang.ts)
    const allSceneLines = Object.values(SCENE_MATRIX).flatMap((def) => [
      ...def.lines.gentle,
      ...def.lines.normal,
      ...def.lines.spicy,
    ]);
    for (const line of allSceneLines) {
      expect(line).not.toContain('移动大漏勺');
      expect(line).not.toMatch(/塞不进安全箱.*(?:直奔|直接冲|(?<!别)走)丢包撤/);
    }
    expect(SCENE_MATRIX.red_loot.lines.spicy[2]).toContain('别走丢包撤');

    // P0 审计：本地已彻底删除静态报价，价格字段一律为 null（只保留占格/产出点等事实）
    const oceanTear = REFERENCE_MARKET_PRICES.find((item) => item.id === 'tear-of-ocean')!;
    expect(oceanTear.price).toBeNull();
    expect(oceanTear.changePct).toBeNull();
    expect(oceanTear.note).toContain('潮汐监狱');
    for (const item of REFERENCE_MARKET_PRICES) {
      expect(item.price).toBeNull();
      expect(item.changePct).toBeNull();
      expect(item.source).toContain('无报价');
    }

    const layali = MAP_INTEL_GUIDES.find((m) => m.mapId === 'layali')!;
    expect(JSON.stringify(layali)).not.toContain('海洋之泪');

    const space = MAP_INTEL_GUIDES.find((m) => m.mapId === 'space')!;
    const dropPack = space.extractions.find((e) => e.name.includes('丢包'))!;
    expect(dropPack.name).toContain('水平试车间');
    expect(dropPack.condition).toContain('绝密仅 1 人');
    expect(space.hackclawTip).toContain('切忌走丢包');

    // 4. Stratified 5-tier prompts + tense & wording accuracy anchors
    const common = {
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting' as const,
      activeEmotion: 'energetic' as const,
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '穿刘涛带仙丹去绝航',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
    };
    const fullPrompt = buildHackclawSystemPrompt(common);
    const livePrompt = buildHackclawSystemPrompt({ ...common, promptMode: 'live_watch' });

    expect(livePrompt.length).toBeLessThan(fullPrompt.length * 0.55);
    for (const tier of ['S0_silent', 'S2_loot_highlight', 'S3_settlement']) {
      expect(livePrompt).toContain(tier);
      expect(fullPrompt).toContain(tier);
    }
    expect(fullPrompt).toContain('S1_combat_brief');
    expect(fullPrompt).toContain('S4_lobby_chat');
    expect(fullPrompt).toContain('严禁再喊“赶紧撤');
    expect(livePrompt).toContain('严禁再喊“赶紧撤');
    expect(fullPrompt).toContain('倒了');
    expect(fullPrompt).toContain('趴地上');
    // P0 审计：静态报价已彻底删除，prompt 必须强制"不报数、引导查实时价"
    expect(fullPrompt).toContain('我查一下实时价');
    expect(fullPrompt).not.toContain('百万起步');
    expect(fullPrompt).not.toMatch(/(?:约|价格)\s*\d{3,4}\s*万/);
  });

  it('unwraps double-escaped JSON outputs and validates Cycle 2 skill verbs, bosses, market & slang accuracy', () => {
    // 1. Double-serialized and backslash-escaped JSON recovery
    const doubleSerialized = JSON.stringify(
      JSON.stringify({
        noise_tier: 'S4_lobby_chat',
        silent: false,
        emotion: 'annoyed',
        action_id: 'hold_head',
        text: '发射桥那帮堵桥乌鲁鲁真烦，下次走双拉闸吧！',
        need_tts: true,
        battle_outcome: 'heavy_loss',
      }),
    );
    const parsedDouble = parseStructuredReply(doubleSerialized, 'energetic', 'wave');
    expect(parsedDouble.noise_tier).toBe('S4_lobby_chat');
    expect(parsedDouble.text).toBe('发射桥那帮堵桥乌鲁鲁真烦，下次走双拉闸吧！');
    expect(parsedDouble.battle_outcome).toBe('heavy_loss');

    const rawEscaped =
      '{\\"noise_tier\\":\\"S4_lobby_chat\\",\\"silent\\":false,\\"emotion\\":\\"annoyed\\",\\"action_id\\":\\"hold_head\\",\\"text\\":\\"别硬冲发射桥，让蜂医短烟灭火或转双拉闸！\\",\\"need_tts\\":true}';
    const parsedEscaped = parseStructuredReply(rawEscaped, 'energetic', 'wave');
    expect(parsedEscaped.noise_tier).toBe('S4_lobby_chat');
    expect(parsedEscaped.text).toBe('别硬冲发射桥，让蜂医短烟灭火或转双拉闸！');
    expect(extractPartialJsonText('{\\"noise_tier\\":\\"S4_lobby_chat\\",\\"text\\":\\"发射桥')).toBe('发射桥');
    expect(extractPartialJsonText('{\\"noise_tier\\":\\"S0_silent\\",\\"text\\":\\"不输出')).toBe('');

    const leakedTruncated =
      '【已注入的权威工具结果】\n以下是系统已调用工具返回的真实数据：\n- lookup_slang(中控典狱长): xxx\n{"noise_tier":"S4_lobby_chat","emotion":"energetic","action_id":"decode","text":"俩人差着十万八千里呢';
    const recoveredTruncated = parseStructuredReply(leakedTruncated, 'happy', 'wave');
    expect(recoveredTruncated.text).toBe('俩人差着十万八千里呢');
    expect(recoveredTruncated.emotion).toBe('energetic');
    expect(recoveredTruncated.action_id).toBe('decode');

    // 2. Hackclaw skill verb & meme accuracy in streamerQuotes.ts
    for (const q of DEFAULT_STREAMER_QUOTES) {
      const combined = `${q.quote} ${q.hackclawDelivery} ${q.origin}`;
      expect(combined).not.toMatch(/(?:丢|扔|甩)个?破译器/);
      expect(combined).not.toContain('剥蒜的情谊启动');
    }

    // 3. New authentic web-verified slang detections
    for (const sample of ['冲行政楼大免保', '当心食人鼠背刺', '组装室出大油了', '牢太在发射区架枪', '高级咖啡豆就是压缩六套']) {
      expect(detectSlangInText(sample, DEFAULT_SLANG_DICTIONARY).length).toBeGreaterThanOrEqual(1);
    }

    // 4. Map knowledge & market threshold updates
    const dam = MAP_INTEL_GUIDES.find((m) => m.mapId === 'dam')!;
    expect(dam.hackclawTip).toContain('60 米');
    expect(dam.hackclawTip).toContain('闪光巡飞器');

    const prison = MAP_INTEL_GUIDES.find((m) => m.mapId === 'prison')!;
    expect(prison.gearThresholds).toContain('78 万');
    expect(JSON.stringify(prison)).toContain('格赫罗斯');

    const space = MAP_INTEL_GUIDES.find((m) => m.mapId === 'space')!;
    expect(JSON.stringify(space)).toContain('12 分钟');

    expect(REFERENCE_MARKET_PRICES.some((i) => i.name === '万金泪冠')).toBe(true);
    expect(REFERENCE_MARKET_PRICES.some((i) => i.name === '主战坦克模型')).toBe(true);
    expect(GEAR_VALUE_THRESHOLDS.some((g) => g.tier.includes('潮汐监狱') && g.minValue === 780000)).toBe(true);
  });

  it('detects and repairs unwrapped chain-of-thought drafts without speaking raw analysis', async () => {
    const leakedSample =
      '1. 潮汐监狱的典狱长和中控典狱长是不是同一个人？\n2. 海洋之泪大概值多少钱？\n\n让我根据上下文信息来回答：\n- 用户语气偏好奇求科普，属于大厅闲聊场景\n我需要控制字数在50~95字范围内，';
    expect(looksLikeLeakedReasoning(leakedSample)).toBe(true);
    expect(looksLikeLeakedReasoning('中控典狱长指航天中控高架狙人的玩家，监狱Boss才叫格赫罗斯。')).toBe(false);

    expect(extractPartialJsonText(leakedSample)).toBe('');
    expect(
      extractPartialJsonText(
        `${leakedSample}\n{"noise_tier":"S4_lobby_chat","text":"格赫罗斯才是监狱真典狱长`,
      ),
    ).toBe('格赫罗斯才是监狱真典狱长');

    const origStream = runtimeBridge.chatStreamWithHy4Flash;
    const origChat = runtimeBridge.chatWithHy4Flash;
    let repairCalls = 0;
    try {
      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: { role: 'assistant', content: leakedSample },
        });
      };
      runtimeBridge.chatWithHy4Flash = async () => {
        repairCalls += 1;
        return {
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S4_lobby_chat',
              silent: false,
              emotion: 'smug',
              action_id: 'decode',
              text: '俩人不是一回事：中控典狱长是航天架狙玩家，监狱真Boss叫格赫罗斯；海洋之泪两千七百万，监狱战备七十八万！',
              need_tts: true,
            }),
          },
        };
      };

      const ctx: OrchestratorContext = {
        settings: DEFAULT_SETTINGS,
        hasEnvLlmKey: true,
        hasEnvDashscopeKey: false,
        activeScene: 'greeting',
        activeEmotion: 'energetic',
        battleMemory: createEmptyDailyMemory('2026-12-09'),
        longTermNotes: [],
        passwordBundle: null,
        marketPrices: REFERENCE_MARKET_PRICES,
        blackSiteProfits: REFERENCE_BLACKSITE_PROFITS,
        gunBuilds: META_GUN_BUILDS,
        slangDictionary: DEFAULT_SLANG_DICTIONARY,
        streamerQuotes: DEFAULT_STREAMER_QUOTES,
        recentMessages: [],
      };

      const repaired = await sendHackclawMessage({
        userText: '潮汐监狱典狱长和中控典狱长是一个人吗？海洋之泪和战备呢？',
        ctx,
      });
      expect(repairCalls).toBe(1);
      expect(repaired.noise_tier).toBe('S4_lobby_chat');
      expect(repaired.text).toContain('格赫罗斯');
      expect(looksLikeLeakedReasoning(repaired.text)).toBe(false);

      const scopedPrompt = buildHackclawSystemPrompt({
        ...ctx,
        userText: '今天航天基地密码门密码是多少？',
        passwordBundle: {
          date: '2026-12-09',
          fetchedAt: '2026-12-09T09:00:00Z',
          entries: [
            {
              mapId: 'dam',
              mapName: '零号大坝',
              password: '0713',
              status: 'verified',
              sources: ['coolxi', 'eleven'],
              updatedAt: '2026-12-09T09:00:00Z',
            },
            {
              mapId: 'space',
              mapName: '航天基地',
              password: null,
              status: 'unverified',
              sources: [],
              updatedAt: '2026-12-09T09:00:00Z',
            },
          ],
          sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'ok' },
        },
      });
      expect(scopedPrompt).toContain('航天基地：暂未更新');
      expect(scopedPrompt).not.toContain('0713');
      expect(scopedPrompt).not.toContain('热门钥匙房=');
      expect(
        looksLikeLeakedReasoning('🗺️ 航天基地\n🔑  热门钥匙房：核心区总裁室(S级:全图最高大红产出)'),
      ).toBe(true);

      expect(looksLikeLeakedReasoning('这俩梗我上下文里已经有了，直接给你唠明白。')).toBe(true);
      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S4_lobby_chat',
              silent: false,
              emotion: 'happy',
              action_id: 'decode',
              text: '这就给你唠明白。',
              need_tts: true,
            }),
          },
        });
      };
      const explainRecovered = await sendHackclawMessage({
        userText: '中控典狱长和哈基蜂保洁部部长啥意思？',
        ctx,
      });
      expect(explainRecovered.text).toContain('中控');
      expect(explainRecovered.text).toContain('蜂医');
      expect(explainRecovered.text).not.toContain('上下文');

      expect(looksLikeLeakedReasoning('无需调用工具，直接回答。')).toBe(true);
      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: { role: 'assistant', content: '无需调用工具，直接回答。' },
        });
      };
      runtimeBridge.chatWithHy4Flash = async () => ({ ok: false, error: 'stub' });
      const pwdRecovered = await sendHackclawMessage({
        userText: '今天零号大坝密码多少',
        ctx: {
          ...ctx,
          passwordBundle: {
            date: '2026-12-09',
            fetchedAt: '2026-12-09T09:00:00Z',
            entries: [
              {
                mapId: 'dam',
                mapName: '零号大坝',
                password: '0713',
                status: 'verified',
                sources: ['coolxi', 'eleven'],
                locationHint: '主变电站下方地下通道入口右侧密码门',
                updatedAt: '2026-12-09T09:00:00Z',
              },
            ],
            sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'ok' },
          },
        },
      });
      expect(pwdRecovered.text).toContain('0713');
      expect(looksLikeLeakedReasoning(pwdRecovered.text)).toBe(false);

      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: { role: 'assistant', content: '' },
        });
      };
      let emptyRetryCount = 0;
      runtimeBridge.chatWithHy4Flash = async () => {
        emptyRetryCount += 1;
        return {
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S4_lobby_chat',
              silent: false,
              emotion: 'empathetic',
              action_id: 'wave',
              text: '这手气也太黑了，走，换把大坝碰碰运气去。',
              need_tts: true,
            }),
          },
        };
      };
      const emptyRecovered = await sendHackclawMessage({
        userText: '今天手气好臭，连摸三个免保全是小紫小蓝',
        ctx,
      });
      expect(emptyRetryCount).toBe(1);
      expect(emptyRecovered.text).not.toContain('信号不太稳');
      expect(emptyRecovered.text).toContain('大坝');

      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: {
            role: 'assistant',
            content:
              '**发射桥**是高风险区：\n- **堵桥乌鲁鲁**用巡飞弹配火封路\n- **老太**高台锁头抽人',
          },
        });
      };
      let markdownRetryCount = 0;
      runtimeBridge.chatWithHy4Flash = async () => {
        markdownRetryCount += 1;
        return {
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S4_lobby_chat',
              silent: false,
              emotion: 'annoyed',
              action_id: 'hold_head',
              text: '发射桥那几个乌鲁鲁太阴了，下把清完总裁别走桥，直接双拉闸。',
              need_tts: true,
            }),
          },
        };
      };
      const markdownRecovered = await sendHackclawMessage({
        userText: '清完总裁室走发射桥被三个堵桥乌鲁鲁烧死了',
        ctx,
      });
      expect(markdownRetryCount).toBe(1);
      expect(markdownRecovered.noise_tier).toBe('S4_lobby_chat');
      expect(markdownRecovered.text).not.toContain('**');
      expect(markdownRecovered.text).toContain('双拉闸');

      runtimeBridge.chatStreamWithHy4Flash = async (_payload, onEvent) => {
        onEvent({
          type: 'done',
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S0_silent',
              silent: true,
              emotion: 'quiet',
              action_id: 'headphones',
              text: '',
              need_tts: false,
            }),
          },
        });
      };
      let silentQuestionRetryCount = 0;
      runtimeBridge.chatWithHy4Flash = async () => {
        silentQuestionRetryCount += 1;
        return {
          ok: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              noise_tier: 'S1_combat_brief',
              silent: false,
              emotion: 'worried',
              action_id: 'corner_hide',
              text: '躲掩体打手术包',
              need_tts: true,
            }),
          },
        };
      };
      const combatQuestionRecovered = await sendHackclawMessage({
        userText: '嘘别吵，楼下有满编脚步声，我甲碎了黑胸了咋办',
        ctx,
      });
      expect(silentQuestionRetryCount).toBe(1);
      expect(Boolean(combatQuestionRecovered.silent)).toBe(false);
      expect(combatQuestionRecovered.noise_tier).toBe('S1_combat_brief');
      expect(combatQuestionRecovered.text).toContain('手术包');

      let quietRetryCount = 0;
      runtimeBridge.chatWithHy4Flash = async () => {
        quietRetryCount += 1;
        return { ok: false, error: 'should_not_retry' };
      };
      const pureQuiet = await sendHackclawMessage({
        userText: '听脚步呢先闭嘴别说话',
        ctx,
      });
      expect(quietRetryCount).toBe(0);
      expect(pureQuiet.silent).toBe(true);
      expect(pureQuiet.text).toBe('');
    } finally {
      runtimeBridge.chatStreamWithHy4Flash = origStream;
      runtimeBridge.chatWithHy4Flash = origChat;
    }
  });

  it('keeps prompts and preset lines natural without unsolicited meme dumps, 长官 spam, or announcer voice instructions', () => {
    const casualPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, userTitle: '长官', enableStreamerQuotes: true },
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '刚下班打开游戏，今晚去打大坝还是航天？',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
      passwordBundle: {
        date: '2026-12-09',
        fetchedAt: '2026-12-09T09:00:00Z',
        entries: [
          {
            mapId: 'dam',
            mapName: '零号大坝',
            password: '0713',
            status: 'verified',
            sources: ['coolxi', 'eleven'],
            updatedAt: '2026-12-09T09:00:00Z',
          },
        ],
        sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'ok' },
      },
    });
    expect(casualPrompt).not.toContain('可参考黑话：');
    expect(casualPrompt).not.toContain('可自然接梗的社区/主播台词：');
    expect(casualPrompt).not.toContain('【今日破译器实时密码快照（');
    expect(casualPrompt).not.toContain('【今日破译器实时密码快照】暂未同步');
    expect(casualPrompt).not.toContain('0713');
    expect(casualPrompt).not.toContain('热门钥匙房=');
    expect(casualPrompt).toContain('不要动不动叫“长官”');

    const tacticalPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, userTitle: '长官', enableStreamerQuotes: true },
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '机密大坝战备要卡多少？',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      streamerQuotes: DEFAULT_STREAMER_QUOTES,
    });
    expect(tacticalPrompt).toContain('热门钥匙房=');
    expect(tacticalPrompt).toContain('11.25 万');

    const allSceneLines = Object.values(SCENE_MATRIX).flatMap((def) => [
      ...def.lines.gentle,
      ...def.lines.normal,
      ...def.lines.spicy,
    ]);
    for (const line of allSceneLines) {
      expect(line).not.toMatch(/警报警报|信号截获|阵亡通知已签收|侦测到血压|破产姐妹花|各地彦祖/);
      expect(line).not.toContain('长官');
    }

    const wsPayload = buildQwenWsRunTaskPayload({
      taskId: 'natural-friend-test',
      model: 'qwen-audio-3.0-tts-plus',
      voice: 'longanlingxin',
      emotion: 'smug',
      stylePreset: 'lively',
      enableInstruction: true,
    });
    const instr = String(wsPayload.payload.parameters.instruction || '');
    expect(instr).not.toContain('战术播报感');
    expect(instr).not.toContain('少女黑客');

    expect(
      looksLikeLeakedReasoning('[调用工具] get_gun_builds 查询 M4A1\nM4-2201\n\n下把稳点打'),
    ).toBe(true);
    expect(
      looksLikeLeakedReasoning('S2_loot_highlight，局内出红，进行时态，10~22字。油塞不进安全箱，走双拉闸。'),
    ).toBe(true);
    expect(
      stripLeakedReasoningText('S2_loot_highlight，局内出红，进行时态，10~22字。油塞不进安全箱，走双拉闸。'),
    ).toBe('油塞不进安全箱，走双拉闸。');
  });

  it('gates tools by intent, suppresses repeated clichés/trailing questions, and formats spoken Delta TTS text', () => {
    expect(selectToolsForTurn('刚下班打开游戏，今晚去打大坝还是航天？')).toEqual([]);
    expect(selectToolsForTurn('这把我预算差不多一百多万，走巴克什穿几套比较合适？')).toEqual([]);
    expect(selectToolsForTurn('今天手气好臭，连摸三个免保全是小紫小蓝')).toEqual([]);

    expect(selectToolsForTurn('今天零号大坝密码多少').map((t) => t.function.name)).toEqual([
      'get_daily_passwords',
    ]);
    expect(selectToolsForTurn('那航天呢？', [
      { id: 'u1', role: 'user', text: '今天零号大坝密码多少？', timestamp: 1 },
      { id: 'a1', role: 'assistant', text: '0713', timestamp: 2 },
    ]).map((t) => t.function.name)).toEqual(['get_daily_passwords']);
    expect(selectToolsForTurn('交易行万金泪冠多少钱').map((t) => t.function.name)).toContain(
      'get_market_prices',
    );
    expect(selectToolsForTurn('帮我定个25分钟工作台收菜倒计时').map((t) => t.function.name)).toContain(
      'create_craft_timer',
    );

    const repeatedPrompt = buildHackclawSystemPrompt({
      settings: { ...DEFAULT_SETTINGS, userTitle: '长官' },
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-09'),
      userText: '今天手感不错',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentAssistantTexts: ['卧槽这把血赚，要去普坝吗？', '行啊那咱们一起？'],
    });
    expect(repeatedPrompt).toContain('卧槽');
    expect(repeatedPrompt).toContain('不要再反问');
    expect(repeatedPrompt).not.toContain('真·xxx');
    expect(repeatedPrompt).toContain('显卡=`1×2`');
    expect(repeatedPrompt).toContain('最多四级甲');

    expect(selectToolsForTurn('气死了，野排队友看我倒了直接舔完包跑撤离点，理都不理我')).toEqual([]);
    expect(
      selectToolsForTurn(
        '刚在经理室摸了个显卡和一个复苏呼吸机，保险箱塞不下全带，先锁哪个？',
      ).map((t) => t.function.name),
    ).toEqual(['get_market_prices']);
    const keyWorthTools = selectToolsForTurn('东楼经理室房卡现在值得买吗？回本快不快？').map(
      (t) => t.function.name,
    );
    expect(keyWorthTools).toContain('get_map_intel');
    expect(keyWorthTools).toContain('get_market_prices');

    expect(formatSpokenDeltaTextForTts('今天大坝密码是0713，3x4火箭燃料，卡11万25，45~60万')).toBe(
      '今天大坝密码是零七一三，3乘4火箭燃料，卡十一万两千五，45到60万',
    );
    expect(formatSpokenDeltaTextForTts('9000块耳机头，2026年，真·爆仓')).toBe(
      '9000块耳机头，2026年，真是爆仓',
    );
    const spokenGun = formatSpokenDeltaTextForTts('复制这个：M4A1突击步枪-烽火地带-6F8K9P2Q4M1X8R7V');
    expect(spokenGun).toBe('改枪码发聊天栏了，直接复制就行');
    expect(spokenGun).not.toContain('乘');
    expect(spokenGun).not.toContain('6F8K');
    expect(formatSpokenDeltaTextForTts('代码 M1X8 和 5.56x45mm 子弹，3x4火箭燃料')).toBe(
      '代码 M1X8 和 5.56x45mm 子弹，3乘4火箭燃料',
    );

    expect(isLowEmotionUtterance('刚下班，先去普坝，摸两把，热热手吧～', 'energetic')).toBe(true);
    expect(isLowEmotionUtterance('卧槽出了个大红！快塞安全箱！', 'ecstatic')).toBe(false);
    expect(
      smoothLowEmotionPausesForTts('刚下班，先去普坝，摸两把，热热手吧～', 'energetic'),
    ).toBe('刚下班先去普坝摸两把热热手吧');
    expect(
      smoothLowEmotionPausesForTts('卧槽，出了个大红！快塞，安全箱！', 'ecstatic'),
    ).toBe('卧槽，出了个大红！快塞，安全箱！');
    expect(
      formatSpokenDeltaTextForTts('对了，大坝今天密码是0713，主变电站下面，右边那个门。', 'energetic'),
    ).toBe('对了大坝今天密码是零七一三，主变电站下面右边那个门。');
    expect(
      smoothLowEmotionPausesForTts(
        '刚下班别急着冲绝航了，先去普坝摸两把热热手，说不定下个保险箱直接出大红呢！',
        'energetic',
      ),
    ).toBe('刚下班别急着冲绝航了先去普坝摸两把热热手，说不定下个保险箱直接出大红呢！');
    expect(
      smoothLowEmotionPausesForTts(
        '耳机头便宜能听脚步但没防，自闭头便宜耐修就是视野听力差，听力头又贵又能听。',
        'happy',
      ),
    ).toContain('就是视野听力差，听力头又贵又能听');

    const kid1CalmPayload = buildQwenWsRunTaskPayload({
      taskId: 'task-kid1-calm',
      model: 'cosyvoice-v3.5-plus',
      voice: DEFAULT_KID1_VOICE_ID,
      emotion: 'energetic',
      enableInstruction: true,
      stylePreset: 'lively',
      voiceStyle: 'casual stream buddy prompt that should not bloat kid1 instruction',
    });
    expect(kid1CalmPayload.payload.parameters.rate).toBeGreaterThanOrEqual(1.1);
    const kid1Inst = String(kid1CalmPayload.payload.parameters.instruction);
    expect(kid1Inst).toContain('少停顿');
    expect(kid1Inst).not.toContain('女性游戏好友');
    expect(kid1Inst).not.toContain('一口气');
    const weightedLen = Array.from(kid1Inst).reduce(
      (sum, ch) => sum + (/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(ch) ? 2 : 1),
      0,
    );
    expect(weightedLen).toBeLessThanOrEqual(100);
  });
});

