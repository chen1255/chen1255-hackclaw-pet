/**
 * 云端微调导出：从校验通过的语料生成两套平台友好格式。
 *   - OpenAI messages JSONL：可直接上传阿里云百炼 DashScope / 腾讯云 TI-ONE 做一键 LoRA 精调
 *   - LLaMA-Factory ShareGPT JSONL + dataset_info.json + hy_v4_flash_lora_sft.yaml
 *
 * 用法：
 *   npm run data:export            # 本地 + 云端一起导出
 *   npm run data:export:cloud      # 只导出云端格式
 *   npx vite-node scripts/exportCloudTraining.ts --val-ratio 0.1 --seed 20261210
 *
 * 注意：只使用 structured 语料（gpt 值是严格 JSON 字符串），
 *       这样微调后的模型会直接输出 orchestrator.parseStructuredReply 能解析的协议。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRAIN_DIR = resolve(ROOT, 'data/training');
const CLOUD_DIR = resolve(TRAIN_DIR, 'cloud');

const SOURCES = {
  structSeed: resolve(TRAIN_DIR, 'hackclaw_delta_structured.jsonl'),
  structExpanded: resolve(TRAIN_DIR, 'hackclaw_delta_structured_expanded.jsonl'),
};

const VALID_TIERS = new Set(['S1_combat_brief', 'S2_loot_highlight', 'S3_settlement', 'S4_lobby_chat']);
const VALID_EMOTIONS = new Set([
  'energetic', 'smug', 'excited', 'quiet', 'happy', 'ecstatic', 'sad',
  'worried', 'empathetic', 'caring', 'sleepy', 'bored', 'annoyed', 'expectant',
]);
const VALID_ACTIONS = new Set([
  'wave', 'decode', 'headphones', 'corner_hide', 'cheer_coins', 'takeoff', 'hold_head',
  'pass_water', 'empty_pockets', 'stretch', 'yawn', 'spin_dagger_sleep', 'dodge', 'unbox',
]);

interface RawTurn {
  from: string;
  value: string;
}

interface RawRecord {
  id?: string;
  system?: string;
  conversations: RawTurn[];
  meta?: { category?: string; scene?: string; source?: string; battle_outcome?: string };
}

interface Group {
  key: string;
  category: string;
  source: string;
  line: string;
}

function readLines(path: string): string[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf-8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** 只接收严格 JSON 协议行；坏行直接跳过并计数，不把脏数据送进训练集 */
function parseStructuredLine(line: string, file: string, index: number): RawRecord | null {
  let record: RawRecord;
  try {
    record = JSON.parse(line) as RawRecord;
  } catch (err) {
    console.warn(`${file} 第 ${index + 1} 行 JSON 语法错误，已跳过：${(err as Error).message}`);
    return null;
  }
  if (!record || !Array.isArray(record.conversations) || !record.conversations.length) {
    console.warn(`${file} 第 ${index + 1} 行缺少 conversations，已跳过`);
    return null;
  }
  const turns = record.conversations;
  if (turns[0]?.from !== 'human' || turns.length % 2 !== 0) {
    console.warn(`${file} 第 ${index + 1} 行对话必须 human 开头且成对，已跳过`);
    return null;
  }
  for (let i = 1; i < turns.length; i += 2) {
    if (turns[i].from !== 'gpt') {
      console.warn(`${file} 第 ${index + 1} 行第 ${i + 1} 条不是 gpt，已跳过`);
      return null;
    }
    try {
      const obj = JSON.parse(turns[i].value) as Record<string, unknown>;
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not object');
      if (!VALID_TIERS.has(String(obj.noise_tier))) throw new Error('noise_tier 非法');
      if (!VALID_EMOTIONS.has(String(obj.emotion))) throw new Error('emotion 非法');
      if (!VALID_ACTIONS.has(String(obj.action_id))) throw new Error('action_id 非法');
      if (typeof obj.text !== 'string' || !obj.text.trim()) throw new Error('text 为空');
      if (typeof obj.need_tts !== 'boolean') throw new Error('need_tts 非布尔');
      if (turns[i].value.trim()[0] !== '{') throw new Error('gpt 不是以 { 开头的严格 JSON');
    } catch (err) {
      console.warn(`${file} 第 ${index + 1} 行协议校验失败，已跳过：${(err as Error).message}`);
      return null;
    }
  }
  return record;
}

