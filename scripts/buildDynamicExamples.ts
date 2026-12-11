/**
 * 运行时精选池生成器（路线 B：动态 Few-Shot 检索，不微调模型）。
 *
 *   npm run data:runtime
 *   npm run data:export        # 本地 + 云端导出后自动接本步骤
 *
 * 输入：data/training/hackclaw_delta_{plain,structured}.jsonl（**仅种子集**）
 * 输出：src/data/dynamicExamples.json（可直接随 Electron/Vite 打包，<300KB）
 *       data/training/runtime_examples_manifest.json（统计与规则命中）
 *
 * 审计变更（宁缺毋滥）：
 *   - 旧版把 *_expanded.jsonl（各 552 行、基于已修正前的脏知识库批量扩增）也当输入，
 *     低置信度语料因此混进了运行时链路。**现已彻底移出**，只读种子集。
 *   - 新增 factGuard 硬拦截：命中任一已确证错误（已删语录 / 过时机制 / 静态报价等）
 *     的样本直接剔除，绝不进入运行时示范池。
 *   - 精选规模从"塞满体积预算"改为 80~120 组硬区间，优先覆盖场景与情绪。
 *
 * 字段精简为 { id, category, scene, tags, turns }：
 *   - tags 里的 `action:xxx` / `emotion:xxx` 是给检索器做多样性与情绪兜底用的元数据
 *   - 其余 tag 是用户文本可直接命中的字面关键词（地图/武器/黑话/情绪）
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FACT_RULES, factViolationCodes } from './factGuard';
import {
  assistantTextOf,
  auditConversation,
  hasBlockingFinding,
  isWaterSample,
  qualityScore,
  summarizeFindings,
  type ShareLikeRecord,
} from './runtimeQuality';

const FACT_RULE_COUNT = FACT_RULES.length;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRAIN_DIR = resolve(ROOT, 'data/training');
const OUTPUT_PATH = resolve(ROOT, 'src/data/dynamicExamples.json');
const MANIFEST_PATH = resolve(TRAIN_DIR, 'runtime_examples_manifest.json');

/**
 * 运行时输入**只有种子集**。
 * *_expanded.jsonl 是旧脏知识库时代批量扩增出来的低置信度语料，已彻底移出运行时链路
 * （文件保留在 data/training/ 仅供离线质检参考，不再参与精选池生成）。
 */
const SOURCES = {
  plainSeed: resolve(TRAIN_DIR, 'hackclaw_delta_plain.jsonl'),
  structSeed: resolve(TRAIN_DIR, 'hackclaw_delta_structured.jsonl'),
};

/** 精选池规模硬区间：宁缺毋滥，低于下限说明种子语料被规则削得太多 */
const TARGET_MIN = 80;
const TARGET_MAX = 120;

/** 最终文件硬上限（留 20KB 余量，防止后续字段微调越界） */
const SIZE_BUDGET_BYTES = 280 * 1024;
/** pass_water 类样本在精选池中的硬上限（严格 <10%） */
const WATER_RATIO_MAX = 0.09;
/** 每组最多保留几轮：种子通常 2 轮，扩增 4 轮截前 2 轮即可当示范 */
const MAX_TURNS = 2;

interface RawRecord extends ShareLikeRecord {
  system?: string;
  meta?: {
    category?: string;
    scene?: string;
    source?: string;
    tiers?: string[];
    battle_outcome?: string;
    emotionArc?: unknown[];
    actionArc?: unknown[];
  };
}

export interface DynamicExample {
  id: string;
  category: string;
  scene: string;
  tags: string[];
  turns: Array<{ user: string; assistant: string }>;
}

interface Candidate extends DynamicExample {
  score: number;
  water: boolean;
}

