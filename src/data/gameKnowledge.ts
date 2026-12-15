import type {
  BlackSiteProfit,
  GameAnnouncement,
  GunBuildCode,
  MarketItemPrice,
} from '@shared/types';

/**
 * Hotwords injected into Qwen ASR (`qwen3-asr-flash`) system context (F-12).
 */
export const DELTA_FORCE_ASR_HOTWORDS: string[] = [
  '骇爪',
  '麦晓雯',
  '小麦',
  '零号大坝',
  '长弓溪谷',
  '航天基地',
  '巴克什',
  '潮汐监狱',
  '烽火地带',
  '每日密码',
  '密码门',
  '非洲之心',
  '海洋之泪',
  '呼吸机',
  '纵横',
  '纵横棋盘',
  '哈夫币',
  '特勤处',
  '工作台',
  '技术中心',
  '制药台',
  '防具台',
  '鼠鼠',
  '跑刀',
  '猛攻',
  '摸金',
  '出红',
  '大红',
  '卡战备',
  '舔包',
  '老六',
  '撤离',
  '安全箱',
  '保险箱',
  '改枪码',
  '丢包撤',
  '杨齐家',
  '金图纸',
  '金图纸一个宝贝',
  '拯救大兵',
  '老飞宇',
  '肥肥得吃',
  '林树',
  '花来',
  '夺舍',
  '大沙匕',
  '义乌之心',
  '堵桥',
  '超雄老太',
  '丢人撤',
  '关山南越',
  '麦小鼠',
  '拉闸',
  '修脚',
  '金弹',
  '六套',
];

/**
 * Curated reference market prices (used when self-hosted coolxi /game/price is not configured).
 * Explicitly tagged as reference data — never presented as fabricated live exchange ticks.
 */
/**
 * 物资清单（**不含任何报价**）。
 *
 * 审计结论（P0）：静态物价随赛季持续波动，写死的数字必然过时并污染下游语料
 * （万金泪冠 388 万 → 258 万 → 253~264 万、复苏呼吸机 265 万、非洲之心 1314 万、
 * 海洋之泪 3645 万都曾是这里的"死数"）。因此本地**一律不存价格与涨跌幅**，
 * price / changePct 恒为 null，只保留占格、产出区域、撤离禁忌等不随版本失效的事实。
 *
 * 价格一律以游戏内交易行 / 实时接口（coolxi）为准；被问到时必须回答
 * "我查一下实时价"，严禁自行报数或凭记忆给区间。
 */