/** 去掉 __structured / _struct / _plain 后缀，让同一组对话的两份格式进同一个切分桶 */
export function groupKeyOf(id: string | undefined, fallback: string): string {
  if (!id) return fallback;
  return id.replace(/__(?:structured)$/, '').replace(/_(?:plain|struct)$/, '');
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

function argValue(name: string, fallback: string): string {
  const eq = process.argv.find((arg) => arg.startsWith(`--${name}=`));
  if (eq) return eq.split('=')[1];
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function collectGroups(includeExpanded: boolean): { groups: Group[]; skipped: number } {
  const groups = new Map<string, Group>();
  let skipped = 0;
  const ingest = (path: string) => {
    const file = path.split('/').pop() ?? path;
    readLines(path).forEach((line, i) => {
      const record = parseStructuredLine(line, file, i);
      if (!record) {
        skipped += 1;
        return;
      }
      const key = groupKeyOf(record.id, `${file}#${i}`);
      if (groups.has(key)) return; // 种子与扩增集若有重复 id，优先保留先读到的
      groups.set(key, {
        key,
        category: record.meta?.category ?? '未分类',
        source: record.meta?.source ?? 'unknown',
        line,
      });
    });
  };

  ingest(SOURCES.structSeed);
  if (includeExpanded) ingest(SOURCES.structExpanded);
  return { groups: [...groups.values()], skipped };
}

/** 按分类分层 + 最大余数法切分，保证比例精确且同类都进验证集 */
export function stratifiedSplit(groups: Group[], valRatio: number, seed: number) {
  const rng = mulberry32(seed);
  const byCategory = new Map<string, Group[]>();
  for (const group of groups) {
    const list = byCategory.get(group.category) ?? [];
    list.push(group);
    byCategory.set(group.category, list);
  }

  const buckets = [...byCategory.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([category, list]) => {
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return {
        category,
        shuffled,
        quota: shuffled.length * valRatio,
        take: Math.floor(shuffled.length * valRatio),
      };
    });

  const targetVal = Math.max(1, Math.round(groups.length * valRatio));
  let remaining = targetVal - buckets.reduce((sum, bucket) => sum + bucket.take, 0);
  const byRemainder = [...buckets].sort(
    (a, b) => b.quota - b.take - (a.quota - a.take),
  );
  let cursor = 0;
  while (remaining > 0 && buckets.length) {
    const bucket = byRemainder[cursor % byRemainder.length];
    if (bucket.take < bucket.shuffled.length) {
      bucket.take += 1;
      remaining -= 1;
    }
    cursor += 1;
    if (cursor > buckets.length * 4) break;
  }
  while (remaining < 0) {
    const bucket = [...buckets].sort((a, b) => b.take - a.take)[0];
    if (!bucket || bucket.take <= 0) break;
    bucket.take -= 1;
    remaining += 1;
  }

  const train: Group[] = [];
  const val: Group[] = [];
  for (const bucket of buckets) {
    val.push(...bucket.shuffled.slice(0, bucket.take));
    train.push(...bucket.shuffled.slice(bucket.take));
  }
  return { train, val };
}

/** OpenAI messages 格式：system + 严格交替的 user / assistant（assistant 值就是协议 JSON 字符串） */
function toMessages(line: string): string {
  const record = JSON.parse(line) as RawRecord;
  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: record.system ?? '' },
  ];
  for (const turn of record.conversations) {
    messages.push({
      role: turn.from === 'gpt' ? 'assistant' : 'user',
      content: turn.value,
    });
  }
  return JSON.stringify({ messages });
}

