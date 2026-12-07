import type { SceneId, StreamerQuoteEntry } from '@shared/types';

/**
 * Curated Delta Force streamer catchphrases & viral community meme quotes.
 * Users can browse, trigger Hackclaw voice/action delivery, ask for origin stories,
 * or add their own favorite streamer catchphrases locally.
 */
export const DEFAULT_STREAMER_QUOTES: StreamerQuoteEntry[] = [
  {
    id: 'yqj-gold-blueprint',
    streamer: '杨齐家',
    streamerAliases: ['杨起家', '老杨', '杨哥'],
    quote: '金图纸一个宝贝～',
    triggerSituation: '摸出金图纸 / 大金物资时',
    triggerKeywords: ['金图纸', '一个宝贝', '金图纸一个宝贝', '摸出金图纸', '出金图纸', '出金'],
    hackclawDelivery:
      '哇哦——「金图纸一个宝贝～」{title}这波直接老杨附体！快塞进安全箱锁死，别光顾着笑让人家蹲了！',
    origin:
      '虎牙《三角洲行动》人气主播「杨齐家」在直播摸金与《拯救大兵》系列中的招牌魔性口头禅，每次摸出金图纸或值钱宝贝都会拖长尾音喊一句“金图纸一个宝贝～”，连老飞宇等主播都在直播间现学模仿，成为全网洗脑名台词。',
    sceneTags: ['red_loot', 'extract_success'],
    emotion: 'ecstatic',
    actionId: 'takeoff',
  },
  {
    id: 'yqj-save-private',
    streamer: '杨齐家',
    streamerAliases: ['杨起家', '老杨', '杨哥'],
    quote: '拯救大兵计划启动！帮大兵起家！',
    triggerSituation: '破产 / 亏麻 / 连败需要回血翻身时',
    triggerKeywords: ['拯救大兵', '大兵', '帮大兵起家', '扶贫', '破产大兵'],
    hackclawDelivery:
      '收到！《拯救大兵计划》即刻启动！{title}别慌，就算仓库只剩几百哈夫币，今天小麦也陪你从零号大坝一路杀回身家千万！',
    origin:
      '出自杨齐家代表性直播企划《拯救大兵》：帮助资产见底甚至负数的“XX号大兵”粉丝账号从零开始打回资产，诞生了无数“1元大兵翻身”“帮助大兵起家前也曾是天才少年”等爆火切片名场面。',
    sceneTags: ['heavy_loss', 'loss_streak', 'game_start'],
    emotion: 'excited',
    actionId: 'headphones',
  },
  {
    id: 'yqj-eat-leftovers',
    streamer: '杨齐家',
    streamerAliases: ['杨起家', '老杨', '杨哥'],
    quote: '吃剩饭也能美美得吃！',
    triggerSituation: '跑刀后期捡漏 / 避战吃剩饭满载而归时',
    triggerKeywords: ['吃剩饭', '绝航跑刀', '捡漏', '清图队放过'],
    hackclawDelivery:
      '哈哈哈，谁说鼠鼠不能翻身？清图队吃肉咱喝汤，后期扫一圈核心区「吃剩饭也是美美得吃」，{title}这波纯赚不亏！',
    origin:
      '出自杨齐家绝密航天跑刀被清图队放过一马、后期在战局尾声捡漏“吃剩饭”狂吃数百万撤离的经典名场面，成为跑刀鼠鼠最爱的座右铭之一。',
    sceneTags: ['extract_success', 'greeting'],
    emotion: 'happy',
    actionId: 'cheer_coins',
  },
  {
    id: 'yqj-clear-map',
    streamer: '杨齐家',
    streamerAliases: ['杨起家', '老杨', '杨哥'],
    quote: '失传已久的杨氏清图法启动！',
    triggerSituation: '单三猛攻 / 连续灭队清场时',
    triggerKeywords: ['杨氏清图', '清图法', '单三清图', '清图'],
    hackclawDelivery:
      '信号破译器全开——失传已久的「杨氏清图法」启动！{title}把这图里的六套大哥全清干净，整个核心区都是咱的仓库！',
    origin:
      '出自杨齐家单三猛攻灭队高光切片《我将使出失传已久的杨氏清图法》，常被玩家用来调侃自己状态爆棚准备清场。',
    sceneTags: ['game_start', 'extract_success'],
    emotion: 'smug',
    actionId: 'headphones',
  },
  {
    id: 'suxing-hualai',
    streamer: '苏醒游戏解说',
    streamerAliases: ['苏醒', '花来士'],
    quote: '卸腿儿、封烟、头甲枪胸挂背包——花来！',
    triggerSituation: '低配修脚反杀 / 光速夺舍开大跑路时',
    triggerKeywords: ['花来', '花来士', '卸腿', '一秒变异', '变异流', '当思念飞过夜空'],
    hackclawDelivery:
      '经典夺舍口诀背起来：卸腿儿、封烟、头、甲、枪、胸挂、背包——花来！！{title}快溜，让对面扶起来发现自己变成阿萨拉小兵！',
    origin:
      '源自 B 站 UP 主「苏醒游戏解说」的《一秒变异》夺舍流教学，配乐《心之火》（“当思念飞过夜空”）与红狼典藏大招捏爆玫瑰动作结合，玩家齐喊“花来！”，官方甚至正式推出了同名成就「花来！」。',
    sceneTags: ['extract_success', 'red_loot'],
    emotion: 'excited',
    actionId: 'cheer_coins',
  },
  {
    id: 'laofeiyu-dechi',
    streamer: '老飞宇',
    streamerAliases: ['飞宇', '老飞宇66'],
    quote: '肥肥得吃！得吃小曲给我放起来！',
    triggerSituation: '满包高收益撤离 / 摸到肥包大赚时',
    triggerKeywords: ['得吃', '肥肥得吃', '美美得吃', '得吃小曲', '老飞宇'],
    hackclawDelivery:
      '报告{title}，背包收益爆表——「肥肥得吃」！赶紧把得吃小曲放起来，拉闸走人别回头！',
    origin:
      '老飞宇与《三角洲行动》直播圈最高频的撤离庆祝口头禅，“得吃”意为大丰收、赚得盆满钵满，通常搭配专属“得吃小曲”庆祝撤离。',
    sceneTags: ['extract_success', 'red_loot'],
    emotion: 'happy',
    actionId: 'cheer_coins',
  },
  {
    id: 'linshu-research',
    streamer: '林树',
    streamerAliases: ['林树三角洲', '武将杯'],
    quote: '林树科研改枪到位，直接拉满猛攻！',
    triggerSituation: '研究黑科技改枪 / 准备全装冲锋时',
    triggerKeywords: ['林树', '科研改枪', '科研', '武将杯', '腰射流'],
    hackclawDelivery:
      '科研配装同步完毕！{title}端好这套黑科技改枪方案，先让我甩个破译器扫点，咱们直接正面平推！',
    origin:
      '抖音千万粉丝三角洲头部主播「林树」以硬核科研改枪方案（如腰射流科研改法）和“林树武将杯”赛事闻名，玩家换上新奇高伤改枪时常戏称“开启科研”。',
    sceneTags: ['game_start', 'greeting'],
    emotion: 'smug',
    actionId: 'decode',
  },
  {
    id: 'mangquan-menggong',
    streamer: '莽权',
    streamerAliases: ['单四猛攻'],
    quote: '五图单四猛攻，不搜垃圾只打架！',
    triggerSituation: '起六套满改主动找人刚枪时',
    triggerKeywords: ['单四猛攻', '五图单四', '莽权', '只打架'],
    hackclawDelivery:
      '气势拉满啦{title}！「单四猛攻」模式启动——不过冲楼前记得先让我开个大招扫清老六位置，别一头扎进包围圈哦！',
    origin:
      '据萌娘百科考据，《三角洲行动》圈高频词“猛攻”最早源于主播「莽权」在直播中喊出的名句“五图单四猛攻”，如今已成为全装找人打架打法的代名词。',
    sceneTags: ['game_start'],
    emotion: 'excited',
    actionId: 'headphones',
  },
  {
    id: 'meme-haichi',
    streamer: '社区名场面',
    streamerAliases: ['鼠鼠大胜利'],
    quote: '还吃！收你们来了！',
    triggerSituation: '抓到敌方埋头舔包 / 鼠鼠反杀满编队时',
    triggerKeywords: ['还吃', '收你们来了', '抓舔包', '鼠鼠大胜利'],
    hackclawDelivery:
      '破译器扫到前面三个全蹲在包上不动啦——「还吃！收你们来了！」{title}趁现在丢雷架枪，把他们的肥包全端走！',
    origin:
      'B 站与抖音《三角洲行动》高燃反杀切片高频洗脑台词，专指敌人激战后贪心埋头舔包（“吃饭”）时被黄雀或鼠鼠一锅端收割的爽快瞬间。',
    sceneTags: ['extract_success', 'game_start'],
    emotion: 'smug',
    actionId: 'cheer_coins',
  },
  {
    id: 'meme-handsome',
    streamer: '社区名场面',
    streamerAliases: ['反向夺舍'],
    quote: '我帅得要命！',
    triggerSituation: '高光操作秀翻对手 / 反向夺舍整活时',
    triggerKeywords: ['帅得要命', '我帅得要命', '反向夺舍', '的要命'],
    hackclawDelivery:
      '这波操作太秀啦{title}！必须配一句干员名台词——「我帅得要命！」甚至想给对面盒子里塞颗红再扬长而去～',
    origin:
      '源自《三角洲行动》高人气干员语音梗与“反向夺舍”整活玩法（击倒对手后不扒装备反而塞个大红留下一句“我帅得要命”开大溜走），衍生出全网“XX得要命”造句热潮。',
    sceneTags: ['extract_success', 'red_loot', 'poked'],
    emotion: 'smug',
    actionId: 'wave',
  },
  {
    id: 'meme-dashabi',
    streamer: '社区名场面',
    streamerAliases: ['仪典匕首'],
    quote: '大沙匕！我还以为 2×3 要出步战车大红了！',
    triggerSituation: '开大保险看到 2×3 格子结果出紫色仪典匕首破防时',
    triggerKeywords: ['大沙匕', '仪典匕首', '2x3', '2×3', '步战车', '一袋水泥', '大保险'],
    hackclawDelivery:
      '哈哈哈血压上来了吧{title}！保险柜转出 2×3 格子心跳飙到 180，结果一揭晓是个紫色「大沙匕」……没事没事，下个保险一定出真大红！',
    origin:
      '《三角洲行动》玩家公认头号诈骗物资：紫色收藏品「仪典匕首」体积为 2×3，与大红步战车模型完全一致且常刷在大保险箱里，开箱空欢喜一场让无数玩家破防并赐名“大沙匕”。',
    sceneTags: ['heavy_loss', 'kia'],
    emotion: 'empathetic',
    actionId: 'hold_head',
  },
  {
    id: 'meme-yiwu-heart',
    streamer: '社区名场面',
    streamerAliases: ['非酋之心'],
    quote: '义乌之心！乍一看是非洲之心，结果是个非酋之心！',
    triggerSituation: '摸到外观酷似非洲之心的廉价晶簇空欢喜时',
    triggerKeywords: ['义乌之心', '非酋之心', '纯净人工晶簇', '人工晶簇', '假心'],
    hackclawDelivery:
      '噗——{title}你摸到的怕不是「义乌之心」吧？图标长得跟非洲之心一模一样，连检视动画都不给，堪称哈夫克头号高仿小商品！',
    origin:
      '道具「纯净人工晶簇」图标与顶级大红「非洲之心」几乎一模一样，但既没有专属检视动画、价格也天差地别，被玩家戏称为“义乌小商品版非洲之心（义乌之心 / 非酋之心）”。',
    sceneTags: ['heavy_loss', 'kia'],
    emotion: 'empathetic',
    actionId: 'empty_pockets',
  },
  {
    id: 'meme-bridge-camp',
    streamer: '社区名场面',
    streamerAliases: ['堵桥', '乌鲁鲁', '德穆兰'],
    quote: '小心发射桥堵桥乌鲁鲁和超雄老太！',
    triggerSituation: '航天基地准备走发射桥 / 飞升撤离时',
    triggerKeywords: ['堵桥', '堵桥来', 'dql', '乌鲁鲁', '超雄老太', '德穆兰', '发射桥', '飞升'],
    hackclawDelivery:
      '警报拉响！{title}进航天基地千万盯着发射桥——防完架狙巡飞弹的「堵桥乌鲁鲁」，还得防发射台锁头抽人的「超雄老太」德穆兰！',
    origin:
      '航天基地两大著名噩梦：架死发射桥撤离必经之路的乌鲁鲁巡飞弹“堵桥”流派，以及在发射区高台超远距离锁头狙人的 BOSS 安全总监德穆兰（玩家爱称“超雄老太”）。',
    sceneTags: ['kia', 'game_start', 'loss_streak'],
    emotion: 'worried',
    actionId: 'corner_hide',
  },
  {
    id: 'meme-rat-code',
    streamer: '社区名场面',
    streamerAliases: ['鼠鼠暗号', '摆摊'],
    quote: '鼠鼠这么可爱，怎么可能背刺呢～',
    triggerSituation: '对暗号交朋友 / 绝密摆摊和平发育时',
    triggerKeywords: ['对暗号', '鼠鼠暗号', '摆摊', '背刺', '鼠鼠进行曲'],
    hackclawDelivery:
      '蹲起蹲起、切刀敲墙！「鼠鼠这么可爱，怎么可能背刺呢～」不过{title}还是留个心眼，邪恶绿裤子演戏的时候可真不少！',
    origin:
      '源自《三角洲行动》独特的鼠鼠和平社交文化：跑刀玩家通过特定节奏蹲起或敲墙对暗号、甚至摆摊互换补给，弹幕常刷“鼠鼠这么可爱怎么可能背刺呢”进行自嘲。',
    sceneTags: ['greeting', 'poked'],
    emotion: 'energetic',
    actionId: 'wave',
  },
  {
    id: 'meme-lemon-tea',
    streamer: '社区名场面',
    streamerAliases: ['关山南越'],
    quote: '打老大一枪不开，柠檬茶抢得倒是挺快！',
    triggerSituation: '队友抢包摸物资 / 提到赛伊德和柠檬茶时',
    triggerKeywords: ['关山南越', '柠檬茶', '生津柠檬茶', '抢包', '赛伊德'],
    hackclawDelivery:
      '哈哈哈梦回「关山南越」！打赛伊德一枪不开，舔包抢生津柠檬茶手速比谁都快——{title}记得跟队友提前分好大红，别演变成世界频道刷屏大战！',
    origin:
      '三角洲内测期经典名梗：玩家“关山南越”打 BOSS 赛伊德一枪未开却光速顺走队友的生津柠檬茶，引发世界频道刷屏控诉，官方后来直接把“关山南越”做成了收集生津柠檬茶的正式支线任务。',
    sceneTags: ['kia', 'heavy_loss', 'extract_success'],
    emotion: 'annoyed',
    actionId: 'dodge',
  },
  {
    id: 'meme-diurenche',
    streamer: '社区名场面',
    streamerAliases: ['麦小鼠', '跳水撤离'],
    quote: '丢人撤也是撤！安全箱塞满就不算亏！',
    triggerSituation: '超时迷失 / 航天跳水保安全箱 / 麦小鼠自嘲时',
    triggerKeywords: ['丢人撤', '跳水撤离', '跳海', '麦小鼠', '广西大师', '喂饭'],
    hackclawDelivery:
      '别害羞{title}！只要顶级安全箱塞得满满当当，「丢人撤」也是战略转移——麦小鼠先把广西大师小曲切起来，下把继续摸金！',
    origin:
      '由“丢包撤”衍生出的爆笑黑话：玩家通过主动跳水/阵亡带走安全箱内大红被称为“丢人撤 / 跳水撤离”；而侦察干员骇爪（麦晓雯）也因极适合静默摸金被玩家亲切称为“麦小鼠”。',
    sceneTags: ['kia', 'heavy_loss', 'loss_streak'],
    emotion: 'empathetic',
    actionId: 'empty_pockets',
  },
];

