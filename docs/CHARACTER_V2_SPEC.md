# 麦小鼠形象 V2 重塑规范（CHARACTER V2 SPEC）

本规范用于锁定「骇爪小麦（麦小鼠萌化版）」后续全部立绘与 2D 帧动画重绘的统一基准，解决旧版视觉遗留问题。

---

## 一、三项核心重塑约束（必守铁律）

1. **缩小鼠耳比例（约缩小 35%–40%）**
   - 鼠耳外圆不再夸张抢戏，缩小至贴合银白短发两侧弧线的精致萌耳（圆润小巧、粉色内耳柔和，与小脑袋保持 `1 : 3.6` 左右的轻盈比例）。
2. **彻底清除右眼下方黑斑**
   - 取消旧版右眼下方的黑色水滴/黑斑标记，避免后期全套生图出现面部污染或黑斑误判扩散。
   - 面部仅保留干净清透的浅粉斜线腮红与大星瞳表情。
   - **重绘禁忌**：后续重新生成 V2 2D 位图与动画帧时，**严禁将带眼下黑斑的旧版位图传入 `ImagePaths` 参考**，仅使用全新生成的纯净 V2 基准立绘作为唯一角色锚点。
3. **更换更贴合可爱画风的轻机能萌系服装**
   - 告别过硬、偏写实军旅风的橄榄绿背心，改为兼具高颜值萌感与轻度黑客/小巧机能饰品的日常甜酷可爱穿搭。

---

## 二、服装规范（已正式通过定稿：风格 A 第一版）

### 公共角色与画幅底稿规范（所有生图共用）
- **画布背景**：100% 纯色平涂绿幕 `#00FF00`（无渐变、无地面阴影、无文字网格边框）。
- **角色基准**：无口罩 2 头身 Q 版甜萌银发少女；精致偏小的银白色圆润鼠耳（浅粉内耳）；银白色波波头 + 左侧精致麻花小辫（深灰小皮筋）；蓝金四角星大眼睛 + **绝对干净无斑点的脸颊** + 浅粉害羞腮红；身后一条纤细小巧的银灰色鼠尾；深棕色柔和手绘勾线 + 日系赛璐璐软萌上色。
- **成品管线**：`#00FF00` 绿幕生成 → 8 邻域泛洪抠图与边缘溢绿清除 → `420×420` 透明底 `.webp`、鞋底统一锚定 `y=404`。

### 风格 A · 软萌机能短卫衣 + 百褶裙（已正式通过定稿 · APPROVED）
```text
Outfit: Super cute pastel techwear hoodie + pleated skirt! Cropped cream-white knitted hoodie jacket (#F8FAFC) with soft mint-teal cuffs and drawstring (#5EEAD4), small mint-teal ribbon bow with a tiny golden star charm at the collar, pleated dark charcoal mini skirt (#334155), fluffy white scrunched knee-high socks, cute compact cream-and-mint ankle boots, plus a tiny miniature glowing cyan data-dagger keychain pinned on the skirt waistband.
```

> 备选归档参考（B / C 方案暂存备查，当前主线统一锁定风格 A）：

#### 备选风格 B · 甜酷学院水手战术风
```text
Outfit: Adorable sweet-cool chibi sailor tactical uniform! Crisp ivory-white cropped sailor collar blouse with thin mint-teal double stripes, cute mini black-and-white checkered ribbon tie at the chest, pleated ash-grey skirt (#475569) with a tiny silver cyber pouch on the side belt, soft white ribbed socks, and round-toe Mary Jane boots with tiny cyan clasp accents.
```

#### 备选风格 C · 轻机能短款小夹克 + 蓬蓬灯笼短裤
```text
Outfit: Cute casual cyber-techwear puff outfit! Oversized cropped cream-and-mint windbreaker jacket (#F1F5F9 + #99F6E4) worn slightly open over a soft white inner tee with a cute tiny mouse badge, puffy cute charcoal-grey bloomer shorts with mini ribbon ties at the cuffs, a small pastel crossbody pouch, striped knee socks, and rounded pastel sneaker-boots.
```

---

## 三、三角洲大红收集品 & 安全箱样式规范（V2 动作拓展素材库）

后续拓展「出货 / 摸宝 / 塞安全箱 / 检视」类 2D 动作时，道具与容器严格还原《三角洲行动》经典设定，同时角色本体统一采用上方**已定稿的风格 A（小鼠耳、无口罩、无面斑）**：