function writeJsonl(path: string, lines: string[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, lines.length ? `${lines.join('\n')}\n` : '', 'utf-8');
}

function buildDatasetInfo() {
  const tags = {
    role_tag: 'from',
    content_tag: 'value',
    user_tag: 'human',
    assistant_tag: 'gpt',
  };
  return {
    hackclaw_delta_cloud_train: {
      file_name: 'train_sharegpt.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags,
    },
    hackclaw_delta_cloud_val: {
      file_name: 'val_sharegpt.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags,
    },
    hackclaw_delta_cloud_messages: {
      file_name: 'train_messages.jsonl',
      formatting: 'openai',
      columns: { messages: 'messages' },
    },
  };
}

function buildYaml(modelName: string, epochs: number, learningRate: string) {
  return `# 骇爪 / 三角洲行动 LoRA SFT 云端精调模板
# 与 Tencent-Hunyuan/Hy4-flash 官方 hy_v4_flash_lora_sft.yaml 用法一致：
# 只把 dataset / dataset_dir 换成本目录注册的数据集，其余超参按官方模板对齐。
# 用法：llamafactory-cli train data/training/cloud/hy_v4_flash_lora_sft.yaml

### model
model_name_or_path: ${modelName}
trust_remote_code: true

### method
stage: sft
do_train: true
finetuning_type: lora
lora_rank: 16
lora_alpha: 32
lora_dropout: 0.05
lora_target: q_proj,k_proj,v_proj,o_proj,gate_proj,up_proj,down_proj

### dataset
dataset: hackclaw_delta_cloud_train
eval_dataset: hackclaw_delta_cloud_val
dataset_dir: data/training/cloud
template: ${modelName.includes('hy') || modelName.includes('Hy') ? 'hy4' : 'qwen'}
cutoff_len: 2048
max_samples: null
overwrite_cache: true
preprocessing_num_workers: 4

### output
output_dir: saves/hackclaw-hy4-lora
logging_steps: 10
save_steps: 200
eval_steps: 200
plot_loss: true
overwrite_output_dir: true

### train
per_device_train_batch_size: 1
gradient_accumulation_steps: 8
learning_rate: ${learningRate}
num_train_epochs: ${epochs}
lr_scheduler_type: cosine
warmup_ratio: 0.1
bf16: true
gradient_checkpointing: true
report_to: none
`;
}

