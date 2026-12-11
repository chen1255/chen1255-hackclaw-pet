/**
 * 扩增流水线自测：抽样 → 清洗 → 去重。
 * 只验证脚本内部逻辑，不发起任何模型请求。
 */
import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildBriefs,
  createDedupState,
  findDuplicate,
  loadAssetPools,
  loadProjectParser,
  registerCorpus,
  sanitizeCandidate,
  type Brief,
  type ShareGptRecord,
} from '../scripts/validateSftDataset';

const baseBrief: Brief = {
  brief_id: 'b0001',
  category: '局内报点',
  scene: 'in_game',
  tier: 'S1_combat_brief',
  emotion: 'quiet',
  action_id: 'headphones',
  situation: '听到脚步判断方位',
};

const outcomeBrief: Brief = {
  ...baseBrief,
  brief_id: 'b0002',
  category: '白给破防',
  scene: 'kia',
  tier: 'S3_settlement',
  emotion: 'sad',
  action_id: 'pass_water',
  situation: '阵亡后复盘死因',
  battle_outcome: 'kia',
};

const goodCandidate = {
  brief_id: 'b0001',
  turns: [
    { user: '左边有脚步', assistant: '别动，贴墙。左边两个人，一个楼梯口一个绕后。' },
    { user: '我先拉？', assistant: '等我数三下一起拉，你先手别浪费。' },
  ],
};

function toRecord(turns: Array<{ user: string; assistant: string }>): ShareGptRecord {
  return {
    id: 'x',
    conversations: turns.flatMap((t) => [
      { from: 'human', value: t.user },
      { from: 'gpt', value: t.assistant },
    ]),
  };
}

describe('扩增抽样', () => {
  it('按 4:1 产出 battle_outcome 卡片，且字段全部合法', async () => {
    const pools = await loadAssetPools();
    const briefs = buildBriefs(200, () => 0.42, pools, 0);
    const withOutcome = briefs.filter((b) => b.battle_outcome);
    expect(withOutcome.length).toBe(50);
    for (const b of briefs) {
      expect(b.brief_id).toMatch(/^b\d{4}$/);
      expect(['S1_combat_brief', 'S2_loot_highlight', 'S3_settlement', 'S4_lobby_chat']).toContain(b.tier);
      expect(b.emotion.length).toBeGreaterThan(0);
      expect(b.action_id.length).toBeGreaterThan(0);
    }
    // 带 battle_outcome 的卡片必须至少 3 轮才能过清洗
    expect(withOutcome.every((b) => b.tier === 'S2_loot_highlight' || b.tier === 'S3_settlement')).toBe(true);
    // 每张卡都要给出逐轮弧线，且相邻轮情绪/动作不同
    for (const b of briefs) {
      expect(b.emotionArc?.length).toBeGreaterThanOrEqual(2);
      expect(b.actionArc?.length).toBeGreaterThanOrEqual(2);
      expect(new Set(b.emotionArc).size).toBeGreaterThanOrEqual(2);
      expect(new Set(b.actionArc).size).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < b.actionArc!.length; i += 1) {
        expect(b.actionArc![i]).not.toBe(b.actionArc![i - 1]);
        expect(b.emotionArc![i]).not.toBe(b.emotionArc![i - 1]);
      }
    }
  });

  it('抽样会注入资产词条', async () => {
    const pools = await loadAssetPools();
    const briefs = buildBriefs(60, () => 0.1, pools, 0);
    const injected = briefs.filter((b) => b.map || b.item || b.gun || b.slang || b.quote);
    expect(injected.length).toBeGreaterThan(40);
  });
});

