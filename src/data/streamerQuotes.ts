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
      '科研配装同步完毕！{title}端好这套黑科技改枪方案，先让我开破译器扫点，咱们直接正面平推！',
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
      '《三角洲行动》玩家公认头号诈骗物资：紫色收藏品「仪典匕首」体积为 2×3，与大红步战车模型完全一致且常刷在大保险箱里，连同电动车电池、马赛克灯台、一袋水泥并称开箱血压四件套，让无数玩家破防并赐名“大沙匕”。',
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
      '航天基地两大著名噩梦：架死发射桥撤离必经之路的乌鲁鲁巡飞弹“堵桥”流派（大厅招募定型文“DQL/堵桥来”），以及在发射区高台超远距离锁头狙人的 BOSS 安全总监德穆兰（玩家爱称“超雄老太”）。',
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
      '源自《三角洲行动》独特的鼠鼠和平社交文化：跑刀玩家通过特定节奏蹲起或敲墙打枪声（“哒、哒、哒哒哒”）对暗号、甚至在绝密摆摊互换补给，弹幕常刷“鼠鼠这么可爱怎么可能背刺呢”。',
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
      '别害羞{title}！只要安全箱塞得满满当当，「丢人撤」也是战略转移——麦小鼠先把广西大师小曲切起来，下把继续摸金！',
    origin:
      '由“丢包撤”衍生出的爆笑黑话：玩家通过主动跳水/阵亡带走安全箱内大红被称为“丢人撤 / 跳水撤离”；而侦察干员骇爪（麦晓雯）也因极适合静默摸金被玩家亲切称为“麦小鼠”，专属小曲是《广西大师》。',
    sceneTags: ['kia', 'heavy_loss', 'loss_streak'],
    emotion: 'empathetic',
    actionId: 'empty_pockets',
  },
  {
    id: 'meme-hajifeng-cleaner',
    streamer: '社区名场面',
    streamerAliases: ['哈基蜂', '保洁部部长'],
    quote: '整个航天只能有一个姓哈的，我，保洁部部长哈基蜂是也！',
    triggerSituation: '蜂医跑刀冲核心区扫空小蓝小紫「时尚小垃圾」时',
    triggerKeywords: ['哈基蜂', '哈吉蜂', '保洁部部长', '时尚小垃圾', '小博博'],
    hackclawDelivery:
      '噗哈哈「保洁部部长哈基蜂」来报道啦！不管总裁室几队在打架，先把地上的小蓝小紫时尚小垃圾扫得一根毛都不剩再说，{title}快撤！',
    origin:
      '抖音与 B 站爆火名场面：一名跑刀蜂医不管总裁室交火，冲进去当着满编队的面把所有小蓝小紫甚至牛角耳环扫空后潇洒溜走，并喊出“整个航天只能有一个姓哈的，我，保洁部部长哈吉蜂是也”；蜂医搞笑二创合集也统称“哈基蜂/小博博”。',
    sceneTags: ['extract_success', 'greeting', 'heavy_loss'],
    emotion: 'smug',
    actionId: 'cheer_coins',
  },
  {
    id: 'meme-weilong-dragon',
    streamer: '社区名场面',
    streamerAliases: ['威龙是龙', '威风的龙'],
    quote: '冷知识：威龙是龙，龙会飞很正常！',
    triggerSituation: '威龙喷气飞天、蹲离谱高点或秀身法时',
    triggerKeywords: ['威龙是龙', '龙会飞', '威风的龙', '飞天威龙'],
    hackclawDelivery:
      '冷知识来咯{title}——「威龙是龙，龙会飞、在天上趴着也很正常吧！」不过小心喷气落地成盒变成飞天快递盒哦～',
    origin:
      '抖音与 B 站百万赞洗脑句式：因突击干员威龙凭借动力推进能频繁飞上集装箱、房梁甚至高空离谱点位狙人，玩家纷纷刷“冷知识：威龙是龙，龙会飞/站得高很正常”配图鬼畜。',
    sceneTags: ['game_start', 'extract_success'],
    emotion: 'excited',
    actionId: 'takeoff',
  },
  {
    id: 'meme-jiahao-style',
    streamer: '社区名场面',
    streamerAliases: ['嘉豪打法', '嘉豪威龙'],
    quote: '4:3 英文语音走路 13 抖枪——这把实在太嘉豪了！',
    triggerSituation: '使用威龙耍帅整活配装 / 调侃很嘉豪的身法时',
    triggerKeywords: ['嘉豪', '嘉豪打法', '嘉豪威龙', '13抖枪', '很嘉豪', '豪到我了', '我来同你玩'],
    hackclawDelivery:
      '哟哟哟{title}这身太嘉豪啦！4:3 拉伸开起来、英文语音切好、赤枭一甩走路狂切 13 抖枪，再配一句飞虎「我来同你玩」——豪到对面头皮发麻！',
    origin:
      '2025-2026 短视频顶流出圈梗「嘉豪打法」：干员选威龙（吴彦祖飞虎皮肤）、刀皮赤枭/怜悯、4:3 分辨率配英文语音、走路无时不刻 13 抖枪狂切单连发、打狙只用镭射据枪，被全网调侃“很嘉豪 / 豪到我了”。',
    sceneTags: ['game_start', 'greeting'],
    emotion: 'smug',
    actionId: 'headphones',
  },
  {
    id: 'meme-peel-garlic',
    streamer: '社区名场面',
    streamerAliases: ['剥蒜的情谊'],
    quote: '转角触发《剥蒜的情谊》！对面同步双拉！',
    triggerSituation: '转角撞见两个人同步跳拉或赛伊德双拉秒杀时',
    triggerKeywords: ['剥蒜的情谊', '剥蒜', '同步跳拉', '双拉'],
    hackclawDelivery:
      '嘶——BGM 自动响起《剥蒜的情谊》！！转角突然两个大哥同步跳拉（或者老赛带机枪哥双拉），{title}下把咱先开破译器扫清拐角、顺手放闪光巡飞器再走！',
    origin:
      'B 站、抖音数百期超火连载名场面合集《剥蒜的情谊》：专配战局中两名对手行动诡异同步跳拉，或转角突然撞见 BOSS 赛伊德与重机枪小兵“双拉”集火瞬秒的喜剧名场面（源自歌曲空耳谐音）。',
    sceneTags: ['kia', 'loss_streak'],
    emotion: 'empathetic',
    actionId: 'hold_head',
  },
  {
    id: 'meme-space-formula',
    streamer: '悟凯（航天公式化）',
    streamerAliases: ['悟凯', '航天公式化'],
    quote: '航天公式化：速度越快 timing 越多，过就死不过也死！',
    triggerSituation: '打航天基地算复活点时间轴、拦截抓 timing 时',
    triggerKeywords: ['航天公式化', '公式化', '悟凯', '过就死', 'timing越多'],
    hackclawDelivery:
      '警报！{title}进绝航可别瞎跑——记住公式化名言「速度越快 timing 越多，过就死、不过也死」，先让小麦扫描前面卡点的大哥在哪儿！',
    origin:
      '抖音知名主播“悟凯”开创并全网走红的航天基地出生点拦截套路：通过背板各出生点跑图时间差提前架死第一队，“过就死，不过也死”“速度越快，timing 越多”成为玩家 DNA 级台词。',
    sceneTags: ['game_start', 'kia'],
    emotion: 'smug',
    actionId: 'decode',
  },
  {
    id: 'meme-inspect-trigger',
    streamer: '社区名场面',
    streamerAliases: ['触发检视'],
    quote: '诶，怎么触发检视了？！',
    triggerSituation: '开箱摸出带专属检视动画的顶级大红（非洲之心/海洋之泪等）时',
    triggerKeywords: ['触发检视', '怎么触发检视了', '检视动画'],
    hackclawDelivery:
      '哇啊啊啊！！{title}拿起来居然自动转动作——「诶，怎么触发检视了？！」是货真价实带检视的顶级大红，赶紧塞死安全箱准备撤！！',
    origin:
      'B 站百万播放热梗：由于非洲之心等最稀有顶级大红藏品（对比义乌之心等假货）拥有独特的全屏检视动画，主播与玩家摸到大红往往故意凡尔赛尖叫一句“诶，怎么触发检视了？！”。',
    sceneTags: ['red_loot', 'extract_success'],
    emotion: 'ecstatic',
    actionId: 'takeoff',
  },
  {
    id: 'meme-safebox-ad',
    streamer: '社区名场面',
    streamerAliases: ['安全箱宣传片', '塔科夫宣传片'],
    quote: '赛季安全箱宣传片启动！塞不进就变塔科夫宣传片！',
    triggerSituation: '摸到大体积大红（2×3/3×3/1×4滑膛枪/3×4火箭燃料）考验安全箱时',
    triggerKeywords: ['安全箱宣传片', '赛季安全箱宣传片', '塔科夫宣传片', '2个2×3', '两个2×3', '2个2x3'],
    hackclawDelivery:
      '笑死，{title}这把直接拍上「赛季安全箱宣传片」了！能塞进安全箱就是爽吃大结局；要是掏出 1×4 滑膛枪或两个 2×3 塞不下，那咱立刻切「塔科夫宣传片」心跳拉满跑撤离！',
    origin:
      '社区超高频弹幕梗：开箱摸出超大体积大红刚好被 3×3 顶级安全箱保下时弹幕刷屏“赛季安全箱宣传片”；若摸出 1×4 滑膛枪、3×4 火箭燃料或“不好，是 2 个 2×3”塞不进安全箱被迫肉身撤离，则刷“塔科夫宣传片”。',
    sceneTags: ['red_loot', 'heavy_loss'],
    emotion: 'excited',
    actionId: 'unbox',
  },
  {
    id: 'meme-big-colander',
    streamer: '社区名场面',
    streamerAliases: ['大漏勺'],
    quote: '好家伙，全图最大漏勺竟在我身边！',
    triggerSituation: '别人搜过的核心区/钥匙房居然还漏着红卡或大红没捡时',
    triggerKeywords: ['大漏勺', '漏勺', '漏红', '漏卡'],
    hackclawDelivery:
      '嘿嘿最爱遇上「大漏勺」了！！前面那队把核心区扫了个底朝天结果桌上红卡没看见，全便宜咱俩啦，{title}快揣兜里溜！',
    origin:
      '短视频超爽系列核心梗：“大漏勺”指把高价值房间或点位舔了一遍却把最显眼的大红或房卡漏掉的粗心玩家，让尾随进来的鼠鼠瞬间逆天改命暴富。',
    sceneTags: ['extract_success', 'red_loot', 'heavy_loss'],
    emotion: 'happy',
    actionId: 'cheer_coins',
  },
  {
    id: 'meme-sky-haavk',
    streamer: '哈夫克名台词',
    streamerAliases: ['天空属于哈夫克'],
    quote: '天空属于哈夫克，地面属于阿萨拉，海洋属于尼罗鳄！',
    triggerSituation: '玩家喊起官方阵营口号或航天/巴别塔对局开整时',
    triggerKeywords: ['天空属于哈夫克', '地面属于阿萨拉', '巴别塔不相信眼泪', '航天基地没有懦夫'],
    hackclawDelivery:
      '那必须接上一句{title}：「天空属于哈夫克，地面属于阿萨拉，海洋属于尼罗鳄，巴别塔不相信眼泪，航天基地没有懦夫——安全箱里全是我的大红！」',
    origin:
      '源自《三角洲行动》S4 赛季德穆兰名台词“天空属于哈夫克”与阿萨拉彩蛋，二周年现场全场呼应、连《永劫无间》官方都来接梗调侃，社区顺口溜传遍全网。',
    sceneTags: ['game_start', 'season_event'],
    emotion: 'excited',
    actionId: 'wave',
  },
  {
    id: 'meme-central-warden',
    streamer: '社区名场面',
    streamerAliases: ['中控典狱长'],
    quote: '典狱长发力了！中控架死牢区核心区空无一人！',
    triggerSituation: '航天基地被中控楼架死工业区牢区，或进核心区空荡荡没人时',
    triggerKeywords: ['中控典狱长', '典狱长发力', '典狱长', '工业区牢区', '牢区'],
    hackclawDelivery:
      '嘶……又被「中控典狱长」架死在工业牢区出不去了？还是核心区扫完发现一个人影都没有——妥妥典狱长正在中控楼发力呢，{title}咱换条绕后线溜！',
    origin:
      '航天基地经典战术梗：中控楼架狙的玩家能完全封锁工业区（“牢区”）、宿舍楼与员工通道进入核心区的路径。当西区大门玩家进核心区搜完一圈一个活人都没见到时，大家就知道“中控典狱长发力了”。',
    sceneTags: ['kia', 'game_start', 'loss_streak'],
    emotion: 'worried',
    actionId: 'corner_hide',
  },
  {
    id: 'meme-shield-buoyancy',
    streamer: '社区名场面',
    streamerAliases: ['盾构', '深蓝', '浮力战神'],
    quote: '跟我的盾牌说去吧！钩爪自己锁上的！',
    triggerSituation: '遭遇深蓝盾构肘击、钩爪拉扯或航天浮力大坑钓鱼流时',
    triggerKeywords: ['盾构', '盾狗', '肘击王', '浮力战神', '跟我的盾牌说去吧', '钩爪自己锁上', '不嘛不嘛耶'],
    hackclawDelivery:
      '警报！！前面传来《Booma yee》战歌——有「盾构肘击王」举盾摸过来啦！{title}千万别跟深蓝贴脸，更别在航天浮力大坑旁边搜包小心变“钓鱼流”空投快递！',
    origin:
      'B 站与抖音深蓝名场面经典台词集合：《跟我的盾牌说去吧》《钩爪自己锁上的》配专属战歌《Booma yee（不嘛不嘛耶）》，以及航天基地浮力控制室用钩爪地形杀人的“浮力战神/钓鱼流”。',
    sceneTags: ['kia', 'extract_success'],
    emotion: 'annoyed',
    actionId: 'dodge',
  },
  {
    id: 'meme-babaozhou-menggong',
    streamer: '社区名场面',
    streamerAliases: ['八宝粥', '猛攻节', '认祖归洲'],
    quote: '我来这只办三件事：猛攻，猛攻，还是猛攻！欢迎来到八宝粥！',
    triggerSituation: '聊到猛攻节、游戏昵称八宝粥、各地彦祖认亲或 NPC 鬼畜台词时',
    triggerKeywords: ['八宝粥', '只办三件事', '猛攻节', '认祖归洲', '收手吧阿祖', '金库大门', '泄洪阀', '老塞雷斯'],
    hackclawDelivery:
      '哈哈哈欢迎全国各地彦祖上线《八宝粥》！记得那句名言——「我来这只办三件事：猛攻，猛攻，还是猛攻！」实在打不过咱就找老塞雷斯、开泄洪阀发电偷金库去～',
    origin:
      '集合三角洲三大破圈官方/玩家整活名梗：①聊天框打“三角洲行动”会被自动和谐成“八宝粥”；②猛攻节官方联动《让子弹飞》打出“只办三件事：猛攻”；③吴彦祖代言引发的“认祖归洲/各地彦祖”，以及鬼畜金句“金库大门，没电！开泄洪阀，发电！”。',
    sceneTags: ['greeting', 'game_start', 'season_event'],
    emotion: 'energetic',
    actionId: 'headphones',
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
      if (
        s.length >= 2 &&
        s !== '社区名场面' &&
        s !== '哈夫克名台词' &&
        lower.includes(s) &&
        !seenIds.has(entry.id)
      ) {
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
      `- 出处【${h.entry.streamer}】名台词「${h.entry.quote}」（触发情境：${h.entry.triggerSituation}；背景：${h.entry.origin}；参考接话：${renderQuoteDelivery(h.entry, '长官')}）`,
  );
  return `【命中的三角洲主播名台词/社区热梗（请用麦晓雯口吻自然玩梗接话）】\n${lines.join('\n')}`;
}

export function recallStreamerQuotesForScene(
  sceneId: SceneId,
  quotes: StreamerQuoteEntry[],
  limit = 2,
  seed?: number,
): StreamerQuoteEntry[] {
  const matched = quotes.filter((q) => q.sceneTags.includes(sceneId));
  if (seed === undefined || matched.length <= limit) {
    return matched.slice(0, limit);
  }
  const start = Math.abs(Math.floor(seed)) % matched.length;
  const out: StreamerQuoteEntry[] = [];
  for (let i = 0; i < Math.min(limit, matched.length); i += 1) {
    out.push(matched[(start + i) % matched.length]);
  }
  return out;
}
