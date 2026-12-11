# 云端语料扩增与 LoRA 精调

本目录由 `npm run data:export:cloud` 生成，训练集只使用 `hackclaw_delta_structured.jsonl`
（assistant 内容是严格 JSON 字符串），微调后模型可直接被
`orchestrator.parseStructuredReply` 解析，TTS / emotion / action_id / 战报解析不退化。

## 当前导出

- 样本组：699（train 629 / val 70）
- 验证集占比：10.0%（目标 10%）
- `train_messages.jsonl` / `val_messages.jsonl`：OpenAI messages 格式，共 629 条训练样本
- `train_sharegpt.jsonl` / `val_sharegpt.jsonl`：LLaMA-Factory ShareGPT 格式
- `dataset_info.json`：已注册上面两套数据，`dataset_dir` 指向本目录
- `hy_v4_flash_lora_sft.yaml`：LoRA 配置模板，与官方 `hy_v4_flash_lora_sft.yaml` 用法一致

## 1. 用 hy4-flash 刷满语料

```bash
# 先看抽样计划与合成提示词（不会发请求、不会写文件）
npm run data:validate -- --expand --target 600 --dry-run

# 正式合成（默认走 shared/aiClient.ts 的 hy4-flash / tokenhub 端点）
HY4_API_KEY=sk-xxx npm run data:validate -- --expand --target 600
```

- 默认 base URL：`https://tokenhub.tencentmaas.com/v1`；可用 `HY4_BASE_URL` 覆盖。
- 默认模型：`hy4-flash`；可用 `HY4_MODEL` 覆盖。
- 每批产物追加写入 `data/training/hackclaw_delta_*_expanded.jsonl`，
  同目录 `.expand_state.json` 记录进度；中断后重跑同一命令自动续跑，
  要推倒重来加 `--fresh`。
- 合成结果会过 5 字开场白前缀去重、字符二元组相似度、AI 套话拦截、禁用词与
  `parseStructuredReply` 严格 JSON 校验；不合规自动丢弃并按不同弧线/词条重试。
- 每组多轮对话按情境卡的 `emotionArc` / `actionArc` 逐轮切换情绪与动作，
  不会整组复读同一个 `action_id`。
- 扩增完成后重新导出：`npm run data:export`（本地 + 云端一起刷新）。

## 2. 上传云端精调

**阿里云百炼 DashScope / 腾讯云 TI-ONE**：

1. 上传本目录的 `train_messages.jsonl`（可选同时上传 `val_messages.jsonl` 做评估）。
2. 选择基座模型 `hy4-flash`（或 Hunyuan / Qwen 兼容基座），精调方式选 LoRA。
3. 训练完成后平台会给出专属模型 ID / endpoint，把它填回项目即可。

LLaMA-Factory 本地/云端训练：

```bash
llamafactory-cli train data/training/cloud/hy_v4_flash_lora_sft.yaml
```

小数据集建议 **2–3 epoch**、lr `1e-4`、cosine + warmup，防止过拟合。

## 3. 把专属模型接回 shared/aiClient.ts

项目设置里有三个字段决定请求目标（`shared/types.ts` 的 `UserSettings`）：

| 字段 | 说明 | 示例 |
| --- | --- | --- |
| `llmBaseUrl` | OpenAI 兼容端点，末尾 `/v1` | `http://127.0.0.1:11434/v1`（Ollama）或云端 endpoint |
| `llmApiKey` | 云端 key；本地端点填任意占位串 | `sk-xxx` / `ollama` |
| `llmModel` | 平台返回的专属模型 ID | `ft:hackclaw:xxx` |

可在桌宠设置面板直接改，或改 `src/services/defaults.ts` 的 `DEFAULT_SETTINGS`。
`resolveEffectiveLlmConfig` 会把 `{llmBaseUrl}/chat/completions` 作为请求地址；
vLLM 部署 LoRA 时用 `--enable-lora --lora-modules <名字>=<适配器路径>`，再把名字填进 `llmModel`。

> 注意：客户端会带 `thinking:{type:'disabled'}`，某些本地端点可能返回 400。
> 若遇到该错误，用兼容层去掉该字段，或把 `disableThinking` 关掉。

冒烟测试：找个问题问桌宠，确认回复第一个字符就是 `{`，
且 `noise_tier / emotion / action_id / text / need_tts` 五个字段齐全。
