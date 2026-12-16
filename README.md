# 「骇爪小麦」·《三角洲行动》桌宠游戏助手

> **非盈利粉丝二创项目**：免费、无付费功能、无广告，非《三角洲行动》官方产品。  
> 角色灵感源自《三角洲行动》侦察干员 **骇爪 · 麦晓雯**，形象为原创矢量 Q 版二创，不拆包使用任何官方素材。

<p align="center">
  <img src="docs/demo.gif" alt="骇爪小麦实机演示：深色毛玻璃情报/对话面板 · 局内出大红联动 · 撤离成功结算反馈" width="760" />
  <br />
  <sub>实机演示：Minimal Dark Glass 情报/对话面板 · 局内出大红联动 · 撤离成功结算反馈</sub>
</p>

## 核心特性（v0.2 极简深色毛玻璃 · MiniMax Speech 2.8 默认接入）

- **Windows 极简无气泡透明置顶桌宠 (Electron)**：透明无边框常驻桌面（默认右上角紧凑比例）、极简深色毛玻璃（Minimal Dark Glass）侧边面板、自由拖拽（支持 `Alt` 防误拖锁）、贴边隐藏、多显示器持久化记忆、开机自启动、专属多分辨率 `.ico` 图标、缩放/透明度调节、动态点击穿透；内置 **Windows 全局快捷键**与**托盘多显示器切换**；全屏对局自动缩边静音免打扰。
- **「麦小鼠萌化版」单皮肤差分立绘 × 独立四帧动作演出 + 手绘骨骼 + Live2D 桥接**：
  - **2D 写真差分立绘（默认）**：聚焦「麦小鼠萌化版」（`ai_unified`）统一高质量形象，覆盖全部 14 种战术/情绪场景，支持出大红抱抱（`hug_red_loot`）、鼠鼠蹲（`rat_crouch`）、滴卡开房（`swipe_card`）、超重挪步（`overweight_waddle`）、丢包撤冲刺（`drop_bag_sprint`）、嘉豪/猛攻抖枪（`gun_shake`/`jiahao_shake`）、吹口琴（`harmonica`）与医疗包急救（`heal_medkit`）等独立四帧动效、3D 鼠标微倾视差与音频口型同步反馈。
  - **2D 手绘矢量骨骼 & Live2D 实时驱动桥接（`Live2DCanvas`）**：支持手绘矢量骨骼立绘（自然眨眼、眼神追踪、口型同步），并可挂载 `.model3.json` 自动绑定 `ParamMouthOpenY`。
- **腾讯混元 Hy4 flash 流式对话 + 首句抢播 + 四类场景前置路由 + 全图 RAG**：
  - 支持 SSE 流式逐字输出与首句抢播（不等整段 JSON 生成完即送 TTS 队列），内置四类场景前置路由（`combat_brief` / `intel_query` / `settlement_emotion` / `lobby_chat`）与语气词 5 轮冷却。
  - 自动注入实时已核实密码/门位快照与 **全 6 图钥匙房/撤离点 RAG 知识库**，**严禁编造密码与物价（P0 硬规则）**；支持主动截屏/实时伴看（含**交火静默**与帧差跳过）与结算画面多模态点评及战况归档。
- **MiniMax `speech-2.8-hd` 默认语音合成 + 千问语音双引擎可切换**：
  - **默认引擎 MiniMax Speech 2.8 (`t2a_v2`)**：24kHz 单声道 PCM Hex 流式直连输出（零 Web Audio 母带染色、`exclude_aggregated_audio: true` 防尾包复读）；交火快报（`S1_combat_brief`）自动切 `speech-2.8-turbo` 降低首字延迟；LLM 句内自然编排 `<#0.35#>` 停顿与克制原生气口标签（`(gasps)` / `(chuckle)` / `(sighs)` / `(snorts)`，配 **3 轮冷却窗口**且前端气泡自动过滤隐藏标记）；内置三角洲易错多音字词典（如「长弓」「特勤处」「藏匿物」）。
  - **千问语音备选与 AudioWorklet ASR**：设置页一键切回通义千问 TTS（3.0 套餐 HTTP SSE / 3.1 极速 WS 长连接池 / CosyVoice 3.5 专属音色复刻与捏音色工坊）；免按键语音连麦与按住说话（Push-to-Talk）采用现代 `AudioWorkletNode` + 阿里云 Qwen ASR 并注入三角洲热词表。
- **多源每日密码交叉核验 + 黑话/亲密度/长期记忆**：默认聚合 `dfapi.eleven.icu` 与 `tmini.net`（全 6 张地图：**零号大坝、长弓溪谷、巴克什、航天基地、潮汐监狱、AZ3核电站** + 门位路线提示），开机即达「多源已核实」；附带 `deploy/coolxi/docker-compose.yml` 一键自部署主源与人工录入兜底；支持 5 级亲密度羁绊、长期记忆自动提炼、黑话/名台词库。
- **本机密钥加密与云端 `.exe` 构建**：Electron 客户端使用系统 `safeStorage`（Windows DPAPI）加密保存 `llmApiKey`、`minimaxApiKey`、`dashscopeApiKey`、`dashscopeTokenPlanApiKey`；内置 GitHub Actions `windows-latest` 自动云端打包流，无需本地 Windows 环境即可产出 `.exe` 安装包与便携版。

## 安全与 ACE 反作弊红线