function buildReadme(stats: {
  total: number;
  train: number;
  val: number;
  ratio: number;
  messagesTrain: number;
}): string {
  return `# 云端语料扩增与 LoRA 精调

本目录由 \`npm run data:export:cloud\` 生成，训练集只使用 \`hackclaw_delta_structured.jsonl\`
（assistant 内容是严格 JSON 字符串），微调后模型可直接被
\`orchestrator.parseStructuredReply\` 解析，TTS / emotion / action_id / 战报解析不退化。

## 当前导出

- 样本组：${stats.total}（train ${stats.train} / val ${stats.val}）
- 验证集占比：${(stats.ratio * 100).toFixed(1)}%（目标 10%）
- \`train_messages.jsonl\` / \`val_messages.jsonl\`：OpenAI messages 格式，共 ${stats.messagesTrain} 条训练样本
- \`train_sharegpt.jsonl\` / \`val_sharegpt.jsonl\`：LLaMA-Factory ShareGPT 格式
- \`dataset_info.json\`：已注册上面两套数据，\`dataset_dir\` 指向本目录
- \`hy_v4_flash_lora_sft.yaml\`：LoRA 配置模板，与官方 \`hy_v4_flash_lora_sft.yaml\` 用法一致

## 1. 用 hy4-flash 刷满语料

\`\`\`bash
# 先看抽样计划与合成提示词（不会发请求、不会写文件）
npm run data:validate -- --expand --target 600 --dry-run

# 正式合成（默认走 shared/aiClient.ts 的 hy4-flash / tokenhub 端点）
HY4_API_KEY=sk-xxx npm run data:validate -- --expand --target 600
\`\`\`

- 默认 base URL：\`https://tokenhub.tencentmaas.com/v1\`；可用 \`HY4_BASE_URL\` 覆盖。
- 默认模型：\`hy4-flash\`；可用 \`HY4_MODEL\` 覆盖。
- 每批产物追加写入 \`data/training/hackclaw_delta_*_expanded.jsonl\`，
  同目录 \`.expand_state.json\` 记录进度；中断后重跑同一命令自动续跑，
  要推倒重来加 \`--fresh\`。
- 合成结果会过 5 字开场白前缀去重、字符二元组相似度、AI 套话拦截、禁用词与
  \`parseStructuredReply\` 严格 JSON 校验；不合规自动丢弃并按不同弧线/词条重试。
- 每组多轮对话按情境卡的 \`emotionArc\` / \`actionArc\` 逐轮切换情绪与动作，
  不会整组复读同一个 \`action_id\`。
- 扩增完成后重新导出：\`npm run data:export\`（本地 + 云端一起刷新）。

## 2. 上传云端精调

**阿里云百炼 DashScope / 腾讯云 TI-ONE**：

1. 上传本目录的 \`train_messages.jsonl\`（可选同时上传 \`val_messages.jsonl\` 做评估）。
2. 选择基座模型 \`hy4-flash\`（或 Hunyuan / Qwen 兼容基座），精调方式选 LoRA。
3. 训练完成后平台会给出专属模型 ID / endpoint，把它填回项目即可。

LLaMA-Factory 本地/云端训练：

\`\`\`bash
llamafactory-cli train data/training/cloud/hy_v4_flash_lora_sft.yaml
\`\`\`

小数据集建议 **2–3 epoch**、lr \`1e-4\`、cosine + warmup，防止过拟合。

## 3. 把专属模型接回 shared/aiClient.ts

项目设置里有三个字段决定请求目标（\`shared/types.ts\` 的 \`UserSettings\`）：

| 字段 | 说明 | 示例 |
| --- | --- | --- |
| \`llmBaseUrl\` | OpenAI 兼容端点，末尾 \`/v1\` | \`http://127.0.0.1:11434/v1\`（Ollama）或云端 endpoint |
| \`llmApiKey\` | 云端 key；本地端点填任意占位串 | \`sk-xxx\` / \`ollama\` |
| \`llmModel\` | 平台返回的专属模型 ID | \`ft:hackclaw:xxx\` |

可在桌宠设置面板直接改，或改 \`src/services/defaults.ts\` 的 \`DEFAULT_SETTINGS\`。
\`resolveEffectiveLlmConfig\` 会把 \`{llmBaseUrl}/chat/completions\` 作为请求地址；
vLLM 部署 LoRA 时用 \`--enable-lora --lora-modules <名字>=<适配器路径>\`，再把名字填进 \`llmModel\`。

> 注意：客户端会带 \`thinking:{type:'disabled'}\`，某些本地端点可能返回 400。
> 若遇到该错误，用兼容层去掉该字段，或把 \`disableThinking\` 关掉。

冒烟测试：找个问题问桌宠，确认回复第一个字符就是 \`{\`，
且 \`noise_tier / emotion / action_id / text / need_tts\` 五个字段齐全。
`;
}

