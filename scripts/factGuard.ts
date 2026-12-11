/**
 * 事实硬拦截规则（buildDynamicExamples 与 validateSftDataset 共用）。
 *
 * 背景：仓库原有静态知识库存在过时版本信息与编造词条，下游语料跟着出错。
 * 本轮审计逐条修掉了源头数据，这里把「已经踩过的坑」固化成正则黑名单，
 * 任何语料（种子 / 扩增 / 手工新增）只要命中即判定为事实错误，
 * 运行时精选池直接剔除、质检直接判失败，防止以后再混进来。
 *
 * 维护原则：
 *   - 只拦「已经确证为错」的表述，不拦正确的历史说明（例如"屏蔽区已移除"是允许的）。
 *   - 规则只增不减；删除规则前必须先确认对应表述其实有实据。
 */

export interface FactRule {
  code: string;
  /** 为什么是错的（写进质检报告） */
  reason: string;
  test: (text: string) => boolean;
}

/**
 * 具体报价拦截：静态物价已从知识库彻底删除，语料里也不允许出现死价。
 *
 * 注意只拦「价格语境」，不能误伤入场战备门槛（11.25 万 / 18.75 万 / 55 万 / 60 万 / 78 万
 * 这些是 GEAR_VALUE_THRESHOLDS 里的入场条件，不是物价，语料可以正常讲）。
 */
const STATIC_PRICE_RE =
  /(?:约|大概|值|卖|参考价|实时价|行情价|价格|造价|成本)\s*\d{2,4}(?:\.\d+)?\s*万|\d{3,4}\s*万\s*哈夫币|(?:价值|值|造价|成本)\s*[才约大概仅也就]{0,3}\s*[一二三四五六七八九十百]{1,3}多?万|百万起步|百万成本|成本百万/;

/**
 * 入场门槛豁免：`准入价值 60 万哈夫币`、`战备上限 250 万` 这类是**门槛数字**，不是物价。
 * 先把这些片段挖掉，再过 STATIC_PRICE_RE，避免长期把门槛当死价误杀。
 */
const GEAR_VALUE_CONTEXT_RE =
  /(?:准入|入场|门槛|战备(?:总)?价值|战备上限|限额|另算)[^，。]{0,8}\d{2,4}(?:\.\d+)?\s*万/g;

/** 带否定/解释豁免的断言式命中：片段里出现否定词就放行 */
function assertiveHit(text: string, re: RegExp, negRe = /不|别|非|并非|而不是/): boolean {
  const segs = text.match(re);
  return Boolean(segs) && (segs as string[]).some((seg) => !negRe.test(seg));
}