export const REFERENCE_MARKET_PRICES: MarketItemPrice[] = [
  {
    id: 'heart-of-africa',
    name: '非洲之心',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '顶级 1x1 红色藏品，出货立刻塞保险箱',
  },
  {
    id: 'tear-of-ocean',
    name: '海洋之泪',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '顶级 1x1 红色藏品，潮汐监狱等高危区可出，出货立刻塞安全箱',
  },
  {
    id: 'ventilator',
    name: '复苏呼吸机',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '医疗区高频 3x3 大红，2x2/2x3 小安全箱塞不下，有 3x3 保险再优先锁',
  },
  {
    id: 'zongheng-chess',
    name: '纵横（国际象棋）',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '3x3 鎏金雕花国际象棋大红藏品，巴克什等高危区出货记得直接锁进 3x3 安全箱',
  },
  {
    id: 'tear-crown',
    name: '万金泪冠',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '绝密巴克什标志性 3x3 顶级大红藏品，需大安全箱或稳走撤离带出',
  },
  {
    id: 'mbt-model',
    name: '主战坦克模型',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '3x3 重型红品，适合塞进 9 格安全箱带出；塞不下时严禁走丢包撤',
  },
  {
    id: 'portable-military-radar',
    name: '便携军用雷达',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '3x3 三层横排金属米白色军用方箱设备大红，可塞进 9 格安全箱；外形为方正堆叠设备，不是人物半身像',
  },
  {
    id: 'laptop-military',
    name: '军用便携电脑',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '2x3 电子战/机房常见红品，特勤处升级刚需',
  },
  {
    id: 'gpu',
    name: '显卡',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '1x2 经典硬通货，流动性极佳；量级远低于大红，别跟大红混为一谈',
  },
  {
    id: 'fuel-rocket',
    name: '火箭燃料',
    category: '大红藏品',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '禁止交易，无市场报价（本地不存报价）',
    source: '本地清单（无报价）',
    note: '航天基地标志性 3x4 大体积大红，禁止交易、塞不进安全箱只能背在包里，严禁走丢包撤，建议走拉闸或飞升撤离',
  },
  {
    id: 'ammo-556-m995',
    name: '5.56x45mm M995 (金弹/发)',
    category: '金弹/配件',
    tier: 'gold',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '周末猛攻高峰期易溢价，建议平时囤货或工作台自搓',
  },
  {
    id: 'ammo-762-m62',
    name: '7.62x51mm M62 (金弹/发)',
    category: '金弹/配件',
    tier: 'gold',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: 'SCAR-H / SR-25 主流穿甲弹',
  },
  {
    id: 'armor-t5',
    name: '重型突击五级甲 (满耐久)',
    category: '护甲/头盔',
    tier: 'gold',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '机密图性价比稳健之选',
  },
  {
    id: 'key-admin-mgr',
    name: '行政楼东楼经理室房卡',
    category: '高价值物资',
    tier: 'red',
    price: null,
    changePct: null,
    updatedAt: '价格以游戏内交易行为准（本地不存报价）',
    source: '本地清单（无报价）',
    note: '零号大坝高人气卡房，建议机密难度再刷',
  },
];

export const REFERENCE_BLACKSITE_PROFITS: BlackSiteProfit[] = [
  {
    benchId: 'tech',
    benchName: '技术中心',
    itemName: '精密瞄具 / 先进电子组件（参考）',
    profitPerHour: 24500,
    totalProfit: 171500,
    craftMinutes: 420,
    updatedAt: '参考数据（连接 eleven API 后自动刷新实时利润）',
    source: '本地参考',
  },
  {
    benchId: 'workbench',
    benchName: '工作台',
    itemName: '5.56x45mm M995 金弹批次（参考）',
    profitPerHour: 28200,
    totalProfit: 169200,
    craftMinutes: 360,
    updatedAt: '参考数据（连接 eleven API 后自动刷新实时利润）',
    source: '本地参考',
  },
  {
    benchId: 'pharmacy',
    benchName: '制药台',
    itemName: '高级战地止痛剂 / 纳米修复包（参考）',
    profitPerHour: 21800,
    totalProfit: 87200,
    craftMinutes: 240,
    updatedAt: '参考数据（连接 eleven API 后自动刷新实时利润）',
    source: '本地参考',
  },
  {
    benchId: 'armory',
    benchName: '防具台',
    itemName: '五级精英防弹插板 / 头盔（参考）',
    profitPerHour: 19600,
    totalProfit: 156800,
    craftMinutes: 480,
    updatedAt: '参考数据（连接 eleven API 后自动刷新实时利润）',
    source: '本地参考',
  },
];

/**
 * 配装参考（非可直接导入的静态改枪码）。
 *
 * 重要：改枪码强时效，随赛季/版本变动且存在模式差异（烽火地带/全面战场），
 * 任何写死的“可复制码”都会在版本更新后失效，甚至本就是编造占位串，用户
 * 照抄导入必然失败（P0 翻车点）。因此这里只提供相对稳定的「配装思路」，
 * 具体可导入码一律引导到实时码库按当前版本核对。
 */
export const GUN_CODE_LOOKUP_HINT = '改枪码随版本变动，别照抄静态码——到实时码库按当前版本核对后再导入';
export const GUN_CODE_LOOKUP_SITES = 'g.aitags.cn/delta-force-code、deltagamehub.com/weapons/build-codes';