### 1. 核心大红收集品道具规范
- **纵横棋盘（纵横国际象棋，`3×3` 顶级大红）**：参考 [`public/sprites/tactical_chess.png`](file:///home/antigravity/chen1255/chen1255-hackclaw-pet/public/sprites/tactical_chess.png)（用户提供图 1）— 雕花金边黑白棋盘、精致金色国际象棋棋子、侧面蓝色世界地图烤漆浮雕与古典四足雕花箱座；经典展示动作采用 `> <` 开心眯眼单手高举 + 头顶金色三杠欢呼符号（角色更换为风格 A 定稿造型）。
- **复苏呼吸机（`3×3` T1 医疗大红）**：参考 [`public/sprites/ink_ventilator.png`](file:///home/antigravity/chen1255/chen1255-hackclaw-pet/public/sprites/ink_ventilator.png)（用户提供图 2）— 灰白色翻盖便携医疗终端、蓝色监护参数屏幕、绿色功能按键与红白电源开关、底部圆形气路接口；同款 `> <` 开心单手高举展示。
- **高人气扩展收集品**：
  - **非洲之心**（`1×1` 多面璀璨红心钻石，金红星芒特效）
  - **海洋之泪**（`1×1` 冰蓝晶莹泪滴宝石，青白柔光闪烁）
  - **万足金条**（`1×2` 亮金防伪印刻金砖）
  - **主战坦克模型**（`3×3` 军绿微缩精致坦克摆件）

### 2. 三角洲安全箱（Safebox）多样式规范
- **基础安全箱（`2×2`）**：炭灰硬壳军工手提防爆箱 + 橙黄扣锁 + 内部 `2×2` 暗槽，适合日常卡战备/基础跑刀。
- **进阶安全箱（`2×3`）**：银灰战术金属箱 + 冰蓝电子密码条 + 双卡扣 + 内部 `2×3` 格槽，可稳稳塞入大金/中体积红品。
- **顶级安全箱（`3×3` 经典黑金款）**：哑光黑装甲硬壳 + 鎏金四角包边与数字电子锁 + 掀盖金光 `3×3` 格槽，可完整吞下纵横棋盘、复苏呼吸机等超大红品。
- **赛季进阶安全箱（`3×3` 清爽青绿白款）**：奶白箱体 + 薄荷青绿金属四角包边与双低音质感面板 + `3×3` 放光格槽（与风格 A 奶白薄荷穿搭高度呼应，作为默认专属配箱）。

### 3. V2 收集品 / 安全箱动作生图提示词模板（英文 Prompt）
> **重绘禁忌重申**：配额恢复后生成下列动作，**严禁将带口罩或带右眼下黑斑的旧版位图传入 `ImagePaths` 参考**，仅使用全新定稿的**纯净风格 A 基准立绘**作为唯一角色锚点！

- **(a) 高举纵横棋盘（`show_chess`）**：
  ```text
  Pure flat #00FF00 chroma green background. Cute 2-head-tall chibi anime girl matching the locked Style A master sheet (small silver mouse ears, spots-free face, maskless happy > < crescent eyes, left mini braid, cream cropped hoodie with mint bow/drawstrings, charcoal pleated skirt), cheerfully holding up an ornate gilded wooden Delta Force Zongheng chess board (black-and-white checkered top with golden chess pieces, blue-and-gold world map side panel, carved legs) in one raised hand, golden comic +++ excitement marks above head. Clean dark-brown outlines, cel shading.
  ```
- **(b) 高举复苏呼吸机（`show_ventilator`）**：
  ```text
  Pure flat #00FF00 chroma green background. Same locked Style A maskless chibi girl with small silver mouse ears and spotless cheeks, happy > < eyes, raising a Delta Force portable white-grey clamshell medical resuscitation ventilator (blue display screen, tiny green row buttons, circular valve port at bottom) overhead with golden +++ excitement marks. Clean dark-brown outlines, cel shading.
  ```
- **(c) 掀开/塞入 3×3 三角洲安全箱（`unbox` / `safebox_stuff`）**：
  ```text
  Pure flat #00FF00 chroma green background. Same locked Style A maskless chibi girl with starry gold-blue excited eyes, kneeling beside an opened Delta Force 3x3 tactical safebox (mint-white or black-gold armored hardcase with visible 3x3 internal grid slots), glowing golden-red loot beams pouring out as she hugs or stuffs a sparkling Heart of Africa ruby diamond and gold ingot inside. Clean dark-brown outlines, zero green spill.
  ```

---

## 四、分阶段重绘与动作拓展优先级（配额恢复后执行）
1. **第一批（V2 核心定稿重绘）**：风格 A 基准立绘 → `idle`、`talk_0..3`、`headpat`、`cheek_pinch`、`empty_pockets`。
2. **第二批（三角洲收集品 & 安全箱动作包）**：`unbox`（开 `3×3` 安全箱出红放光）、`safebox_stuff`（塞大红进 `3×3` 安全箱锁死）、`show_chess`（高举纵横棋盘）、`show_ventilator`（高举复苏呼吸机）、`feed_red`（抱紧/高举非洲之心 & 海洋之泪）。
