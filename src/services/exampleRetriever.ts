/**
 * 本地动态 Few-Shot 检索器（路线 B：不微调模型）。
 *
 * 从 src/data/dynamicExamples.json 里按当前场景 + 用户本轮文本召回 3 组
 * 最贴切的麦晓雯对话示范。零外部依赖、纯本地字符串打分，毫秒级完成；
 * JSON 随 Vite / Electron 一起打包，GitHub 开源分发开箱即用。
 *
 * 硬约束：
 *   - 每次恰好 3 组，且三组 action_id 互不相同（避免全在递水/全在挥手）
 *   - 优先避开最近 2 轮已经用过的样例 id
 *   - 倒地语境绝不召回含喝水/打药/站起来的示范（常识防穿帮）
 *   - 完全没命中时回退到跨情绪的保底种子示范
 */
import rawExamples from '../data/dynamicExamples.json';
import rawMemeBank from '../data/memeBank.json';
import type { SceneId } from '@shared/types';

/** 社区热梗的四种幽默结构 */
export type MemeStyle = 'sarcastic_praise' | 'label' | 'code_reply' | 'roast_then_lift';

export interface MemeLine {
  style: MemeStyle;
  text: string;
  /**
   * 多义梗专用：这条台词对应哪个含义（如「含义A·生物鉴定玩梗」）。
   * 一旦某条梗的 lines 带了 context，格式化时会**全部**列出并标注语境，
   * 避免只给一条示范、与红线要求的语境相互矛盾。
   */
  context?: string;
}

export interface MemeEntry {
  id: string;
  term: string;
  aliases: string[];
  meaning: string;
  source: string;
  triggers: string[];
  redlines: string[];
  lines: MemeLine[];
}

export interface RetrieveMemesParams {
  /** 用户本轮输入文本 */
  userText: string;
  /** 召回条数，默认 2 */
  count?: number;
  /** 偏好的幽默结构；传了会优先挑该结构的台词 */
  preferStyle?: MemeStyle;
  /** 显式注入词库（测试用） */
  memes?: MemeEntry[];
  /** 是否把本次结果写入内部滑动窗口，默认 true */
  trackHistory?: boolean;
}

const MEMES = rawMemeBank.memes as unknown as MemeEntry[];

export interface DynamicExample {
  id: string;
  category: string;
  scene: string;
  tags: string[];
  turns: Array<{ user: string; assistant: string }>;
}

export interface RetrieveExamplesParams {
  /** 用户本轮输入文本 */
  userText: string;
  /** 当前场景，命中时加权 */
  scene?: SceneId;
  /** 最近 2 轮已用过的样例 id；不传则使用模块内滑动窗口 */
  recentExampleIds?: string[];
  /** 召回条数，默认 3 */
  count?: number;
  /** 显式注入样例池（测试用）；默认用打包进来的动态语料 */
  examples?: DynamicExample[];
  /** 是否把本次结果写入内部滑动窗口，默认 true */
  trackHistory?: boolean;
}

const EXAMPLES = rawExamples as unknown as DynamicExample[];
const RECENT_WINDOW = 2;
const HISTORY_KEEP = 8;

/** 倒地语境关键词：命中后启动喝水/打药硬闸门 */
const DOWNED_QUERY_RE = /倒了|倒地|被击倒|趴地上|等拉|救我|架我/;
/** 倒地时绝不能出现在示范台词里的动作 */
const DOWNED_FORBIDDEN_IN_EXAMPLE_RE =
  /喝水|喝口水|喝点水|把水喝|水给你|递水|打药|打手术包|站起来|爬起来|先起来/;

/**
 * 查询词 → 精选池 tag 的映射。用户不会原样说 tag（如「三点了」对应 tag「熬夜」），
 * 这一步把口语关键词翻译成池内标签，纯查表、零依赖。
 */