export const META_GUN_BUILDS: GunBuildCode[] = [
  {
    id: 'm4a1-laser',
    weapon: 'M4A1 突击步枪',
    title: '中距离稳压激光枪（机密全图通吃）',
    playstyle: '猛攻',
    budget: '约 32 万哈夫币',
    code: GUN_CODE_LOOKUP_HINT,
    tags: ['中距离稳压', '新手友好', '高操控'],
    notes: `思路：枪口制退+轻量枪管保稳压，配 M995 金弹穿五套。${GUN_CODE_LOOKUP_SITES} 查最新码。`,
  },
  {
    id: 'k416-cqb',
    weapon: 'K416 突击步枪',
    title: '行政楼/核心区近战融化猛攻流',
    playstyle: '猛攻',
    budget: '约 46 万哈夫币',
    code: GUN_CODE_LOOKUP_HINT,
    tags: ['高射速', '室内近战', '猛攻哥标配'],
    notes: `思路：堆射速打近战 TTK，配骇爪破译器抓位置提前枪。${GUN_CODE_LOOKUP_SITES} 查最新码。`,
  },
  {
    id: 'mp5-rat',
    weapon: 'MP5 冲锋枪',
    title: '鼠鼠卡战备肉弹修脚神器',
    playstyle: '跑刀性价比',
    budget: '约 8.5 万哈夫币',
    code: GUN_CODE_LOOKUP_HINT,
    tags: ['卡战备', '低投入高回报', '修脚夺舍'],
    notes: `思路：腰射稳+肉弹蹲拐角修脚，卡战备低投入。${GUN_CODE_LOOKUP_SITES} 查最新码。`,
  },
  {
    id: 'scarh-mid',
    weapon: 'SCAR-H 战斗步枪',
    title: '航天/长弓中远架点重火力',
    playstyle: '猛攻',
    budget: '约 39 万哈夫币',
    code: GUN_CODE_LOOKUP_HINT,
    tags: ['高单发伤害', '中远压制', '点射丝滑'],
    notes: `思路：发挥单发伤害打中远点射，大坝外围/航天桥头架点。${GUN_CODE_LOOKUP_SITES} 查最新码。`,
  },
  {
    id: 'sr25-sniper',
    weapon: 'SR-25 射手步枪',
    title: '长弓溪谷高台抽靶连狙方案',
    playstyle: '架点狙击',
    budget: '约 35 万哈夫币',
    code: GUN_CODE_LOOKUP_HINT,
    tags: ['视野压制', '双倍镜切换', '收割利器'],
    notes: `思路：高倍镜+配骇爪侦察定位，中远两枪破甲。${GUN_CODE_LOOKUP_SITES} 查最新码。`,
  },
];

