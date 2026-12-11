/**
 * 运行时精选池质量审计（路线 B：不微调，动态 Few-Shot 检索）。
 *
 * 只做「判断 + 打分」，不读写文件、不依赖运行时 API，供以下两处共用：
 *   - scripts/validateSftDataset.ts：在质检报告里标记问题、在扩增清洗时拦截问题样本
 *   - scripts/buildDynamicExamples.ts：生成 src/data/dynamicExamples.json 时严苛筛选
 *
 * 四类针对性规则（来自抽检发现）：
 *   1. 常识防穿帮：上下文出现倒地，助手却说喝水/打药/站起来
 *   2. 动作/口癖去重：喝水/递水/pass_water 样板句高频复读
 *   3. 局内报点字数硬控：in_game / S1_combat_brief 单轮 >28 字
 *   4. 防硬塞词：黑话释义照抄、数字串、重复标点、一次塞太多术语
 */

import type { SceneId } from '@shared/types';

export interface ShareLikeTurn {
  from: string;
  value: string;
}

export interface ShareLikeRecord {
  id?: string;
  conversations: ShareLikeTurn[];
  meta?: { category?: string; scene?: string; source?: string; tiers?: string[] };
}

export type QualityCode =
  | 'downed_contradiction'
  | 'water_cliche'
  | 'combat_too_long'
  | 'stuffed_terms';

export interface QualityFinding {
  code: QualityCode;
  detail: string;
  turnIndex?: number;
}

/** 单轮助手回复的局内报点硬上限 */
export const COMBAT_BRIEF_MAX_CHARS = 28;

/** 倒地上下文（用户侧）：只认机制性的「倒了/倒地/被击倒」 */
const DOWNED_CONTEXT_RE = /倒了|倒地|被击倒|给人击倒|趴地上/;

/** 倒地时禁说的动作：按不了药、站不起来、喝不了水 */
const DOWNED_FORBIDDEN_RE =
  /喝水|喝口水|喝点水|把水喝|水给你|递水|打药|打手术包|站起来|爬起来|起来打|先起来/;

/** 喝水/递水口癖（软标记：允许少量高质量样本，但精选池占比必须 <10%） */
const WATER_CLICHE_RE = /喝水|喝口水|喝点水|把水喝|水给你|递水|喝口水压/;

/** 黑话释义照抄、异常数字、重复标点 */
const STUFFED_MARKERS_RE =
  /(?:黑话[:：]|术语[:：]|功能[:：]|释义[:：]|这词儿|这个词(?:儿)?(?:就是|说的是)?|外号合集|指的是|听一遍就懂|「[^」]{1,10}」啊|[+＋]\d+%|\d+\s*块的|null|undefined|NaN|\[object Object\]|\{\})/i;
const LONG_DIGITS_RE = /\d{5,}/;
const REPEATED_PUNCT_RE = /[。！？，、；:：]{2,}/;
/** 百科释义腔：能教黑话，但不适合当耳麦口气的 Few-Shot 示范（软降权，不剔除） */
export const PEDANTIC_STYLE_RE =
  /这词儿|这个词(?:儿)?(?:就是|说的是)|搜刮到红色最高|外号合集|指的是|就是.{0,6}的意思|「[^」]+」啊[，。]/;

/** 单句里硬塞太多三角洲术语也算生硬（相邻词之间被强行拼起来） */
const JARGON_TERMS = [
  '大坝', '普坝', '机密大坝', '绝航', '巴克什', '航天基地', '长弓溪谷', '潮汐监狱', '监狱',
  '五套', '六套', '吴涛', '刘涛', '金弹', '红弹', '耳机头', '自闭头', '听力头',
  '大红', '保险箱', '安全箱', '非洲之心', '海洋之泪', '拉闸', '丢包撤', '飞升', '堵桥',
  '甲碎', '黑胸', '黑腿', '手术包', '倒了', '破译器', '数据飞刀', '曼德尔砖',
  '鼠鼠', '白给', '老六', '跑刀', '猛攻', '卡战备', '钥匙房', '撤离点',
] as const;

/** 倒地语境关键词：检索器用它做「绝不召回喝水」的硬闸门 */
export const DOWNED_QUERY_RE = /倒了|倒地|被击倒|趴地上|等拉|救我/;

/** 喝水口癖关键词：检索器用它过滤 pass_water 类示范 */
export const WATER_TEXT_RE = WATER_CLICHE_RE;

const charLen = (text: string) => [...text].length;

/** 从 ShareGPT 的 gpt 轮次里取出真正要说出口的文本（兼容 structured JSON 值） */
export function assistantTextOf(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return trimmed;
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    for (const key of ['text', 'reply', 'content', 'message', 'answer']) {
      const v = obj[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
  } catch {
    /* 非 JSON 就按原文算 */
  }
  return trimmed;
}

function gptPayloadOf(value: string): Record<string, unknown> | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}

function countJargon(text: string): number {
  let count = 0;
  for (const term of JARGON_TERMS) {
    if (text.includes(term)) count += 1;
  }
  return count;
}

/**
 * 审计一组对话。返回空数组表示可进入精选池。
 * `water_cliche` 是软标记（可少量保留），其余三类为硬问题。
 */
