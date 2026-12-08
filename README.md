# 「骇爪小麦」·《三角洲行动》桌宠游戏助手

> **非盈利粉丝二创项目**：免费、无付费功能、无广告，非《三角洲行动》官方产品。  
> 角色灵感源自《三角洲行动》侦察干员 **骇爪 · 麦晓雯**，形象为原创矢量 Q 版二创，不拆包使用任何官方素材。

## 核心特性（全面覆盖 PRD v0.2 P0 + P1 + P2）

- **Windows 透明置顶桌宠 (Electron)**：透明无边框常驻桌面、自由拖拽、贴边隐藏、位置与多显示器持久化记忆、开机自启动开关、专属多分辨率 `.ico` 图标、缩放调节、动态点击穿透；内置 **Windows 全局快捷键**（`Alt+Shift+P` 游戏中不切屏语音播报今日密码、`Alt+Shift+V` 快速语音问话、`Alt+Shift+H` 呼出面板、`Alt+Shift+M` 静音、`Alt+Shift+X` 点击穿透）与 **托盘多显示器切换**；全屏对局自动暂停动画缩边免打扰。
- **3 套外观 × 14 场景 2D 立绘 + 手绘骨骼 + Live2D Cubism 4 驱动桥接**：
  - **2D 写真差分立绘（默认）**：内置「战术原版 / 水墨云图风 / 红角联动风」3 套二创造型（13 张透明精裁立绘含正面/侧面/背面与大红藏品姿态），全 14 场景均配独立漫画/战术道具特效图层、3D 鼠标微倾视差与音频声波反馈。
  - **2D 手绘矢量骨骼模式**：100% 按照片特征重绘（银白短发左麻花辫/水墨高马尾虎肩甲/红角双呆毛），支持自然眨眼、眼神追踪与口型同步。
  - **Live2D 实时驱动桥接（`Live2DCanvas`）**：放入 `live2dcubismcore.min.js` + `pixi-live2d-display` 与 `.model3.json` 路径即可自动绑定 `ParamMouthOpenY` 口型、眼神追踪与 14 场景表情动作。
- **腾讯混元 Hy4 flash 流式对话 + 全图 RAG**：支持 SSE 流式逐字输出、闲聊关闭深度思考加速首字延迟；自动注入实时已核实密码/门位快照与 **全 6 图钥匙房/撤离点 RAG 知识库**（F-26），**严禁编造密码与物价**；支持主动拖入结算截图多模态点评并自动提取 `battle_outcome` 记入今日战况。
- **通义千问专属音色低延迟 TTS + AudioWorklet ASR**：接入 DashScope `qwen-audio-3.1-tts-plus` WebSocket **长连接池复用**、按句分段流式预取与 **2 并发高频语音一键预热**；按住说话采用现代 `AudioWorkletNode` 音频采集并注入三角洲热词表。
- **多源每日密码交叉核验 + 隐藏门位提示**：默认聚合 `dfapi.eleven.icu` 与 `tmini.net ?type=json`（全 6 张地图：**零号大坝、长弓溪谷、巴克什、航天基地、潮汐监狱、AZ3核电站** + 门位路线提示），开机即达「多源已核实」；附带 `deploy/coolxi/docker-compose.yml` 一键自部署主源与人工录入兜底。
- **亲密度养成、长期记忆与黑话生态（F-06 / F-16 / F-34）**：纯免费 5 级亲密度羁绊系统（互动/陪伴升级解锁专属口吻）、近 7 天出战趋势图表、从聊天自动提炼长期习惯记忆、26+ 黑话词典与隐私可选的「未知黑话待审入库队列」。
- **本机密钥加密与安全红线**：Electron 客户端使用系统 `safeStorage`（Windows DPAPI）加密保存本机 API Key；内置 GitHub Actions `windows-latest` 自动云端打包流，无需本地电脑即可产出 `.exe` 安装包与便携版。

## 安全与 ACE 反作弊红线