const QUERY_TAG_HINTS: Array<{ re: RegExp; tag: string }> = [
  { re: /三点|凌晨|熬夜|通宵|太晚|几点了|明天.*上班|修仙/, tag: '熬夜' },
  { re: /倒了|倒地|被击倒|等拉|救我|架我/, tag: '倒了' },
  { re: /白给|送包|落地成盒|快递/, tag: '白给' },
  { re: /破防|气到|删游戏|退游戏|不玩了|上头/, tag: '破防' },
  { re: /巴克什|巴别塔|博物馆|老浴场/, tag: '巴克什' },
  { re: /大坝|普坝|行政楼|总裁室|零号/, tag: '大坝' },
  { re: /长弓|溪谷/, tag: '长弓溪谷' },
  { re: /航天|绝航|发射桥|中控/, tag: '航天基地' },
  { re: /潮汐|监狱|典狱长|格赫罗斯/, tag: '潮汐监狱' },
  { re: /核电站|az3/i, tag: '核电站' },
  { re: /m4a1|m4\b/i, tag: 'M4' },
  { re: /k416/i, tag: 'K416' },
  { re: /mp5/i, tag: 'MP5' },
  { re: /scar/i, tag: 'SCAR' },
  { re: /sr-?25/i, tag: 'SR25' },
  { re: /非洲之心/, tag: '非洲之心' },
  { re: /海洋之泪/, tag: '海洋之泪' },
  { re: /曼德尔/, tag: '曼德尔砖' },
  { re: /大红|出红|红卡/, tag: '大红' },
  { re: /撤离|撤了|带出来|丢包|拉闸/, tag: '撤离' },
  { re: /改枪|配件|配装|枪码|几套|战备|卡战备/, tag: '改枪' },
  { re: /密码门|密码|四位数|破译门/, tag: '密码门' },
  { re: /老六|阴了|蹲点/, tag: '老六' },
  { re: /跑刀|鼠鼠/, tag: '跑刀' },
  { re: /保险箱|安全箱|塞保险/, tag: '保险箱' },
  { re: /破译器|数据飞刀|扫描/, tag: '破译器' },
  { re: /五套|六套|吴涛|刘涛/, tag: '五套' },
  { re: /队友|开黑|搭档/, tag: '队友' },
];

/** 模块内滑动窗口：记录最近召回的样例 id，避免连着两轮同一套示范 */
let recentHistory: string[] = [];

function actionTagOf(example: DynamicExample): string {
  return example.tags.find((t) => t.startsWith('action:')) ?? 'action:unknown';
}

function emotionTagOf(example: DynamicExample): string {
  return example.tags.find((t) => t.startsWith('emotion:')) ?? 'emotion:unknown';
}

export function getRecentExampleIds(): string[] {
  return [...recentHistory];
}

export function resetExampleHistory(): void {
  recentHistory = [];
}

export function normalizeAsrQuery(text: string): string {
  return text.replace(/麦[小晓]文/g, "麦晓雯").replace(/叔叔|树树/g, "鼠鼠")
    .replace(/打红/g, "大红").replace(/微龙|威隆/g, "威龙").replace(/[加家]豪/g, "嘉豪")
    .replace(/哈[佛弗]币/g, "哈夫币").replace(/巴克时/g, "巴克什").replace(/长工/g, "长弓");
}

function queryTagSet(userText: string): Set<string> {
  const tags = new Set<string>();
  const lower = userText.toLowerCase();
  for (const hint of QUERY_TAG_HINTS) {
    if (hint.re.test(lower)) tags.add(hint.tag);
  }
  return tags;
}

function scoreExample(example: DynamicExample, userText: string, queryTags: Set<string>, scene?: SceneId): number {
  let score = 0;
  if (scene && example.scene === scene) score += 6;

  const lower = userText.toLowerCase();
  for (const tag of example.tags) {
    if (tag.startsWith('action:') || tag.startsWith('emotion:') || tag === 'seed') continue;
    // 原样命中（如用户直接说「巴克什」）
    if (tag.length >= 2 && lower.includes(tag.toLowerCase())) {
      score += tag.length >= 4 ? 4 : 2;
    } else if (queryTags.has(tag)) {
      // 口语翻译命中（如「三点了」→「熬夜」）
      score += 4;
    }
  }
  // 同分微调：种子示范优先，检索更稳
  if (example.tags.includes('seed')) score += 0.5;
  return score;
}

function isForbiddenForDowned(example: DynamicExample): boolean {
  if (example.tags.includes('action:pass_water')) return true;
  return example.turns.some((t) =>
    DOWNED_FORBIDDEN_IN_EXAMPLE_RE.test(`${t.user} ${t.assistant}`),
  );
}

/**
 * 按分数从高到低贪心取 3 组，强制 action_id 互不相同，并避开最近 2 轮 ID。
 * 若严格去重后不足 count，再放宽「避开历史」但仍保持 action 不同。
 */