export function auditConversation(record: ShareLikeRecord): QualityFinding[] {
  const findings: QualityFinding[] = [];
  const scene = record.meta?.scene ?? '';
  const conv = record.conversations;
  let downedSeen = false;

  for (let i = 0; i < conv.length; i += 1) {
    const turn = conv[i];
    if (!turn || typeof turn.value !== 'string') continue;

    if (turn.from === 'human') {
      if (DOWNED_CONTEXT_RE.test(turn.value)) downedSeen = true;
      continue;
    }
    if (turn.from !== 'gpt') continue;

    const text = assistantTextOf(turn.value);
    const payload = gptPayloadOf(turn.value);
    const turnIndex = Math.floor(i / 2);

    // 1. 常识防穿帮：倒地上下文 + 喝水/打药/站起来
    if (downedSeen && DOWNED_FORBIDDEN_RE.test(text)) {
      findings.push({
        code: 'downed_contradiction',
        detail: `第 ${turnIndex + 1} 轮：倒地语境仍出现「${text.match(DOWNED_FORBIDDEN_RE)?.[0] ?? ''}」`,
        turnIndex,
      });
    }

    // 2. 喝水/递水口癖（软标记）
    if (WATER_CLICHE_RE.test(text)) {
      findings.push({
        code: 'water_cliche',
        detail: `第 ${turnIndex + 1} 轮：喝水/递水样板句`,
        turnIndex,
      });
    }

    // 3. 局内报点字数硬控：scene 或 tier 任一命中即生效
    const tier = typeof payload?.noise_tier === 'string' ? payload.noise_tier : '';
    if (
      (scene === 'in_game' || tier === 'S1_combat_brief') &&
      charLen(text) > COMBAT_BRIEF_MAX_CHARS
    ) {
      findings.push({
        code: 'combat_too_long',
        detail: `第 ${turnIndex + 1} 轮：局内报点 ${charLen(text)} 字 > ${COMBAT_BRIEF_MAX_CHARS}`,
        turnIndex,
      });
    }

    // 4. 防硬塞词
    if (
      STUFFED_MARKERS_RE.test(text) ||
      LONG_DIGITS_RE.test(text) ||
      REPEATED_PUNCT_RE.test(text) ||
      countJargon(text) >= 5
    ) {
      findings.push({
        code: 'stuffed_terms',
        detail: `第 ${turnIndex + 1} 轮：黑话释义照抄/数字串/标点异常/术语堆砌`,
        turnIndex,
      });
    }
  }

  return findings;
}

/** 硬问题：进入精选池前必须剔除 */
export function hasBlockingFinding(findings: QualityFinding[]): boolean {
  return findings.some(
    (f) =>
      f.code === 'downed_contradiction' ||
      f.code === 'combat_too_long' ||
      f.code === 'stuffed_terms',
  );
}

/** 精选池排序分：种子优先，多轮弧线、战果样本加分，口癖/异常降分 */
export function qualityScore(record: ShareLikeRecord, findings: QualityFinding[]): number {
  const meta = record.meta;
  const isSeed = meta?.source === 'seed';
  let score = isSeed ? 40 : 18;
  const block = hasBlockingFinding(findings);
  if (block) score -= 80;
  if (findings.some((f) => f.code === 'water_cliche')) score -= 14;
  if (findings.some((f) => f.code === 'stuffed_terms')) score -= 20;

  const arcs = meta as
    | { emotionArc?: unknown[]; actionArc?: unknown[]; battle_outcome?: string }
    | undefined;
  if (arcs?.emotionArc && new Set(arcs.emotionArc).size >= 2) score += 4;
  if (arcs?.actionArc && new Set(arcs.actionArc).size >= 2) score += 4;
  if (arcs?.battle_outcome) score += 2;

  const texts = record.conversations
    .filter((t) => t.from === 'gpt')
    .map((t) => assistantTextOf(t.value));
  const avg = texts.length
    ? texts.reduce((n, t) => n + charLen(t), 0) / texts.length
    : 0;
  if (avg >= 12 && avg <= 70) score += 3;
  if (texts.some((t) => PEDANTIC_STYLE_RE.test(t))) score -= 8;
  return score;
}

/** pass_water 类样本判定：任意一轮动作是 pass_water，或文本出现喝水/递水 */
export function isWaterSample(record: ShareLikeRecord): boolean {
  const meta = record.meta as { actionArc?: unknown[]; action_id?: string } | undefined;
  if (meta?.actionArc?.includes('pass_water') || meta?.action_id === 'pass_water') return true;
  return record.conversations.some((t) => t.from === 'gpt' && WATER_TEXT_RE.test(assistantTextOf(t.value)));
}

export function summarizeFindings(records: ShareLikeRecord[]): {
  audited: number;
  byCode: Record<QualityCode, number>;
  flagged: Array<{ id: string; codes: QualityCode[] }>;
} {
  const byCode: Record<QualityCode, number> = {
    downed_contradiction: 0,
    water_cliche: 0,
    combat_too_long: 0,
    stuffed_terms: 0,
  };
  const flagged: Array<{ id: string; codes: QualityCode[] }> = [];
  for (const record of records) {
    const findings = auditConversation(record);
    const codes = [...new Set(findings.map((f) => f.code))];
    for (const code of codes) byCode[code] += 1;
    if (codes.length) flagged.push({ id: record.id ?? '-', codes });
  }
  return { audited: records.length, byCode, flagged };
}

/** 供报告展示的稳定排序（前缀缓存无关，纯离线） */
export function sceneOf(record: ShareLikeRecord): SceneId | '' {
  return (record.meta?.scene ?? '') as SceneId | '';
}
