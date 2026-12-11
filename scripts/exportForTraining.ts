/**
 * 训练导出：把清洗后的语料按 9:1 切成 train/val，并生成微调配置与说明。
 *
 *   npx vite-node scripts/exportForTraining.ts
 *   node scripts/exportForTraining.ts                      # 纯相对路径导入，node 可直跑
 *   npm run data:export -- --no-expanded                   # 只用种子集
 *   npm run data:export -- --val-ratio 0.1 --seed 20261210
 *
 * 产物（data/training/export/）：
 *   train.jsonl / val.jsonl                 ← structured（推荐：直接对齐 parseStructuredReply）
 *   plain/train.jsonl / plain/val.jsonl     ← 纯文本人设版
 *   dataset_info.json                       ← LLaMA-Factory 数据集注册
 *   qwen_lora_sft.yaml                      ← LoRA 微调配置模板
 *   README_TRAINING.md                      ← 注册方式 / 超参 / 接入 aiClient
 *   split_manifest.json                     ← 切分统计与校验结果
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRAIN_DIR = resolve(ROOT, 'data/training');
const EXPORT_DIR = resolve(TRAIN_DIR, 'export');

const SOURCES = {
  plainSeed: resolve(TRAIN_DIR, 'hackclaw_delta_plain.jsonl'),
  structSeed: resolve(TRAIN_DIR, 'hackclaw_delta_structured.jsonl'),
  plainExpanded: resolve(TRAIN_DIR, 'hackclaw_delta_plain_expanded.jsonl'),
  structExpanded: resolve(TRAIN_DIR, 'hackclaw_delta_structured_expanded.jsonl'),
};

interface RawRecord {
  id?: string;
  system?: string;
  conversations: Array<{ from: string; value: string }>;
  meta?: { category?: string; scene?: string; source?: string };
}

interface Group {
  key: string;
  category: string;
  source: string;
  plain?: string;
  structured?: string;
}

function readLines(path: string): string[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf-8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function parseLine(line: string, file: string, index: number): RawRecord {
  try {
    const parsed = JSON.parse(line) as RawRecord;
    if (!parsed || !Array.isArray(parsed.conversations)) {
      throw new Error('缺少 conversations');
    }
    return parsed;
  } catch (err) {
    throw new Error(`${file} 第 ${index + 1} 行无法解析：${(err as Error).message}`);
  }
}

/** 去掉 __structured / _plain / _struct 后缀，让同一组对话的两种格式落到同一个切分桶 */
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
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.split('=')[1];
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function collectGroups(includeExpanded: boolean): { groups: Group[]; warnings: string[] } {
  const groups = new Map<string, Group>();
  const warnings: string[] = [];

  const ingest = (path: string, kind: 'plain' | 'structured') => {
    const file = path.split('/').pop() ?? path;
    const lines = readLines(path);
    if (!lines.length) return;
    lines.forEach((line, i) => {
      const record = parseLine(line, file, i);
      const key = groupKeyOf(record.id, `${file}#${i}`);
      const existing = groups.get(key) ?? {
        key,
        category: record.meta?.category ?? '未分类',
        source: record.meta?.source ?? 'unknown',
      };
      existing[kind] = line;
      groups.set(key, existing);
    });
  };

  ingest(SOURCES.plainSeed, 'plain');
  ingest(SOURCES.structSeed, 'structured');
  if (includeExpanded) {
    ingest(SOURCES.plainExpanded, 'plain');
    ingest(SOURCES.structExpanded, 'structured');
  } else if (existsSync(SOURCES.plainExpanded)) {
    warnings.push('已按 --no-expanded 忽略扩增集');
  }

  for (const g of groups.values()) {
    if (g.plain && !g.structured) warnings.push(`仅 plain：${g.key}`);
    if (g.structured && !g.plain) warnings.push(`仅 structured：${g.key}`);
  }
  return { groups: [...groups.values()], warnings };
}

