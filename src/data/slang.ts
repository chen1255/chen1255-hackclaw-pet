import type { SceneId, SlangEntry } from '@shared/types';

export const DEFAULT_SLANG_DICTIONARY: SlangEntry[] = [
  {
    id: 'shushu',
    term: '鼠鼠',
    synonyms: ['当鼠鼠', '鼠鼠玩家', '下水道鼠鼠'],
    meaning: '低配或空装进图、避免正面交火、以搜刮物资苟活撤离为主的玩家自称或昵称。',
    usage: '用于自嘲发育路线或幽默调侃低调摸金打法。',
    tone: '自嘲',
    sceneTags: ['game_start', 'heavy_loss', 'loss_streak', 'greeting'],
    example: '这把不猛攻了，乖乖当只零号大坝鼠鼠苟撤离。',
    sensitivity: 'safe',
  },
  {
    id: 'paodao',
    term: '跑刀',
    synonyms: ['跑刀仔', '空手跑刀', '低配跑刀'],
    meaning: '不带或仅带极低成本武器装备进图，靠速度冲刺高价值刷新点并塞进安全箱的玩法。',
    usage: '常在亏损回血、连败止损或轻松发育时提起。',
    tone: '自嘲',
    sceneTags: ['loss_streak', 'heavy_loss', 'game_start'],
    example: '仓库快空了，先跑刀两把大坝回回血。',
    sensitivity: 'safe',
  },
  {
    id: 'menggong',
    term: '猛攻',
    synonyms: ['猛攻哥', '全装猛攻', '拉满猛攻'],
    meaning: '携带高价值护甲、满改枪械与高级子弹，主动寻找玩家交战抢夺核心区资源的打法。',
    usage: '用于鼓励开局气势、描述高风险高收益对局。',
    tone: '鼓励',
    sceneTags: ['game_start', 'extract_success', 'greeting'],
    example: '今天手感火热，直接六套满改猛攻航天基地！',
    sensitivity: 'safe',
  },
  {
    id: 'mojin',
    term: '摸金',
    synonyms: ['搜刮', '刮地皮', '开箱摸金'],
    meaning: '在地图各个容器、保险柜、钥匙房中搜寻高价值物资。',
    usage: '烽火地带最核心的日常动词。',
    tone: '中性',
    sceneTags: ['greeting', 'late_night', 'password_update'],
    example: '今天大坝密码多少？我急着去密码房摸金！',
    sensitivity: 'safe',
  },
  {
    id: 'chuhong',
    term: '出红 / 大红',
    synonyms: ['出红', '大红', '爆红', '大红藏品', '红品'],
    meaning: '搜刮到红色最高稀有度的高价值收藏品（如非洲之心、海洋之泪、呼吸机等），单件价值极高。',
    usage: '摸到顶级宝物时的最高光时刻，适合热烈庆祝。',
    tone: '庆祝',
    sceneTags: ['red_loot', 'extract_success'],
    example: '今天跑刀大坝居然摸出个大红，直接原地起飞！',
    sensitivity: 'safe',
  },
  {
    id: 'feizhouzhixin',
    term: '非洲之心',
    synonyms: ['心心', '红钻石'],
    meaning: '游戏内极具代表性的顶级红色藏品，价值极高，是玩家梦寐以求的“毕业大红”。',
    usage: '常用于祈愿欧气、庆祝出红或调侃做白日梦。',
    tone: '庆祝',
    sceneTags: ['red_loot', 'idle_sleep', 'greeting'],
    example: '保佑我这把保险柜里躺着一颗非洲之心！',
    sensitivity: 'safe',
  },
  {
    id: 'haiyangzhilei',
    term: '海洋之泪',
    synonyms: ['泪', '海泪'],
    meaning: '同样极具标志性的顶级红色收藏品，单格/少格高价代表。',
    usage: '和非洲之心并称鼠鼠梦想清单常客。',
    tone: '庆祝',
    sceneTags: ['red_loot', 'idle_sleep'],
    example: '摸到海洋之泪别犹豫，第一时间塞进安全箱！',
    sensitivity: 'safe',
  },
  {
    id: 'hafubi',
    term: '哈夫币',
    synonyms: ['哈夫', '金币', '游戏币'],
    meaning: '《三角洲行动》烽火地带模式中的主要流通货币，用于购买装备、子弹与交易行物资。',
    usage: '讨论物价、盈利、亏损、撤离收获时必用。',
    tone: '中性',
    sceneTags: ['extract_success', 'heavy_loss', 'season_event'],
    example: '撤离成功！这一把净赚 80 万哈夫币！',
    sensitivity: 'safe',
  },
  {
    id: 'kazhanbei',
    term: '卡战备',
    synonyms: ['卡门槛', '卡战备值', '卡进图'],
    meaning: '在机密/绝密等有最低战备值要求的地图中，精确搭配装备价格使其刚好压线达标，以最低投入进图。',
    usage: '新手常问概念，鼠鼠省钱核心技巧。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting'],
    example: '机密大坝怎么卡战备最省钱？刚好压在 11.25 万就行。',
    sensitivity: 'safe',
  },
  {
    id: 'tianbao',
    term: '舔包',
    synonyms: ['舔盒子', '搜包'],
    meaning: '搜刮被击倒的敌方干员或 NPC 掉落的背包和装备。',
    usage: '击杀后或捡漏时使用，常提醒别贪舔包被黄雀在后。',
    tone: '调侃',
    sceneTags: ['extract_success', 'kia'],
    example: '别在空地站着舔包太久，小心旁边架着狙！',
    sensitivity: 'safe',
  },
  {
    id: 'laoliu',
    term: '老六',
    synonyms: ['蹲点老六', '撤离点老六', '阴人'],
    meaning: '长时间躲在暗处、草丛或撤离点附近静步埋伏偷袭路过玩家的对手。',
    usage: '阵亡或被偷袭后最常吐槽的对象。',
    tone: '吐槽',
    sceneTags: ['kia', 'late_night', 'game_start'],
    example: '撤离点还剩三秒被草丛老六阴了，血压拉满！',
    sensitivity: 'safe',
  },
  {
    id: 'cheli',
    term: '撤离 / 撤了',
    synonyms: ['撤离', '撤了', '拉闸撤离', '丢包撤'],
    meaning: '在限定时间内到达撤离点并成功离开战局，将背包中所有战利品带回仓库。',
    usage: '对局胜利与否的最终标准。',
    tone: '庆祝',
    sceneTags: ['extract_success'],
    example: '背包满了赶紧拉闸撤了，见好就收！',
    sensitivity: 'safe',
  },
  {
    id: 'baoxianxiang',
    term: '保险箱 / 安全箱',
    synonyms: ['保险箱', '安全箱', '裤裆', '塞保险'],
    meaning: '干员专属加密格子，放进去的物品即使本局阵亡也不会掉落。',
    usage: '出大红时第一时间提醒放入，阵亡时用于安慰保底收益。',
    tone: '安慰',
    sceneTags: ['kia', 'red_loot'],
    example: '没事，大红已经塞安全箱了，这把就算白给也血赚！',
    sensitivity: 'safe',
  },
  {
    id: 'liutao',
    term: '六套 / 五套',
    synonyms: ['六套', '五套', '四套', '满配'],
    meaning: '指 6 级或 5 级防弹头盔与护甲套装，防护极强但造价高昂。',
    usage: '描述猛攻配置或击杀富哥后的战利品。',
    tone: '调侃',
    sceneTags: ['game_start', 'extract_success'],
    example: '对面穿着六套冲脸，我这身四套直接融化了。',
    sensitivity: 'safe',
  },
  {
    id: 'jindan',
    term: '金弹 / 红弹',
    synonyms: ['金弹', '红弹', '五级弹', '六级弹', '肉弹'],
    meaning: '按穿甲等级划分的弹药，金弹（5级）和红弹（6级）破甲极强但单发价格昂贵；肉弹主打修脚。',
    usage: '讨论配装成本和交易行物价时高频出现。',
    tone: '中性',
    sceneTags: ['game_start', 'heavy_loss'],
    example: '一梭子金弹打出去比我这把摸的东西还贵！',
    sensitivity: 'safe',
  },
  {
    id: 'xiujiao',
    term: '修脚',
    synonyms: ['修脚流', '肉弹修脚'],
    meaning: '使用高肉伤低穿甲子弹（肉弹）专门瞄准敌方无护甲覆盖的腿部射击，以低成本反杀高护甲目标。',
    usage: '鼠鼠以小博大的经典战术。',
    tone: '调侃',
    sceneTags: ['extract_success', 'game_start'],
    example: 'MP5 装满肉弹去修脚，直接把六套大哥放倒了！',
    sensitivity: 'safe',
  },
  {
    id: 'luodichenghe',
    term: '落地成盒 / 白给',
    synonyms: ['落地成盒', '白给', '送快递', '速通回大厅'],
    meaning: '刚进图没搜几分钟就被击倒淘汰，装备全送给对手。',
    usage: '自嘲或朋友间轻松调侃。',
    tone: '自嘲',
    sceneTags: ['kia', 'loss_streak'],
    example: '两分钟速通回大厅，今天又当了一回顺丰快递员。',
    sensitivity: 'mild',
  },
  {
    id: 'shoucai',
    term: '收菜',
    synonyms: ['特勤处收菜', '搓子弹', '搓药'],
    meaning: '定时登录特勤处收取制造台（工作台/技术中心/制药台/防具台）产出的高利润成品并继续下单。',
    usage: '佛系赚哈夫币的核心日常。',
    tone: '中性',
    sceneTags: ['greeting', 'long_play'],
    example: '到点收菜啦，制药台这波利润又稳赚 15 万！',
    sensitivity: 'safe',
  },
  {
    id: 'mimamen',
    term: '密码门 / 彩蛋门',
    synonyms: ['密码门', '摩斯密码门', '每日密码'],
    meaning: '各地图需要输入当日动态 4 位密码才能打开的隐藏物资房，每日定时刷新。',
    usage: '玩家每日上线第一件事就是查密码。',
    tone: '中性',
    sceneTags: ['password_update', 'greeting'],
    example: '今天零号大坝密码门是多少？我已经站门口了！',
    sensitivity: 'safe',
  },
  {
    id: 'duobaoche',
    term: '丢包撤',
    synonyms: ['丢包撤离', '弃包撤'],
    meaning: '地图中部分特殊撤离点要求不背背包才能触发，适合只靠胸挂和安全箱带走核心贵重物品时使用。',
    usage: '危机时刻保命撤离战术。',
    tone: '中性',
    sceneTags: ['extract_success', 'red_loot'],
    example: '大红都在胸挂和安全箱里，直接丢包撤不跟他们耗！',
    sensitivity: 'safe',
  },
  {
    id: 'lazha',
    term: '拉闸',
    synonyms: ['拉电闸', '拉撤离闸'],
    meaning: '触发地图中开启撤离点或特殊房间的电闸开关，通常会有全图提示音并吸引附近队伍。',
    usage: '提醒撤离风险与时机。',
    tone: '中性',
    sceneTags: ['extract_success', 'kia'],
    example: '别急着拉闸，先听听周围有没有人架着！',
    sensitivity: 'safe',
  },
  {
    id: 'yaoshifang',
    term: '钥匙房 / 房卡',
    synonyms: ['钥匙房', '刷卡房', '红卡', '房卡'],
    meaning: '需要使用特定消耗型门禁卡/钥匙开启的高爆率物资房间（如行政楼经理室、总裁室等）。',
    usage: '讨论摸金路线和回本概率。',
    tone: '中性',
    sceneTags: ['red_loot', 'heavy_loss'],
    example: '连刷三次总裁室全出紫，这张房卡要亏本了！',
    sensitivity: 'safe',
  },
  {
    id: 'huangque',
    term: '劝架 / 当黄雀',
    synonyms: ['劝架', '黄雀', '听声劝架'],
    meaning: '听到两支队伍激战后趁双方残血或舔包时进场收割。',
    usage: '常见战术讨论或被第三队收割时的吐槽。',
    tone: '调侃',
    sceneTags: ['kia', 'extract_success'],
    example: '刚打赢一队满编，结果被赶来劝架的黄雀一锅端了。',
    sensitivity: 'safe',
  },
  {
    id: 'poyiqi',
    term: '数据飞刀 / 破译器',
    synonyms: ['飞刀', '信号破译器', '大招扫人'],
    meaning: '侦察干员骇爪（麦晓雯）的标志性战术装备：破译器可扫描敌方信号轨迹，数据飞刀可沉默敌方电子技能。',
    usage: '麦晓雯角色专属互动台词的核心元素。',
    tone: '鼓励',
    sceneTags: ['password_update', 'poked', 'idle_sleep'],
    example: '先开破译器扫一眼楼里几个人，再甩数据飞刀封他技能！',
    sensitivity: 'safe',
  },
  {
    id: 'gaiqiangma',
    term: '改枪码',
    synonyms: ['配枪码', '方案码', '满改码'],
    meaning: '游戏内改枪台生成的配置分享码，复制导入即可一键套用全套配件方案与精校参数。',
    usage: '玩家最常用的配装交流方式。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting'],
    example: '小麦，给我推荐一个稳一点的 M4A1 猛攻改枪码！',
    sensitivity: 'safe',
  },
  {
    id: 'sanda',
    term: '三弹 / 护航 / 夺舍',
    synonyms: ['夺舍', '以小博大', '捡垃圾'],
    meaning: '夺舍指低配进图击倒满配敌人后直接换上对方全套高级装备；捡垃圾指专注搜普通小物件凑撤离价值。',
    usage: '鼠鼠逆袭最爽的桥段之一。',
    tone: '庆祝',
    sceneTags: ['extract_success', 'red_loot'],
    example: '拿把跑刀枪在拐角直接夺舍了一套六套，爽翻！',
    sensitivity: 'safe',
  },
];