/** 用户文本可直接命中的字面关键词；tag 至少 2 字，避免「红」「水」这种噪声命中 */
const TAG_RULES: Array<{ tag: string; re: RegExp }> = [
  { tag: '零号大坝', re: /零号大坝/ },
  { tag: '大坝', re: /大坝|普坝|行政楼|总裁室/ },
  { tag: '长弓溪谷', re: /长弓|溪谷/ },
  { tag: '巴克什', re: /巴克什/ },
  { tag: '航天基地', re: /航天|绝航|发射桥|中控/ },
  { tag: '潮汐监狱', re: /潮汐|监狱|典狱长/ },
  { tag: '核电站', re: /AZ3|核电站/i },
  { tag: 'M4', re: /M4A1|M4\b/i },
  { tag: 'K416', re: /K416/i },
  { tag: 'MP5', re: /MP5/i },
  { tag: 'SCAR', re: /SCAR/i },
  { tag: 'SR25', re: /SR-?25/i },
  { tag: '非洲之心', re: /非洲之心/ },
  { tag: '海洋之泪', re: /海洋之泪/ },
  { tag: '曼德尔砖', re: /曼德尔/ },
  { tag: '大红', re: /大红|出红|红卡/ },
  { tag: '熬夜', re: /三点|凌晨|熬夜|通宵|明天要上班|太晚了|几点了/ },
  { tag: '倒了', re: /倒了|倒地|被击倒|等拉|救我/ },
  { tag: '白给', re: /白给|送包|落地成盒/ },
  { tag: '破防', re: /破防|气到|删游戏|退游戏|不玩了|心态/ },
  { tag: '撤离', re: /撤离|撤了|带出来|丢包撤|拉闸/ },
  { tag: '改枪', re: /改枪|配装|配件|枪码|几套|战备/ },
  { tag: '密码门', re: /密码门|密码|四位数|破译门/ },
  { tag: '老六', re: /老六|阴了|蹲点/ },
  { tag: '跑刀', re: /跑刀|鼠鼠|卡战备/ },
  { tag: '保险箱', re: /保险箱|安全箱|塞保险/ },
  { tag: '破译器', re: /破译器|数据飞刀|扫描/ },
  { tag: '五套', re: /五套|六套|吴涛|刘涛/ },
  { tag: '队友', re: /队友|开黑|搭档/ },
];

function readLines(path: string): string[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf-8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function readJsonl(path: string): RawRecord[] {
  const records: RawRecord[] = [];
  for (const line of readLines(path)) {
    try {
      const parsed = JSON.parse(line) as RawRecord;
      if (parsed && Array.isArray(parsed.conversations)) records.push(parsed);
    } catch {
      /* 质检阶段会报告语法错误，这里直接跳过坏行 */
    }
  }
  return records;
}

/** 去掉 _plain / _struct / __structured 后缀，让 plain 与 structured 落到同一组 */
function normalizeId(id: string | undefined, fallback: string): string {
  if (!id) return fallback;
  return id
    .replace(/__(?:structured)$/, '')
    .replace(/_(?:plain|struct)$/, '');
}

function gptPayload(value: string): Record<string, unknown> | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}

function buildCandidate(
  plain: RawRecord,
  structured: RawRecord | undefined,
): Candidate | null {
  const findings = auditConversation(plain);
  if (hasBlockingFinding(findings)) return null;

  // 事实硬拦截：命中任一已确证错误（已删语录 / 过时机制 / 静态报价等）直接剔除
  const factText = (plain.conversations ?? []).map((t) => t.value ?? '').join(' ');
  if (factViolationCodes(factText).length > 0) return null;

  const conv = plain.conversations;
  const turns: Array<{ user: string; assistant: string }> = [];
  const structGpt = (structured?.conversations ?? []).filter((t) => t.from === 'gpt');
  for (let i = 0; i < conv.length - 1 && turns.length < MAX_TURNS; i += 2) {
    const user = conv[i]?.value?.trim();
    const assistant = assistantTextOf(conv[i + 1]?.value ?? '');
    if (!user || !assistant) continue;
    turns.push({ user, assistant });
  }
  if (!turns.length) return null;

  const firstPayload = gptPayload(structGpt[0]?.value ?? '') ?? {};
  const action = typeof firstPayload.action_id === 'string' ? firstPayload.action_id : '';
  const emotion = typeof firstPayload.emotion === 'string' ? firstPayload.emotion : '';

  const textForTags = `${turns.map((t) => `${t.user} ${t.assistant}`).join(' ')}`;
  const tags: string[] = [];
  if (action) tags.push(`action:${action}`);
  if (emotion) tags.push(`emotion:${emotion}`);
  if (plain.meta?.source === 'seed') tags.push('seed');
  for (const rule of TAG_RULES) {
    if (rule.re.test(textForTags)) tags.push(rule.tag);
  }

  return {
    id: normalizeId(plain.id, `line-${plain.meta?.scene ?? 'x'}`),
    category: plain.meta?.category ?? '未分类',
    scene: plain.meta?.scene ?? 'unknown',
    tags,
    turns,
    score: qualityScore(plain, findings),
    water: isWaterSample(plain),
  };
}

