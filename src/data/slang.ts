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
    meaning: '潮汐监狱专属顶级红色藏品，当前版本参考价超两千万（高于非洲之心），与非洲之心并称毕业大红。',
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
    meaning: '指 6 级或 5 级防弹头盔与护甲套装，防护极强但造价高昂；真正起满配六套加满改枪与红弹进图成本往往百万起步，属于核心区猛攻清图顶配，远高于五六十万的卡战备最低门槛。',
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
    meaning: '地图中部分特殊撤离点要求不背背包才能触发，适合只靠胸挂和安全箱带走核心贵重物品时使用（绝密航天水平试车间丢包撤仅 1 个名额；背着塞不进安全箱的大红切忌走丢包撤）。',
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
  {
    id: 'ditu_jiancheng',
    term: '普坝 / 机坝 / 绝航 / 机巴',
    synonyms: ['普坝', '机坝', '绝航', '机密大坝', '绝密航天', '机巴', '绝巴', '大坝攒钱航天花'],
    meaning: '地图难度加地图名的固定简称：前字代表难度（普=普通、机=机密、绝=绝密），后字代表地图（坝=零号大坝、航=航天基地、巴=巴克什）；“大坝攒钱航天花”调侃在普通大坝攒哈夫币去绝密航天消费。',
    usage: '日常约黑、汇报战局地图与难度时高频使用，切勿拆字误解。',
    tone: '中性',
    sceneTags: ['greeting', 'game_start', 'heavy_loss'],
    example: '先跑几把普坝攒点哈夫币，今晚再去绝航消费一波！',
    sensitivity: 'safe',
  },
  {
    id: 'wutao_liutao',
    term: '吴涛 / 刘涛（五套 / 六套）',
    synonyms: ['吴涛', '刘涛'],
    meaning: '玩家圈高频谐音黑话：“吴涛”谐音五套（5级头盔与护甲），“刘涛”谐音六套（6级顶级防弹头甲），不是演员或人名。',
    usage: '描述进图配装档次或击败对手舔到顶级护甲时使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'extract_success'],
    example: '对面整队穿刘涛冲脸，还好咱修脚把他们全放倒了！',
    sensitivity: 'safe',
  },
  {
    id: 'wujidan_xiandan',
    term: '乌鸡蛋 / 金丹 / 仙丹',
    synonyms: ['乌鸡蛋', '金丹', '仙丹'],
    meaning: '高级穿甲弹药谐音黑话：“乌鸡蛋 / 金丹”指 5 级金色穿透子弹，“仙丹”指游戏内最高级 6 级红色穿透子弹，并非食物或修仙丹药。',
    usage: '调侃枪械配弹成本极高，打一梭子心在滴血。',
    tone: '自嘲',
    sceneTags: ['game_start', 'heavy_loss', 'extract_success'],
    example: '今天下血本压了满弹匣仙丹，打出去每一发都是哈夫币在燃烧！',
    sensitivity: 'safe',
  },
  {
    id: 'zibitou_tinglitou',
    term: '自闭头 / 听力头 / 耳机头',
    synonyms: ['自闭头', '听力头', '耳机头'],
    meaning: '头盔功能黑话：“耳机头”是 9000 块的户外棒球帽（+10%拾音但无防弹等级，跑刀卡战备首选）；“自闭头”指 Mask-1 铁壁/D6 等头盔（造价相对便宜耐修但高防，不是贵，代价是严重挡视野压听力，适合预算有限刚枪保头）；“听力头”指 DICH 训练头/DICH-1 等自带 +40%~50% 拾音加成的高价战术头盔。',
    usage: '讨论听脚步能力、卡战备省钱起装时常用。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting'],
    example: '跑刀别花冤枉钱，买个 9000 块的耳机头卡战备又能听脚步；刚枪预算紧再上便宜耐修的自闭头！',
    sensitivity: 'safe',
  },
  {
    id: 'bolidapao',
    term: '玻璃大炮 / OO大人',
    synonyms: ['玻璃大炮', 'M7大人', 'M14大人', 'M250大人', 'SR-3M大人', '乌鲁鲁大人'],
    meaning: '“玻璃大炮”指用 ASH-12 等高伤低成本好枪却不穿或穿低级甲卡战备的极高爆发、一碰就碎打法；“OO大人”则是玩家对版本统治力极强武器或干员的敬称玩梗。',
    usage: '调侃卡战备以小博大配装，或膜拜版本强势枪械与干员。',
    tone: '调侃',
    sceneTags: ['game_start', 'extract_success'],
    example: '这把玻璃大炮配 M14 大人的 5 级弹，见谁秒谁！',
    sensitivity: 'safe',
  },
  {
    id: 'hajifeng',
    term: '哈基蜂 / 保洁部部长 / 邪恶绿裤子',
    synonyms: ['哈基蜂', '哈吉蜂', '保洁部部长', '邪恶绿裤子', '绿裤子', '疯医', '小博博'],
    meaning: '支援干员蜂医三大短视频名梗：跑刀搞笑翻车合集称“哈基蜂 / 小博博”；冲进航天总裁室把地上小蓝小紫扫空不留一丝杂物人称“保洁部部长”；穿默认绿裤子装弱背刺对手称“邪恶绿裤子”。',
    usage: '聊到蜂医跑刀扫货、乌龙下饭或伪装背刺时高频调侃。',
    tone: '调侃',
    sceneTags: ['extract_success', 'kia', 'heavy_loss'],
    example: '保洁部部长哈基蜂出动，总裁室连根针都不给你剩！',
    sensitivity: 'safe',
  },
  {
    id: 'jiahao_weilong',
    term: '嘉豪打法 / 嘉豪威龙 / 威龙是龙',
    synonyms: ['嘉豪', '嘉豪打法', '嘉豪威龙', '威龙是龙', '13抖枪', '很嘉豪', '豪到我了', '我来同你玩'],
    meaning: '短视频爆火的威龙炫酷整活打法（4:3 画面+英文语音+吴彦祖飞虎皮+赤枭/怜悯刀皮+老赛甲+走路狂切 13 抖枪与单连发+镭射据枪）；“威龙是龙”则调侃威龙喷气飞天蹲高点的抽象名场面（仅限游戏内打法调侃）。',
    usage: '形容玩家操作花哨、节奏极快或威龙飞上离谱高点时使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'greeting', 'extract_success'],
    example: '冷知识：威龙是龙，龙喷气飞到集装箱顶上趴着很正常吧！',
    sensitivity: 'safe',
  },
  {
    id: 'dungou_fuli',
    term: '盾构 / 肘击王 / 浮力战神',
    synonyms: ['盾构', '盾狗', '肘击王', '浮力战神', '钓鱼流', '深蓝'],
    meaning: '干员深蓝社区热梗：开防弹盾并用钩爪强行拉人打近战肘击人称“盾构 / 肘击王”；在航天基地浮力控制室大坑靠钩爪+盾推搞地形杀称“浮力战神”或“钓鱼流”。',
    usage: '吐槽被举盾肘击支配，或玩浮力大坑钓鱼阴人流派时提起。',
    tone: '吐槽',
    sceneTags: ['kia', 'game_start'],
    example: '路过航天浮力坑小心点，万一蹲着个浮力战神一钩子把你拽下去！',
    sensitivity: 'safe',
  },
  {
    id: 'xiee_maomaotou',
    term: '邪恶猫猫头 / 邪恶白裤子',
    synonyms: ['邪恶猫猫头', '猫猫头', '邪恶白裤子', '白裤子', '露娜杀心重'],
    meaning: '干员露娜的明日方舟联动外观「黑·天际线」因戴猫耳帽与白色紧身裤而得名，配合露娜双进攻道具技能留下的“露娜杀心重”印象，与蜂医“邪恶绿裤子”并称。',
    usage: '看到穿猫耳红皮的猛攻露娜冲脸抓人时调侃。',
    tone: '调侃',
    sceneTags: ['game_start', 'kia'],
    example: '远处闪过一只邪恶猫猫头，快躲电箭，露娜杀心重着呢！',
    sensitivity: 'safe',
  },
  {
    id: 'youmo_jingbunan',
    term: '幽默静步男 / 神秘静步男',
    synonyms: ['幽默静步男', '神秘静步男', '无名'],
    meaning: '突击干员无名的社区调侃绰号：常指部分玩家开大以为隐身直接从容易被猜到的位置正面突脸，结果当场白给的下饭名场面。',
    usage: '幽默调侃绕后偷袭不成反而正面撞枪口的无名玩家。',
    tone: '调侃',
    sceneTags: ['kia', 'heavy_loss'],
    example: '对面来了个神秘静步男想偷背身，结果破译器早把他扫出来了！',
    sensitivity: 'safe',
  },
  {
    id: 'fenggou_taogou',
    term: '疯狗 / 套狗师傅 / 老登',
    synonyms: ['疯狗', '套狗师傅', '疾风', '比特', '老登', '银翼'],
    meaning: '干员外号合集：疾风开紧急回避栓绳强突且倒地自动拉回，人称“疯狗”；比特用蜘蛛捕网直接捆住疾风令其拉回失效，戏称“套狗师傅”；银翼（兰登·哈里森）年龄最大谐音称“老登”。',
    usage: '开黑聊干员技能克制关系与角色昵称时高频使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'extract_success'],
    example: '对面选疾风乱冲别慌，放比特套狗师傅一张网直接拿下！',
    sensitivity: 'safe',
  },
  {
    id: 'niaoshoushou_yayi',
    term: '鸟兽兽 / 一勺料汁 / 牙医',
    synonyms: ['鸟兽兽', '一勺料汁', '牙医', '假牙流', '老黑'],
    meaning: '工程干员黑话：乌鲁鲁因名字空耳得名“鸟兽兽”，巡飞弹配BGM《天真的橡皮》别名“一勺料汁”；牧羊人（老黑）用破片雷与声波陷阱持续磨甲搞对手心态，结合音效梗“我的假牙”称“牙医 / 假牙流”。',
    usage: '讨论乌鲁鲁巡飞弹、或牧羊人消耗对手护甲恶心人战术时使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'kia'],
    example: '乌鲁鲁巡飞弹飞过来了，快躲天上那波“一勺料汁”！',
    sensitivity: 'safe',
  },
  {
    id: 'daloushao',
    term: '大漏勺',
    synonyms: ['大漏勺', '漏勺', '漏红', '漏卡'],
    meaning: '并非厨房漏勺，专指玩家把核心区或钥匙房搜了个遍却粗心遗漏了角落大红藏品或桌面红卡，被后来进门的跑刀鼠鼠轻松捡漏的爆笑名场面。',
    usage: '捡漏别人搜剩下的宝物或自嘲自己没仔细翻容器时常用。',
    tone: '庆祝',
    sceneTags: ['extract_success', 'red_loot'],
    example: '总裁室刚被猛攻队清完，桌上还躺着张红卡，前面那队纯纯大漏勺！',
    sensitivity: 'safe',
  },
  {
    id: 'zhongkong_dianyuzhang',
    term: '中控典狱长 / 牢区',
    synonyms: ['中控典狱长', '典狱长', '牢区', '牢一', '牢二', '工业区牢区'],
    meaning: '不是潮汐监狱 Boss 格赫罗斯，而是航天基地中控楼高架架狙的玩家：他们封死被称为“牢区”的工业区、宿舍楼与员工通道，让外围玩家寸步难行，核心区空无一人时大家便调侃“典狱长发力了”。',
    usage: '吐槽航天出生点被中控架死坐牢，或进核心区发现没人时调侃。',
    tone: '自嘲',
    sceneTags: ['game_start', 'kia', 'loss_streak'],
    example: '跑了五分钟核心区连个脚步都没有，妥妥是中控典狱长发力把牢区锁死了！',
    sensitivity: 'safe',
  },
  {
    id: 'shishang_xiaolaji',
    term: '时尚小垃圾 / 电子宠物 / 臭鼬套',
    synonyms: ['时尚小垃圾', '电子宠物', '臭鼬套'],
    meaning: '“时尚小垃圾”戏称满地便宜好看的小蓝小紫杂物；大佬在绝密看到打掉不回本的萌新摆摊鼠鼠，带着一起逛图叫养“电子宠物”；低成本大弹挂跑刀配装称“臭鼬套”。',
    usage: '描述鼠鼠和平社交、收编萌新或纯捡小物件发育的日常。',
    tone: '自嘲',
    sceneTags: ['greeting', 'heavy_loss', 'extract_success'],
    example: '身上全装满时尚小垃圾，要是撞见清图大佬希望人家收我当电子宠物！',
    sensitivity: 'safe',
  },
  {
    id: 'babaozhou',
    term: '八宝粥 / 认祖归洲',
    synonyms: ['八宝粥', '认祖归洲', '各地彦祖', '收手吧阿祖', '二洲年'],
    meaning: '“八宝粥”是官方彩蛋，在游戏内聊天框输入“三角洲行动”会自动替换成“八宝粥”（绝不是早餐喝的粥）；“认祖归洲 / 各地彦祖”源自吴彦祖代言引发的玩家以“XX 彦祖”认亲的社区狂欢。',
    usage: '社区玩梗自称、打招呼调侃《三角洲行动》时常用。',
    tone: '调侃',
    sceneTags: ['greeting', 'season_event'],
    example: '欢迎各位各地彦祖上线《八宝粥》，今天先从哪张图开整？',
    sensitivity: 'safe',
  },
  {
    id: 'ganhai_feishu',
    term: '渔民赶海 / 飞鼠撤离 / 双子星',
    synonyms: ['赶海', '渔民赶海', '飞鼠撤离', '飞鼠', '双子星', '女老板', '红鼠窝'],
    meaning: '地图与护航黑话：在潮汐监狱外围水域刮地皮搜三角蚌叫“渔民赶海”；走巴克什巴别塔交两张狗牌翼装飞走叫“飞鼠撤离”；护航常见红狼+威龙两打手配选蛊辅助的“女老板”阵容叫“双子星”；“红鼠窝”为社区热门整活地图/打法梗。',
    usage: '交流监狱/巴克什特殊玩法路线及组队整活阵容时使用。',
    tone: '中性',
    sceneTags: ['extract_success', 'game_start'],
    example: '这局进监狱不敢打架，咱们直接下水当一回渔民赶海捞大珍珠！',
    sensitivity: 'safe',
  },
  {
    id: 'manbo_jizhua',
    term: '曼波了 / 鸡爪流 / 红皮大蟑螂',
    synonyms: ['曼波了', '曼波', '鸡爪流', '扶起来也是流口水', '阿萨拉小兵', '红皮大蟑螂'],
    meaning: '“曼波了”指呆萌或下饭失误；“鸡爪流”指刻意压低战损骗匹配机制；被红狼夺舍扒光后拉起来毫无战斗力叫“扶起来也是流口水 / 成阿萨拉小兵”；骇爪联动红皮“维什戴尔”因发型与广东背景被玩家戏称“红皮大蟑螂”。',
    usage: '调侃失误、匹配玄学、夺舍名场面及骇爪红皮外号。',
    tone: '调侃',
    sceneTags: ['kia', 'poked', 'heavy_loss'],
    example: '刚那枪打得也太曼波了，差点被对面摸过来直接给咱们变阿萨拉小兵！',
    sensitivity: 'safe',
  },
  {
    id: 'mianbao',
    term: '免保（大免保 / 小免保）',
    synonyms: ['免保', '大免保', '小免保', '免费保险'],
    meaning: '指地图上无需消耗房卡即可直接开启的公共免费保险箱，分大免保和小免保，开局往往有多队抢点；不过保险箱最常见翻车奖品往往是阿萨拉“牛角”。',
    usage: '开局规划抢点路线或吐槽抢免保打架时必用。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting'],
    example: '一号位直接冲行政楼免保，摸完大红赶紧撤，别跟后面赶来的猛攻队硬碰！',
    sensitivity: 'safe',
  },
  {
    id: 'shirenshu',
    term: '食人鼠',
    synonyms: ['食人鼠', '假鼠鼠', '蹲人鼠'],
    meaning: '专指表面低配跑刀或对“哒哒哒”鼠鼠暗号假装和平交友，实则暗中偷袭背刺真鼠鼠的黑心玩家；通常配修脚枪阴在暗角或拉闸点。',
    usage: '被阴背刺或提醒队友防对暗号演戏时高频出现。',
    tone: '吐槽',
    sceneTags: ['kia', 'greeting'],
    example: '刚才蹲起对暗号差点被一只食人鼠背刺，以后见了邪恶绿裤子还是留个心眼！',
    sensitivity: 'safe',
  },
  {
    id: 'you_guo',
    term: '油和锅（火箭燃料 / 卫星锅）',
    synonyms: ['大油', '大锅', '卫星锅', '卫星通讯天线'],
    meaning: '航天基地两件标志性大红黑话：“油”指 3×4 占格的「火箭燃料」，“锅”指「卫星通讯天线」，皆为特勤处升级刚需；尤其“油”体积太大塞不进安全箱，背着它千万不能走丢包撤。',
    usage: '打航天报出货、规划走拉闸还是飞升撤离时常用。',
    tone: '庆祝',
    sceneTags: ['red_loot', 'extract_success'],
    example: '组装室出油啦！这玩意塞不进安全箱千万别走丢包撤，走双拉闸或飞升！',
    sensitivity: 'safe',
  },
  {
    id: 'boss_laotai_laosai',
    term: '牢太 / 牢赛 / 牢大 / 格赫罗斯',
    synonyms: ['牢太', '牢赛', '牢大', '德穆兰', '赛伊德', '雷斯', '格赫罗斯'],
    meaning: '各大地图首领 Boss 外号：零号大坝「老赛/牢赛」（赛伊德）、长弓溪谷「老雷/牢大」（雷斯，会肘击）、航天基地发射区「牢太/超雄老太」（德穆兰）、潮汐监狱真正典狱长 Boss「格赫罗斯」（区别于航天玩家外号中控典狱长）。',
    usage: '区分各图 Boss 刷新点与规避高伤锁头时使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'kia'],
    example: '发射桥上面架着牢太德穆兰呢，想混烟上去先看清楚有没有人被她锁头抽了！',
    sensitivity: 'safe',
  },
  {
    id: 'yasuo_liutao',
    term: '压缩六套 / 大沙匕（双持滑膛枪）',
    synonyms: ['压缩六套', '高级咖啡豆', '双持滑膛枪'],
    meaning: '玩家对特殊物资格子与用途的幽默黑话：2×2 红品「高级咖啡豆」因可在防具台兑换制造六套，被戏称为“压缩六套”；横向占 8 格其实超便宜的紫色收藏品「双持滑膛枪」和 2×3 紫色「仪典匕首（大沙匕）」并称摸箱血压诈骗犯。',
    usage: '调侃开箱瞬间心跳飙升后空欢喜、或凑材料搓六套时使用。',
    tone: '自嘲',
    sceneTags: ['heavy_loss', 'red_loot'],
    example: '本来以为 2×3 转出大红步战车，结果翻出来一把大沙匕，血压直接拉满！',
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
      // Split composite titles like "吴涛 / 刘涛（五套 / 六套）" into clean matchable tokens
      const parts = candidate
        .split(/[\/（）()]/)
        .map((s) => s.trim())
        .filter(Boolean);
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
  return hits.sort((a, b) => b.matchedText.length - a.matchedText.length);
}

