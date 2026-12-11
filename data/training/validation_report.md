# 骇爪 SFT 语料质检报告

生成时间：2026-12-11T04:00:50.042Z

解析器：project：src/services/orchestrator.parseStructuredReply

## 文件概览

| 文件 | 行数 | 对话组 | gpt 轮数 |
| --- | --- | --- | --- |
| plain | 144 | 144 | 188 |
| structured | 144 | 144 | 188 |

## 校验结果

**0 个问题**：JSON 语法、ShareGPT 结构、parseStructuredReply 回读、禁用词全部通过。

## 运行时精选池质量审计（路线 B）

审计 696 组对话（含种子 + 扩增），仅标记、不判失败；真实剔除发生在 `buildDynamicExamples.ts`。

| 规则 | 命中组数 |
| --- | --- |
| 常识防穿帮（倒地仍喝水/打药/站起来） | 7 |
| 喝水/递水口癖（软标记，池内占比 <10%） | 155 |
| 局内报点单轮 >28 字 | 80 |
| 硬塞词/释义照抄/异常拼接 | 41 |

典型命中：`combat_steps`(combat_too_long)、`combat_pinned`(combat_too_long)、`combat_scanner`(combat_too_long)、`combat_bridge`(combat_too_long)、`tilt_streak`(water_cliche)、`night_insomnia`(water_cliche)、`slang_shushu`(stuffed_terms)、`slang_menggong`(stuffed_terms)

## 字数与轮次

- 对话组总数：144（structured 为同一批对话的 JSON 镜像，不重复计数）
- gpt 轮次总数：188
- 平均每组轮数：1.31
- 单条回复字数：均值 47.2，最短 12，最长 132

## 分类分布

| 分类 | 对话组 | 轮次 | 平均字数 |
| --- | --- | --- | --- |
| 黑话问答 | 49 | 49 | 73.8 |
| 改枪地图 | 20 | 28 | 48.6 |
| 战前整备 | 19 | 25 | 42 |
| 白给破防 | 18 | 24 | 40.2 |
| 出大红得吃 | 15 | 21 | 38.3 |
| 局内报点 | 8 | 15 | 26.1 |
| 深夜陪玩 | 8 | 13 | 25.1 |
| 边界防跳戏 | 7 | 13 | 27.2 |

## 场景分布（去重后按对话组计）

| 场景 | 数量 |
| --- | --- |
| greeting | 35 |
| game_start | 30 |
| extract_success | 17 |
| kia | 16 |
| red_loot | 13 |
| in_game | 8 |
| heavy_loss | 8 |
| late_night | 6 |
| loss_streak | 4 |
| password_update | 3 |
| long_play | 1 |
| idle_sleep | 1 |
| poked | 1 |
| season_event | 1 |

## 来源分布

| 来源 | 数量 |
| --- | --- |
| slang | 49 |
| seed | 44 |
| quote | 25 |
| scene | 14 |
| map | 12 |

## noise_tier 分布（structured 集）

| tier | 数量 |
| --- | --- |
| S4_lobby_chat | 130 |
| S3_settlement | 24 |
| S1_combat_brief | 17 |
| S2_loot_highlight | 17 |