function byteSize(examples: DynamicExample[]): number {
  return Buffer.byteLength(JSON.stringify(examples), 'utf-8');
}

/** 按场景先保底覆盖，再按分数贪心填充；全程约束 pass_water 占比与体积 */
function selectCandidates(candidates: Candidate[]): DynamicExample[] {
  const ranked = [...candidates].sort(
    (a, b) => b.score - a.score || (a.water ? 1 : 0) - (b.water ? 1 : 0) || a.id.localeCompare(b.id),
  );

  const picked: Candidate[] = [];
  const usedIds = new Set<string>();
  let waterCount = 0;

  const canTake = (c: Candidate): boolean => {
    if (usedIds.has(c.id)) return false;
    if (c.water) {
      const projectedTotal = picked.length + 1;
      if (waterCount + 1 > projectedTotal * WATER_RATIO_MAX) return false;
    }
    return true;
  };
  const take = (c: Candidate): void => {
    picked.push(c);
    usedIds.add(c.id);
    if (c.water) waterCount += 1;
  };

  // 1) 每个场景先拿一条最高分的，保证冷启动/低主场景也有示范可召回
  const scenes = [...new Set(ranked.map((c) => c.scene))].sort();
  for (const scene of scenes) {
    const candidate = ranked.find((c) => c.scene === scene && canTake(c));
    if (candidate) take(candidate);
  }

  // 2) 情绪兜底：至少覆盖 6 种不同 emotion，避免冷启动全是一类口气
  const EMOTION_FLOOR = 6;
  const coveredEmotions = new Set(
    picked.map((c) => c.tags.find((t) => t.startsWith('emotion:')) ?? ''),
  );
  for (const c of ranked) {
    if (coveredEmotions.size >= EMOTION_FLOOR) break;
    const emo = c.tags.find((t) => t.startsWith('emotion:'));
    if (!emo || coveredEmotions.has(emo) || !canTake(c)) continue;
    take(c);
    coveredEmotions.add(emo);
  }

  // 3) 剩余名额按分数填充，同时守住体积预算与规模上限
  for (const c of ranked) {
    if (picked.length >= TARGET_MAX) break;
    if (!canTake(c)) continue;
    const next = [...picked, c].map(({ id, category, scene, tags, turns }) => ({
      id, category, scene, tags, turns,
    }));
    if (byteSize(next) > SIZE_BUDGET_BYTES) break;
    take(c);
  }

  return picked.map(({ id, category, scene, tags, turns }) => ({ id, category, scene, tags, turns }));
}