function pickDiverse(
  ranked: Array<{ ex: DynamicExample; score: number }>,
  recentIds: Set<string>,
  count: number,
): DynamicExample[] {
  const picked: DynamicExample[] = [];
  const usedActions = new Set<string>();
  const usedEmotions = new Set<string>();

  const tryFill = (avoidHistory: boolean): void => {
    for (const { ex } of ranked) {
      if (picked.length >= count) break;
      if (avoidHistory && recentIds.has(ex.id)) continue;
      if (usedActions.has(actionTagOf(ex))) continue;
      picked.push(ex);
      usedActions.add(actionTagOf(ex));
      usedEmotions.add(emotionTagOf(ex));
    }
  };

  tryFill(true);
  if (picked.length < count) tryFill(false);

  // 极端情况：样例池动作种类不足时，按情绪差异补齐，仍绝不重复样例 id
  if (picked.length < count) {
    for (const { ex } of ranked) {
      if (picked.length >= count) break;
      if (picked.some((p) => p.id === ex.id)) continue;
      if (usedEmotions.has(emotionTagOf(ex))) continue;
      picked.push(ex);
      usedEmotions.add(emotionTagOf(ex));
    }
  }
  return picked.slice(0, count);
}

/** 冷启动兜底：从种子里挑 3 组情绪不同、动作也不同的示范 */
function fallbackSeeds(pool: DynamicExample[], count: number): DynamicExample[] {
  const seeds = pool.filter((ex) => ex.tags.includes('seed'));
  const ranked = (seeds.length >= count ? seeds : pool).map((ex) => ({ ex, score: 0 }));
  return pickDiverse(ranked, new Set(), count);
}