本工具严格遵循反作弊合规底线：
- **绝不**读取游戏进程内存（无 `ReadProcessMemory`）
- **绝不**注入 DLL、Hook API 或执行任何宏/自动操作/交易行抢购
- **绝不**在未经用户操作的情况下静默录屏或上传画面（`Alt+Shift+S` 一键看当前画面、`Ctrl+V` 粘贴截图及「实时伴看」均为用户显式开启/触发，仅调用操作系统标准画面捕获接口 `desktopCapturer`，绝不触碰游戏内存或注入进程）
- **绝不**登录或收集用户游戏账号凭证
- 游戏感知仅使用 Windows 只读进程名查询与轻量只读前台窗口探针，用于启动问候、对局全屏自动缩边静音免打扰与按游戏前台门控伴看。

## Windows 全局快捷键（看视频 / 对局中不切屏可用）

| 快捷键 | 功能 |
| --- | --- |
| `Alt + Shift + S` | 一键截取当前屏幕画面，让小麦结合画面细节实时语音点评 |
| `Alt + Shift + W` | 开启 / 关闭「实时伴看」模式（自动帧差检测，跳过静止画面与交火静默） |
| `Alt + Shift + L` | 开启 / 关闭免按键语音连麦（Adaptive VAD 实时收音 + 说话打断） |
| `Ctrl + V`（面板内） | 直接粘贴剪贴板截图（如 `Win+Shift+S` 截屏），自动压缩后读图点评 |
| `Alt + Shift + P` | 语音播报今日全部已核实地图密码（对局免打扰下也可主动播报） |
| `Alt + Shift + V` | 快速切出对话语音问话 |
| `Alt + Shift + H` | 显示 / 收起极简深色毛玻璃助手面板 |
| `Alt + Shift + M` | 一键切换语音静音 |
| `Alt + M`（可自定义） | 全局一键闭麦（立即打断当前播报并暂停主动插嘴） |
| `Alt + Shift + X` | 一键切换桌宠全局点击穿透 |

## 快速开始与云端自动打包 `.exe`

```bash
# 1. 安装依赖（Windows 下正常安装以获取 Electron 运行时）
npm install

# 2. （可选）配置本地环境变量：复制 .env.example 为 .env.local 并填入 Key
# MINIMAX_API_KEY / TOKENHUB_API_KEY / DASHSCOPE_API_KEY / TOKEN_PLAN_API_KEY

# 3. 启动 Web 桌面预览舞台（内置 CORS-free API 代理，浏览器即可完整体验）
npm run dev

# 4. 在 Windows 上以透明置顶桌宠客户端运行
npm run dev:electron

# 5. 本地打包 Windows 安装包与便携版 .exe（产物位于 release/ 目录）
npm run package:win

# 6. 运行自动化单元测试
npm test

# 7. （可选）一键 Docker 自部署 coolxi 每日密码与物价主源
cd deploy/coolxi && docker compose up -d
```

> **没有本地 Windows 电脑也能自动打 `.exe`**：仓库内置 [`.github/workflows/build-windows.yml`](.github/workflows/build-windows.yml)，推送代码到 GitHub 后会在云端 Windows Runner 自动编译并上传 NSIS 安装包和免安装便携版 `.exe`（打 `v*` 标签自动发布到 GitHub Releases）。

## API 配置说明（在客户端「设置 → 语音与模型」填写，Electron 下自动 DPAPI 加密存本机）

| 服务 | 默认 Endpoint | 默认模型 | 说明 |
| --- | --- | --- | --- |
| **MiniMax Speech 2.8（默认语音 TTS）** | `https://api.minimaxi.com`（`/v1/t2a_v2`） | `speech-2.8-hd`（交火自动切 `speech-2.8-turbo`） | 默认主 TTS 引擎：SSE 24kHz PCM 流式、默认音色 `Chinese (Mandarin)_Crisp_Girl`（清脆少女 P1，内置 40 句高频短句离线语音包命中 0 ms 秒播）、自然口语去演戏感、轻度停顿与 3 轮气口冷却、三角洲多音字词典（支持环境变量 `MINIMAX_API_KEY`） |
| 腾讯混元 Hy4 flash（对话与看图） | `https://tokenhub.tencentmaas.com/v1` | `hy4-flash` | 腾讯云 TokenHub API Key（支持环境变量 `TOKENHUB_API_KEY`），默认开启 SSE 流式与关闭深度思考加速首句 |
| 阿里云百炼千问 TTS（备选语音） | `wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference` | `qwen-audio-3.1-tts-flash` / `qwen-audio-3.0-tts-plus` | 设置面板可一键切换：支持 3.0 Token Plan（`sk-sp-...`）、3.1 按量 WS 长连接池与 CosyVoice 3.5 音色复刻/捏音色（支持环境变量 `DASHSCOPE_API_KEY` / `TOKEN_PLAN_API_KEY`） |
| 阿里云百炼千问 ASR | `https://dashscope.aliyuncs.com` | `qwen3-asr-flash` / `qwen-audio-3.0-asr-flash` | 用于免按键连麦与按住说话识别，自动注入三角洲热词 |
| 自部署 coolxi API（可选） | `http://127.0.0.1:8000` | — | 使用 `deploy/coolxi/docker-compose.yml` 一键部署后填入即可作为密码/物价主源 |

## 开源协议与致谢

- 本项目遵循 **CC BY-NC-SA 4.0** 协议（见 [`LICENSE`](LICENSE)，非商用共享），与上游首选数据源协议保持一致。
- 致谢开源社区数据源与参考项目：`coolxi-tech/deltaforce`（CC BY-NC-SA 4.0）、`ThelevenFD/zhenxun_plugin_DFMInfo`（Apache-2.0）、`tooplick/nekro_delta_password`（MIT）。