export const GAME_ANNOUNCEMENTS: GameAnnouncement[] = [
  {
    id: 'ann-s12-aurora',
    title: 'S12「微光」赛季：野火、巴克什 2.0、天际港、AZ3 超临界',
    tag: '新赛季',
    date: '2026-11',
    summary:
      '国服 11 月 5 日开启（台服/国际服 11 月 10 日）。新突击干员野火（盾式破障器冲刺 + 环形烟幕，通行证免费线可拿）、新枪 AN94（5.45×39）、巴克什巴别塔 2.0 重做并加双阵营对抗、全面战场 UE5 新图天际港、AZ3 限时绝密「超临界」。天际港是**全面战场图**——没有密码房、不能摸金，别按搜打撤思路找；战线推到 C 点后累计打两发制导导弹会触发「巨浪」，C1 画廊/C2 天际酒店被冲毁，战线整体抬到顶层 C3 停机坪，胜利条件也从占 C1+C2 变成限时占 C3。赛季号会变，具体内容以游戏内公告为准。',
  },
  {
    id: 'ann-peak-league',
    title: '纵横巅峰赛：装备零损耗的独立段位赛',
    tag: '限时活动',
    date: '2026-12',
    summary:
      '12 月 11 日开赛、打到 2027 年 1 月 11 日，每天 12:00 到次日 02:00 开放。门槛是烽火地带行动等级 60 级，门票每人 50 万哈夫币（按队伍收，单排或双排不补队友也要交三人份），战备总价值不超过 250 万、头甲弹最高 5 级，赤枭系列头甲、特调饮品、往期赛季限定子弹带不进。带入装备对局结束原样返还、局内物资不带出只折算积分，积分=带出价值（上限 1500 万）+ 击败干员（越往后单个人头分越高）；中途退赛扣段位分、取消奖励。段位独立五档（士兵→骑士→主牧→堡垒→纵横王权）。',
  },
  {
    id: 'ann-winter-festival',
    title: '暖冬节 / 阿萨拉暖冬季：平安果、暖冬空投、跨年烟花',
    tag: '限时活动',
    date: '2026-12',
    summary:
      '12 月中下旬开启（爆料有 12/19、12/24 两版，官方未统一定档，以游戏内活动页为准）。核心玩法：暖冬空投要几名玩家在礼物堆前一起跳舞、再打爆气球，开出金喜礼盒（稳）或红运礼盒（可出炫彩），礼盒能局内送队友；唐吉的幸福实验攒研究点可限时做「唐吉的幸运帽」（老钢盔改的，无属性）；平安树许愿得暖冬代币，平安果可低换高合成、最高换非洲之心；暖冬币换节日枪皮与载具外观。12/31 晚零号大坝有跨年烟花（18:00–23:30 小型，23:30 后到零点大型+倒计时）。**圣诞树底下可能蹲着红狼，兑换前先排点。**',
  },
  {
    id: 'ann-december-deadlines',
    title: '12 月活动截止日一览（错过不补发）',
    tag: '限时活动',
    date: '2026-12',
    summary:
      '12/10 影之刃零联动、巴克什焕新、新干员解锁、AN94 体验已收尾；12/11 DFI 庆典签到截止；12/12 烽火世界杯庆典结束；12/17 合金装备Δ「纸箱潜行」动作与素材图容器截止；12/27 合金装备Δ「联动橙枪礼」SR-3M 传说皮停发（这个不用抽，攒够存活时长就能领）；12/31 裸蛇奖池与「战术甲胄」系列下架。',
  },
  {
    id: 'ann-weekend-supply',
    title: '周末战备补给与特勤处效率贴士',
    tag: '限时活动',
    date: '2026-12',
    summary: '周末晚间交易行金弹需求上涨，建议提前在工作台搓弹并用本助手登记「收菜倒计时」，避免漏收。',
  },
  {
    id: 'ann-ace-safety',
    title: '非盈利粉丝桌宠安全使用声明（ACE 兼容）',
    tag: '维护公告',
    date: '常驻',
    summary: '本工具严守反作弊红线：不读内存、不注入、不 Hook、不后台截屏，仅进行只读进程检测与主动拖图战报分析。',
  },
];

/**
 * Standard minimum entry gear-value thresholds (最低「卡战备」进图门槛参考).
 *
 * 2026-12 多来源复核（游侠网 / DVG / NTGame / 52xz / 微信卡战备方案 / 鼠鼠工具）：
 * - 机密档分两档：零号大坝、长弓溪谷、AZ3 核电站 = 11.25 万；巴克什、航天基地 = 18.75 万。
 *   （此前把长弓溪谷误归到 18.75 万一档，会让玩家多花 7.5 万哈夫币，已修正）
 * - 绝密档：巴克什 55 万、航天基地 60 万、潮汐监狱 78 万。
 *
 * 门槛随赛季调整，以下为参考基准；进图前以配装界面实时显示为准。
 */
export const GEAR_VALUE_THRESHOLDS = [
  { tier: '机密 · 零号大坝 / 长弓溪谷 / AZ3核电站', minValue: 112500 },
  { tier: '机密 · 巴克什 / 航天基地', minValue: 187500 },
  { tier: '绝密 · 巴克什', minValue: 550000 },
  { tier: '绝密 · 航天基地', minValue: 600000 },
  { tier: '绝密 · 潮汐监狱（S5 初始参考，S7 后已下调）', minValue: 780000 },
];