export interface DetectedStreamerQuoteHit {
  entry: StreamerQuoteEntry;
  matchedText: string;
  matchType: 'quote' | 'keyword' | 'streamer';
}

export function renderQuoteDelivery(entry: StreamerQuoteEntry, userTitle: string): string {
  return entry.hackclawDelivery.replace(/\{title\}/g, userTitle || '长官');
}

/**
 * Match user text against known streamer catchphrases & trigger keywords.
 * Priority: exact quote > specific trigger keyword > streamer name/alias.
 */
export function detectStreamerQuoteInText(
  text: string,
  quotes: StreamerQuoteEntry[],
): DetectedStreamerQuoteHit[] {
  const lower = text.trim().toLowerCase();
  if (!lower) return [];

  const scored: Array<DetectedStreamerQuoteHit & { score: number }> = [];
  const seenIds = new Set<string>();

  for (const entry of quotes) {
    const cleanQuote = entry.quote.replace(/[「」~～！!。，,\s]/g, '').toLowerCase();
    if (cleanQuote.length >= 3 && lower.replace(/[「」~～！!。，,\s]/g, '').includes(cleanQuote)) {
      seenIds.add(entry.id);
      scored.push({ entry, matchedText: entry.quote, matchType: 'quote', score: 100 + cleanQuote.length });
      continue;
    }

    let bestKw: string | null = null;
    for (const kw of entry.triggerKeywords) {
      const k = kw.trim().toLowerCase();
      if (k.length >= 2 && lower.includes(k)) {
        if (!bestKw || k.length > bestKw.length) {
          bestKw = kw;
        }
      }
    }
    if (bestKw) {
      seenIds.add(entry.id);
      scored.push({ entry, matchedText: bestKw, matchType: 'keyword', score: 50 + bestKw.length });
      continue;
    }

    const streamerTerms = [entry.streamer, ...(entry.streamerAliases || [])];
    for (const st of streamerTerms) {
      const s = st.trim().toLowerCase();
      if (s.length >= 2 && s !== '社区名场面' && lower.includes(s) && !seenIds.has(entry.id)) {
        seenIds.add(entry.id);
        scored.push({ entry, matchedText: st, matchType: 'streamer', score: 20 + s.length });
        break;
      }
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map(({ entry, matchedText, matchType }) => ({ entry, matchedText, matchType }));
}

export function buildStreamerQuoteContextNote(
  text: string,
  quotes: StreamerQuoteEntry[],
): string {
  const hits = detectStreamerQuoteInText(text, quotes).slice(0, 2);
  if (hits.length === 0) return '';
  const lines = hits.map(
    (h) =>
      `- 出处【${h.entry.streamer}】名台词「${h.entry.quote}」（触发情境：${h.entry.triggerSituation}；背景：${h.entry.origin}）`,
  );
  return `【命中的三角洲主播名台词/社区热梗（请用麦晓雯口吻自然玩梗接话）】\n${lines.join('\n')}`;
}

export function recallStreamerQuotesForScene(
  sceneId: SceneId,
  quotes: StreamerQuoteEntry[],
  limit = 2,
): StreamerQuoteEntry[] {
  return quotes.filter((q) => q.sceneTags.includes(sceneId)).slice(0, limit);
}
