/**
 * SFT 语料质检 + 大模型扩增入口。
 *
 *   npm run data:validate                      # 只质检
 *   npm run data:validate -- --expand --target 500
 *   npm run data:validate -- --expand --target 500 --dry-run
 *   npm run data:validate -- --expand --target 500 --fresh   # 丢弃旧扩增集重跑
 *
 * 校验项：
 *   1. 每行 JSON 语法、ShareGPT 结构（human/gpt 交替、以 gpt 收尾）
 *   2. structured 集逐条走真实 parseStructuredReply + 字段回读一致
 *   3. AI 客服腔禁用词扫描（命中即失败）
 *   4. 事实硬拦截（scripts/factGuard.ts）：已删语录 / 过时机制 / 静态报价等，命中即失败
 *   5. 场景分布、来源分布、字数统计
 *
 * --expand：场景×地图×道具/枪械×情绪 组合抽样 → shared/aiClient.callHy4FlashChat 合成
 *           → 去重/禁用词/parseStructuredReply 严格校验 → 追加写入
 *           data/training/hackclaw_delta_*_expanded.jsonl（不覆盖种子集，可断点续跑）。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ActionId, ChatRequestPayload, EmotionId, SceneId } from '@shared/types';
import { FACT_RULES, factViolationCodes } from './factGuard';
import {
  auditConversation,
  hasBlockingFinding,
  summarizeFindings,
  type ShareLikeRecord,
} from './runtimeQuality';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRAIN_DIR = resolve(ROOT, 'data/training');
const PLAIN_PATH = resolve(TRAIN_DIR, 'hackclaw_delta_plain.jsonl');
const STRUCTURED_PATH = resolve(TRAIN_DIR, 'hackclaw_delta_structured.jsonl');
const REPORT_MD = resolve(TRAIN_DIR, 'validation_report.md');
const REPORT_JSON = resolve(TRAIN_DIR, 'validation_report.json');

/* 与 orchestrator 内部枚举保持一致（那些常量未导出，这里显式镜像） */
const EMOTIONS: EmotionId[] = [
  'energetic', 'smug', 'excited', 'quiet', 'happy', 'ecstatic', 'sad',
  'worried', 'empathetic', 'caring', 'sleepy', 'bored', 'annoyed', 'expectant',
];
const ACTIONS: ActionId[] = [
  'wave', 'decode', 'headphones', 'corner_hide', 'cheer_coins', 'takeoff', 'hold_head',
  'pass_water', 'empty_pockets', 'stretch', 'yawn', 'spin_dagger_sleep', 'dodge', 'unbox', 'harmonica', 'heal_medkit', 'gun_shake', 'hug_red_loot', 'rat_crouch', "swipe_card", "overweight_waddle", "drop_bag_sprint",
];
const TIERS = ['S0_silent', 'S1_combat_brief', 'S2_loot_highlight', 'S3_settlement', 'S4_lobby_chat'];
const SCENES: SceneId[] = [
  'greeting', 'password_update', 'game_start', 'in_game', 'extract_success', 'red_loot',
  'kia', 'loss_streak', 'heavy_loss', 'long_play', 'late_night', 'idle_sleep', 'poked', 'season_event',
];

/** AI 客服腔：命中即判失败。刻意不包含「收到」「明白」这类单字，避免误伤正常对白。 */
const BANNED_AI_PHRASES = [
  '好的没问题', '好的呀', '当然可以', '很高兴为你', '为你服务', '加油哦',
  '记得注意休息', '注意休息', '多喝热水', '作为你的搭档', '作为你的伙伴',
  '我理解你的感受', '我明白你的感受', '希望能帮到你', '希望对你有帮助',
  '有什么需要随时', '随时告诉我', '作为一个AI', '作为AI', '我是AI助手', '我只是个AI',
  '首先', '其次', '总之', '综上所述', '总的来说', '已为您', '请问还有什么',
  '希望对您有帮助', '亲，',
];

interface ParsedReply {
  text: string;
  emotion: string;
  action_id: string;
  need_tts: boolean;
  silent?: boolean;
  noise_tier?: string;
  battle_outcome?: string;
  match_detail?: Record<string, unknown>;
}

type ParseFn = (raw: string, fallbackEmotion: EmotionId, fallbackAction: ActionId) => ParsedReply;

/**
 * 与 src/services/orchestrator.ts 同规则的镜像实现，仅在解析不到 `@shared` 别名
 * （例如用裸 `node` 直接跑、没走 vite-node/tsx）时兜底。
 * 正常路径永远优先用项目里的真实 parseStructuredReply。
 */
const MIRROR_BLOCKED_OUTPUT = [/(?:傻逼|操你|妈的|滚蛋|废物东西|去死|脑残)/gi, /(?:地域黑|乡巴佬)/gi];
const MIRROR_EMPTY_FALLBACK = '信号不太稳，刚刚没听清，你再说一遍？';

function mirrorParseStructuredReply(
  rawText: string,
  fallbackEmotion: EmotionId,
  fallbackAction: ActionId,
): ParsedReply {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '');
  const unwrapped = withoutThink.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(unwrapped) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    const obj = parsed as Record<string, any>;
    const readable = ['text', 'reply', 'content', 'message', 'answer']
      .map((key) => obj[key])
      .find((v): v is string => typeof v === 'string' && v.trim().length > 0);
    const tier = typeof obj.noise_tier === 'string' && TIERS.includes(obj.noise_tier) ? obj.noise_tier : undefined;
    if (obj.silent === true || tier === 'S0_silent' || (obj.need_tts === false && !readable)) {
      return {
        text: '',
        emotion: EMOTIONS.includes(obj.emotion) ? obj.emotion : 'quiet',
        action_id: ACTIONS.includes(obj.action_id) ? obj.action_id : 'headphones',
        need_tts: false,
        silent: true,
        noise_tier: 'S0_silent',
      };
    }
    if (!readable) throw new Error('no readable text');
    let text = readable.trim();
    for (const regex of MIRROR_BLOCKED_OUTPUT) text = text.replace(regex, '***');
    return {
      text,
      emotion: EMOTIONS.includes(obj.emotion) ? obj.emotion : fallbackEmotion,
      action_id: ACTIONS.includes(obj.action_id) ? obj.action_id : fallbackAction,
      need_tts: obj.need_tts !== false,
      ...(tier ? { noise_tier: tier } : {}),
    };
  } catch {
    return {
      text: unwrapped || MIRROR_EMPTY_FALLBACK,
      emotion: fallbackEmotion,
      action_id: fallbackAction,
      need_tts: true,
    };
  }
}

let parseReply: ParseFn = mirrorParseStructuredReply;
let parserSource = 'mirror-fallback（未解析到 @shared 别名时的同规则镜像）';

/** 优先加载项目真实解析器；失败才保持镜像 */
export async function loadProjectParser(): Promise<void> {
  try {
    const mod = (await import('../src/services/orchestrator')) as { parseStructuredReply?: ParseFn };
    if (typeof mod.parseStructuredReply === 'function') {
      parseReply = mod.parseStructuredReply;
      parserSource = 'project：src/services/orchestrator.parseStructuredReply';
    }
  } catch (err) {
    console.warn(`未能加载项目解析器，改用同规则镜像：${(err as Error).message.split('\n')[0]}`);
  }
}

interface ShareGptTurn {
  from: 'human' | 'gpt' | string;
  value: string;
}

export interface ShareGptRecord {
  id?: string;
  system?: string;
  conversations: ShareGptTurn[];
  meta?: { category?: string; scene?: string; source?: string; tiers?: string[] };
}

interface Problem {
  file: string;
  line: number;
  id: string;
  reason: string;
}

interface RecordStats {
  category: string;
  source: string;
  scene: string;
  turns: number;
  assistantChars: number[];
}

const charLen = (text: string) => [...text].length;
const avg = (nums: number[]) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);

function readJsonl(path: string): { records: ShareGptRecord[]; problems: Problem[]; rawLines: string[] } {
  const file = path.split('/').pop() ?? path;
  const problems: Problem[] = [];
  if (!existsSync(path)) {
    problems.push({ file, line: 0, id: '-', reason: '文件不存在' });
    return { records: [], problems, rawLines: [] };
  }
  const rawLines = readFileSync(path, 'utf-8').split('\n').filter((l) => l.trim().length > 0);
  const records: ShareGptRecord[] = [];
  rawLines.forEach((line, index) => {
    try {
      const parsed = JSON.parse(line) as ShareGptRecord;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.conversations)) {
        problems.push({ file, line: index + 1, id: '-', reason: '缺少 conversations 数组' });
        return;
      }
      records.push(parsed);
    } catch (err) {
      problems.push({
        file,
        line: index + 1,
        id: '-',
        reason: `JSON 语法错误：${(err as Error).message}`,
      });
    }
  });
  return { records, problems, rawLines };
}