/**
 * Normalize user input by appending structured slang interpretations for LLM context (PRD §9).
 */
export function buildSlangContextNote(text: string, dictionary: SlangEntry[]): string {
  const hits = detectSlangInText(text, dictionary).slice(0, 4);
  if (hits.length === 0) return '';
  const lines = hits.map(
    (h) =>
      `- 「${h.matchedText}」(${h.entry.term}｜语气:${h.entry.tone})：${h.entry.meaning} 用法提示：${h.entry.usage}（例：“${h.entry.example}”）`,
  );
  return `【已识别的用户三角洲黑话（切勿按字面误解）】\n${lines.join('\n')}`;
}

/**
 * Recall 1-3 relevant slang entries for the active scene (PRD §9 RAG injection),
 * rotating deterministically when a seed is supplied.
 */
export function recallSlangForScene(
  sceneId: SceneId,
  dictionary: SlangEntry[],
  limit = 3,
  seed?: number,
): SlangEntry[] {
  const matched = dictionary.filter((entry) => entry.sceneTags.includes(sceneId));
  if (seed === undefined || matched.length <= limit) {
    return matched.slice(0, limit);
  }
  const start = Math.abs(Math.floor(seed)) % matched.length;
  const out: SlangEntry[] = [];
  for (let i = 0; i < Math.min(limit, matched.length); i += 1) {
    out.push(matched[(start + i) % matched.length]);
  }
  return out;
}

/**
 * Detect whether the user is asking for a beginner slang explanation (F-33).
 */
export function detectExplainIntent(
  text: string,
  dictionary: SlangEntry[],
): { isExplain: boolean; target?: SlangEntry; targets?: SlangEntry[]; rawTerm?: string } {
  const explainPattern =
    /(?:什么是|啥是|啥意思|什么意思|怎么理解|科普一下|解释一下|什么梗|啥梗)\s*[「“"']?([\u4e00-\u9fa5a-zA-Z0-9×]{2,12})[」”"']?/;
  const match = text.match(explainPattern);
  const trailingPattern =
    /[「“"']?([\u4e00-\u9fa5a-zA-Z0-9×]{2,10})[」”"']?\s*(?:是什么意思|啥意思|是什么|什么梗|啥梗)/;
  const match2 = text.match(trailingPattern);
  const rawTerm = match?.[1] || match2?.[1];

  const hits = detectSlangInText(text, dictionary);
  if (match || match2) {
    return {
      isExplain: true,
      target: hits[0]?.entry,
      targets: hits.slice(0, 3).map((h) => h.entry),
      rawTerm: rawTerm || hits[0]?.matchedText,
    };
  }
  return { isExplain: false };
}