function main(): void {
  const plainRecords = readJsonl(SOURCES.plainSeed).map((r) => ({
    ...r,
    meta: { ...r.meta, source: 'seed' },
  }));
  const structRecords = readJsonl(SOURCES.structSeed);

  // 事实拦截统计：哪些种子样本被 factGuard 剔掉了、分别命中哪条规则
  const factBlocked: Array<{ id: string; codes: string[] }> = [];
  for (const rec of plainRecords) {
    const codes = factViolationCodes(
      (rec.conversations ?? []).map((t) => t.value ?? '').join(' '),
    );
    if (codes.length) factBlocked.push({ id: rec.id ?? '-', codes });
  }
  const structByKey = new Map<string, RawRecord>();
  for (const rec of structRecords) {
    structByKey.set(normalizeId(rec.id, ''), rec);
  }

  const candidates = plainRecords
    .map((p) => buildCandidate(p, structByKey.get(normalizeId(p.id, ''))))
    .filter((c): c is Candidate => Boolean(c));
  const selected = selectCandidates(candidates);

  if (selected.length < TARGET_MIN) {
    console.error(
      `精选池只有 ${selected.length} 组，低于下限 ${TARGET_MIN}：疑似规则过严或种子语料被污染，请检查。`,
    );
    process.exitCode = 1;
    return;
  }

  const bytes = byteSize(selected);
  if (bytes > 300 * 1024) {
    console.error(`精选池体积 ${(bytes / 1024).toFixed(1)}KB 超过 300KB 上限。`);
    process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(selected)}\n`, 'utf-8');

  const waterCount = selected.filter((e) =>
    e.tags.some((t) => t === 'action:pass_water') ||
    e.turns.some((t) => /喝水|喝口水|喝点水|把水喝|水给你|递水/.test(t.assistant)),
  ).length;
  const byScene: Record<string, number> = {};
  const byAction: Record<string, number> = {};
  const byEmotion: Record<string, number> = {};
  for (const ex of selected) {
    byScene[ex.scene] = (byScene[ex.scene] ?? 0) + 1;
    for (const tag of ex.tags) {
      if (tag.startsWith('action:')) byAction[tag.slice(7)] = (byAction[tag.slice(7)] ?? 0) + 1;
      if (tag.startsWith('emotion:')) byEmotion[tag.slice(8)] = (byEmotion[tag.slice(8)] ?? 0) + 1;
    }
  }
  const audit = summarizeFindings(plainRecords as ShareLikeRecord[]);
  const manifest = {
    generatedAt: new Date().toISOString(),
    output: 'src/data/dynamicExamples.json',
    sizeBytes: bytes,
    sizeKb: Number((bytes / 1024).toFixed(1)),
    inputRecords: plainRecords.length,
    candidates: candidates.length,
    selected: selected.length,
    seedSelected: selected.filter((e) => e.tags.includes('seed')).length,
    waterSamples: waterCount,
    waterRatio: Number((waterCount / selected.length).toFixed(4)),
    checks: {
      withinTargetRange: selected.length >= TARGET_MIN && selected.length <= TARGET_MAX,
      noFactViolations: selected.every(
        (e) =>
          factViolationCodes(
            [e.id, ...e.turns.map((t) => `${t.user} ${t.assistant}`)].join(' '),
          ).length === 0,
      ),
      under300Kb: bytes < 300 * 1024,
      waterUnder10Pct: waterCount / selected.length < 0.1,
      allScenesCovered: Object.keys(byScene).length >= 10,
      emotionCoveredAtLeast6: Object.keys(byEmotion).length >= 6,
      noEmptyTurns: selected.every((e) => e.turns.length > 0 && e.turns.every((t) => t.user && t.assistant)),
    },
    factGuard: {
      rules: FACT_RULE_COUNT,
      blocked: factBlocked.length,
      blockedSamples: factBlocked.slice(0, 40),
    },
    qualityAuditInput: audit.byCode,
    byScene,
    byAction,
    byEmotion,
  };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');

  console.log('运行时精选池生成完成 → src/data/dynamicExamples.json');
  console.log(`  输入 ${plainRecords.length} 组 → 通过硬规则 ${candidates.length} 组 → 精选 ${selected.length} 组`);
  console.log(`  体积 ${manifest.sizeKb}KB（上限 300KB）`);
  console.log(`  种子 ${manifest.seedSelected} 组，喝水/pass_water ${waterCount} 组（${(manifest.waterRatio * 100).toFixed(1)}%，上限 10%）`);
  console.log(`  场景 ${Object.keys(byScene).length} 种，动作 ${Object.keys(byAction).length} 种，情绪 ${Object.keys(byEmotion).length} 种`);
  console.log(`  事实拦截：${FACT_RULE_COUNT} 条规则，剔除种子样本 ${factBlocked.length} 组`);
  console.log(`  原始语料质量命中：${Object.entries(audit.byCode).map(([k, v]) => `${k}=${v}`).join('  ')}`);
  console.log(`  校验：${Object.entries(manifest.checks).map(([k, v]) => `${k}=${v ? 'OK' : 'FAIL'}`).join('  ')}`);
  const failed = Object.entries(manifest.checks).filter(([, ok]) => !ok);
  if (failed.length) process.exitCode = 1;
}

const underVitest = Boolean(process.env.VITEST) || Boolean(process.env.VITEST_WORKER_ID);
if (!underVitest) void main();

export { TAG_RULES, buildCandidate, selectCandidates };
