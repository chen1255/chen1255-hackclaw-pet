/**
 * 云端导出自测：9:1 切分、OpenAI messages 映射、协议内容不丢失。
 */
import { describe, expect, it } from 'vitest';

import { groupKeyOf, stratifiedSplit, toMessages } from '../scripts/exportCloudTraining';

function makeGroups(count: number, categories: string[]) {
  return Array.from({ length: count }, (_, i) => ({
    key: `g${i}`,
    category: categories[i % categories.length],
    source: 'seed',
    line: '',
  }));
}

describe('云端 9:1 切分', () => {
  it('总量正确、无重叠、每类都有验证样本', () => {
    const groups = makeGroups(147, ['战前整备', '局内报点', '出大红得吃', '白给破防', '改枪地图', '深夜陪玩', '边界防跳戏']);
    const { train, val } = stratifiedSplit(groups, 0.1, 20261210);
    expect(train.length).toBe(132);
    expect(val.length).toBe(15);
    expect(new Set(val.map((g) => g.key)).size).toBe(15);
    expect(new Set(val.map((g) => g.category)).size).toBe(7);
    const trainKeys = new Set(train.map((g) => g.key));
    expect(val.every((g) => !trainKeys.has(g.key))).toBe(true);
  });

  it('同种子可复现', () => {
    const groups = makeGroups(100, ['a', 'b', 'c']);
    const first = stratifiedSplit(groups, 0.1, 7);
    const again = stratifiedSplit(groups, 0.1, 7);
    expect(first.val.map((g) => g.key)).toEqual(again.val.map((g) => g.key));
  });
});

describe('ShareGPT → OpenAI messages', () => {
  it('去掉格式后缀归到同一个桶', () => {
    expect(groupKeyOf('prep_hello__structured', 'x')).toBe('prep_hello');
    expect(groupKeyOf('exp_b0001_plain', 'x')).toBe('exp_b0001');
  });

  it('system 在前，user/assistant 严格交替，assistant 保留协议 JSON', () => {
    const record = {
      id: 'x',
      system: '你是骇爪',
      conversations: [
        { from: 'human', value: '左边有脚步' },
        { from: 'gpt', value: '{"noise_tier":"S1_combat_brief","emotion":"quiet","action_id":"headphones","text":"别动贴墙","need_tts":true}' },
        { from: 'human', value: '我先拉？' },
        { from: 'gpt', value: '{"noise_tier":"S1_combat_brief","emotion":"worried","action_id":"corner_hide","text":"等我数三下","need_tts":true}' },
      ],
    };
    const parsed = JSON.parse(toMessages(JSON.stringify(record))) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(parsed.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant']);
    expect(parsed.messages[0].content).toBe('你是骇爪');
    expect(JSON.parse(parsed.messages[2].content)).toMatchObject({ noise_tier: 'S1_combat_brief' });
    expect(parsed.messages[4].content.startsWith('{')).toBe(true);
  });
});