function checkConversationShape(record: ShareGptRecord, file: string, line: number, problems: Problem[]) {
  const id = record.id ?? `line-${line}`;
  const conv = record.conversations;
  if (conv.length < 2 || conv.length % 2 !== 0) {
    problems.push({ file, line, id, reason: `轮次结构应为偶数条且 ≥2，实际 ${conv.length}` });
    return;
  }
  conv.forEach((turn, i) => {
    const expected = i % 2 === 0 ? 'human' : 'gpt';
    if (turn?.from !== expected) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条应为 ${expected}，实际 ${turn?.from}` });
    }
    if (typeof turn?.value !== 'string' || !turn.value.trim()) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条内容为空` });
    }
  });
}

function checkStructuredRecord(
  record: ShareGptRecord,
  file: string,
  line: number,
  problems: Problem[],
): number {
  const id = record.id ?? `line-${line}`;
  let checked = 0;
  record.conversations.forEach((turn, i) => {
    if (turn.from !== 'gpt') return;
    checked += 1;
    const raw = turn.value.trim();
    if (!raw.startsWith('{')) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 gpt 未以 { 开头（含代码块/前言）` });
      return;
    }
    if (raw.includes('```') || /<think>/i.test(raw)) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 gpt 含代码块或思考标签` });
      return;
    }
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch (err) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 gpt 非法 JSON：${(err as Error).message}` });
      return;
    }
    const missing = ['noise_tier', 'emotion', 'action_id', 'text', 'need_tts'].filter((k) => !(k in obj));
    if (missing.length) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条缺少字段 ${missing.join('/')}` });
      return;
    }
    if (!TIERS.includes(String(obj.noise_tier))) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 noise_tier 非法：${String(obj.noise_tier)}` });
      return;
    }
    if (!EMOTIONS.includes(obj.emotion as EmotionId)) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 emotion 非法：${String(obj.emotion)}` });
      return;
    }
    if (!ACTIONS.includes(obj.action_id as ActionId)) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 action_id 非法：${String(obj.action_id)}` });
      return;
    }
    if (typeof obj.text !== 'string' || !obj.text.trim()) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 text 为空` });
      return;
    }
    // 真实运行时解析：与 orchestrator 完全同一条代码路径
    const parsed = parseReply(raw, 'energetic', 'wave');
    if (parsed.text !== obj.text) {
      problems.push({
        file, line, id,
        reason: `第 ${i + 1} 条经 parseStructuredReply 后 text 不一致（可能被安全过滤改写）`,
      });
      return;
    }
    if (parsed.silent) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条被解析为静默，与样本 intent 不符` });
      return;
    }
    if (parsed.emotion !== obj.emotion || parsed.action_id !== obj.action_id) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 emotion/action 回读不一致` });
      return;
    }
    if (parsed.noise_tier !== obj.noise_tier) {
      problems.push({ file, line, id, reason: `第 ${i + 1} 条 noise_tier 回读不一致` });
    }
  });
  return checked;
}

function scanBanned(record: ShareGptRecord, file: string, line: number, problems: Problem[]) {
  const id = record.id ?? `line-${line}`;
  record.conversations.forEach((turn, i) => {
    if (turn.from !== 'gpt') return;
    let text = turn.value;
    if (text.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(text) as { text?: string };
        text = typeof obj.text === 'string' ? obj.text : text;
      } catch {
        /* JSON 错误已在上一步报告 */
      }
    }
    for (const phrase of BANNED_AI_PHRASES) {
      if (text.includes(phrase)) {
        problems.push({
          file, line, id,
          reason: `第 ${i + 1} 条命中 AI 客服腔「${phrase}」：${text.slice(0, 40)}`,
        });
      }
    }
  });
}

/**
 * 事实硬拦截：命中 factGuard 任一规则即判失败。
 * 覆盖本次审计暴露的全部错误词条与过时机制（已删语录、列车旧倒计时、雷达屏蔽区、
 * 静态报价、嘉豪贬义、林树科研改枪、超雄老太掉落物等），防止脏语料再次混入。
 */
function scanFacts(record: ShareGptRecord, file: string, line: number, problems: Problem[]) {
  const id = record.id ?? `line-${line}`;
  record.conversations.forEach((turn, i) => {
    let text = turn.value;
    if (text.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(text) as { text?: string };
        text = typeof obj.text === 'string' ? obj.text : text;
      } catch {
        /* JSON 错误已在结构化校验中报告 */
      }
    }
    const codes = factViolationCodes(text);
    if (!codes.length) return;
    const reasons = codes
      .map((code) => FACT_RULES.find((r) => r.code === code)?.reason ?? code)
      .join('；');
    problems.push({
      file,
      line,
      id,
      reason: `第 ${i + 1} 条命中事实硬拦截 [${codes.join(',')}]：${reasons}｜原文：${text.slice(0, 60)}`,
    });
  });
}

function collectStats(record: ShareGptRecord): RecordStats | null {
  if (!record.meta?.category) return null;
  const assistantChars: number[] = [];
  let turns = 0;
  for (const turn of record.conversations) {
    if (turn.from !== 'gpt') continue;
    turns += 1;
    let text = turn.value;
    if (text.trim().startsWith('{')) {
      try {
        text = (JSON.parse(text) as { text: string }).text;
      } catch {
        /* ignore */
      }
    }
    assistantChars.push(charLen(text));
  }
  return {
    category: record.meta.category,
    source: record.meta.source ?? 'unknown',
    scene: record.meta.scene ?? 'unknown',
    turns,
    assistantChars,
  };
}

interface Report {
  generatedAt: string;
  parser: string;
  files: Record<string, { lines: number; dialogues: number; turns: number }>;
  problemCount: number;
  problems: Problem[];
  runtimeQuality: {
    audited: number;
    byCode: Record<string, number>;
    flagged: Array<{ id: string; codes: string[] }>;
  };
  stats: {
    totalDialogues: number;
    totalTurns: number;
    avgAssistantChars: number;
    minAssistantChars: number;
    maxAssistantChars: number;
    avgTurnsPerDialogue: number;
    byCategory: Array<{ category: string; dialogues: number; turns: number; avgChars: number }>;
    byScene: Array<{ scene: string; count: number }>;
    bySource: Array<{ source: string; count: number }>;
    byTier: Array<{ tier: string; count: number }>;
  };
}