本工具严格遵循反作弊合规底线：
- **绝不**读取游戏进程内存（无 `ReadProcessMemory`）
- **绝不**注入 DLL、Hook API 或执行任何宏/自动操作/交易行抢购
- **绝不**在未经用户操作的情况下静默录屏或上传画面（`Alt+Shift+S` 一键看当前画面、`Ctrl+V` 粘贴截图及「实时伴看」均为用户显式开启/触发，仅调用操作系统标准画面捕获接口 `desktopCapturer`，绝不触碰游戏内存或注入进程）
- **绝不**登录或收集用户游戏账号凭证
- 游戏感知仅使用 Windows 只读进程名查询（`tasklist`）与常驻轻量只读前台窗口探针（仅在检测到游戏进程后按需启动，游戏退出即回收），用于启动问候与对局全屏自动缩边静音免打扰。

## Windows 全局快捷键（看视频 / 对局中不切屏可用）

| 快捷键 | 功能 |
| --- | --- |
| `Alt + Shift + S` | 一键截取当前屏幕画面，让小麦结合画面细节实时语音点评（看三角洲视频/实况最推荐） |
| `Alt + Shift + W` | 开启 / 关闭「实时伴看」模式（每 12 秒帧差检测画面变化，自动跳过暂停/静止画面） |
| `Ctrl + V`（面板内） | 直接粘贴剪贴板截图（如 `Win+Shift+S` 截屏），自动压缩后交由 Hy4 flash 读图点评 |
| `Alt + Shift + P` | 语音播报今日全部已核实地图密码（对局免打扰下也可主动播报） |
| `Alt + Shift + V` | 快速切出对话语音问话（配合按住说话） |
| `Alt + Shift + H` | 显示 / 收起右侧战术终端面板 |
| `Alt + Shift + M` | 一键切换语音静音 |
| `Alt + Shift + X` | 一键切换桌宠全局点击穿透 |

## 快速开始与云端自动打包 `.exe`

```bash
# 1. 安装依赖（Windows 下正常安装以获取 Electron 运行时）
npm install

# 2. 启动 Web 桌面预览舞台（内置 CORS-free API 代理，浏览器即可完整体验）
npm run dev

# 3. 在 Windows 上以透明置顶桌宠客户端运行
npm run dev:electron

# 4. 本地打包 Windows 安装包与便携版 .exe（产物位于 release/ 目录）
npm run package:win

# 5. 运行自动化单元测试
npm test

# 6. （可选）一键 Docker 自部署 coolxi 每日密码与物价主源
cd deploy/coolxi && docker compose up -d
```

> **没有本地 Windows 电脑也能自动打 `.exe`**：仓库内置 [`.github/workflows/build-windows.yml`](.github/workflows/build-windows.yml)，推送代码到 GitHub 后会在云端 Windows Runner 自动编译并上传 NSIS 安装包和免安装便携版 `.exe`（打 `v*` 标签自动发布到 GitHub Releases）。

## API 配置说明（在客户端「设置合规」面板内填写，Electron 下自动 DPAPI 加密存本机）

| 服务 | 默认 Endpoint | 默认模型 | 说明 |
| --- | --- | --- | --- |
| 腾讯混元 Hy4 flash | `https://tokenhub.tencentmaas.com/v1` | `hy4-flash` | 腾讯云 TokenHub API Key（支持面板填写或环境变量 `TOKENHUB_API_KEY`），默认开启 SSE 流式与关闭深度思考加速回复 |
| 阿里云百炼千问 TTS (WS) | `wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference` | `qwen-audio-3.1-tts-plus` | 默认兼容 `dashscope.audio.tts_v2` WebSocket 协议与长连接池复用，支持 `longanhuan_v3.1` 与复刻专属音色 ID（支持环境变量 `DASHSCOPE_API_KEY`） |
| 阿里云百炼千问 ASR | `https://dashscope.aliyuncs.com` | `qwen3-asr-flash` | 用于按住说话（Push-to-Talk），自动注入三角洲热词 |
| 自部署 coolxi API（可选） | `http://127.0.0.1:8000` | — | 使用 `deploy/coolxi/docker-compose.yml` 一键部署后填入即可作为密码/物价主源 |

## 开源协议与致谢

- 本项目遵循 **CC BY-NC-SA 4.0** 协议（见 [`LICENSE`](LICENSE)，非商用共享），与上游首选数据源协议保持一致。
- 致谢开源社区数据源与参考项目：`coolxi-tech/deltaforce`（CC BY-NC-SA 4.0）、`ThelevenFD/zhenxun_plugin_DFMInfo`（Apache-2.0）、`tooplick/nekro_delta_password`（MIT）。
