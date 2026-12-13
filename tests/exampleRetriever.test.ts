/**
 * 路线 B 动态 Few-Shot：质量规则 + 检索器回归测试。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  formatExamplesForPrompt,
  formatMemesForPrompt,
  resetMemeHistory,
  retrieveExamples,
  retrieveMemes,
  type DynamicExample,
} from '../src/services/exampleRetriever';
import { buildHackclawSystemPrompt } from '../src/data/persona';
import { DEFAULT_SETTINGS, createEmptyDailyMemory } from '../src/services/defaults';
import { DEFAULT_SLANG_DICTIONARY } from '../src/data/slang';
import {
  auditConversation,
  isWaterSample,
  type ShareLikeRecord,
} from '../scripts/runtimeQuality';

const POOL_PATH = resolve(__dirname, '../src/data/dynamicExamples.json');
const pool = JSON.parse(readFileSync(POOL_PATH, 'utf-8')) as DynamicExample[];

const actionOf = (ex: DynamicExample) => ex.tags.find((t) => t.startsWith('action:'));
const emotionOf = (ex: DynamicExample) => ex.tags.find((t) => t.startsWith('emotion:'));
const allText = (ex: DynamicExample) =>
  ex.turns.map((t) => `${t.user} ${t.assistant}`).join(' ');

describe('运行时质量审计规则', () => {
  const make = (user: string, assistant: string, scene = 'in_game', tier = 'S1_combat_brief'): ShareLikeRecord => ({
    id: 't',
    meta: { scene, source: 'expand', tiers: [tier] },
    conversations: [
      { from: 'human', value: user },
      { from: 'gpt', value: JSON.stringify({ noise_tier: tier, text: assistant }) },
    ],
  });

  it('倒地上下文出现喝水/打药/站起来判穿帮', () => {
    const findings = auditConversation(make('我倒了，快来拉', '你先喝口水，再打手术包站起来。'));
    expect(findings.map((f) => f.code)).toContain('downed_contradiction');
    const ok = auditConversation(make('我倒了，快来拉', '别喊，报位置，我绕过去拉你。'));
    expect(ok.map((f) => f.code)).not.toContain('downed_contradiction');
  });

  it('局内单轮超 28 字判超长', () => {
    const findings = auditConversation(make('听到脚步', '别动，贴墙，左边两个人一个楼梯口一个绕后，我数三下一起拉，你先手别浪费。'));
    expect(findings.map((f) => f.code)).toContain('combat_too_long');
  });

  it('喝水/pass_water 样本可被识别，生硬黑话释义判 hard塞词', () => {
    const water = make('白给了', '来，喝口水，缓一缓。', 'kia', 'S3_settlement');
    expect(isWaterSample(water)).toBe(true);
    const stuffed = make('啥是耳机头', '耳机头是 9000 块的户外棒球帽（+10%拾音但无防弹等级），卡战备首选。', 'greeting', 'S4_lobby_chat');
    expect(auditConversation(stuffed).map((f) => f.code)).toContain('stuffed_terms');
  });
});

describe('动态 Few-Shot 精选池', () => {
  it('当前精选池为 221 组，体积 <300KB，pass_water 严格低于 10%，来源字段齐全', () => {
    expect(pool).toHaveLength(221);
    const bytes = Buffer.byteLength(JSON.stringify(pool), 'utf-8');
    expect(bytes).toBeLessThan(300 * 1024);
    const water = pool.filter(
      (ex) => ex.tags.includes('action:pass_water') || /喝水|喝口水|递水/.test(allText(ex)),
    ).length;
    expect(water / pool.length).toBeLessThan(0.1);
    for (const ex of pool) {
      expect(Object.keys(ex).sort()).toEqual(ex.id.startsWith('picked_')
        ? ['category', 'firstUserSources', 'id', 'scene', 'tags', 'turns']
        : ['category', 'id', 'scene', 'tags', 'turns']);
      if (ex.id.startsWith('picked_')) {
        expect((ex as DynamicExample & { firstUserSources?: unknown[] }).firstUserSources?.length).toBeGreaterThan(0);
      }
      expect(ex.turns.length).toBeGreaterThan(0);
      expect(ex.turns.every((t) => t.user && t.assistant)).toBe(true);
    }
  });

  it('局内场景示范单轮不超过 28 字', () => {
    const briefs = pool.filter((ex) => ex.scene === 'in_game');
    expect(briefs.length).toBeGreaterThan(0);
    for (const ex of briefs) {
      for (const turn of ex.turns) {
        expect([...turn.assistant].length).toBeLessThanOrEqual(28);
      }
    }
  });
});

describe('动态检索器', () => {
  it('倒地语境绝不召回喝水/打药/站起来的示范', () => {
    const hits = retrieveExamples({
      userText: '倒了旁边有人',
      scene: 'in_game',
      recentExampleIds: [],
    });
    expect(hits).toHaveLength(3);
    for (const ex of hits) {
      expect(allText(ex)).not.toMatch(/喝水|喝口水|喝点水|递水|水给你|打药|打手术包|站起来|爬起来/);
      expect(ex.tags).not.toContain('action:pass_water');
    }
  });

  it('单次召回的 3 组动作互不相同', () => {
    for (const q of [
      { text: '倒了旁边有人', scene: 'in_game' as const },
      { text: '巴克什摸到非洲之心了', scene: 'red_loot' as const },
      { text: '三点了还想开一把', scene: 'late_night' as const },
      { text: '又白给了，不想玩了', scene: 'loss_streak' as const },
    ]) {
      const hits = retrieveExamples({ userText: q.text, scene: q.scene, recentExampleIds: [] });
      expect(hits).toHaveLength(3);
      expect(new Set(hits.map(actionOf)).size).toBe(3);
    }
  });

  it('不同场景/关键词精准命中对应示范', () => {
    const loot = retrieveExamples({
      userText: '巴克什摸到非洲之心了',
      scene: 'red_loot',
      recentExampleIds: [],
    });
    expect(loot.some((ex) => allText(ex).includes('非洲之心'))).toBe(true);

    const night = retrieveExamples({
      userText: '三点了还想开一把',
      scene: 'late_night',
      recentExampleIds: [],
    });
    expect(night.some((ex) => ex.tags.includes('熬夜'))).toBe(true);
    expect(night.every((ex) => ex.scene === 'late_night')).toBe(true);

    const down = retrieveExamples({
      userText: '倒了旁边有人',
      scene: 'in_game',
      recentExampleIds: [],
    });
    expect(down.some((ex) => ex.scene === 'in_game' && allText(ex).includes('报位置'))).toBe(true);
  });

  it('冷启动无关键词时回退到不同情绪的保底种子', () => {
    const hits = retrieveExamples({ userText: '嗯', recentExampleIds: [] });
    expect(hits).toHaveLength(3);
    expect(new Set(hits.map(emotionOf)).size).toBeGreaterThan(1);
    expect(hits.every((ex) => ex.tags.includes('seed'))).toBe(true);
  });

  it('避开最近 2 轮已展示的样例 id', () => {
    const params = {
      userText: '巴克什摸到非洲之心了',
      scene: 'red_loot' as const,
      recentExampleIds: [] as string[],
    };
    const first = retrieveExamples(params);
    const second = retrieveExamples({
      ...params,
      recentExampleIds: first.map((ex) => ex.id),
    });
    expect(second).toHaveLength(3);
    expect(second.every((ex) => !first.some((f) => f.id === ex.id))).toBe(true);
  });

  it('渲染出的 Few-Shot 文本块包含三条带角色前缀的示范', () => {
    const hits = retrieveExamples({
      userText: '三点了还想开一把',
      scene: 'late_night',
      recentExampleIds: [],
    });
    const lines = formatExamplesForPrompt(hits);
    expect(lines[0]).toContain('动态 Few-Shot');
    expect(lines.filter((l) => l.startsWith('搭档：')).length).toBeGreaterThanOrEqual(3);
    expect(lines.filter((l) => l.startsWith('麦晓雯：')).length).toBeGreaterThanOrEqual(3);
  });
});

describe('System Prompt 前缀缓存布局', () => {
  const build = (userText: string) =>
    buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText,
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentExampleIds: [],
    });

  it('【当前上下文】之前的前缀跨轮完全稳定', () => {
    const a = build('三点了还想开一把');
    const b = build('巴克什摸到非洲之心了');
    expect(a.slice(0, a.indexOf('【当前上下文】'))).toBe(
      b.slice(0, b.indexOf('【当前上下文】')),
    );
  });

  it('动态 3 组示范出现在末尾，写死的 8 组示范已移除', () => {
    const prompt = build('三点了还想开一把');
    expect(prompt).toContain('【动态 Few-Shot');
    expect(prompt).not.toContain('〔8〕预算有限问配装');
    expect(prompt.indexOf('【动态 Few-Shot')).toBeGreaterThan(prompt.indexOf('【当前上下文】'));
    expect(prompt.indexOf('{"noise_tier"')).toBeLessThan(prompt.indexOf('【当前上下文】'));
  });
});

describe('翻车点修复回归（视频排查 P0–P3）', () => {
  it('P0：改枪码不再是可直接复制的伪造码，而是引导实时码库的提示', async () => {
    const { META_GUN_BUILDS } = await import('../src/data/gameKnowledge');
    expect(META_GUN_BUILDS.length).toBeGreaterThan(0);
    for (const build of META_GUN_BUILDS) {
      expect(build.code).not.toMatch(/-烽火地带-[A-Za-z0-9]{8,}/);
      expect(build.code).toContain('随版本变动');
      expect(build.notes).toContain('查最新码');
    }
  });

  it('P0：本地彻底删除静态报价，任何物资都不得带死价格', async () => {
    const { REFERENCE_MARKET_PRICES } = await import('../src/data/gameKnowledge');
    const byId = (id: string) => REFERENCE_MARKET_PRICES.find((p) => p.id === id)!;
    // 清单本身保留（占格/产出点/撤离禁忌），但价格与涨跌幅必须为空
    expect(REFERENCE_MARKET_PRICES.length).toBeGreaterThan(0);
    for (const item of REFERENCE_MARKET_PRICES) {
      expect(item.price).toBeNull();
      expect(item.changePct).toBeNull();
      expect(item.updatedAt).not.toMatch(/\d+\s*万/);
    }
    expect(byId('tear-of-ocean').note).toContain('潮汐监狱');
    expect(byId('fuel-rocket').note).toContain('禁止交易');
    expect(byId('gpu').note).toContain('1x2');
    expect(byId('tear-crown').note).toContain('3x3');
  });

  it('P2+P3：persona 硬常识含正确机制护栏，无过时话术', () => {
    const prompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText: '飞刀能不能秒人',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentExampleIds: [],
    });
    // 破译器现行数值：烽火地带 24 秒 / 每 6 秒一次 / 共 4 次（2025-09 由 2 次改 4 次）
    expect(prompt).toContain('共 4 次');
    expect(prompt).not.toContain('分 2 次扫描');
    expect(prompt).toContain('长按');
    expect(prompt).toContain('爆头 140');
    expect(prompt).not.toContain('顺着轨迹线放出去致盲');
    expect(prompt).not.toContain('扫前方 60 米最多 6 条信号线');
  });

  it('第六轮 P0：战备门槛分档正确，长弓溪谷机密是 11.25 万而非 18.75 万', async () => {
    const { GEAR_VALUE_THRESHOLDS } = await import('../src/data/gameKnowledge');
    const { MAP_INTEL_GUIDES } = await import('../src/data/mapKnowledge');
    const layali = MAP_INTEL_GUIDES.find((m) => m.mapId === 'layali')!;
    expect(layali.gearThresholds).toContain('11.25 万');
    expect(layali.gearThresholds).not.toContain('18.75 万');

    // 凡是 tier 里含「长弓溪谷」的条目，门槛必须是 112500
    const layaliRows = GEAR_VALUE_THRESHOLDS.filter((t) => t.tier.includes('长弓溪谷'));
    expect(layaliRows.length).toBeGreaterThan(0);
    for (const row of layaliRows) {
      expect(row.minValue).toBe(112500);
    }
    // 巴克什 / 航天 机密仍是 18.75 万
    const brakkeshSecret = GEAR_VALUE_THRESHOLDS.find(
      (t) => t.tier.includes('巴克什') && t.tier.includes('航天') && t.minValue === 187500,
    );
    expect(brakkeshSecret).toBeDefined();
  });

  it('第六轮 P0：密码门拆成四类，局内随机锁不注入今日密码快照', async () => {
    const { DEFAULT_SLANG_DICTIONARY } = await import('../src/data/slang');
    const ids = DEFAULT_SLANG_DICTIONARY.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining(['mimamen', 'haike_diannao', 'mosi_shengyin_men', 'da_baoxianxiang']),
    );

    // 摩斯声音门是局内随机锁，不能把「今日密码」快照塞进去误导玩家
    const mosiPrompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText: '这扇摩斯密码门怎么敲',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentExampleIds: [],
      passwordBundle: {
        date: '2026-12-11',
        fetchedAt: '2026-12-11T00:00:00Z',
        sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'ok' },
        entries: [
          {
            mapId: 'dam',
            mapName: '零号大坝',
            password: '0713',
            status: 'verified',
            sources: ['test'],
            updatedAt: '2026-12-11T00:00:00Z',
          },
        ],
      },
    });
    // 注意：稳定前缀【绝对红线】里本来就含「今日破译器实时密码快照」这句规则原文，
    // 所以这里断言的是「真实密码数据没被注入」而不是那句规则文本本身。
    expect(mosiPrompt).not.toContain('【今日破译器实时密码快照（');
    expect(mosiPrompt).not.toContain('0713');

    // 反向对照：问真正的每日密码门时必须注入
    const dailyPrompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText: '今天零号大坝密码门密码是多少',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentExampleIds: [],
      passwordBundle: {
        date: '2026-12-11',
        fetchedAt: '2026-12-11T00:00:00Z',
        sourceHealth: { coolxi: 'ok', eleven: 'ok', tmini: 'ok' },
        entries: [
          {
            mapId: 'dam',
            mapName: '零号大坝',
            password: '0713',
            status: 'verified',
            sources: ['test'],
            updatedAt: '2026-12-11T00:00:00Z',
          },
        ],
      },
    });
    expect(dailyPrompt).toContain('【今日破译器实时密码快照（');
    expect(dailyPrompt).toContain('0713');
  });

  it('精选池与源资产无八宝粥「自动替换」伪机制', () => {
    for (const ex of pool) {
      const text = allText(ex);
      expect(text).not.toContain('自动替换');
      expect(text).not.toContain('自动和谐');
    }
  });
});

/**
 * 社区热梗词库（memeBank.json）回归测试。
 */