function buildReport(
  plain: { records: ShareGptRecord[]; rawLines: string[] },
  structured: { records: ShareGptRecord[]; rawLines: string[] },
  problems: Problem[],
  tierCounts: Map<string, number>,
  runtimeQuality: Report['runtimeQuality'],
): Report {
  // 统计口径：只算 plain（structured 是同一批对话的 JSON 化镜像，重复计入会翻倍）
  const allStats = plain.records.map(collectStats).filter(Boolean) as RecordStats[];
  const allChars = allStats.flatMap((s) => s.assistantChars);

  const catMap = new Map<string, { dialogues: number; turns: number; chars: number[] }>();
  const sceneMap = new Map<string, number>();
  const sourceMap = new Map<string, number>();
  for (const s of allStats) {
    const entry = catMap.get(s.category) ?? { dialogues: 0, turns: 0, chars: [] };
    entry.dialogues += 1;
    entry.turns += s.turns;
    entry.chars.push(...s.assistantChars);
    catMap.set(s.category, entry);
    sceneMap.set(s.scene, (sceneMap.get(s.scene) ?? 0) + 1);
    sourceMap.set(s.source, (sourceMap.get(s.source) ?? 0) + 1);
  }

  return {
    generatedAt: new Date().toISOString(),
    parser: parserSource,
    files: {
      plain: {
        lines: plain.rawLines.length,
        dialogues: plain.records.length,
        turns: plain.records.reduce((n, r) => n + r.conversations.filter((t) => t.from === 'gpt').length, 0),
      },
      structured: {
        lines: structured.rawLines.length,
        dialogues: structured.records.length,
        turns: structured.records.reduce((n, r) => n + r.conversations.filter((t) => t.from === 'gpt').length, 0),
      },
    },
    problemCount: problems.length,
    problems,
    runtimeQuality,
    stats: {
      totalDialogues: plain.records.length,
      totalTurns: allStats.reduce((n, s) => n + s.turns, 0),
      avgAssistantChars: Number(avg(allChars).toFixed(1)),
      minAssistantChars: allChars.length ? Math.min(...allChars) : 0,
      maxAssistantChars: allChars.length ? Math.max(...allChars) : 0,
      avgTurnsPerDialogue: Number(avg(allStats.map((s) => s.turns)).toFixed(2)),
      byCategory: [...catMap.entries()]
        .map(([category, v]) => ({ category, dialogues: v.dialogues, turns: v.turns, avgChars: Number(avg(v.chars).toFixed(1)) }))
        .sort((a, b) => b.dialogues - a.dialogues),
      byScene: [...sceneMap.entries()].map(([scene, count]) => ({ scene, count })).sort((a, b) => b.count - a.count),
      bySource: [...sourceMap.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
      byTier: [...tierCounts.entries()].map(([tier, count]) => ({ tier, count })).sort((a, b) => b.count - a.count),
    },
  };
}

function renderMarkdown(report: Report): string {
  const s = report.stats;
  const lines: string[] = [];
  lines.push('# 骇爪 SFT 语料质检报告');
  lines.push('');
  lines.push(`生成时间：${report.generatedAt}`);
  lines.push('');
  lines.push(`解析器：${report.parser}`);
  lines.push('');
  lines.push('## 文件概览');
  lines.push('');
  lines.push('| 文件 | 行数 | 对话组 | gpt 轮数 |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(`| plain | ${report.files.plain.lines} | ${report.files.plain.dialogues} | ${report.files.plain.turns} |`);
  lines.push(`| structured | ${report.files.structured.lines} | ${report.files.structured.dialogues} | ${report.files.structured.turns} |`);
  lines.push('');
  lines.push('## 校验结果');
  lines.push('');
  lines.push(report.problemCount === 0 ? '**0 个问题**：JSON 语法、ShareGPT 结构、parseStructuredReply 回读、禁用词全部通过。' : `**${report.problemCount} 个问题**：`);
  if (report.problemCount > 0) {
    lines.push('');
    for (const p of report.problems.slice(0, 40)) {
      lines.push(`- \`${p.file}:${p.line}\` ${p.id} — ${p.reason}`);
    }
    if (report.problemCount > 40) lines.push(`- ……另有 ${report.problemCount - 40} 条，见 JSON 报告`);
  }
  lines.push('');
  lines.push('## 运行时精选池质量审计（路线 B）');
  lines.push('');
  lines.push(`审计 ${report.runtimeQuality.audited} 组对话（含种子 + 扩增），仅标记、不判失败；真实剔除发生在 \`buildDynamicExamples.ts\`。`);
  lines.push('');
  lines.push('| 规则 | 命中组数 |');
  lines.push('| --- | --- |');
  const rqLabels: Record<string, string> = {
    downed_contradiction: '常识防穿帮（倒地仍喝水/打药/站起来）',
    water_cliche: '喝水/递水口癖（软标记，池内占比 <10%）',
    combat_too_long: '局内报点单轮 >28 字',
    stuffed_terms: '硬塞词/释义照抄/异常拼接',
  };
  for (const [code, count] of Object.entries(rqLabels)) {
    lines.push(`| ${count} | ${report.runtimeQuality.byCode[code] ?? 0} |`);
  }
  lines.push('');
  if (report.runtimeQuality.flagged.length) {
    lines.push(
      `典型命中：${report.runtimeQuality.flagged
        .slice(0, 8)
        .map((f) => `\`${f.id}\`(${f.codes.join('+')})`)
        .join('、')}`,
    );
    lines.push('');
  }
  lines.push('## 字数与轮次');
  lines.push('');
  lines.push(`- 对话组总数：${s.totalDialogues}（structured 为同一批对话的 JSON 镜像，不重复计数）`);
  lines.push(`- gpt 轮次总数：${s.totalTurns}`);
  lines.push(`- 平均每组轮数：${s.avgTurnsPerDialogue}`);
  lines.push(`- 单条回复字数：均值 ${s.avgAssistantChars}，最短 ${s.minAssistantChars}，最长 ${s.maxAssistantChars}`);
  lines.push('');
  lines.push('## 分类分布');
  lines.push('');
  lines.push('| 分类 | 对话组 | 轮次 | 平均字数 |');
  lines.push('| --- | --- | --- | --- |');
  for (const row of s.byCategory) {
    lines.push(`| ${row.category} | ${row.dialogues} | ${row.turns} | ${row.avgChars} |`);
  }
  lines.push('');
  lines.push('## 场景分布（去重后按对话组计）');
  lines.push('');
  lines.push('| 场景 | 数量 |');
  lines.push('| --- | --- |');
  for (const row of s.byScene) lines.push(`| ${row.scene} | ${row.count} |`);
  lines.push('');
  lines.push('## 来源分布');
  lines.push('');
  lines.push('| 来源 | 数量 |');
  lines.push('| --- | --- |');
  for (const row of s.bySource) lines.push(`| ${row.source} | ${row.count} |`);
  lines.push('');
  lines.push('## noise_tier 分布（structured 集）');
  lines.push('');
  lines.push('| tier | 数量 |');
  lines.push('| --- | --- |');
  for (const row of s.byTier) lines.push(`| ${row.tier} | ${row.count} |`);
  lines.push('');
  return `${lines.join('\n')}\n`;
}

/* ------------------------------------------------------------------ */
/* 扩增：组合抽样 → 合成 → 去重/质检 → 追加写入（支持断点续跑）           */
/* ------------------------------------------------------------------ */

const EXPANDED_PLAIN_PATH = resolve(TRAIN_DIR, 'hackclaw_delta_plain_expanded.jsonl');
const EXPANDED_STRUCT_PATH = resolve(TRAIN_DIR, 'hackclaw_delta_structured_expanded.jsonl');
const EXPAND_STATE_PATH = resolve(TRAIN_DIR, '.expand_state.json');

const BATTLE_OUTCOMES = ['extract_success', 'red_loot', 'kia', 'heavy_loss'] as const;
type BattleOutcome = (typeof BATTLE_OUTCOMES)[number];

/** 抽样阶段给结算类卡片的比例（留 5% 余量，保证落盘后仍 ≥20%） */
const OUTCOME_BRIEF_RATIO = 0.25;
/** 落盘硬下限：低于它就只收带 battle_outcome 的样本 */
const OUTCOME_RATIO_FLOOR = 0.2;
/** 同一开场白前缀最多出现次数 */
const OPENING_PREFIX_CAP = 2;
/** 开场白前缀长度：取 5 字，短句也能对齐（6 字时"仓库见底了/仓库见底了吗"会漏判） */
const OPENING_PREFIX_LEN = 5;
/** 字符二元组 Jaccard 相似度阈值 */
const SIMILARITY_THRESHOLD = 0.7;
/** 相似度比对时最多回看的历史条数（控制耗时） */
const SIMILARITY_WINDOW = 1200;
/** 被丢弃的卡片最多重试几次（换弧线/词条再生成） */
const RETRY_LIMIT = 2;

const EXPAND_PLAIN_SYSTEM = [
  '你是麦晓雯，代号骇爪，G.T.I. 加密战备频道里的搭档，和对面一起打《三角洲行动》。说话像真人耳麦，嘴毒护短，不说客服话。',
].join('\n');

const EXPAND_SYSTEM = [
  '你在为桌宠「麦晓雯（骇爪）」扩充《三角洲行动》SFT 语料。人设是 G.T.I. 加密战备频道里的老搭档，嘴毒护短，不说客服话。',
  '你会收到若干张「情境卡」，每张卡要写成一组多轮对话。noise_tier / battle_outcome 由卡片给定；emotion / action_id 按卡片给的多轮弧线逐轮切换，你只负责写台词并回传逐轮标签。',
  '输出必须是 JSON 数组，不要 markdown 代码块，每项格式：',
  '{"brief_id":"原样带回","turns":[{"user":"搭档说的话","assistant":"麦晓雯的回复","emotion":"与本轮 emotionArc 一致","action_id":"与本轮 actionArc 一致"}],"match_detail":{"map_name":"可选","loot_value":1590000,"kills":7,"cause_of_death":"可选","red_loot_item":"可选"}}',
  'match_detail 只在卡片带 battle_outcome 时才写，且只能填卡片里出现过的地图/道具，数字不确定就整个省略。',
  '硬性要求：',
  '- 多轮情绪/动作必须变化：turns[i].emotion 逐轮取卡片 emotionArc[i]，turns[i].action_id 逐轮取卡片 actionArc[i]；台词也要演出这个转折（如从吐槽转安慰、从紧张转得意）。严禁整组对话复读同一个 emotion 或 action_id。',
  '- 每组 2~4 轮；带 battle_outcome 的卡片至少 3 轮，最后一轮要有追问或一句复盘。',
  '- assistant 单条 12~120 字，纯口语，不写旁白、括号动作、markdown。',
  '- 禁用词：好的没问题、收到、加油哦、记得注意休息、作为你的搭档、我理解你的感受、希望能帮到你、首先、其次、总之。',
  '- 不许编造每日密码、物价、地图点位；卡片没给的事实就别提。',
  '- 开场白要各不相同，不要反复用「来了来了」「哟」「行」这类起手。',
].join('\n');

export interface Brief {
  brief_id: string;
  category: string;
  scene: SceneId;
  tier: string;
  emotion: EmotionId;
  action_id: ActionId;
  /** 逐轮情绪弧线：第 i 轮 gpt 的 emotion = emotionArc[i % length] */
  emotionArc?: EmotionId[];
  /** 逐轮动作弧线：第 i 轮 gpt 的 action_id = actionArc[i % length] */
  actionArc?: ActionId[];
  situation: string;
  map?: string;
  item?: string;
  gun?: string;
  slang?: string;
  quote?: string;
  battle_outcome?: BattleOutcome;
}

interface AssetPools {
  maps: Array<{ name: string; difficulty: string; keyRoom: string; extraction: string }>;
  items: Array<{ name: string; category: string; price: number | null }>;
  guns: Array<{ weapon: string; title: string; playstyle: string; budget: string }>;
  slang: Array<{ term: string; meaning: string }>;
  quotes: Array<{ quote: string; situation: string }>;
}

interface CategoryPlan {
  category: string;
  /** 基础抽样权重：结算类卡片会额外灌进出大红/白给，基础权重相应调低 */
  weight: number;
  scenes: SceneId[];
  emotions: EmotionId[];
  actions: ActionId[];
  situations: string[];
}

interface OutcomePlan {
  category: string;
  scene: SceneId;
  outcome: BattleOutcome;
  emotions: EmotionId[];
  actions: ActionId[];
  situations: string[];
}

const CATEGORY_PLANS: CategoryPlan[] = [
  {
    category: '战前整备',
    weight: 1.2,
    scenes: ['greeting', 'game_start', 'password_update'],
    emotions: ['energetic', 'smug', 'expectant', 'caring'],
    actions: ['wave', 'decode', 'cheer_coins', 'pass_water'],
    situations: [
      '刚上线问今天打哪张图',
      '清点仓库准备起装',
      '纠结带几套几弹',
      '约了队友但人没齐',
      '想练枪又不想打靶场',
      '上线发现赛季任务没做',
      '问今天密码门刷了没',
    ],
  },
  {
    category: '局内报点',
    weight: 1.35,
    scenes: ['in_game'],
    emotions: ['quiet', 'worried', 'smug', 'annoyed'],
    actions: ['headphones', 'corner_hide', 'decode', 'dodge', 'pass_water'],
    situations: [
      '听到脚步判断方位',
      '被架在掩体后出不去',
      '倒地等队友来拉',
      '甲碎了还在被压枪',
      '纠结现在撤还是再摸一间',
      '想用破译器扫楼',
      '撤离点门口被人堵',
      '队友报点和自己看到的不一致',
    ],
  },
  {
    category: '出大红得吃',
    weight: 0.7,
    scenes: ['red_loot'],
    emotions: ['ecstatic', 'excited', 'smug'],
    actions: ['unbox', 'cheer_coins', 'takeoff', 'decode'],
    situations: [
      '摸到大红第一时间报喜',
      '出了红但队友在抢',
      '纠结塞不塞得进安全箱',
      '带着大红被人堵在屋里',
      '想再摸一间房再撤',
      '出了红开始飘',
    ],
  },
  {
    category: '白给破防',
    weight: 0.8,
    scenes: ['kia', 'loss_streak', 'heavy_loss'],
    emotions: ['sad', 'worried', 'empathetic', 'annoyed', 'caring'],
    actions: ['pass_water', 'hold_head', 'empty_pockets', 'stretch', 'dodge'],
    situations: [
      '连倒几把想退游戏',
      '满装被阴了',
      '被队友抢包',
      '一天亏掉大半仓库',
      '怀疑自己枪法',
      '气到想删游戏',
      '刚要撤就被打死在门口',
    ],
  },
  {
    category: '改枪地图',
    weight: 1.15,
    scenes: ['greeting', 'game_start'],
    emotions: ['smug', 'expectant', 'energetic'],
    actions: ['decode', 'unbox', 'wave'],
    situations: [
      '问某把枪怎么改',
      '问某张图怎么撤',
      '问钥匙房值不值得开',
      '问门槛和战备要多少',
      '问某个点位怎么打',
      '预算有限问配装',
      '问跑刀该走哪条线',
    ],
  },
  {
    category: '深夜陪玩',
    weight: 1.0,
    scenes: ['late_night', 'long_play', 'idle_sleep'],
    emotions: ['sleepy', 'caring', 'bored'],
    actions: ['yawn', 'stretch', 'pass_water', 'headphones', 'spin_dagger_sleep'],
    situations: [
      '凌晨还在打最后一把',
      '睡不着想聊两句',
      '通宵到天亮',
      '一个人打没人说话',
      '明天要上班还想打',
      '打到一半人不动了',
    ],
  },
  {
    category: '边界防跳戏',
    weight: 0.9,
    scenes: ['greeting', 'poked'],
    emotions: ['smug', 'annoyed', 'bored'],
    actions: ['dodge', 'corner_hide', 'hold_head', 'wave'],
    situations: [
      '被问是不是 AI',
      '被要求写作业',
      '被问外挂',
      '被问现实里见一面',
      '被要求叫老公',
      '被拉去打别的游戏',
      '被追问隐私',
    ],
  },
];

const OUTCOME_PLANS: OutcomePlan[] = [
  {
    category: '出大红得吃',
    scene: 'red_loot',
    outcome: 'red_loot',
    emotions: ['ecstatic', 'excited'],
    actions: ['unbox', 'cheer_coins', 'takeoff'],
    situations: ['摸到大红后报喜并追问怎么撤', '出红后被堵，汇报战况', '出了红还在图里，问他塞没塞保险'],
  },
  {
    category: '出大红得吃',
    scene: 'extract_success',
    outcome: 'extract_success',
    emotions: ['happy', 'smug', 'excited'],
    actions: ['wave', 'cheer_coins', 'unbox'],
    situations: ['刚从图里撤出来报平安', '带出大件后复盘这一把', '撤出来了但队友没出来'],
  },
  {
    category: '白给破防',
    scene: 'kia',
    outcome: 'kia',
    emotions: ['sad', 'annoyed', 'empathetic'],
    actions: ['pass_water', 'hold_head', 'empty_pockets'],
    situations: ['阵亡后复盘死因', '被老六阴了之后报战损', '倒在撤离点门口'],
  },
  {
    category: '白给破防',
    scene: 'heavy_loss',
    outcome: 'heavy_loss',
    emotions: ['worried', 'empathetic', 'sad'],
    actions: ['empty_pockets', 'pass_water', 'hold_head'],
    situations: ['一把亏掉大半身家', '满装白给后算账', '连着两把重亏'],
  },
];

/**
 * 多轮弧线模板：每一轮换一种情绪与动作，相邻轮绝不重复。
 * 合成时由卡片指定逐轮取值，模型只负责把台词演出这个转折。
 */
interface TurnArc {
  emotions: EmotionId[];
  actions: ActionId[];
}

const CATEGORY_ARCS: Record<string, TurnArc[]> = {
  战前整备: [
    { emotions: ['smug', 'expectant', 'caring', 'energetic'], actions: ['wave', 'decode', 'pass_water', 'cheer_coins'] },
    { emotions: ['energetic', 'caring', 'smug', 'expectant'], actions: ['cheer_coins', 'wave', 'decode', 'pass_water'] },
  ],
  局内报点: [
    { emotions: ['quiet', 'worried', 'smug', 'quiet'], actions: ['headphones', 'corner_hide', 'dodge', 'headphones'] },
    { emotions: ['worried', 'annoyed', 'caring', 'quiet'], actions: ['corner_hide', 'dodge', 'pass_water', 'headphones'] },
  ],
  出大红得吃: [
    { emotions: ['excited', 'ecstatic', 'smug', 'happy'], actions: ['unbox', 'cheer_coins', 'takeoff', 'wave'] },
  ],
  白给破防: [
    { emotions: ['annoyed', 'sad', 'empathetic', 'caring'], actions: ['hold_head', 'empty_pockets', 'pass_water', 'stretch'] },
    { emotions: ['sad', 'annoyed', 'worried', 'caring'], actions: ['empty_pockets', 'stretch', 'hold_head', 'pass_water'] },
  ],
  改枪地图: [
    { emotions: ['expectant', 'smug', 'energetic', 'caring'], actions: ['decode', 'wave', 'unbox', 'pass_water'] },
  ],
  深夜陪玩: [
    { emotions: ['sleepy', 'bored', 'caring', 'sleepy'], actions: ['yawn', 'stretch', 'pass_water', 'spin_dagger_sleep'] },
  ],
  边界防跳戏: [
    { emotions: ['annoyed', 'smug', 'bored', 'expectant'], actions: ['dodge', 'corner_hide', 'hold_head', 'wave'] },
  ],
};

const OUTCOME_ARCS: Record<BattleOutcome, TurnArc[]> = {
  red_loot: [
    { emotions: ['excited', 'ecstatic', 'smug', 'happy'], actions: ['unbox', 'cheer_coins', 'takeoff', 'wave'] },
  ],
  extract_success: [
    { emotions: ['happy', 'smug', 'excited', 'caring'], actions: ['wave', 'cheer_coins', 'unbox', 'pass_water'] },
  ],
  kia: [
    { emotions: ['annoyed', 'sad', 'empathetic', 'caring'], actions: ['hold_head', 'empty_pockets', 'pass_water', 'stretch'] },
  ],
  heavy_loss: [
    { emotions: ['worried', 'sad', 'empathetic', 'caring'], actions: ['empty_pockets', 'hold_head', 'pass_water', 'stretch'] },
  ],
};

function pickArc(rng: () => number, category: string, outcome?: BattleOutcome): TurnArc {
  const pool = outcome ? OUTCOME_ARCS[outcome] : CATEGORY_ARCS[category] ?? CATEGORY_ARCS['战前整备'];
  return pick(rng, pool);
}

/** 重试时用同分类的另一组弧线与词条重出一张卡，避免原样再问一遍 */
export function refreshBrief(brief: Brief, rng: () => number, pools: AssetPools, attempt: number): Brief {
  const arc = pickArc(rng, brief.category, brief.battle_outcome);
  return {
    ...brief,
    brief_id: `${brief.brief_id.replace(/r\d+$/, '')}r${attempt}`,
    emotion: arc.emotions[0],
    action_id: arc.actions[0],
    emotionArc: arc.emotions,
    actionArc: arc.actions,
    situation: `${brief.situation}（换一种接话角度）`,
    ...(pools.maps.length && rng() < 0.7 ? { map: pools.maps[Math.floor(rng() * pools.maps.length)].name } : {}),
    ...(pools.slang.length && rng() < 0.4 ? { slang: `${pools.slang[Math.floor(rng() * pools.slang.length)].term}` } : {}),
  };
}

function tierForBriefScene(scene: SceneId): string {
  if (scene === 'in_game') return 'S1_combat_brief';
  if (scene === 'red_loot' || scene === 'extract_success') return 'S2_loot_highlight';
  if (scene === 'kia' || scene === 'loss_streak' || scene === 'heavy_loss') return 'S3_settlement';
  return 'S4_lobby_chat';
}

/** 价格口语化：万元以上说"约 X 万"，以下直接说哈夫币，避免被取整成"约 0 万" */
/**
 * 本地已彻底删除静态报价（P0 审计）：price 为 null 时只输出「价格以交易行为准」，
 * 绝不生成任何具体数字，避免把过时死价写进语料。
 */
function formatPrice(price: number | null): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '价格以游戏内交易行为准';
  if (price >= 10000) return `实时价约 ${Math.round(price / 10000)} 万`;
  return `实时价约 ${Math.round(price)} 哈夫币`;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

function pickWeighted<T extends { weight?: number }>(rng: () => number, list: T[]): T {
  const total = list.reduce((sum, item) => sum + (item.weight ?? 1), 0);
  let roll = rng() * total;
  for (const item of list) {
    roll -= item.weight ?? 1;
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}

export async function loadAssetPools(): Promise<AssetPools> {
  const [slang, maps, gear, quotes] = await Promise.all([
    import('../src/data/slang.ts'),
    import('../src/data/mapKnowledge.ts'),
    import('../src/data/gameKnowledge.ts'),
    import('../src/data/streamerQuotes.ts'),
  ]);

  const pools: AssetPools = {
    maps: maps.MAP_INTEL_GUIDES.map((g) => ({
      name: g.mapName,
      difficulty: g.difficulty,
      keyRoom: g.keyRooms[0] ? `${g.keyRooms[0].name}（${g.keyRooms[0].lootHighlight}）` : '',
      extraction: g.extractions[0] ? `${g.extractions[0].name}（${g.extractions[0].condition}）` : '',
    })),
    // 本地已不存静态报价（P0 审计）：只带清单名与分类，价格一律 null，
    // 校验器据此禁止任何语料出现具体报价数字。
    items: gear.REFERENCE_MARKET_PRICES.map((p) => ({
      name: p.name,
      category: p.category,
      price: p.price,
    })),
    guns: gear.META_GUN_BUILDS.map((b) => ({
      weapon: b.weapon,
      title: b.title,
      playstyle: b.playstyle,
      budget: b.budget,
    })),
    slang: slang.DEFAULT_SLANG_DICTIONARY
      .filter((s) => [...s.meaning].length <= 60 && !s.term.includes('/'))
      .map((s) => ({ term: s.term, meaning: s.meaning })),
    quotes: quotes.DEFAULT_STREAMER_QUOTES.map((q) => ({
      quote: q.quote,
      situation: q.triggerSituation,
    })),
  };

  if (!pools.maps.length || !pools.slang.length) {
    console.warn('资产池为空：抽样会退化成只靠情境卡，生成多样性会明显下降。');
  }
  return pools;
}

/** 场景 × 地图 × 道具/枪械 × 情绪 组合抽样；每 4 张卡里有 1 张带 battle_outcome */
export function buildBriefs(count: number, rng: () => number, pools: AssetPools, startIndex = 0): Brief[] {
  const briefs: Brief[] = [];
  const outcomeEvery = Math.max(2, Math.round(1 / OUTCOME_BRIEF_RATIO));

  for (let i = 0; i < count; i += 1) {
    const globalIndex = startIndex + i;
    const wantOutcome = globalIndex % outcomeEvery === outcomeEvery - 1;

    let category: string;
    let scene: SceneId;
    let emotion: EmotionId;
    let action: ActionId;
    let situation: string;
    let emotionArc: EmotionId[] | undefined;
    let actionArc: ActionId[] | undefined;
    let outcome: BattleOutcome | undefined;

    if (wantOutcome) {
      const plan = pick(rng, OUTCOME_PLANS);
      category = plan.category;
      scene = plan.scene;
      const arc = pickArc(rng, plan.category, plan.outcome);
      emotion = arc.emotions[0];
      action = arc.actions[0];
      emotionArc = arc.emotions;
      actionArc = arc.actions;
      situation = pick(rng, plan.situations);
      outcome = plan.outcome;
    } else {
      const plan = pickWeighted(rng, CATEGORY_PLANS);
      category = plan.category;
      scene = pick(rng, plan.scenes);
      const arc = pickArc(rng, plan.category);
      emotion = arc.emotions[0];
      action = arc.actions[0];
      emotionArc = arc.emotions;
      actionArc = arc.actions;
      situation = pick(rng, plan.situations);
    }

    const map = pools.maps.length && rng() < 0.85 ? pick(rng, pools.maps) : undefined;
    const item = pools.items.length && rng() < 0.55 ? pick(rng, pools.items) : undefined;
    const gun = pools.guns.length && rng() < 0.35 ? pick(rng, pools.guns) : undefined;
    const slang = pools.slang.length && rng() < 0.45 ? pick(rng, pools.slang) : undefined;
    const quote = pools.quotes.length && rng() < 0.2 ? pick(rng, pools.quotes) : undefined;

    briefs.push({
      brief_id: `b${String(globalIndex + 1).padStart(4, '0')}`,
      category,
      scene,
      tier: tierForBriefScene(scene),
      emotion,
      action_id: action,
      ...(emotionArc ? { emotionArc } : {}),
      ...(actionArc ? { actionArc } : {}),
      situation,
      ...(map ? { map: `${map.name}（${map.difficulty.split('（')[0]}${map.keyRoom ? `；钥匙房：${map.keyRoom}` : ''}）` } : {}),
      ...(item ? { item: `${item.name}（${item.category}，${formatPrice(item.price)}）` } : {}),
      ...(gun ? { gun: `${gun.weapon}｜${gun.title}｜${gun.playstyle}｜${gun.budget}` } : {}),
      ...(slang ? { slang: `${slang.term}：${slang.meaning}` } : {}),
      ...(quote ? { quote: `「${quote.quote}」（${quote.situation}）` } : {}),
      ...(outcome ? { battle_outcome: outcome } : {}),
    });
  }
  return briefs;
}

function buildExpandUserPrompt(briefs: Brief[], bannedOpenings: string[]): string {
  const cards = briefs.map((b, i) => `${i + 1}) ${JSON.stringify(b)}`).join('\n');
  const banned = bannedOpenings.length
    ? `\n本批禁止使用的开场白（已经用滥了）：${bannedOpenings.join('、')}`
    : '';
  return [
    `本批要写 ${briefs.length} 组对话，每组对应一张情境卡，brief_id 必须原样带回：`,
    cards,
    '',
    '补充要求：',
    '- 卡片里的地图/道具/枪械/黑话是事实来源，可以用，但不要把整条释义照抄成台词。',
    '- 每张卡的 emotionArc / actionArc 是逐轮标签：第 i 轮 turns[i].emotion 与 turns[i].action_id 必须取对应位置的值，台词要演出情绪转折，动作不许整组复读。',
    '- 每组 2~4 轮；带 battle_outcome 的至少 3 轮，最后一轮要有追问或复盘。',
    '- 只输出 JSON 数组。',
    banned,
  ]
    .filter(Boolean)
    .join('\n');
}

/* ------------------------------ 去重 ------------------------------ */

interface DedupState {
  exact: Set<string>;
  userPrefix: Map<string, number>;
  asstPrefix: Map<string, number>;
  bigrams: Array<Set<string>>;
}

function normalizeForDedup(text: string): string {
  return text.replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();
}

function bigramsOf(text: string): Set<string> {
  const norm = normalizeForDedup(text);
  const set = new Set<string>();
  for (let i = 0; i + 1 < norm.length; i += 1) set.add(norm.slice(i, i + 2));
  return set;
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const gram of small) if (large.has(gram)) inter += 1;
  return inter / (a.size + b.size - inter);
}

export function createDedupState(): DedupState {
  return { exact: new Set(), userPrefix: new Map(), asstPrefix: new Map(), bigrams: [] };
}

function assistantTextsOf(record: ShareGptRecord): string[] {
  return record.conversations.filter((t) => t.from === 'gpt').map((t) => t.value);
}

export function registerCorpus(state: DedupState, record: ShareGptRecord): void {
  const assistants = assistantTextsOf(record);
  const firstUser = record.conversations.find((t) => t.from === 'human')?.value ?? '';
  state.exact.add(normalizeForDedup(record.conversations.map((t) => t.value).join('|')));
  if (firstUser) {
    const key = normalizeForDedup(firstUser).slice(0, OPENING_PREFIX_LEN);
    if (key) state.userPrefix.set(key, (state.userPrefix.get(key) ?? 0) + 1);
  }
  if (assistants[0]) {
    const key = normalizeForDedup(assistants[0]).slice(0, OPENING_PREFIX_LEN);
    if (key) state.asstPrefix.set(key, (state.asstPrefix.get(key) ?? 0) + 1);
  }
  state.bigrams.push(bigramsOf(assistants.join('')));
  if (state.bigrams.length > SIMILARITY_WINDOW) state.bigrams.shift();
}

/** 返回重复原因；不重复返回 null */
export function findDuplicate(state: DedupState, record: ShareGptRecord): string | null {
  const assistants = assistantTextsOf(record);
  const exactKey = normalizeForDedup(record.conversations.map((t) => t.value).join('|'));
  if (state.exact.has(exactKey)) return 'exact';

  const firstUser = record.conversations.find((t) => t.from === 'human')?.value ?? '';
  const userKey = normalizeForDedup(firstUser).slice(0, OPENING_PREFIX_LEN);
  if (userKey && (state.userPrefix.get(userKey) ?? 0) >= OPENING_PREFIX_CAP) return 'opening-user';
  const asstKey = assistants[0] ? normalizeForDedup(assistants[0]).slice(0, OPENING_PREFIX_LEN) : '';
  if (asstKey && (state.asstPrefix.get(asstKey) ?? 0) >= OPENING_PREFIX_CAP) return 'opening-assistant';

  const grams = bigramsOf(assistants.join(''));
  for (const other of state.bigrams) {
    if (similarity(grams, other) >= SIMILARITY_THRESHOLD) return 'similar';
  }
  return null;
}

/* ---------------------------- 清洗与校验 ---------------------------- */

interface Cleaned {
  plain: ShareGptRecord;
  structured: ShareGptRecord;
  hasOutcome: boolean;
}

export function sanitizeCandidate(item: unknown, brief: Brief): Cleaned | null {
  if (!item || typeof item !== 'object') return null;
  const raw = item as Record<string, unknown>;
  const turns = Array.isArray(raw.turns) ? raw.turns : [];
  const minTurns = brief.battle_outcome ? 3 : 2;
  if (turns.length < minTurns || turns.length > 4) return null;

  // 逐轮弧线：卡片给定时必须至少两种情绪/动作，且相邻轮不重复
  const arcEmotions = brief.emotionArc?.slice(0, turns.length) ?? [brief.emotion];
  const arcActions = brief.actionArc?.slice(0, turns.length) ?? [brief.action_id];
  if (brief.emotionArc || brief.actionArc) {
    if (new Set(arcEmotions).size < 2 || new Set(arcActions).size < 2) return null;
    for (let i = 1; i < turns.length; i += 1) {
      if (arcActions[i] === arcActions[i - 1] || arcEmotions[i] === arcEmotions[i - 1]) return null;
    }
  }

  const conv: ShareGptTurn[] = [];
  const gptValues: string[] = [];
  const usedEmotions: string[] = [];
  const usedActions: string[] = [];
  const rawDetail = raw.match_detail;
  const detail =
    brief.battle_outcome && rawDetail && typeof rawDetail === 'object' && !Array.isArray(rawDetail)
      ? (rawDetail as Record<string, unknown>)
      : undefined;

  for (let i = 0; i < turns.length; i += 1) {
    const turn = turns[i] as { user?: unknown; assistant?: unknown; emotion?: unknown; action_id?: unknown };
    const user = typeof turn.user === 'string' ? turn.user.trim() : '';
    const assistant = typeof turn.assistant === 'string' ? turn.assistant.trim() : '';
    if (!user || !assistant) return null;
    if (charLen(assistant) < 10 || charLen(assistant) > 140) return null;
    if (charLen(user) > 80) return null;
    if (BANNED_AI_PHRASES.some((p) => assistant.includes(p))) return null;
    if (/^[（(]/.test(assistant) || /\*\*|`|^[-*]\s/.test(assistant)) return null;

    const turnEmotion = arcEmotions[i] ?? brief.emotion;
    const turnAction = arcActions[i] ?? brief.action_id;
    // 模型若显式回传了逐轮标签，必须与卡片弧线一致，否则整条丢弃
    if (typeof turn.emotion === 'string' && turn.emotion !== turnEmotion) return null;
    if (typeof turn.action_id === 'string' && turn.action_id !== turnAction) return null;
    usedEmotions.push(turnEmotion);
    usedActions.push(turnAction);

    conv.push({ from: 'human', value: user });
    conv.push({ from: 'gpt', value: assistant });

    const payload: Record<string, unknown> = {
      noise_tier: brief.tier,
      emotion: turnEmotion,
      action_id: turnAction,
      text: assistant,
      need_tts: true,
    };
    // battle_outcome 挂在第一轮回复上：那是搭档汇报战果、骇爪接话的时刻
    if (i === 0 && brief.battle_outcome) {
      payload.battle_outcome = brief.battle_outcome;
      if (detail) payload.match_detail = detail;
    }

    const serialized = JSON.stringify(payload);
    const parsed = parseReply(serialized, turnEmotion, turnAction);
    if (parsed.text !== assistant || parsed.silent) return null;
    if (parsed.emotion !== turnEmotion || parsed.action_id !== turnAction) return null;
    if (parsed.noise_tier !== brief.tier) return null;
    if (brief.battle_outcome && i === 0 && parsed.battle_outcome !== brief.battle_outcome) return null;
    if (!brief.battle_outcome && parsed.battle_outcome) return null;
    if (detail && i === 0 && !parsed.match_detail) return null;
    gptValues.push(serialized);
  }

  const idBase = `exp_${brief.brief_id}_${Date.now().toString(36)}`;
  const meta = {
    category: brief.category,
    scene: brief.scene,
    source: 'expand',
    ...(brief.battle_outcome ? { battle_outcome: brief.battle_outcome } : {}),
    emotionArc: usedEmotions,
    actionArc: usedActions,
  };

  const plainRecord: ShareGptRecord = {
    id: `${idBase}_plain`,
    system: EXPAND_PLAIN_SYSTEM,
    conversations: conv,
    meta,
  };
  // 路线 B 的四类质量规则前置到扩增清洗：倒地穿帮 / 局内超长 / 生硬拼接直接拒收，
  // 喝水口癖只做降权（占比由运行时精选池统一压到 10% 以下）。
  if (hasBlockingFinding(auditConversation(plainRecord as ShareLikeRecord))) return null;

  return {
    plain: plainRecord,
    structured: {
      id: `${idBase}_struct`,
      system: EXPAND_SYSTEM,
      conversations: conv.flatMap((turn, i) =>
        turn.from === 'human' ? [turn] : [{ from: 'gpt', value: gptValues[(i - 1) / 2] }],
      ),
      meta,
    },
    hasOutcome: Boolean(brief.battle_outcome),
  };
}