export interface DetectedSlangHit {
  entry: SlangEntry;
  matchedText: string;
}

export function detectSlangInText(text: string, dictionary: SlangEntry[]): DetectedSlangHit[] {
  const lower = text.toLowerCase();
  const hits: DetectedSlangHit[] = [];
  const seenIds = new Set<string>();

  for (const entry of dictionary) {
    const candidates = [entry.term, ...entry.synonyms].filter(Boolean);
    for (const candidate of candidates) {
      // Split composite titles like "出红 / 大红"
      const parts = candidate.split('/').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        if (part.length >= 2 && lower.includes(part.toLowerCase()) && !seenIds.has(entry.id)) {
          seenIds.add(entry.id);
          hits.push({ entry, matchedText: part });
          break;
        }
      }
      if (seenIds.has(entry.id)) break;
    }
  }
  return hits;
}

/**
 * Normalize user input by appending structured slang interpretations for LLM context (PRD §9).
 */
export function buildSlangContextNote(text: string, dictionary: SlangEntry[]): string {
  const hits = detectSlangInText(text, dictionary);
  if (hits.length === 0) return '';
  const lines = hits.map((h) => `- 「${h.matchedText}」(${h.entry.term})：${h.entry.meaning}`);
  return `【已识别的用户三角洲黑话】\n${lines.join('\n')}`;
}

