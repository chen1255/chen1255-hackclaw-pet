# 骇爪（麦晓雯）微调说明

本目录由 `scripts/exportForTraining.ts` 生成，训练前请先跑一次：

```bash
npm run data:export          # 重新切分并生成本目录全部文件
```

## 1. 数据文件

| 文件 | 说明 |
| --- | --- |
| `train.jsonl` / `val.jsonl` | **推荐**：structured 版，gpt 值就是 `parseStructuredReply` 认的严格 JSON |
| `plain/train.jsonl` / `plain/val.jsonl` | 纯文本人设版（gpt 值是自然口语），适合只想要"说话风格"时用 |
| `dataset_info.json` | LLaMA-Factory 数据集注册表（已生成，直接可用） |
| `qwen_lora_sft.yaml` | LoRA 微调配置模板 |
| `split_manifest.json` | 本次切分的统计与校验结果 |

当前切分：共 699 组 → train 629 / val 70（10.0%）。
structured 里带 `battle_outcome` 的样本：train 123 / val 15。

两种格式按 **同一组对话** 对齐切分（id 去掉 `__structured` / `_plain` 后缀作为桶键），
所以同一段对话不会在 structured 里进 train、在 plain 里进 val，避免串味。

## 2. 注册数据集（LLaMA-Factory）

`dataset_info.json` 已经写好，两种用法任选：

```bash
# A. 直接把 dataset_dir 指到本目录
llamafactory-cli train data/training/export/qwen_lora_sft.yaml

# B. 手动合并到 LLaMA-Factory 自己的 data/dataset_info.json
cat data/training/export/dataset_info.json >> LLaMA-Factory/data/dataset_info.json
```

ShareGPT 字段映射：`conversations` → messages，`from` → role，`value` → content，
`human` / `gpt` 为角色标签，`system` 字段作为系统提示。

## 3. 推荐超参

小数据集（几百到两千组）最怕过拟合，建议：

| 项 | 建议值 | 说明 |
| --- | --- | --- |
| 学习率 | `1.0e-4` | LoRA 常用 5e-5 ~ 2e-4；数据越少越靠下限 |
| epoch | **3** | 2~3 轮即可；看 val loss 抬头就停 |
| batch | 2 × grad_accum 8 | 等效 16，显存紧张就降 per_device |
| lora_rank / alpha | 16 / 32 | 想学"格式协议"其实 rank 8 都够 |
| cutoff_len | 2048 | 单条样本远小于它，够用 |
| lr_scheduler | cosine + warmup 0.05 | 稳定收敛 |

模型换 3B/7B/8B 只需改 `model_name_or_path`，例如 `Qwen/Qwen2.5-3B-Instruct`、`Qwen/Qwen3-8B`。
`template: qwen` 对 Qwen 系列通用；换别的模型记得同步改 template。

### Unsloth（更省显存）

```python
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
```

## 4. 训练后接入 `shared/aiClient.ts`

`aiClient` 走的是 **OpenAI 兼容** `{llmBaseUrl}/chat/completions`，Bearer 鉴权，
请求体固定带 `temperature 0.8`、`presence_penalty 0.45`、`max_tokens 480`。
所以本地起一个 OpenAI 兼容端点就能直接用，**不用改代码**。

### 方式一：Ollama

```bash
# 1) 基座模型 + LoRA 适配器
cat > Modelfile <<'EOF'
FROM qwen2.5:7b-instruct
ADAPTER ./saves/hackclaw_delta_lora
PARAMETER temperature 0.8
EOF
ollama create hackclaw -f Modelfile
ollama serve
```

设置里填：

| 字段 | 值 |
| --- | --- |
| `llmBaseUrl` | `http://127.0.0.1:11434/v1` |
| `llmApiKey` | `ollama`（占位，Ollama 不校验） |
| `llmModel` | `hackclaw` |

### 方式二：vLLM

```bash
vllm serve Qwen/Qwen2.5-7B-Instruct \
  --enable-lora --lora-modules hackclaw=./saves/hackclaw_delta_lora \
  --max-model-len 4096 --port 8000
```

| 字段 | 值 |
| --- | --- |
| `llmBaseUrl` | `http://127.0.0.1:8000/v1` |
| `llmApiKey` | `EMPTY` |
| `llmModel` | `hackclaw` |

### 注意事项

1. **密钥优先级**：`resolveEffectiveLlmConfig` 先看设置里的 `llmApiKey`，再看环境变量
   `TOKENHUB_API_KEY` / `HY4_API_KEY`；本地端点只要 `llmApiKey` 非空即可，别把云端 key 留着。
2. **`thinking` 字段**：`disableThinking` 不为 false 时会带 `thinking: { type: "disabled" }`。
   部分本地端点对未知字段返回 400，遇到就在设置里关掉"关闭思考"（即 `disableThinking=false`）。
3. **JSON 协议别退化**：微调后先打一发冒烟测试，确认第一个字符是 `{`：

```bash
curl -s http://127.0.0.1:11434/v1/chat/completions -H 'Content-Type: application/json' \
  -d '{"model":"hackclaw","temperature":0.8,"messages":[
    {"role":"system","content":"你是麦晓雯（骇爪），G.T.I. 加密战备频道里的搭档。只输出 JSON：{\"noise_tier\":\"...\",\"emotion\":\"...\",\"action_id\":\"...\",\"text\":\"...\",\"need_tts\":true}"},
    {"role":"user","content":"来了来了，刚上线"}]}'
```

4. 端到端回归：把设置切到本地端点后正常聊两句，确认 `orchestrator` 的
   `parseStructuredReply` 能拿到 `text/emotion/action_id`，TTS 与立绘动作照常驱动。