describe('memeBank 社区热梗', () => {
  const bank = JSON.parse(
    readFileSync(resolve(__dirname, '../src/data/memeBank.json'), 'utf-8'),
  ) as {
    memes: Array<{
      id: string;
      term: string;
      aliases: string[];
      meaning: string;
      source: string;
      triggers: string[];
      redlines: string[];
      lines: Array<{ style: string; text: string }>;
    }>;
  };

  it('词库规模为 50 条，字段齐全且无空触发词', () => {
    expect(bank.memes).toHaveLength(50);
    for (const m of bank.memes) {
      expect(m.term.length).toBeGreaterThan(0);
      expect(m.meaning.length).toBeGreaterThan(0);
      expect(m.source.length).toBeGreaterThan(0);
      expect(m.triggers.length).toBeGreaterThan(0);
      expect(m.lines.length).toBeGreaterThan(0);
    }
  });

  it('必须包含「野人」，且含义如实标注多义与待确认', () => {
    const yeren = bank.memes.find((m) => m.id === 'yeren');
    expect(yeren).toBeDefined();
    // 三义并存必须写在含义里，不能只给一种解释
    expect(yeren!.meaning).toContain('三义');
    // 证据不足处必须标 [待确认]，不许瞎编
    expect(yeren!.meaning + yeren!.redlines.join('')).toContain('待确认');
    // 红线必须提醒按语境区分
    expect(yeren!.redlines.join('')).toContain('语境');
  });

  it('四种幽默结构都有覆盖，且不含纯攻击性辱骂', () => {
    const styles = new Set(bank.memes.flatMap((m) => m.lines.map((l) => l.style)));
    expect(styles.has('sarcastic_praise')).toBe(true);
    expect(styles.has('label')).toBe(true);
    expect(styles.has('code_reply')).toBe(true);
    expect(styles.has('roast_then_lift')).toBe(true);

    const banned = /傻逼|脑残|废物|去死|滚蛋|智障|丑|蠢货/;
    for (const m of bank.memes) {
      for (const line of m.lines) {
        expect(banned.test(line.text), `${m.id} 含辱骂词：${line.text}`).toBe(false);
      }
    }
  });

  it('命中梗词时召回对应热梗，未命中时不强塞', () => {
    resetMemeHistory();
    const hits = retrieveMemes({ userText: '我今天跑刀当鼠鼠了', count: 2 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((m) => m.id === 'shushu' || m.id === 'paodao')).toBe(true);

    resetMemeHistory();
    const none = retrieveMemes({ userText: '今天天气不错', count: 2 });
    expect(none).toHaveLength(0);
  });

  it('破防语境优先给「先损后拉」结构', () => {
    resetMemeHistory();
    const hits = retrieveMemes({ userText: '又白给了，我不玩了', count: 2 });
    expect(hits.length).toBeGreaterThan(0);
    const block = formatMemesForPrompt(hits, 'roast_then_lift').join('\n');
    expect(block).toContain('社区热梗弹药');
    expect(block).toContain('红线');
  });

  it('连续两轮不重复同一个梗', () => {
    resetMemeHistory();
    const first = retrieveMemes({ userText: '鼠鼠跑刀', count: 1 });
    const second = retrieveMemes({ userText: '鼠鼠跑刀', count: 1 });
    expect(first.length).toBe(1);
    expect(second.length).toBe(1);
    expect(second[0].id).not.toBe(first[0].id);
  });

  it('多义梗必须给全释义与全部带语境的示范，不能截断成单一含义', () => {
    resetMemeHistory();
    const hits = retrieveMemes({ userText: '我起三甲粑粑枪野排', count: 2 });
    const yeren = hits.find((m) => m.id === 'yeren');
    expect(yeren).toBeDefined();
    const block = formatMemesForPrompt(hits).join('\n');
    // 三种含义必须全部出现在 prompt 里，不能被 60 字截断吃掉
    expect(block).toContain('含义A');
    expect(block).toContain('含义B');
    expect(block).toContain('含义C');
    // 每条示范都要带语境标注，避免模型拿错含义
    for (const line of yeren!.lines) {
      expect(line.context, `${yeren!.id} 的示范缺 context`).toBeTruthy();
      expect(block).toContain(line.context!);
    }
    // 红线必须完整保留（含 [待确认]）
    expect(block).toContain('待确认');
  });

  it('玩梗边界与热梗块进入 prompt，且边界在稳定前缀区', () => {
    const prompt = buildHackclawSystemPrompt({
      settings: DEFAULT_SETTINGS,
      activeScene: 'greeting',
      activeEmotion: 'energetic',
      battleMemory: createEmptyDailyMemory('2026-12-11'),
      userText: '我今天跑刀当鼠鼠',
      slangDictionary: DEFAULT_SLANG_DICTIONARY,
      recentExampleIds: [],
    });
    expect(prompt).toContain('【玩梗边界：损行为、不损人】');
    expect(prompt).toContain('社区热梗弹药');
    // 边界必须在动态区之前，保证前缀缓存稳定
    expect(prompt.indexOf('【玩梗边界')).toBeLessThan(prompt.indexOf('【当前上下文】'));
  });
});
