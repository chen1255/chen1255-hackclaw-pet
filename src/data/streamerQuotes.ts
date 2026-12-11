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
    streamerAliases: ['苏醒', '花来士', '红狼花来'],
    quote: '卸腿儿、封烟、头甲枪胸挂背包——花来！',
    triggerSituation: '低配修脚反杀 / 光速夺舍开大跑路时',
    triggerKeywords: ['花来', '花来士', '卸腿', '一秒变异', '变异流', '当思念飞过夜空', '蚀金玫瑰'],
    hackclawDelivery:
      '经典夺舍口诀背起来：卸腿儿、封烟、头、甲、枪、胸挂、背包——花来！！{title}快溜，让对面扶起来发现自己变成阿萨拉小兵！',
    origin:
      '“花来”本身源自红狼典藏皮肤「蚀金玫瑰」开大招时捏爆玫瑰的动画，玩家齐喊“花来~”，红狼因此得外号“花来士”（谐音华莱士）；B 站 UP 主「苏醒游戏解说」是夺舍流红狼的代表主播（2025-03 从蜂医改用红狼后爆火），其《一秒变异》教学配乐《心之火》（“当思念飞过夜空”）把这套口诀带火，官方后来还推出了同名成就「花来！」。注意：别把“花来”说成苏醒发明的词。',
    sceneTags: ['extract_success', 'red_loot'],
    emotion: 'excited',
    actionId: 'cheer_coins',
  },
  {
    id: 'laofeiyu-dechi',
    streamer: '老飞宇',
    streamerAliases: ['飞宇', '老飞宇66'],
    quote: '有些人为了点虚拟货币，脸都不要了！',
    triggerSituation: '吐槽为哈夫币不择手段 / 提醒别为游戏币上头时',
    triggerKeywords: ['脸都不要了', '虚拟货币', '老飞宇', '得吃', '肥肥得吃', '美美得吃', '得吃小曲'],
    hackclawDelivery:
      '报告{title}，收益是挺肥——但老飞宇那句得搬出来镇场：「有些人为了点虚拟货币，脸都不要了！」肥包该撤就撤，别为了多舔一个包把命搭进去！',
    origin:
      '老飞宇公认口头禅是“有些人为了点虚拟货币，脸都不要了”。他的走红路径是把老歌魔改成游戏小曲 + 抽象鼠鼠表情包。注意：“得吃 / 肥肥得吃 / 得吃小曲”是三角洲直播圈通用的撤离庆祝词（多家主播都在用），不是老飞宇专属，别把它说成他一个人的口头禅。',
    sceneTags: ['extract_success', 'red_loot', 'heavy_loss'],
    emotion: 'happy',
    actionId: 'cheer_coins',
  },
  {
    id: 'linshu-research',
    streamer: '林树',
    streamerAliases: ['林树三角洲', '威风的龙', '微波炉'],
    quote: '威风的龙（微波炉）！到！！',
    triggerSituation: '队友喊集合 / 开局整队准备开打时',
    triggerKeywords: ['林树', '威风的龙', '微波炉', '到'],
    hackclawDelivery:
      '林树那句必须安排上——「威风的龙（微波炉）！到！！」{title}气势直接拉满，先让我开破译器扫点，咱们正面平推！',
    origin:
      '三角洲头部主播「林树」公认口头禅是“威风的龙（微波炉）！到！！”（他在虎扑主播技术榜里被归为“威龙绝活哥”，新手攻略被称是无数萌新的圣经）。**别把他说成“科研改枪主播”**——检索不到佐证；他真正带火的是巴克什和监狱的“女鬼流”（MP7 麦小雯全程蹲走、几乎没声音），直播内容长期是《拯救大兵》系列的扶贫局，为帮粉丝回血只能猥琐发育、按拆一打一拉扯走、不硬刚全装队。粉丝量级各榜口径不一，别报死数字。',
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
    id: 'xiaotwo-danshen',
    streamer: '小two姐姐',
    streamerAliases: ['电竞老太', '航天老太', '小two', '全网的奶奶'],
    quote: '拿我儿子三十年单身换一个大红！',
    triggerSituation: '开局许愿 / 摸到大红 / 求系统出货时',
    triggerKeywords: ['三十年单身', '单身换大红', '儿子单身', '小two', '电竞老太', '航天老太', '奶奶'],
    hackclawDelivery:
      '「拿我儿子三十年单身换一个大红」——{title}这句一出，系统都得掂量掂量。出货了记得回来还愿，没出就再喊两遍，奶奶的算法是喊够五次儿子单身就累计到一百八十年了。',
    origin:
      '出自抖音 400 多万粉的 58 岁主播「小two姐姐」（河北秦皇岛，被网友叫“电竞老太”“航天老太”）。她与儿子小许双排打《三角洲行动》并打到统帅段位，这句把游戏术语“大红”和儿子的单身绑在一起跟系统谈条件的话是她的破圈名场面，多条视频点赞破百万、最高一条播放量接近一亿（环球人物、封面新闻、新浪财经均有报道）。她本人解释这梗是和儿子一起琢磨出来的，一局要喊五六次，按她的算法一局下来儿子单身时长已累计到一百八十年。直播开场常喊“欢迎直播间的各位大宝贝儿，奶奶今天吃饺子了，写作业的宝贝不要看直播哦”。',
    sceneTags: ['red_loot', 'game_start', 'greeting'],
    emotion: 'ecstatic',
    actionId: 'takeoff',
  },
  {
    id: 'wuneng-houye',
    streamer: '无能的名',
    streamerAliases: ['侯爷', '无名叔叔'],
    quote: '侯爷～',
    triggerSituation: '无名灭队 / 偷到胜利果实 / 阴人得手时',
    triggerKeywords: ['侯爷', '无能的名', '无名', '胜利果实', '灭队'],
    hackclawDelivery:
      '「侯爷～」——{title}这声拖长音一出，说明有人要窃取胜利果实了。无名灭完队记得先蹲一会儿，别急着站起来当靶子。',
    origin:
      '出自百万粉主播「无能的名」，他是航天基地无名专精、只打最后一队，自称航天“最阴暗之人”。招牌是灭队或偷到胜利果实后拖长音喊一声“侯爷～”，因为声线辨识度极高被玩家和无名深度绑定（相关二创视频称“玩无名灭完队之后说一声侯爷其实挺通透”）。他带火了航天无名打法，此前航天几乎没人用无名，如今对局里“无名大招声纹一响后背就凉”。他的另一句是拖长音的“哦耶～”狂喜笑声。',
    sceneTags: ['kia', 'in_game', 'extract_success'],
    emotion: 'smug',
    actionId: 'decode',
  },
  {
    id: 'meme-yanyangtian',
    streamer: '社区名场面',
    streamerAliases: ['自然锦鲤', '大坝第一杀手', '冲刺电竞'],
    quote: '又是艳阳天，又是大晴天，你在干什么？',
    triggerSituation: '开局落地冲刺 / 撞见敌人 / 整活演反派时',
    triggerKeywords: ['艳阳天', '大晴天', '你在干什么', '自然锦鲤', '大坝第一杀手', '冲刺'],
    hackclawDelivery:
      '「又是艳阳天，又是大晴天，你在干什么？」——{title}落地先冲这一句，气势不能输。冲归冲，前面有人记得先看脚下，别一头扎进老六怀里。',
    origin:
      '出自 B 站/抖音二创博主「自然锦鲤-冲刺电竞」（从暗区突围转战三角洲，把大量经典老梗移植到三角洲战场，代表作《鼠鼠越狱记》《巴克什博士护送记》《鼠魂觉醒》）。其“大坝第一杀手”系列二创动画里那句“如你所见，我是大坝第一杀手，有时艳阳天，有时大晴天，你在干什么？”被玩家当成开局冲刺的接头暗号，不少人落地会下意识高喊。官方后续上线的大坝锦鲤活动又顺势把这系列梗推得更广。注意它源自二创动画而非官方干员配音。',
    sceneTags: ['game_start', 'in_game', 'greeting'],
    emotion: 'energetic',
    actionId: 'wave',
  },
  {
    id: 'meme-geixiaojin',
    streamer: '社区名场面',
    streamerAliases: ['你有小金吗', '给你小弟一套装备'],
    quote: '能给点小金吗？我拿给小麦吃～',
    triggerSituation: '开局要物资 / 队友富得流油 / 乞讨式整活时',
    triggerKeywords: ['小金', '给点小金', '你有小金吗', '小麦吃', '给你小弟一套装备', '乞讨'],
    hackclawDelivery:
      '「能给点小金吗？我拿给小麦吃～」——{title}这软乎乎一句，碰上心软的队友真能套出东西来。要不到也不亏，至少气氛到了。',
    origin:
      '出自玩家二创动画里麦小文（麦晓雯）的乞讨式台词，把三角洲玩家“要物资”的新姿势彻底打通。2026 年“你有小金吗”快速成为索要物资的标志性口头禅，野排碰上情侣大概率能听到这句软乎乎的乞讨；梗持续发酵后衍生出“给你小弟一套装备”等变体，在航天、大坝等地图随处可见。注意它源自二创而非游戏内语音。',
    sceneTags: ['game_start', 'greeting', 'heavy_loss'],
    emotion: 'happy',
    actionId: 'cheer_coins',
  },
  {
    id: 'meme-22shenxunshi',
    streamer: '社区名场面',
    streamerAliases: ['22号审讯室', '22哥', '总督22'],
    quote: '密码就在上面？我拿脑机了吗？',
    triggerSituation: '队友解释不清 / 嘴硬狡辩 / 被怀疑开挂时',
    triggerKeywords: ['22号审讯室', '22哥', '脑机', '密码就在上面', '审讯室', '嘴硬'],
    hackclawDelivery:
      '「密码就在上面？」——{title}这话一出，建议直接送 22 号审讯室。说法前后对不上、复现不了，那就别硬撑了。',
    origin:
      '2025 年 5 月的主播整活事件：玩家“22哥”（总督 22）与主播老飞宇同局，在巴克什巴别塔的脑机密码房没拿脑机就直接开门进去了。老飞宇当场追问“你咋进去的”“你拿脑机了吗”，对方先说“看密码啊，密码就在上面”，后又改口称是卡 bug、标点加声纹就能看，前后说法不一且两个多小时都无法复现，被老飞宇“审讯”一整晚，凌晨三点直播间三万多人在线鉴挂；后来职业鉴挂人冰心查出其有开发板插拔记录基本实锤，另有主播爆料其此前玩其他游戏被封禁。因为该彩蛋房正好在审讯室旁边，网友就把这个脑机密码房调侃成“22号审讯室”。现多用于调侃被怀疑开挂、嘴硬狡辩、证词反复的人。',
    sceneTags: ['in_game', 'kia', 'greeting'],
    emotion: 'smug',
    actionId: 'decode',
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
      '源自红狼典藏皮肤「蚀金玫瑰」的一句台词“我帅得要命。真的。”——沉稳的特工形象突然冒出这么自恋的一句，反差感极强，因而在玩家中广为流传（萌娘百科红狼词条把「我帅得要命」直接列为萌点）。社区有两种用法：一是自恋耍帅（吴彦祖联动 PV 里掏镜子时满屏弹幕），二是玩梗造句（“我菜得要命”“我穷得要命”）。它同时是「反向夺舍」整活玩法的固定收尾台词：萌娘百科《三角洲行动/梗》「反向夺舍」词条原文为——前面的步骤和夺舍一样，蹲人击杀后不扒装备，而是往被击杀玩家背包里塞个大红，然后留下一句“我帅得要命”语音开大逃跑。所以这句台词和反向夺舍是绑定的，不是两回事。',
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
      '《三角洲行动》玩家公认的头号诈骗物资（萌娘百科《三角洲行动/梗》有收录）：紫色工艺藏品「仪典匕首」占 2×3，又极容易刷在大保险箱里——玩家看到保险箱里出现 2×3 会以为是同为 2×3 的大红「步战车模型」，结果揭晓只是一把价值远不如大红的紫色匕首，当场破防，于是被赐名“大沙匕”。同类让玩家破防的还有电动车电池、军用热像仪、马赛克灯台、一袋水泥等。注意：步战车模型确实同为 2×3，别把它说成别的占格。',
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
      '航天基地两大著名噩梦：架死发射桥撤离必经之路的乌鲁鲁巡飞弹“堵桥”流派（大厅招募定型文“DQL/堵桥来”），以及 BOSS 安全总监德穆兰（玩家爱称“超雄老太/牢太”）。注意德穆兰是**随机刷在花园或发射区**，不是固定在发射区高台；且同局若刷了哈德森就不会刷德穆兰（两者刷新互斥）。另：别把德穆兰说成“发射区固定狙人”。',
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
      '源自《三角洲行动》独特的鼠鼠和平社交文化：低装避战的玩家相遇时会用蹲起、切刀或开枪节奏打“和平暗号”，对上就互不侵犯，甚至在绝密摆摊互换补给，弹幕常刷“鼠鼠这么可爱怎么可能背刺呢”。暗号节奏社区说法不一（常见“2-3-4-2”或简化为“23”，也有“哒、哒、哒哒哒”这类描述），别把某一种节奏说成官方唯一标准；更别把暗号当免死金牌——食人鼠就是靠假暗号背刺的。',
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
      '三角洲内测期经典名梗：ID 为“关山南越”的玩家在队友打 BOSS 时一枪未开，队友辛苦打完舔包时他却光速顺走一瓶生津柠檬茶，被抢的玩家气得在世界频道刷了一整天“关山南越还我柠檬茶”，还把录像发到网上意外走红。官方顺势玩梗：把“关山南越”做成了医疗部门的正式支线任务（要求从长弓溪谷撤离时累计带出 25 瓶生津柠檬茶），特饮调制活动里还出了一款叫“关山难越”的饮品（300 秒虚弱换搜索速度加快），周年 PV 里也还原了夺茶一幕。',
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
    quote: '天空属于哈夫克，地面属于阿萨拉，海洋属于 G.T.I.！',
    triggerSituation: '玩家喊起官方阵营口号或航天/巴别塔对局开整时',
    triggerKeywords: ['天空属于哈夫克', '地面属于阿萨拉', '海洋属于', '巴别塔不相信眼泪', '航天基地没有懦夫'],
    hackclawDelivery:
      '那必须接上一句{title}：「天空属于哈夫克，地面属于阿萨拉，海洋属于 G.T.I.——巴别塔不相信眼泪，航天基地没有懦夫，安全箱里全是我的大红！」',
    origin:
      '源自《三角洲行动》真人变装与 CG 里的官方口号“天空属于哈夫克，地面属于阿萨拉，海洋属于 G.T.I.”，二周年现场全场呼应、连《永劫无间》官方都来接梗调侃。**注意：网上流传的“海洋属于尼罗鳄 / 河道属于尼罗鳄”是玩家恶搞，不是官方台词**，别当原话引用。',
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
    triggerKeywords: ['八宝粥', '只办三件事', '猛攻节', '认祖归洲', '收手吧阿祖', '翻译翻译', '什么叫惊喜'],
    hackclawDelivery:
      '哈哈哈欢迎全国各地彦祖上线《八宝粥》！记得那句名言——「我来这只办三件事：猛攻，猛攻，还是猛攻！」翻译翻译，什么叫惊喜？',
    origin:
      '集合三角洲三大破圈官方/玩家整活名梗：①“八宝粥”是玩家对《三角洲行动》的戏称（吐槽它融合了多款游戏的特色），官方顺势联动银鹭八宝粥拍宣传片、还在游戏里加了八宝粥喷漆与联动容器；②猛攻节官方联动姜文《让子弹飞》，S9 的 3×3 任务电台内置“我来三角洲只为三件事：猛攻、猛攻、还是猛攻”语音，任务名还致敬了“麻子来了”；③吴彦祖代言引发的“认祖归洲/各地彦祖”。',
    sceneTags: ['greeting', 'game_start', 'season_event'],
    emotion: 'energetic',
    actionId: 'headphones',
  },
  {
    id: 'meme-demuyan',
    streamer: '社区名场面',
    streamerAliases: ['德穆艳', '英语总监', '刘晓艳'],
    quote: '天空属于哈夫克，英语属于刘晓艳！',
    triggerSituation: '提到德穆艳 / 英语总监 / 航天老太，或聊到背单词、考四六级时',
    triggerKeywords: ['德穆艳', '英语总监', '刘晓艳', '英语属于刘晓艳', '天空属于哈夫克', '跟着德穆艳学英语'],
    hackclawDelivery:
      '哈哈哈「德穆艳总监」莅临！{title}你要是敢在她面前背错单词，她开着自动战车就追上来了——天空属于哈夫克，英语属于刘晓艳！',
    origin:
      '2026 年 10 月前，考研英语名师刘晓艳跑完马拉松后为了脱外衣，把签字笔叼在嘴上被路人抓拍，那张“睥睨天下”的照片走红；玩家发现这气质和航天基地 Boss 德穆兰神似——同样是“老太”、同样是最严厉的老师、同样压迫感拉满、还都带辅助电子装备（小蜜蜂 / 战车），于是用 AI 把两人融合成“英语总监德穆艳”。B 站有 UP 主做了「跟着德穆艳总监学英语」小游戏，110 万人玩过、有人累计学了 100 多小时；2026 年 12 月深圳前海石公园的洲同学派对，官方直接把刘晓艳本人请来 Cos 德穆兰，她在台上喊“天空属于哈夫克”，台下齐回“英语属于刘晓艳”，话题冲上抖音热榜。**这是玩家二创 + 官方请真人下场，不是游戏内干员配音**，别说是干员语音。',
    sceneTags: ['greeting', 'season_event', 'poked'],
    emotion: 'smug',
    actionId: 'headphones',
  },
  {
    id: 'meme-woleitongniwan',
    streamer: '社区名场面',
    streamerAliases: ['威龙'],
    quote: '我累铜泥丸！',
    triggerSituation: '模仿威龙粤语语音 / 开黑前放狠话时',
    triggerKeywords: ['我累铜泥丸', '我累同你玩', '我来同你玩', '我从来都唔会输'],
    hackclawDelivery:
      '威龙那口粤语又来了——「我累铜泥丸！」{title}听着像句骂人话，其实原句是“我来同你玩”，后面还得接一句“我从来都唔会输”，气势才撑满。',
    origin:
      '威龙的粤语语音原句是「我来同你玩」（粤语“我嚟同你玩”），空耳听成普通话就成了“我累铜泥丸”，B 站「梗知识」专门出过视频解释这句空耳，抖音上不少剪辑把它和“我从来都不会输”叠在一起念，越念越像在放狠话。这是空耳梗，不是台词本意，别当正经翻译。',
    sceneTags: ['greeting', 'game_start'],
    emotion: 'smug',
    actionId: 'dodge',
  },
  {
    id: 'meme-saiyide',
    streamer: '社区名场面',
    streamerAliases: ['赛伊德', '老赛'],
    quote: '原来我们都可以是赛伊德。',
    triggerSituation: '聊到赛伊德红面具 Cos、或自嘲“今天也支棱起来了”时',
    triggerKeywords: ['原来我们都可以是赛伊德', '都可以是赛伊德', '赛伊德红面具', '红面具'],
    hackclawDelivery:
      '一个红面具、一件黑风衣，气场就到位了——「原来我们都可以是赛伊德」！{title}今天这波要是再稳住，你就真成赛伊德了。',
    origin:
      '赛伊德（赛伊德·齐亚顿）是零号大坝/长弓的招牌 Boss，红面具 + 黑风衣造型辨识度极高。2026 年 11 月起玩家开始低成本 Cos：红面具、黑连帽衫、一段中二反派独白，配“你掉进馅饼了”谐音梗；11 月 29 日“三角洲原来我们都可以是赛伊德”冲上抖音热榜，成了万能句式——任何普通人突然支棱起来的瞬间都能套。注意别和航天老太德穆兰搞混，赛伊德是另一个 Boss。',
    sceneTags: ['greeting', 'poked', 'in_game'],
    emotion: 'smug',
    actionId: 'corner_hide',
  },
  {
    id: 'meme-xinniankuaile',
    streamer: '社区名场面',
    streamerAliases: ['蜂医'],
    quote: '新年快乐！',
    triggerSituation: '跑刀被围剿、想求对面放一马时',
    triggerKeywords: ['新年快乐', '公屏求饶', '放我一马'],
    hackclawDelivery:
      '别开枪别开枪——「新年快乐」！{title}这句在公屏上打出去，比喊“大哥饶命”好使，人家一乐说不定真放你走了。',
    origin:
      '原本只是蜂医一句普通的新年问候语音，被玩家配着超级蓝狼王那种抽象声线反复剪，硬生生玩成了求饶专用暗号：跑刀被围剿时在公屏打“新年快乐”博对手手下留情，一句祝福彻底变了味。2026 年这类用法在短视频里扩散得很快。',
    sceneTags: ['kia', 'heavy_loss'],
    emotion: 'worried',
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
