/**
 * 训练导出切分逻辑自测：9:1、无重叠、可复现、两种格式同桶。
 */
import { describe, expect, it } from 'vitest';

import { groupKeyOf, stratifiedSplit } from '../scripts/exportForTraining';

function makeGroups(count: number, categories: string[]) {
  return Array.from({ length: count }, (_, i) => ({
    key: `g${i}`,
    category: categories[i % categories.length],
    source: 'seed',
  }));
}

describe('9:1 切分', () => {
  it('总量与比例正确，且无重叠', () => {
    const groups = makeGroups(200, ['战前整备', '局内报点', '出大红得吃', '白给破防', '改枪地图']);
    const { train, val } = stratifiedSplit(groups, 0.1, 20261210);

    expect(train.length + val.length).toBe(200);
    expect(val.length).toBe(20);
    const trainKeys = new Set(train.map((g) => g.key));
    expect(val.every((g) => !trainKeys.has(g.key))).toBe(true);
  });

  it('每个分类都进验证集', () => {
    const groups = makeGroups(147, ['战前整备', '局内报点', '出大红得吃', '白给破防', '改枪地图', '深夜陪玩', '边界防跳戏']);
    const { val } = stratifiedSplit(groups, 0.1, 20261210);
    expect(new Set(val.map((g) => g.category)).size).toBe(7);
  });

  it('同种子可复现，换种子结果不同', () => {
    const groups = makeGroups(100, ['a', 'b', 'c']);
    const first = stratifiedSplit(groups, 0.1, 1);
    const again = stratifiedSplit(groups, 0.1, 1);
    const other = stratifiedSplit(groups, 0.1, 2);

    expect(first.val.map((g) => g.key)).toEqual(again.val.map((g) => g.key));
    expect(first.val.map((g) => g.key)).not.toEqual(other.val.map((g) => g.key));
  });

  it('小数据集也不会出现空验证集', () => {
    const { val, train } = stratifiedSplit(makeGroups(12, ['a', 'b']), 0.1, 7);
    expect(val.length).toBeGreaterThan(0);
    expect(train.length).toBe(11);
  });
});

describe('两种格式同桶', () => {
  it('structured / plain / 扩增后缀都能归到同一个 key', () => {
    expect(groupKeyOf('prep_hello', 'x')).toBe('prep_hello');
    expect(groupKeyOf('prep_hello__structured', 'x')).toBe('prep_hello');
    expect(groupKeyOf('exp_b0001_ab12_plain', 'x')).toBe('exp_b0001_ab12');
    expect(groupKeyOf('exp_b0001_ab12_struct', 'x')).toBe('exp_b0001_ab12');
  });
});