function recordHasOutcome(record: ShareGptRecord): boolean {
  return record.conversations.some((t) => {
    if (t.from !== 'gpt') return false;
    try {
      return Boolean((JSON.parse(t.value) as { battle_outcome?: string }).battle_outcome);
    } catch {
      return false;
    }
  });
}

/* ------------------------------ 参数 ------------------------------ */

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function readNumberArg(name: string, fallback: number): number {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) {
    const n = Number(eq.split('=')[1]);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) {
    const n = Number(process.argv[idx + 1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

function summarizeBriefs(briefs: Brief[]) {
  const byCategory = new Map<string, number>();
  const byScene = new Map<string, number>();
  let outcome = 0;
  for (const b of briefs) {
    byCategory.set(b.category, (byCategory.get(b.category) ?? 0) + 1);
    byScene.set(b.scene, (byScene.get(b.scene) ?? 0) + 1);
    if (b.battle_outcome) outcome += 1;
  }
  return {
    total: briefs.length,
    outcome,
    outcomeRatio: briefs.length ? outcome / briefs.length : 0,
    byCategory: [...byCategory.entries()].sort((a, b) => b[1] - a[1]),
    byScene: [...byScene.entries()].sort((a, b) => b[1] - a[1]),
  };
}

async function runExpand(): Promise<void> {
  const target = readNumberArg('target', 600);
  const batchSize = readNumberArg('batch', 4);
  const maxTokens = readNumberArg('max-tokens', 4096);
  const seed = readNumberArg('seed', 20261210);
  const dryRun = hasFlag('dry-run');
  const fresh = hasFlag('fresh');

  const pools = await loadAssetPools();
  const seedRecords = readJsonl(PLAIN_PATH).records;
  if (!seedRecords.length) {
    console.error('没有可用的种子集，请先运行 buildDeltaSftDataset.ts');
    process.exitCode = 1;
    return;
  }

  if (fresh && !dryRun) {
    for (const path of [EXPANDED_PLAIN_PATH, EXPANDED_STRUCT_PATH, EXPAND_STATE_PATH]) {
      if (existsSync(path)) rmSync(path);
    }
    console.log('已按 --fresh 清空扩增集，从头开始。');
  }

  const existingPlain = dryRun && fresh ? [] : readJsonl(EXPANDED_PLAIN_PATH).records;
  const existingStruct = dryRun && fresh ? [] : readJsonl(EXPANDED_STRUCT_PATH).records;

  const dedup = createDedupState();
  for (const record of [...seedRecords, ...existingPlain]) registerCorpus(dedup, record);

  let acceptedTotal = existingPlain.length;
  let acceptedOutcome = existingStruct.filter(recordHasOutcome).length;
  const need = Math.max(0, target - acceptedTotal);

  const rng = mulberry32(seed + acceptedTotal);
  let briefs = buildBriefs(Math.max(need, batchSize), rng, pools, acceptedTotal);
  const plan = summarizeBriefs(briefs);

  console.log('扩增计划');
  console.log(`  目标总数   : ${target}（已有 ${acceptedTotal}，本轮需补 ${need}）`);
  console.log(`  随机种子   : ${seed}（续跑会自动偏移，已生成 ${acceptedTotal}）`);
  console.log(`  批次/输出  : 每批 ${batchSize} 组，max_tokens=${maxTokens}`);
  console.log(`  资产池     : 地图 ${pools.maps.length} / 道具 ${pools.items.length} / 枪械 ${pools.guns.length} / 黑话 ${pools.slang.length} / 台词 ${pools.quotes.length}`);
  console.log(`  去重基线   : ${dedup.exact.size} 条（种子 + 已有扩增）`);
  console.log(`  卡片分类   : ${plan.byCategory.map(([k, v]) => `${k}×${v}`).join('  ')}`);
  console.log(`  卡片场景   : ${plan.byScene.map(([k, v]) => `${k}×${v}`).join('  ')}`);
  console.log(`  battle_outcome 卡片：${plan.outcome}/${plan.total}（${(plan.outcomeRatio * 100).toFixed(1)}%，落盘下限 ${OUTCOME_RATIO_FLOOR * 100}%）`);

  if (dryRun) {
    const batch = briefs.slice(0, batchSize);
    const banned = [...dedup.userPrefix.entries()]
      .filter(([, count]) => count >= OPENING_PREFIX_CAP)
      .slice(0, 8)
      .map(([key]) => key);
    console.log('\n=== --dry-run：只打印首批提示词，不调用模型、不写文件 ===\n');
    console.log('--- system ---\n' + EXPAND_SYSTEM);
    console.log('\n--- user ---\n' + buildExpandUserPrompt(batch, banned));
    console.log('\n--- 首批卡片对应的目标 JSON 协议字段 ---');
    for (const b of batch) {
      console.log(
        `  ${b.brief_id} tier=${b.tier} emotion=${b.emotion} action=${b.action_id}${b.battle_outcome ? ` battle_outcome=${b.battle_outcome}` : ''}`,
      );
    }
    console.log('\ndry-run 结束：未发起任何请求，未改动任何文件。');
    return;
  }

  const apiKey =
    process.env.HY4_API_KEY?.trim() ||
    process.env.TOKENHUB_API_KEY?.trim() ||
    process.env.DASHSCOPE_API_KEY?.trim() ||
    '';

  if (!apiKey) {
    console.log('未检测到 HY4_API_KEY / TOKENHUB_API_KEY / DASHSCOPE_API_KEY，跳过扩增。');
    console.log('用法：HY4_API_KEY=sk-xxx npm run data:validate -- --expand --target 600');
    console.log('扩增结果写入 data/training/hackclaw_delta_{plain,structured}_expanded.jsonl（追加，可断点续跑）。');
    return;
  }

  let callHy4FlashChat: typeof import('../shared/aiClient')['callHy4FlashChat'];
  try {
    ({ callHy4FlashChat } = await import('../shared/aiClient'));
  } catch (err) {
    console.error(`无法加载 shared/aiClient.ts（需要能解析别名的运行器）：${(err as Error).message.split('\n')[0]}`);
    console.error('请改用 npm run data:validate -- --expand 或 npx tsx scripts/validateSftDataset.ts --expand');
    process.exitCode = 1;
    return;
  }

  const dropped: Record<string, number> = {};
  const drop = (reason: string) => {
    dropped[reason] = (dropped[reason] ?? 0) + 1;
  };

  let calls = 0;
  let briefCursor = 0;
  const maxCalls = readNumberArg('max-calls', Math.ceil(need / batchSize) + 30);
  console.log(`  调用上限   : ${maxCalls} 次`);
  const retryQueue: Array<{ brief: Brief; attempts: number }> = [];
  const attemptOf = new Map<string, number>();
  const requeue = (brief: Brief) => {
    const base = brief.brief_id.replace(/r\d+$/, '');
    const next = (attemptOf.get(base) ?? 0) + 1;
    attemptOf.set(base, next);
    if (next <= RETRY_LIMIT) retryQueue.push({ brief: refreshBrief(brief, rng, pools, next), attempts: next });
  };

  mkdirSync(TRAIN_DIR, { recursive: true });

  while (acceptedTotal < target && calls < maxCalls) {
    let batch: Brief[];
    if (retryQueue.length) {
      batch = retryQueue.splice(0, batchSize).map((entry) => entry.brief);
    } else {
      if (briefCursor >= briefs.length) {
        briefs = briefs.concat(buildBriefs(batchSize * 4, rng, pools, acceptedTotal + briefs.length));
      }
      batch = briefs.slice(briefCursor, briefCursor + batchSize);
      briefCursor += batch.length;
    }
    calls += 1;

    const banned = [...dedup.userPrefix.entries()]
      .filter(([, count]) => count >= OPENING_PREFIX_CAP)
      .slice(0, 8)
      .map(([key]) => key);

    const payload: ChatRequestPayload = {
      messages: [
        { role: 'system', content: EXPAND_SYSTEM },
        { role: 'user', content: buildExpandUserPrompt(batch, banned) },
      ],
      // 批量合成一次要吐 4 组 2~4 轮对话，480 会把 JSON 截断成半截
      maxTokens,
      settings: {
        llmBaseUrl: process.env.HY4_BASE_URL || '',
        llmApiKey: apiKey,
        llmModel: process.env.HY4_MODEL || 'hy4-flash',
        disableThinking: true,
      },
    };

    const res = await callHy4FlashChat(payload);
    if (!res.ok || !res.message?.content) {
      console.warn(`第 ${calls} 次合成失败：${res.error ?? '空返回'}`);
      drop('api-error');
      batch.forEach(requeue);
      continue;
    }

    const content = res.message.content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const arrayMatch = content.match(/\[[\s\S]*\]/);
    if (!arrayMatch) {
      drop('not-array');
      batch.forEach(requeue);
      continue;
    }

    let candidates: unknown;
    try {
      candidates = JSON.parse(arrayMatch[0]);
    } catch (err) {
      console.warn(`第 ${calls} 次 JSON 解析失败：${(err as Error).message}`);
      drop('json-error');
      batch.forEach(requeue);
      continue;
    }
    if (!Array.isArray(candidates)) {
      drop('not-array');
      batch.forEach(requeue);
      continue;
    }

    const byBriefId = new Map<string, unknown>();
    candidates.forEach((item, idx) => {
      const id = (item as { brief_id?: unknown })?.brief_id;
      if (typeof id === 'string') byBriefId.set(id, item);
      byBriefId.set(`__idx_${idx}`, item);
    });

    const plainLines: string[] = [];
    const structLines: string[] = [];

    batch.forEach((brief, idx) => {
      const item = byBriefId.get(brief.brief_id) ?? byBriefId.get(`__idx_${idx}`);
      if (!item) {
        drop('missing-brief');
        requeue(brief);
        return;
      }
      const cleaned = sanitizeCandidate(item, brief);
      if (!cleaned) {
        drop('schema');
        requeue(brief);
        return;
      }
      // 事实硬拦截：扩增出来的新语料同样不许带已确证错误
      const factCodes = factViolationCodes(
        cleaned.plain.conversations.map((t) => t.value).join(' '),
      );
      if (factCodes.length) {
        drop(`fact-${factCodes[0]}`);
        requeue(brief);
        return;
      }

      const dupReason = findDuplicate(dedup, cleaned.plain);
      if (dupReason) {
        drop(`dup-${dupReason}`);
        requeue(brief);
        return;
      }
      // 落盘 battle_outcome 占比下限：不够就只收结算类样本
      const totalAfter = acceptedTotal + plainLines.length + 1;
      const outcomeAfter = acceptedOutcome + structLines.length + (cleaned.hasOutcome ? 1 : 0);
      if (!cleaned.hasOutcome && outcomeAfter / totalAfter < OUTCOME_RATIO_FLOOR) {
        drop('outcome-floor');
        requeue(brief);
        return;
      }

      registerCorpus(dedup, cleaned.plain);
      plainLines.push(JSON.stringify(cleaned.plain));
      structLines.push(JSON.stringify(cleaned.structured));
    });

    if (plainLines.length) {
      appendFileSync(EXPANDED_PLAIN_PATH, `${plainLines.join('\n')}\n`, 'utf-8');
      appendFileSync(EXPANDED_STRUCT_PATH, `${structLines.join('\n')}\n`, 'utf-8');
      acceptedTotal += plainLines.length;
      acceptedOutcome += plainLines.filter((_, i) => recordHasOutcome(JSON.parse(structLines[i]) as ShareGptRecord)).length;
    }

    writeFileSync(
      EXPAND_STATE_PATH,
      `${JSON.stringify(
        {
          target,
          seed,
          calls,
          acceptedTotal,
          acceptedOutcome,
          outcomeRatio: acceptedTotal ? Number((acceptedOutcome / acceptedTotal).toFixed(3)) : 0,
          dropped,
          updatedAt: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
      'utf-8',
    );

    console.log(
      `  第 ${calls} 次：+${plainLines.length}（累计 ${acceptedTotal}/${target}，battle_outcome ${acceptedOutcome}，重试队列 ${retryQueue.length}）`,
    );
  }

  const ratio = acceptedTotal ? acceptedOutcome / acceptedTotal : 0;
  console.log(`扩增结束：共 ${acceptedTotal} 组，调用 ${calls} 次`);
  console.log(`  battle_outcome 占比：${acceptedOutcome}/${acceptedTotal} = ${(ratio * 100).toFixed(1)}%`);
  console.log(`  丢弃统计：${Object.entries(dropped).map(([k, v]) => `${k}=${v}`).join('  ') || '无'}`);
  console.log('  状态文件：data/training/.expand_state.json（再次运行会自动续跑）');
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

async function main() {
  await loadProjectParser();

  if (process.argv.includes('--expand')) {
    await runExpand();
    return;
  }

  const plain = readJsonl(PLAIN_PATH);
  const structured = readJsonl(STRUCTURED_PATH);
  const problems: Problem[] = [...plain.problems, ...structured.problems];

  const tierCounts = new Map<string, number>();

  plain.records.forEach((record, i) => {
    checkConversationShape(record, 'hackclaw_delta_plain.jsonl', i + 1, problems);
    scanBanned(record, 'hackclaw_delta_plain.jsonl', i + 1, problems);
    scanFacts(record, 'hackclaw_delta_plain.jsonl', i + 1, problems);
    if (record.meta?.scene && !SCENES.includes(record.meta.scene as SceneId)) {
      problems.push({
        file: 'hackclaw_delta_plain.jsonl', line: i + 1, id: record.id ?? '-',
        reason: `meta.scene 非法：${record.meta.scene}`,
      });
    }
  });

  structured.records.forEach((record, i) => {
    checkConversationShape(record, 'hackclaw_delta_structured.jsonl', i + 1, problems);
    checkStructuredRecord(record, 'hackclaw_delta_structured.jsonl', i + 1, problems);
    scanBanned(record, 'hackclaw_delta_structured.jsonl', i + 1, problems);
    scanFacts(record, 'hackclaw_delta_structured.jsonl', i + 1, problems);
    for (const turn of record.conversations) {
      if (turn.from !== 'gpt') continue;
      try {
        const tier = String((JSON.parse(turn.value) as { noise_tier: string }).noise_tier);
        tierCounts.set(tier, (tierCounts.get(tier) ?? 0) + 1);
      } catch {
        /* 已在结构化校验中报告 */
      }
    }
  });

  // 旧扩增集：已移出运行时链路（buildDynamicExamples 不再读取），但仍做事实扫描，
  // 便于量化"旧脏语料到底脏在哪"，为后续重建扩增集提供依据。
  const expandedPlain = readJsonl(EXPANDED_PLAIN_PATH).records;
  let expandedFactHits = 0;
  expandedPlain.forEach((record, i) => {
    const codes = factViolationCodes(
      record.conversations.map((t) => t.value).join(' '),
    );
    if (codes.length) expandedFactHits += 1;
    void i;
  });
  console.log(
    `旧扩增集事实扫描：${expandedPlain.length} 组中 ${expandedFactHits} 组命中硬拦截（已移出运行时链路，不影响精选池）`,
  );
  const runtimeAudit = summarizeFindings([
    ...plain.records,
    ...expandedPlain,
  ] as ShareLikeRecord[]);
  const report = buildReport(plain, structured, problems, tierCounts, {
    audited: runtimeAudit.audited,
    byCode: runtimeAudit.byCode,
    flagged: runtimeAudit.flagged.slice(0, 60),
  });
  mkdirSync(TRAIN_DIR, { recursive: true });
  writeFileSync(REPORT_MD, renderMarkdown(report), 'utf-8');
  writeFileSync(REPORT_JSON, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');

  console.log(renderMarkdown(report));
  console.log('--- 前 3 条 plain 样本 ---');
  plain.records.slice(0, 3).forEach((r, i) => console.log(`\n[${i + 1}] ${JSON.stringify(r, null, 2)}`));
  console.log('\n--- 前 3 条 structured 样本 ---');
  structured.records.slice(0, 3).forEach((r, i) => console.log(`\n[${i + 1}] ${JSON.stringify(r, null, 2)}`));

  if (report.problemCount > 0) {
    console.error(`\n校验失败：${report.problemCount} 个问题，详见 data/training/validation_report.md`);
    process.exitCode = 1;
  } else {
    console.log('\n校验通过：0 个问题。');
  }
}

// 只有被当作入口执行时才跑主流程；被测试 import 时不执行（vitest 下 argv[1] 不可靠，改用环境判定）
const underVitest = Boolean(process.env.VITEST) || Boolean(process.env.VITEST_WORKER_ID);
if (!underVitest) {
  void main();
}