describe('清洗与协议校验', () => {
  beforeAll(async () => {
    await loadProjectParser();
  });

  it('合规候选可落盘，structured 第一条即严格 JSON', () => {
    const cleaned = sanitizeCandidate(goodCandidate, baseBrief);
    expect(cleaned).not.toBeNull();
    const first = cleaned!.structured.conversations[1].value;
    expect(first.startsWith('{')).toBe(true);
    const obj = JSON.parse(first) as Record<string, unknown>;
    expect(obj.noise_tier).toBe('S1_combat_brief');
    expect(obj.emotion).toBe('quiet');
    expect(obj.action_id).toBe('headphones');
    expect(obj.need_tts).toBe(true);
    expect(obj.battle_outcome).toBeUndefined();
  });

  it('带 battle_outcome 的卡片要求至少 3 轮，并把 outcome 挂在首轮', () => {
    const twoTurn = sanitizeCandidate(goodCandidate, outcomeBrief);
    expect(twoTurn).toBeNull();

    const threeTurn = sanitizeCandidate(
      {
        brief_id: 'b0002',
        turns: [
          { user: '我没了', assistant: '报位置，哪个楼哪一层？' },
          { user: '行政楼二楼', assistant: '知道了，我从西楼绕过去。' },
          { user: '对面两个', assistant: '行，这把先记账，下把换个走法。' },
        ],
        match_detail: { map_name: '零号大坝', kills: 2 },
      },
      outcomeBrief,
    );
    expect(threeTurn).not.toBeNull();
    expect(threeTurn!.hasOutcome).toBe(true);
    const first = JSON.parse(threeTurn!.structured.conversations[1].value) as Record<string, unknown>;
    expect(first.battle_outcome).toBe('kia');
    expect(first.match_detail).toEqual({ map_name: '零号大坝', kills: 2 });
  });

  it('AI 套话、括号旁白、markdown 一律丢弃', () => {
    expect(sanitizeCandidate({ turns: [{ user: '在吗', assistant: '好的没问题，我在。' }, { user: '哦', assistant: '嗯。' }] }, baseBrief)).toBeNull();
    expect(sanitizeCandidate({ turns: [{ user: '在吗', assistant: '（探头）我在。' }, { user: '哦', assistant: '嗯。' }] }, baseBrief)).toBeNull();
    expect(sanitizeCandidate({ turns: [{ user: '在吗', assistant: '**在**。' }, { user: '哦', assistant: '嗯。' }] }, baseBrief)).toBeNull();
  });

  it('逐轮情绪/动作按弧线切换，模型回传错标签会被丢弃', () => {
    const arcBrief: Brief = {
      ...baseBrief,
      brief_id: 'b0003',
      emotionArc: ['quiet', 'worried', 'smug'],
      actionArc: ['headphones', 'corner_hide', 'dodge'],
    };
    const turns = [
      { user: '左边有脚步', assistant: '别动，贴墙。左边两个人，一个楼梯口一个绕后。' },
      { user: '甲碎了', assistant: '先退，别硬扛，我架着楼梯口。' },
      { user: '我绕后了', assistant: '漂亮，这波你立功了，撤的时候我断后。' },
    ];
    const cleaned = sanitizeCandidate({ turns }, arcBrief);
    expect(cleaned).not.toBeNull();
    const labels = cleaned!.structured.conversations
      .filter((t) => t.from === 'gpt')
      .map((t) => JSON.parse(t.value) as { emotion: string; action_id: string });
    expect(labels.map((l) => l.emotion)).toEqual(['quiet', 'worried', 'smug']);
    expect(labels.map((l) => l.action_id)).toEqual(['headphones', 'corner_hide', 'dodge']);

    const wrong = sanitizeCandidate(
      {
        turns: [
          { ...turns[0], emotion: 'smug', action_id: 'wave' },
          turns[1],
        ],
      },
      baseBrief,
    );
    expect(wrong).toBeNull(); // 旧卡片虽无弧线，模型回传冲突标签同样拒绝
    const wrongArc = sanitizeCandidate(
      {
        brief_id: 'b0003',
        turns: [
          { ...turns[0], emotion: 'happy' },
          turns[1],
        ],
      },
      { ...arcBrief, brief_id: 'b0003' },
    );
    expect(wrongArc).toBeNull();
  });

  it('过短或过长的回复丢弃', () => {
    expect(sanitizeCandidate({ turns: [{ user: '在吗', assistant: '在' }, { user: '哦', assistant: '嗯嗯。' }] }, baseBrief)).toBeNull();
    const long = '啊'.repeat(200);
    expect(sanitizeCandidate({ turns: [{ user: '在吗', assistant: long }, { user: '哦', assistant: '嗯嗯。' }] }, baseBrief)).toBeNull();
  });
});

describe('去重', () => {
  it('完全相同、相似、开场白超限都能拦住', () => {
    const state = createDedupState();
    const a = toRecord(goodCandidate.turns);
    registerCorpus(state, a);

    expect(findDuplicate(state, a)).toBe('exact');

    const similar = toRecord([
      { user: '左边有脚步', assistant: '别动，贴墙。左边两个人，一个楼梯口一个绕后。' },
      { user: '我先拉？', assistant: '等我数三下一起拉，你先手别浪费。' },
    ]);
    expect(findDuplicate(state, similar)).toBe('exact');

    const near = toRecord([
      { user: '左边有脚步声', assistant: '别动，贴墙。左边两个人，一个楼梯口一个绕后。' },
      { user: '我先拉', assistant: '等我数三下一起拉，你先手别浪费。' },
    ]);
    expect(findDuplicate(state, near)).not.toBeNull();

    const fresh = toRecord([
      { user: '仓库见底了', assistant: '跑刀呗，空手进，摸到就塞保险。' },
      { user: '又被抓', assistant: '你跑直线了，听脚步绕一下。' },
    ]);
    expect(findDuplicate(state, fresh)).toBeNull();

    // 同一开场白前缀达到上限（2 次）后拦截
    registerCorpus(state, fresh);
    registerCorpus(
      state,
      toRecord([{ user: '仓库见底了', assistant: '跑刀回血，别硬撑。' }, { user: '行', assistant: '走。' }]),
    );
    const third = toRecord([{ user: '仓库见底了吗', assistant: '跑刀回血，别硬撑。' }, { user: '行', assistant: '走。' }]);
    expect(findDuplicate(state, third)).toBe('opening-user');
  });
});