function main() {
  const seed = Number(argValue('seed', '20261210')) || 20261210;
  const valRatio = Number(argValue('val-ratio', '0.1'));
  const includeExpanded = !hasFlag('no-expanded');
  const modelName = argValue('model', 'Tencent-Hunyuan/Hy4-flash');
  const epochs = Number(argValue('epochs', '3')) || 3;
  const learningRate = argValue('lr', '1.0e-4');

  if (!(valRatio > 0 && valRatio < 0.5)) {
    console.error(`--val-ratio 需在 (0, 0.5) 之间，当前 ${valRatio}`);
    process.exitCode = 1;
    return;
  }

  const { groups, skipped } = collectGroups(includeExpanded);
  if (!groups.length) {
    console.error('没有可导出的语料，请先运行 npm run data:build');
    process.exitCode = 1;
    return;
  }

  const { train, val } = stratifiedSplit(groups, valRatio, seed);
  const trainLines = train.map((group) => group.line);
  const valLines = val.map((group) => group.line);

  mkdirSync(CLOUD_DIR, { recursive: true });
  writeJsonl(resolve(CLOUD_DIR, 'train_sharegpt.jsonl'), trainLines);
  writeJsonl(resolve(CLOUD_DIR, 'val_sharegpt.jsonl'), valLines);
  writeJsonl(resolve(CLOUD_DIR, 'train_messages.jsonl'), trainLines.map(toMessages));
  writeJsonl(resolve(CLOUD_DIR, 'val_messages.jsonl'), valLines.map(toMessages));
  writeFileSync(
    resolve(CLOUD_DIR, 'dataset_info.json'),
    `${JSON.stringify(buildDatasetInfo(), null, 2)}\n`,
    'utf-8',
  );
  writeFileSync(resolve(CLOUD_DIR, 'hy_v4_flash_lora_sft.yaml'), buildYaml(modelName, epochs, learningRate), 'utf-8');

  const trainKeys = new Set(train.map((group) => group.key));
  const overlap = val.filter((group) => trainKeys.has(group.key));
  const actualRatio = val.length / groups.length;
  const checks = {
    noOverlap: overlap.length === 0,
    countsMatch: train.length + val.length === groups.length,
    valNotEmpty: val.length > 0,
    ratioClose: Math.abs(actualRatio - valRatio) <= 0.02,
    messagesMirrorSharegpt:
      readLines(resolve(CLOUD_DIR, 'train_messages.jsonl')).length === trainLines.length &&
      readLines(resolve(CLOUD_DIR, 'val_messages.jsonl')).length === valLines.length,
  };

  const manifest = {
    generatedAt: new Date().toISOString(),
    seed,
    valRatio,
    includeExpanded,
    total: groups.length,
    train: train.length,
    val: val.length,
    actualValRatio: Number(actualRatio.toFixed(4)),
    skippedInvalidLines: skipped,
    byCategory: [...new Set(groups.map((group) => group.category))].sort().map((category) => ({
      category,
      train: train.filter((group) => group.category === category).length,
      val: val.filter((group) => group.category === category).length,
    })),
    checks,
  };
  writeFileSync(
    resolve(CLOUD_DIR, 'split_manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf-8',
  );
  writeFileSync(
    resolve(CLOUD_DIR, 'README.md'),
    buildReadme({
      total: groups.length,
      train: train.length,
      val: val.length,
      ratio: actualRatio,
      messagesTrain: trainLines.length,
    }),
    'utf-8',
  );

  console.log('云端导出完成 → data/training/cloud/');
  console.log(`  样本组     : ${groups.length}（跳过非法行 ${skipped}）`);
  console.log(`  切分       : train ${train.length} / val ${val.length}（${(actualRatio * 100).toFixed(1)}%）`);
  console.log('  产物       : train/val_messages.jsonl + train/val_sharegpt.jsonl + dataset_info.json + hy_v4_flash_lora_sft.yaml + README.md');
  console.log(`  校验       : ${Object.entries(checks).map(([key, ok]) => `${key}=${ok ? 'OK' : 'FAIL'}`).join('  ')}`);

  const failed = Object.entries(checks).filter(([, ok]) => !ok);
  if (failed.length) {
    console.error(`导出校验失败：${failed.map(([key]) => key).join(', ')}`);
    process.exitCode = 1;
  }
}

// 被测试 import 时不执行主流程；vitest 下 argv[1] 不可靠，改用环境判定
const underVitest = Boolean(process.env.VITEST) || Boolean(process.env.VITEST_WORKER_ID);
if (!underVitest) {
  main();
}

export { collectGroups, toMessages };