export const FACT_RULES: FactRule[] = [
  {
    code: 'removed_quote_haichi',
    reason: '「还吃！收你们来了」查无实据，已从 streamerQuotes 删除，不得再出现',
    test: (t) => /还吃[！!，,]?\s*收你们来了|收你们来了/.test(t),
  },
  {
    code: 'removed_quote_safebox_ad',
    reason: '「赛季安全箱宣传片 / 塔科夫宣传片」查无实据，已删除，不得再出现',
    test: (t) => /安全箱宣传片|塔科夫宣传片/.test(t),
  },
  {
    code: 'removed_quote_inspect',
    reason: '「诶，怎么触发检视了？」查无实据，已删除，不得再出现',
    test: (t) => /怎么触发检视|触发检视了/.test(t),
  },
  {
    code: 'static_price',
    reason: '本地已彻底删除静态报价，语料不得出现任何具体价格数字或"多少万"量级（入场门槛除外）',
    test: (t) => STATIC_PRICE_RE.test(t.replace(GEAR_VALUE_CONTEXT_RE, '')),
  },
  {
    code: 'train_wait_3min',
    reason:
      '长弓溪谷列车机制：拉闸后 1 分钟开门 + 再 5 分钟（合计 6 分钟倒计时），"再等 3 分钟"是过时错误',
    test: (t) => /再等\s*3\s*分钟|等\s*3\s*分钟发车|拉闸后\s*3\s*分钟发车/.test(t),
  },
  {
    code: 'radar_jammer_zone',
    reason: '长弓溪谷雷达站信号屏蔽区已在 S11 移除，不得再当作现存机制描述（"已移除"的说明除外）',
    test: (t) => /屏蔽区/.test(t) && !/已移除/.test(t),
  },
  {
    code: 'inspect_auto_trigger',
    reason: '检视动画需成功撤离带出后才解锁，局内摸到不会自动触发',
    test: (t) => /拿起来居然自动|自动转动作|自动触发检视|摸到就自动检视/.test(t),
  },
  {
    code: 'dashabi_slot_wrong',
    reason: '步战车模型与仪典匕首同为 2×3，不得说成步战车不是 2×3',
    test: (t) => /步战车[^，。]{0,8}不是\s*2\s*[×x*]\s*3/.test(t),
  },
  {
    code: 'handsome_not_duoshe',
    reason: '「我帅得要命」正是「反向夺舍」的固定收尾台词，不得说成与反向夺舍无关',
    test: (t) => /不是[^，。]{0,8}反向夺舍/.test(t),
  },
  {
    code: 'hualai_invented_by_suxing',
    reason: '「花来」源自红狼典藏皮肤「蚀金玫瑰」开大捏玫瑰动画，不是苏醒发明',
    // 否定词常落在片段外（"别把‘花来’说成苏醒发明的词"），按句判断
    test: (t) =>
      t
        .split(/[。；！？\n]/)
        .some(
          (seg) =>
            /苏醒[^，]{0,12}发明[^，]{0,6}花来|花来[^，]{0,14}苏醒[^，]{0,8}发明/.test(seg) &&
            !/不|别|非/.test(seg),
        ),
  },
  {
    code: 'dechi_exclusive',
    reason: '「得吃」是三角洲直播圈通用庆祝词，不是老飞宇专属口头禅',
    test: (t) =>
      /老飞宇[^，。]{0,12}(?:专属|发明|独有)[^，。]{0,6}得吃|得吃[^，。]{0,12}老飞宇[^，。]{0,6}(?:专属|发明)/.test(
        t,
      ),
  },
  {
    code: 'linshu_research_signature',
    reason: '林树公认口头禅是"威风的龙（微波炉）！到！！"，且已转型扶贫主播，别把科研改枪当他的招牌',
    test: (t) => /林树[^，。]{0,8}科研改枪|科研改枪到位/.test(t),
  },
  {
    code: 'jiahao_derogatory',
    reason: '嘉豪语义已在 2026 反转（官方表态"嘉豪从来不是贬义词"），不得再说成骂人/贬义',
    // 只拦断言式（"嘉豪就是骂人"），豁免否定式（"嘉豪从来不是贬义词""早就不算骂人了"）
    test: (t) => {
      const segs = t.match(/嘉豪[^。]{0,40}(?:骂人|贬义)/g);
      return (
        Boolean(segs) &&
        (segs as string[]).some((seg) => !/不|2025|2026|原先|起初|最早|当年|后来|反转|稀释/.test(seg))
      );
    },
  },
  {
    code: 'laotai_drop_wrong',
    reason: '超雄老太（德穆兰）专属信物是「脑机控制端子」，没有"老太头"这件掉落',
    test: (t) => /老太头/.test(t),
  },
  {
    code: 'africa_heart_guaranteed',
    reason: '非洲之心只是极小概率掉落，不得说成必出',
    test: (t) => /必出非洲之心|非洲之心必出/.test(t),
  },
  {
    code: 'demulan_fixed_spawn',
    reason: '德穆兰随机刷在花园或发射区（与哈德森互斥），不是固定在发射区',
    test: (t) => /德穆兰[^，。]{0,10}固定[^，。]{0,6}发射区|老太[^，。]{0,8}固定在发射区/.test(t),
  },
  {
    code: 'babaozhou_fake_mechanism',
    reason: '「八宝粥」是戏称/彩蛋词，不存在"聊天框输入自动替换"这类具体机制',
    test: (t) => /八宝粥[^，。]{0,12}自动替换|聊天框输入[^，。]{0,10}八宝粥/.test(t),
  },
  {
    code: 'yayi_wrong_owner',
    reason: '「牙医」是乌鲁鲁破片手雷打法流派，不是牧羊人本人',
    test: (t) =>
      /牙医[^。]{0,8}(?:就是|指的是|等于|即)[^。]{0,6}牧羊人|牧羊人[^。]{0,6}(?:就是|指的是|等同于)[^。]{0,6}牙医/.test(
        t,
      ),
  },
  {
    code: 'linshu_research_origin',
    reason:
      '林树带火的是巴克什/监狱「女鬼流」（MP7 麦小雯蹲走）与《拯救大兵》扶贫局，检索不到"科研改枪"佐证；别把科研改枪写进他的出处',
    test: (t) => /林树[^。]{0,30}(?:科研|腰射流科研)|(?:科研改枪|腰射流)[^。]{0,12}林树/.test(t),
  },
  {
    code: 'az3_supercritical_normal_extract',
    reason:
      'S12 限时绝密行动「AZ3-超临界」常规撤离点全部关闭、只能拉闸撤离，且门槛是 30 级 + 60 万准入（别与绝密航天 60 万那档混）',
    test: (t) =>
      /超临界[^。]{0,20}(?:常规撤离点|常规点)[^。]{0,8}(?:可|能|照常|正常)[^。]{0,6}撤/.test(t) ||
      /超临界[^。]{0,14}(?:不用拉闸|可以不拉闸|走常规撤)/.test(t),
  },
  {
    code: 'kouqin_unverified_range',
    reason:
      '「守夜人口琴」能吹多远、是否分敌我，各攻略口径不一、未核实，不得报死米数；也别把它叫成「口风琴」（那是带管键盘乐器）',
    test: (t) =>
      /口琴[^。]{0,16}\d{1,3}\s*米[^。]{0,10}(?:听见|听到|可听)/.test(t) ||
      /守夜人口风琴/.test(t),
  },
  {
    code: 'yanyangtian_as_official_voice',
    reason:
      '「又是艳阳天，又是大晴天，你在干什么」出自自然锦鲤的二创动画，不是官方干员配音；「能给点小金吗」同理出自二创',
    test: (t) =>
      /(?:艳阳天|大晴天)[^。]{0,20}(?:干员语音|官方语音|游戏内语音)/.test(t) ||
      /(?:给点小金|你有小金吗)[^。]{0,20}(?:干员语音|官方语音|游戏内语音)/.test(t),
  },
  {
    code: 'az3_supercritical_shrinking_circle',
    reason:
      'AZ3「超临界」的辐射区是「持续向外扩散、越铺越大」（官方「扩散开始，请撤离至污染半径之外」），不是缩圈/毒圈缩小',
    test: (t) =>
      /(?:超临界[^。]{0,24})?(?:辐射区|辐射圈|辐射范围)[^。]{0,12}(?:越缩越小|不断缩小|往中心缩|逐渐缩小)/.test(t) ||
      /(?:毒圈|辐射圈)[^。]{0,8}(?:缩小|越缩越小)/.test(t),
  },
  {
    code: 'az3_supercritical_single_gate',
    reason:
      '超临界不是只有一个闸：核心区主楼二号控制室、主楼对面餐厅各有一个闸点，任选其一即可开启撤离，实际放出的撤离点随辐射圈位置变化',
    test: (t) =>
      /超临界[^。]{0,30}(?:只有一个闸|只有一处闸|唯一的闸|必须抢指定闸|指定闸点)/.test(t) ||
      /超临界[^。]{0,20}只能走[^。]{0,6}(?:东闸|西闸|南闸|北闸)/.test(t),
  },
  {
    code: 'az3_supercritical_dec18',
    reason:
      '「超临界 12 月 18 日才开」是二手攻略的错报（还配了 2027 年 1 月 25 日这种错年份）；官方口径是微光赛季内限时开启、随赛季下架，不报死日期',
    test: (t) =>
      /(?:12\s*月\s*18\s*日|十二月十八日)[^。]{0,14}超临界|超临界[^。]{0,14}(?:12\s*月\s*18\s*日|十二月十八日)/.test(
        t,
      ),
  },
  {
    code: 'peak_league_early_nov',
    reason: '纵横巅峰赛是 2026-12-11 开赛（到 2027-01-11），"11 月 5 日/11 月上旬上线"是上线前的旧爆料，已被官方定档否掉',
    test: (t) =>
      /(?:11\s*月\s*5\s*日|11\s*月上旬|十一月上旬)[^。]{0,16}巅峰赛|巅峰赛[^。]{0,16}(?:11\s*月\s*5\s*日|11\s*月上旬)/.test(
        t,
      ),
  },
  {
    code: 'peak_league_gear_loss',
    reason: '纵横巅峰赛的核心机制是「入局战备无损耗」——对局结束带入装备原样返还，只有门票和局内捡的物资不带走；说"死了照样掉装备"是反的',
    test: (t) => {
      const segs = t.match(/巅峰赛[^。]{0,30}(?:掉装备|装备掉|掉光|装备损失|照样掉|会掉)/g);
      return Boolean(segs) && (segs as string[]).some((seg) => !/不/.test(seg));
    },
  },
  {
    code: 'demuyan_as_in_game_voice',
    reason:
      '「德穆艳 / 英语总监」是 2026 年 10 月后玩家把刘晓艳与德穆兰融合的二创，12 月官方请本人到场 Cos 整活；不是游戏内干员、不是官方配音',
    test: (t) =>
      assertiveHit(
        t,
        /德穆艳[^。]{0,26}(?:干员|官方语音|游戏内语音|配音)|英语总监[^。]{0,22}(?:干员|官方语音|游戏内语音)/g,
        /不|别|非|二创|cos|真人|玩家/i,
      ),
  },
  {
    code: 's12_cn_start_date',
    reason: 'S12「微光」国服是 2026-11-05 开启；11 月 10 日是台服/国际服（Garena）的更新时间，别拿来说国服',
    test: (t) => /国服[^。]{0,16}11\s*月\s*10\s*日/.test(t),
  },
  {
    code: 'zenith_port_loot_map',
    reason: '天际港是全面战场（攻防/占领）图，没有密码门、不带出物资、不能摸金；把它当烽火地带搜打撤图讲是错的',
    test: (t) => {
      const segs = t.match(/天际港[^。]{0,24}(?:密码门|密码房|摸金|搜打撤|出大红|带出物资)/g);
      return Boolean(segs) && (segs as string[]).some((seg) => !/(没有|不带出|不能|别|不是)/.test(seg));
    },
  },
  {
    code: 'zenith_port_riptide_one_missile',
    reason: '天际港「巨浪」要 C 点阶段累计打两发制导导弹才触发（第一发只算铺垫），不是一发就掀浪',
    test: (t) => /天际港[^。]{0,20}(?:一发|一枚)[^。]{0,10}(?:制导导弹|导弹)[^。]{0,12}(?:触发|掀起|就来)/.test(t),
  },
  {
    code: 'an94_sustained_1800',
    reason:
      'AN94 是两段射速：只有前 2~3 发到 1800 发/分，之后全自动掉到 600 发/分；说它「1800 射速能扫射/泼水压制」正好讲反了，它是点射枪',
    test: (t) =>
      /AN-?94[^。]{0,26}1800[^。]{0,18}(?:扫射|泼水|压制|按住开火)/i.test(t) ||
      /AN-?94[^。]{0,18}(?:高射速|射速快)[^。]{0,12}(?:扫射|泼水)/i.test(t),
  },
  {
    code: 'yilibudao_carry_gear',
    reason: '「屹立不倒」不能带枪、不能穿装备，只能选威龙或深蓝、靠技能与近战刀输出',
    test: (t) => /屹立不倒[^。]{0,24}(?:带枪|穿装备|带装备|带武器|自选干员)/.test(t),
  },
  {
    code: 'yilibudao_fall_free',
    reason: '「屹立不倒」掉出屋顶战斗区域就算淘汰，自己失足也给对手加分，不是白掉',
    test: (t) => /(?:掉下去|掉出|摔下去|坠落)[^。]{0,14}(?:不算|不扣|不给分|白掉)/.test(t),
  },
  {
    code: 'yilibudao_ult_free',
    reason: '「屹立不倒」开场大招是锁的，要靠抢隐匿协议箱解锁（威龙 1 个、深蓝 2 个），不是开局就能放',
    test: (t) => /屹立不倒[^。]{0,26}(?:开局|一上来|开场)[^。]{0,10}(?:就能|直接|可以)[^。]{0,6}(?:开大|放大招|虎蹲炮|开盾)/.test(t),
  },
];

/** 返回命中的全部规则（可能为空数组） */
export function findFactViolations(text: string): FactRule[] {
  return FACT_RULES.filter((rule) => rule.test(text));
}

/** 只要命中任一条就返回 true */
export function hasFactViolation(text: string): boolean {
  return FACT_RULES.some((rule) => rule.test(text));
}

/** 命中规则的 code 列表，便于写进 manifest / 报告 */
export function factViolationCodes(text: string): string[] {
  return FACT_RULES.filter((rule) => rule.test(text)).map((rule) => rule.code);
}