export function retrieveExamples(params: RetrieveExamplesParams): DynamicExample[] {
  const {
    userText: rawText,
    scene,
    recentExampleIds,
    count = 3,
    examples = EXAMPLES,
    trackHistory = true,
  } = params;
  const pool = examples.length ? examples : EXAMPLES;
  const recent = recentExampleIds ?? recentHistory.slice(-RECENT_WINDOW);
  const recentIds = new Set(recent);
  const userText = normalizeAsrQuery(rawText);
  const queryTags = queryTagSet(userText);
  const isDowned = DOWNED_QUERY_RE.test(userText);

  const eligible = isDowned ? pool.filter((ex) => !isForbiddenForDowned(ex)) : pool;
  const ranked = eligible
    .map((ex) => ({ ex, score: scoreExample(ex, userText, queryTags, scene) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.ex.id.localeCompare(b.ex.id));

  const picked = ranked.length >= count
    ? pickDiverse(ranked, recentIds, count)
    : fallbackSeeds(eligible, count);

  if (trackHistory && !recentExampleIds) {
    recentHistory = [...recentHistory, ...picked.map((ex) => ex.id)].slice(-HISTORY_KEEP);
  }
  return picked;
}

/** 把召回结果渲染成可直接塞进 System Prompt 的 Few-Shot 文本块 */
export function formatExamplesForPrompt(examples: DynamicExample[]): string[] {
  if (!examples.length) return [];
  const marks = ['①', '②', '③', '④', '⑤'];
  const lines: string[] = ['【动态 Few-Shot：只学口气和信息密度，不要照抄句式】'];
  examples.forEach((ex, i) => {
    const action = actionTagOf(ex).slice(7);
    const emotion = emotionTagOf(ex).slice(8);
    lines.push(`${marks[i] ?? `${i + 1}.`} 〔场景：${ex.scene}｜动作：${action}｜情绪：${emotion}〕`);
    for (const turn of ex.turns) {
      lines.push(`搭档：${turn.user}`);
      lines.push(`麦晓雯：${turn.assistant}`);
    }
  });
  lines.push('（示范只决定语气；实际回复必须走最前面的输出协议，严格输出 JSON。）');
  return lines;
}

// ============================================================================
// 社区热梗检索（memeBank.json）
// ============================================================================

const MEME_RECENT_WINDOW = 2;
let recentMemeHistory: string[] = [];

export function getRecentMemeIds(): string[] {
  return [...recentMemeHistory];
}

export function resetMemeHistory(): void {
  recentMemeHistory = [];
}

/**
 * 梗词命中打分：优先长触发词（更具体的梗），别名与触发词同权。
 * 纯字符串 includes，零依赖、毫秒级。
 */
function scoreMeme(meme: MemeEntry, lower: string): number {
  let score = 0;
  for (const trigger of meme.triggers) {
    const t = normalizeAsrQuery(trigger).toLowerCase();
    if (t.length >= 2 && lower.includes(t)) {
      score += t.length >= 4 ? 4 : 2;
    }
  }
  for (const alias of meme.aliases) {
    const a = normalizeAsrQuery(alias).toLowerCase();
    if (a.length >= 2 && lower.includes(a)) {
      score += a.length >= 4 ? 3 : 2;
    }
  }
  // 梗词本名原样出现，权重最高
  if (meme.term.length >= 2 && lower.includes(normalizeAsrQuery(meme.term).toLowerCase())) {
    score += 5;
  }
  return score;
}

/**
 * 按用户文本召回最贴切的社区热梗。
 *
 * - 只召回真命中的梗（score > 0），冷启动不硬塞，避免无梗硬玩
 * - 优先避开最近 2 轮已用过的梗 id，防止连着两轮同一个梗
 * - 命中多条时取分数最高的 count 条
 */
export function retrieveMemes(params: RetrieveMemesParams): MemeEntry[] {
  const { userText, count = 2, memes = MEMES, trackHistory = true } = params;
  const lower = normalizeAsrQuery(userText).toLowerCase();
  const recent = new Set(recentMemeHistory.slice(-MEME_RECENT_WINDOW));

  const ranked = memes
    .map((meme) => ({ meme, score: scoreMeme(meme, lower) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.meme.id.localeCompare(b.meme.id));

  const picked: MemeEntry[] = [];
  for (const { meme } of ranked) {
    if (picked.length >= count) break;
    if (recent.has(meme.id)) continue;
    picked.push(meme);
  }
  // 避开历史后不足 count，再放宽（仍只取真命中的梗）
  if (picked.length < count) {
    for (const { meme } of ranked) {
      if (picked.length >= count) break;
      if (picked.some((p) => p.id === meme.id)) continue;
      picked.push(meme);
    }
  }

  if (trackHistory && picked.length) {
    recentMemeHistory = [...recentMemeHistory, ...picked.map((m) => m.id)].slice(-HISTORY_KEEP);
  }
  return picked;
}

/** 按幽默结构挑一条台词；没指定或该结构缺失时回退到第一条 */
export function pickMemeLine(meme: MemeEntry, preferStyle?: MemeStyle): MemeLine | undefined {
  if (!meme.lines.length) return undefined;
  if (preferStyle) {
    const hit = meme.lines.find((l) => l.style === preferStyle);
    if (hit) return hit;
  }
  return meme.lines[0];
}

/**
 * 把召回的热梗渲染成 System Prompt 文本块。
 *
 * 单义梗：只输出「梗词 + 释义摘要 + 一条示范台词 + 前 2 条红线」，
 * 不把整条溯源塞进 prompt，避免撑爆上下文。
 *
 * 多义梗（lines 带 context 或释义含 ⚠️）：**必须给全释义 + 全部带语境标注的示范 + 全部红线**。
 * 否则截断后模型只看到其中一种含义，会和红线要求的语境自相矛盾（例：野人三义）。
 */
export function formatMemesForPrompt(memes: MemeEntry[], preferStyle?: MemeStyle): string[] {
  if (!memes.length) return [];
  const lines: string[] = ['【社区热梗弹药：可顺嘴用，用对场景，别硬塞】'];
  for (const meme of memes) {
    const polysemous = meme.meaning.includes('⚠️') || meme.lines.some((l) => l.context);
    if (polysemous) {
      lines.push(`·「${meme.term}」——多义梗，**先判断他这句属于哪个含义，只用对应的那一条**：`);
      lines.push(`  ${meme.meaning}`);
      for (const line of meme.lines) {
        const tag = line.context ? `${line.style}｜${line.context}` : line.style;
        const prefer = preferStyle && line.style === preferStyle ? ' ←本轮优先' : '';
        lines.push(`  示范（${tag}）：${line.text}${prefer}`);
      }
      if (meme.redlines.length) {
        lines.push(`  红线：${meme.redlines.join('；')}`);
      }
      continue;
    }
    const line = pickMemeLine(meme, preferStyle);
    lines.push(`·「${meme.term}」——${meme.meaning.slice(0, 60)}…`);
    if (line) {
      lines.push(`  示范（${line.style}）：${line.text}`);
    }
    if (meme.redlines.length) {
      lines.push(`  红线：${meme.redlines.slice(0, 2).join('；')}`);
    }
  }
  lines.push('（梗是调味料不是主菜：一句里最多顺口带一个；红线里的情况一律不许用。）');
  return lines;
}