/** 按分类分层切分，保证每个分类在 train/val 里都有代表 */
function stratifiedSplit(groups: Group[], valRatio: number, seed: number) {
  const rng = mulberry32(seed);
  const byCategory = new Map<string, Group[]>();
  for (const g of groups) {
    const list = byCategory.get(g.category) ?? [];
    list.push(g);
    byCategory.set(g.category, list);
  }

  // 每类先洗牌，再按"最大余数法"分配验证集名额，保证总量精确逼近 valRatio
  const buckets = [...byCategory.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([category, list]) => {
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return { category, shuffled, quota: shuffled.length * valRatio, take: Math.floor(shuffled.length * valRatio) };
    });

  const targetVal = Math.max(1, Math.round(groups.length * valRatio));
  let remaining = targetVal - buckets.reduce((sum, b) => sum + b.take, 0);
  const byRemainder = [...buckets].sort((a, b) => (b.quota - b.take) - (a.quota - a.take));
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

  // 小数据兜底：总数够但验证集为空时，从最大的一类里挪一条
  if (val.length === 0 && train.length >= 10) {
    const biggest = new Map<string, Group[]>();
    for (const g of train) {
      const list = biggest.get(g.category) ?? [];
      list.push(g);
      biggest.set(g.category, list);
    }
    const [, list] = [...biggest.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    const moved = list.pop();
    if (moved) {
      train.splice(train.indexOf(moved), 1);
      val.push(moved);
    }
  }

  return { train, val };
}

function writeJsonl(path: string, lines: string[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, lines.length ? `${lines.join('\n')}\n` : '', 'utf-8');
}

function countOutcome(lines: string[]): number {
  let count = 0;
  for (const line of lines) {
    try {
      const record = JSON.parse(line) as RawRecord;
      if (
        record.conversations.some((t) => {
          if (t.from !== 'gpt') return false;
          try {
            return Boolean((JSON.parse(t.value) as { battle_outcome?: string }).battle_outcome);
          } catch {
            return false;
          }
        })
      ) {
        count += 1;
      }
    } catch {
      /* 已在解析阶段抛错 */
    }
  }
  return count;
}

function buildDatasetInfo() {
  return {
    hackclaw_delta_structured: {
      file_name: 'train.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags: { role_tag: 'from', content_tag: 'value', user_tag: 'human', assistant_tag: 'gpt' },
    },
    hackclaw_delta_structured_val: {
      file_name: 'val.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags: { role_tag: 'from', content_tag: 'value', user_tag: 'human', assistant_tag: 'gpt' },
    },
    hackclaw_delta_plain: {
      file_name: 'plain/train.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags: { role_tag: 'from', content_tag: 'value', user_tag: 'human', assistant_tag: 'gpt' },
    },
    hackclaw_delta_plain_val: {
      file_name: 'plain/val.jsonl',
      formatting: 'sharegpt',
      columns: { messages: 'conversations', system: 'system' },
      tags: { role_tag: 'from', content_tag: 'value', user_tag: 'human', assistant_tag: 'gpt' },
    },
  };
}

function buildYaml(modelName: string, epochs: number, learningRate: string) {
  return `# LLaMA-Factory LoRA SFT 配置模板（骇爪 / 三角洲行动）
# 用法：llamafactory-cli train data/training/export/qwen_lora_sft.yaml
# 数据集已在本目录 dataset_info.json 注册；dataset_dir 指向本目录即可。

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
lora_target: all

### dataset
dataset: hackclaw_delta_structured
eval_dataset: hackclaw_delta_structured_val
dataset_dir: data/training/export
template: qwen
cutoff_len: 2048
max_samples: 100000
overwrite_cache: true
preprocessing_num_workers: 8

### output
output_dir: saves/hackclaw_delta_lora
logging_steps: 10
save_steps: 200
plot_loss: true
overwrite_output_dir: true

### train
per_device_train_batch_size: 2
gradient_accumulation_steps: 8
learning_rate: ${learningRate}
num_train_epochs: ${epochs.toFixed(1)}
lr_scheduler_type: cosine
warmup_ratio: 0.05
bf16: true
ddp_timeout: 180000000

### eval
val_size: 0.0
per_device_eval_batch_size: 2
eval_strategy: steps
eval_steps: 200
`;
}

function buildReadme(stats: {
  total: number;
  train: number;
  val: number;
  valRatio: number;
  structuredTrain: number;
  structuredVal: number;
  outcomeTrain: number;
  outcomeVal: number;
  modelName: string;
  epochs: number;
  learningRate: string;
}) {
  return `# 骇爪（麦晓雯）微调说明

本目录由 \`scripts/exportForTraining.ts\` 生成，训练前请先跑一次：

\`\`\`bash
npm run data:export          # 重新切分并生成本目录全部文件
\`\`\`

## 1. 数据文件

| 文件 | 说明 |
| --- | --- |
| \`train.jsonl\` / \`val.jsonl\` | **推荐**：structured 版，gpt 值就是 \`parseStructuredReply\` 认的严格 JSON |
| \`plain/train.jsonl\` / \`plain/val.jsonl\` | 纯文本人设版（gpt 值是自然口语），适合只想要"说话风格"时用 |
| \`dataset_info.json\` | LLaMA-Factory 数据集注册表（已生成，直接可用） |
| \`qwen_lora_sft.yaml\` | LoRA 微调配置模板 |
| \`split_manifest.json\` | 本次切分的统计与校验结果 |

当前切分：共 ${stats.total} 组 → train ${stats.train} / val ${stats.val}（${(stats.valRatio * 100).toFixed(1)}%）。
structured 里带 \`battle_outcome\` 的样本：train ${stats.outcomeTrain} / val ${stats.outcomeVal}。

两种格式按 **同一组对话** 对齐切分（id 去掉 \`__structured\` / \`_plain\` 后缀作为桶键），
所以同一段对话不会在 structured 里进 train、在 plain 里进 val，避免串味。

## 2. 注册数据集（LLaMA-Factory）

\`dataset_info.json\` 已经写好，两种用法任选：

\`\`\`bash
# A. 直接把 dataset_dir 指到本目录
llamafactory-cli train data/training/export/qwen_lora_sft.yaml

# B. 手动合并到 LLaMA-Factory 自己的 data/dataset_info.json
cat data/training/export/dataset_info.json >> LLaMA-Factory/data/dataset_info.json
\`\`\`

ShareGPT 字段映射：\`conversations\` → messages，\`from\` → role，\`value\` → content，
\`human\` / \`gpt\` 为角色标签，\`system\` 字段作为系统提示。

## 3. 推荐超参

小数据集（几百到两千组）最怕过拟合，建议：

| 项 | 建议值 | 说明 |
| --- | --- | --- |
| 学习率 | \`${stats.learningRate}\` | LoRA 常用 5e-5 ~ 2e-4；数据越少越靠下限 |
| epoch | **${stats.epochs}** | 2~3 轮即可；看 val loss 抬头就停 |
| batch | 2 × grad_accum 8 | 等效 16，显存紧张就降 per_device |
| lora_rank / alpha | 16 / 32 | 想学"格式协议"其实 rank 8 都够 |
| cutoff_len | 2048 | 单条样本远小于它，够用 |
| lr_scheduler | cosine + warmup 0.05 | 稳定收敛 |

模型换 3B/7B/8B 只需改 \`model_name_or_path\`，例如 \`Qwen/Qwen2.5-3B-Instruct\`、\`Qwen/Qwen3-8B\`。
\`template: qwen\` 对 Qwen 系列通用；换别的模型记得同步改 template。

### Unsloth（更省显存）

\`\`\`python
from unsloth import FastLanguageModel
from datasets import load_dataset

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="Qwen/Qwen2.5-7B-Instruct", load_in_4bit=True, max_seq_length=2048
)
model = FastLanguageModel.get_peft_model(model, r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear")

ds = load_dataset("json", data_files={
    "train": "data/training/export/train.jsonl",
    "validation": "data/training/export/val.jsonl",
})
# 用 tokenizer.apply_chat_template 把 system + conversations 转成 text 后再 SFTTrainer
\`\`\`

## 4. 训练后接入 \`shared/aiClient.ts\`

\`aiClient\` 走的是 **OpenAI 兼容** \`{llmBaseUrl}/chat/completions\`，Bearer 鉴权，
请求体固定带 \`temperature 0.8\`、\`presence_penalty 0.45\`、\`max_tokens 480\`。
所以本地起一个 OpenAI 兼容端点就能直接用，**不用改代码**。

### 方式一：Ollama

\`\`\`bash
# 1) 基座模型 + LoRA 适配器
cat > Modelfile <<'EOF'
FROM qwen2.5:7b-instruct
ADAPTER ./saves/hackclaw_delta_lora
PARAMETER temperature 0.8
EOF
ollama create hackclaw -f Modelfile
ollama serve
\`\`\`

设置里填：

| 字段 | 值 |
| --- | --- |
| \`llmBaseUrl\` | \`http://127.0.0.1:11434/v1\` |
| \`llmApiKey\` | \`ollama\`（占位，Ollama 不校验） |
| \`llmModel\` | \`hackclaw\` |

### 方式二：vLLM

\`\`\`bash
vllm serve Qwen/Qwen2.5-7B-Instruct \\
  --enable-lora --lora-modules hackclaw=./saves/hackclaw_delta_lora \\
  --max-model-len 4096 --port 8000
\`\`\`

| 字段 | 值 |
| --- | --- |
| \`llmBaseUrl\` | \`http://127.0.0.1:8000/v1\` |
| \`llmApiKey\` | \`EMPTY\` |
| \`llmModel\` | \`hackclaw\` |

### 注意事项

1. **密钥优先级**：\`resolveEffectiveLlmConfig\` 先看设置里的 \`llmApiKey\`，再看环境变量
   \`TOKENHUB_API_KEY\` / \`HY4_API_KEY\`；本地端点只要 \`llmApiKey\` 非空即可，别把云端 key 留着。
2. **\`thinking\` 字段**：\`disableThinking\` 不为 false 时会带 \`thinking: { type: "disabled" }\`。
   部分本地端点对未知字段返回 400，遇到就在设置里关掉"关闭思考"（即 \`disableThinking=false\`）。
3. **JSON 协议别退化**：微调后先打一发冒烟测试，确认第一个字符是 \`{\`：

\`\`\`bash
curl -s http://127.0.0.1:11434/v1/chat/completions -H 'Content-Type: application/json' \\
  -d '{"model":"hackclaw","temperature":0.8,"messages":[
    {"role":"system","content":"你是麦晓雯（骇爪），G.T.I. 加密战备频道里的搭档。只输出 JSON：{\\"noise_tier\\":\\"...\\",\\"emotion\\":\\"...\\",\\"action_id\\":\\"...\\",\\"text\\":\\"...\\",\\"need_tts\\":true}"},
    {"role":"user","content":"来了来了，刚上线"}]}'
\`\`\`

4. 端到端回归：把设置切到本地端点后正常聊两句，确认 \`orchestrator\` 的
   \`parseStructuredReply\` 能拿到 \`text/emotion/action_id\`，TTS 与立绘动作照常驱动。
`;
}

function main() {
  const seed = Number(argValue('seed', '20261210')) || 20261210;
  const valRatio = Number(argValue('val-ratio', '0.1'));
  const includeExpanded = !hasFlag('no-expanded');
  const modelName = argValue('model', 'Qwen/Qwen2.5-7B-Instruct');
  const epochs = Number(argValue('epochs', '3')) || 3;
  const learningRate = argValue('lr', '1.0e-4');

  if (!(valRatio > 0 && valRatio < 0.5)) {
    console.error(`--val-ratio 需在 (0, 0.5) 之间，当前 ${valRatio}`);
    process.exitCode = 1;
    return;
  }

  const { groups, warnings } = collectGroups(includeExpanded);
  if (!groups.length) {
    console.error('没有可导出的语料，请先运行 npm run data:build');
    process.exitCode = 1;
    return;
  }

  const { train, val } = stratifiedSplit(groups, valRatio, seed);

  const structTrain = train.map((g) => g.structured).filter((l): l is string => Boolean(l));
  const structVal = val.map((g) => g.structured).filter((l): l is string => Boolean(l));
  const plainTrain = train.map((g) => g.plain).filter((l): l is string => Boolean(l));
  const plainVal = val.map((g) => g.plain).filter((l): l is string => Boolean(l));

  mkdirSync(EXPORT_DIR, { recursive: true });
  writeJsonl(resolve(EXPORT_DIR, 'train.jsonl'), structTrain);
  writeJsonl(resolve(EXPORT_DIR, 'val.jsonl'), structVal);
  writeJsonl(resolve(EXPORT_DIR, 'plain/train.jsonl'), plainTrain);
  writeJsonl(resolve(EXPORT_DIR, 'plain/val.jsonl'), plainVal);
  writeFileSync(resolve(EXPORT_DIR, 'dataset_info.json'), `${JSON.stringify(buildDatasetInfo(), null, 2)}\n`, 'utf-8');
  writeFileSync(resolve(EXPORT_DIR, 'qwen_lora_sft.yaml'), buildYaml(modelName, epochs, learningRate), 'utf-8');

  // ---- 校验 ----
  const trainKeys = new Set(train.map((g) => g.key));
  const valKeys = new Set(val.map((g) => g.key));
  const overlap = [...valKeys].filter((k) => trainKeys.has(k));
  const actualRatio = groups.length ? val.length / groups.length : 0;
  const outcomeTrain = countOutcome(structTrain);
  const outcomeVal = countOutcome(structVal);

  const checks = {
    noOverlap: overlap.length === 0,
    countsMatch: train.length + val.length === groups.length,
    valNotEmpty: val.length > 0,
    ratioClose: Math.abs(actualRatio - valRatio) <= 0.02,
    structuredMirrorsPlain: structTrain.length === plainTrain.length && structVal.length === plainVal.length,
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
    structured: {
      train: structTrain.length,
      val: structVal.length,
      battleOutcomeTrain: outcomeTrain,
      battleOutcomeVal: outcomeVal,
    },
    plain: { train: plainTrain.length, val: plainVal.length },
    byCategory: [...new Set(groups.map((g) => g.category))].sort().map((category) => ({
      category,
      train: train.filter((g) => g.category === category).length,
      val: val.filter((g) => g.category === category).length,
    })),
    checks,
    warnings: [...new Set(warnings)].slice(0, 20),
  };
  writeFileSync(resolve(EXPORT_DIR, 'split_manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');

  writeFileSync(
    resolve(EXPORT_DIR, 'README_TRAINING.md'),
    buildReadme({
      total: groups.length,
      train: train.length,
      val: val.length,
      valRatio: actualRatio,
      structuredTrain: structTrain.length,
      structuredVal: structVal.length,
      outcomeTrain,
      outcomeVal,
      modelName,
      epochs,
      learningRate,
    }),
    'utf-8',
  );

  console.log('导出完成 → data/training/export/');
  console.log(`  样本组     : ${groups.length}（种子 + ${includeExpanded ? '扩增集' : '不含扩增集'}）`);
  console.log(`  切分       : train ${train.length} / val ${val.length}（${(actualRatio * 100).toFixed(1)}%，目标 ${(valRatio * 100).toFixed(0)}%）`);
  console.log(`  structured : train ${structTrain.length} / val ${structVal.length}，带 battle_outcome ${outcomeTrain}+${outcomeVal}`);
  console.log(`  plain      : train ${plainTrain.length} / val ${plainVal.length}`);
  console.log('  分类分布   :');
  for (const row of manifest.byCategory) {
    console.log(`    ${row.category.padEnd(8, '　')} train ${String(row.train).padStart(4)}  val ${String(row.val).padStart(3)}`);
  }
  console.log(`  校验       : ${Object.entries(checks).map(([k, v]) => `${k}=${v ? 'OK' : 'FAIL'}`).join('  ')}`);
  if (manifest.warnings.length) {
    console.log(`  提示       : ${manifest.warnings.slice(0, 5).join('；')}${manifest.warnings.length > 5 ? ' ……' : ''}`);
  }

  const failed = Object.entries(checks).filter(([, ok]) => !ok);
  if (failed.length) {
    console.error(`切分校验失败：${failed.map(([k]) => k).join(', ')}`);
    process.exitCode = 1;
  }
}

// 只有被当作入口执行时才跑主流程；被测试 import 时不执行（vitest 下 argv[1] 不可靠，改用环境判定）
const underVitest = Boolean(process.env.VITEST) || Boolean(process.env.VITEST_WORKER_ID);
if (!underVitest) {
  main();
}

export { stratifiedSplit, collectGroups };
