import { describe, expect, it } from 'vitest';
import type { CompanionNoiseTier, EmotionId } from '../shared/types';
import {
  buildQwenAudioHttpTtsBody,
  buildQwenWsRunTaskPayload,
  composeCosyVoiceInstruction,
  cosyVoiceInstructionWeight,
  truncateCosyVoiceInstruction,
} from '../shared/aiClient';
import {
  ALL_VOICE_FILLERS,
  EMOTION_FILLER_POOLS,
  FILLER_COOLDOWN_WINDOW,
  buildHackclawSystemPrompt,
  detectFillerCooldown,
  textUsesFiller,
} from '../src/data/persona';
import { DEFAULT_SETTINGS, createEmptyDailyMemory } from '../src/services/defaults';
import { DEFAULT_SLANG_DICTIONARY } from '../src/data/slang';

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

function buildPrompt(recentAssistantTexts?: string[]): string {
  return buildHackclawSystemPrompt({
    settings: DEFAULT_SETTINGS,
    activeScene: 'greeting',
    activeEmotion: 'happy',
    battleMemory: createEmptyDailyMemory('2026-12-11'),
    userText: '在干嘛呢',
    slangDictionary: DEFAULT_SLANG_DICTIONARY,
    recentAssistantTexts,
  });
}

describe('语气词池与 5 轮冷却', () => {
  it('四条情绪分组都在，且语气词不重复', () => {
    expect(Object.keys(EMOTION_FILLER_POOLS)).toEqual(['roast', 'surprise', 'resigned', 'connect']);
    expect(EMOTION_FILLER_POOLS.roast.words).toContain('不是哥们');
    expect(EMOTION_FILLER_POOLS.surprise.words).toContain('欸？');
    expect(EMOTION_FILLER_POOLS.resigned.words).toContain('行行行');
    expect(EMOTION_FILLER_POOLS.connect.words).toContain('怎么说');
    expect(new Set(ALL_VOICE_FILLERS).size).toBe(ALL_VOICE_FILLERS.length);
  });

  it('单字语气词按边界匹配，不误伤「得吃」「哎哟」', () => {
    expect(textUsesFiller('得，又白给一把', '得')).toBe(true);
    expect(textUsesFiller('这波得吃啊', '得')).toBe(false);
    expect(textUsesFiller('啧，甲碎了', '啧')).toBe(true);
    expect(textUsesFiller('哎哟我去', '哟')).toBe(false);
    expect(textUsesFiller('行行行你说的都对', '行行行')).toBe(true);
  });

  it('近 5 条用过的语气词进入冷却，可用列表同步收窄', () => {
    const state = detectFillerCooldown(['好的', '啧，这枪真顶', '走呗', '枪不错', '撤了']);
    expect(state.banned).toEqual(['啧']);
    expect(state.available).not.toContain('啧');
    expect(state.consecutive).toBe(false);
  });

  it('最近两条都带语气词 → 本轮全禁', () => {
    const state = detectFillerCooldown(['嚯，这枪稳', '行吧，那就撤']);
    expect(state.consecutive).toBe(true);
  });

  it('窗口外（第 6 条之前）的不算冷却', () => {
    const history = ['啧，真白给', 'a', 'b', 'c', 'd', 'e'];
    // slice(-5) 只看到 a~e，已经过了冷却
    const state = detectFillerCooldown(history);
    expect(state.banned).not.toContain('啧');
    expect(FILLER_COOLDOWN_WINDOW).toBe(5);
  });

  it('提示词里写明禁用与可替换项', () => {
    const prompt = buildPrompt(['啧，这枪真顶', '还行', '走呗', '稳', '撤了']);
    expect(prompt).toContain('语气词冷却');
    expect(prompt).toContain('「啧」');
  });

  it('连用两条后提示词直接要求本轮不用语气词', () => {
    const prompt = buildPrompt(['嚯，这枪稳', '行吧，那就撤']);
    expect(prompt).toContain('一个都别用');
  });

  it('三条口语技巧常驻稳定前缀', () => {
    const prompt = buildPrompt();
    expect(prompt).toContain('先给短情绪反应，再说内容');
    expect(prompt).toContain('口语倒装，别用书面因果');
    expect(prompt).toContain('偶尔留白反问，不把话说死');
    expect(prompt).toContain('语气词按情绪挑');
  });
});

describe('TTS 情绪 × 噪声档位映射', () => {
  it('14 种情绪 × 5 档位全部不超 CosyVoice 加权上限', () => {
    for (const emotion of ALL_EMOTIONS) {
      for (const tier of ALL_TIERS) {
        const instruction = composeCosyVoiceInstruction(emotion, tier);
        expect(instruction.length).toBeGreaterThan(0);
        expect(cosyVoiceInstructionWeight(instruction)).toBeLessThanOrEqual(96);
        // 二次截断必须幂等，避免上游重复拼接后越界
        expect(truncateCosyVoiceInstruction(instruction, 96)).toBe(instruction);
      }
    }
  });

  it('八种重点情绪的指令互不相同且各有具体发声动作', () => {
    const focus: EmotionId[] = [
      'smug',
      'quiet',
      'annoyed',
      'excited',
      'caring',
      'sleepy',
      'worried',
      'happy',
    ];
    const instructions = focus.map((e) => composeCosyVoiceInstruction(e, 'S4_lobby_chat'));
    expect(new Set(instructions).size).toBe(focus.length);
    const keywords: Record<string, RegExp> = {
      smug: /得意/,
      quiet: /气声/,
      annoyed: /哼/,
      excited: /上顶|往上/,
      caring: /软|哄/,
      sleepy: /拖慢|音量小/,
      worried: /发紧/,
      happy: /笑/,
    };
    focus.forEach((emotion, i) => {
      expect(instructions[i]).toMatch(keywords[emotion]);
    });
  });

  it('同一句台词：交火档比大厅档更快更低沉', () => {
    const base = {
      taskId: 't1',
      model: 'cosyvoice-v3.5-plus',
      voice: 'longanlingxin',
      emotion: 'quiet' as EmotionId,
      enableInstruction: true,
      stylePreset: 'lively' as const,
    };
    const combat = buildQwenWsRunTaskPayload({ ...base, noiseTier: 'S1_combat_brief' });
    const lobby = buildQwenWsRunTaskPayload({ ...base, noiseTier: 'S4_lobby_chat' });
    const combatParams = combat.payload.parameters as Record<string, unknown>;
    const lobbyParams = lobby.payload.parameters as Record<string, unknown>;
    expect(combatParams.rate as number).toBeGreaterThan(lobbyParams.rate as number);
    expect(combatParams.pitch as number).toBeLessThan(lobbyParams.pitch as number);
    expect(String(combatParams.instruction)).toContain('压低声线');
    expect(String(combatParams.instruction)).not.toContain('连麦闲聊');
  });

  it('HTTP 通道同样带上档位指令与微调', () => {
    const body = buildQwenAudioHttpTtsBody({
      text: '倒了，报点等拉',
      model: 'qwen-audio-3.0-tts-plus',
      voice: 'longanlingxin',
      emotion: 'quiet',
      noiseTier: 'S1_combat_brief',
      enableInstruction: true,
      stylePreset: 'lively',
    });
    expect(body.input.instruction).toBeTruthy();
    expect(String(body.input.instruction)).toContain('压低声线');
  });

  it('S0 静默档不追加任何表演描述，但仍保留情绪底色', () => {
    const withSilent = composeCosyVoiceInstruction('quiet', 'S0_silent');
    const withoutTier = composeCosyVoiceInstruction('quiet');
    expect(withSilent).toBe(withoutTier);
  });
});