/**
 * Recall 1-3 relevant slang entries for the active scene (PRD §9 RAG injection).
 */
export function recallSlangForScene(sceneId: SceneId, dictionary: SlangEntry[], limit = 3): SlangEntry[] {
  const matched = dictionary.filter((entry) => entry.sceneTags.includes(sceneId));
  return matched.slice(0, limit);
}

/**
 * Detect whether the user is asking for a beginner slang explanation (F-33).
 */
export function detectExplainIntent(
  text: string,
  dictionary: SlangEntry[],
): { isExplain: boolean; target?: SlangEntry; rawTerm?: string } {
  const explainPattern = /(?:什么是|啥是|啥意思|什么意思|怎么理解|科普一下|解释一下)\s*[「“"']?([\u4e00-\u9fa5a-zA-Z0-9]{2,10})[」”"']?/;
  const match = text.match(explainPattern);
  const trailingPattern = /[「“"']?([\u4e00-\u9fa5a-zA-Z0-9]{2,8})[」”"']?\s*(?:是什么意思|啥意思|是什么)/;
  const match2 = text.match(trailingPattern);
  const rawTerm = match?.[1] || match2?.[1];

  const hits = detectSlangInText(text, dictionary);
  if (match || match2) {
    return {
      isExplain: true,
      target: hits[0]?.entry,
      rawTerm: rawTerm || hits[0]?.matchedText,
    };
  }
  return { isExplain: false };
}
