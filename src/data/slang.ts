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
    synonyms: ['卡门槛', '卡战备值', '卡进图', '战备值'],
    meaning:
      '在有最低战备值要求的地图里，精确搭配装备让系统估值刚好压线达标，以最低投入进图。三条关键规则：①战备值**只算武器、头盔、护甲、胸挂、背包五类**，子弹、药品、头修、甲修都不计（所以塞满金弹不会抬高战备值）；②**组队按三人平均**计算，一个人堆很高、另两个穿制式套，平均下来照样不够；③带入总价值有上限（常规 / 机密 / 绝密三档，具体数值随版本调整，以配装界面为准），超了带不进去。',
    usage: '新手常问概念，鼠鼠省钱核心技巧；玩家问“我带满金弹为什么战备不够”时就答上面三条。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting'],
    example: '机密大坝怎么卡战备最省钱？刚好压在 11.25 万就行，子弹药品不算战备值。',
    sensitivity: 'safe',
  },
  {
    id: 'jiazhang',
    term: '假账',
    synonyms: ['假账', '做假账', '假账空间', '芝士套'],
    meaning:
      '卡战备圈最高频的词：装备的**购买价**和系统**战备估值**不是一回事，两者之差就是“假账”。用“破损 / 几乎全新”的装备能低价凑出高战备——破损装备的战备值不打折，但市场价直接砍半。配装界面里的“预估假账”就是这个差额。“芝士套”指用装备券换的制式套装打底，死了只亏券换的装备。',
    usage: '玩家问“这套假账多少”/“怎么把假账做高”时使用。',
    tone: '中性',
    sceneTags: ['game_start', 'greeting', 'heavy_loss'],
    example: '别买全新的，破损头盔战备值一样不打折、价钱砍一半，这套假账能省小两万。',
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
    meaning: '指 6 级或 5 级防弹头盔与护甲套装，防护极强但造价高昂；真正起满配六套加满改枪与红弹进图，成本远高于卡战备的最低门槛，属于核心区猛攻清图顶配。具体造价随赛季浮动，别报死数。',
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
    term: '密码门 / 每日密码门',
    synonyms: ['密码门', '每日密码', '彩蛋门', '今日密码'],
    meaning:
      '局内四类“锁”里的第一类：需要输入当日 4 位数字密码才能打开的隐藏物资房。密码**只能查不能推**（官方小程序「三角洲行动情报站」），局内没有任何线索；全区统一、每日 0 点刷新（另有来源称凌晨 4 点，以游戏内为准）。别把它和骇客电脑、摩斯声音门混成一类——那两类是局内随机、能靠技巧破译的。',
    usage: '玩家每日上线第一件事就是查密码；问“今天密码多少”指的就是这一类。',
    tone: '中性',
    sceneTags: ['password_update', 'greeting'],
    example: '今天零号大坝密码门是多少？我已经站门口了！',
    sensitivity: 'safe',
  },
  {
    id: 'haike_diannao',
    term: '骇客电脑（点杠密码）',
    synonyms: ['骇客电脑', '黑客电脑', '点杠密码', '圆点横杠', '骇客'],
    meaning:
      '局内可破译的 3 位密码锁：电脑屏幕显示 5 个「圆点/横杠」符号。破译口诀——**圆点在前就数点数（1~5）；横杠在前就是 5 + 杠数（6~9）；5 个全是杠 = 0**。每局随机生成，不用查当日密码。',
    usage: '大坝等地图开局摸金的高频操作；玩家问“这台电脑怎么破”指的就是它。',
    tone: '中性',
    sceneTags: ['password_update', 'game_start', 'greeting'],
    example: '骇客电脑屏幕上五个杠，那就是 0；点在前就数几个点，别去查今日密码。',
    sensitivity: 'safe',
  },
  {
    id: 'mosi_shengyin_men',
    term: '摩斯声音密码门',
    synonyms: ['摩斯密码门', '摩斯门', '听音门', '声音密码'],
    meaning:
      '局内随机生成的 4~5 位密码门，**没有任何视觉提示，只能听音破译**：短促的“滴”= 点（1），拖长的“嗒”= 杠（2），按滴嗒节奏依次敲进密码盘。它不是每日密码门，密码局内随机、查不到。',
    usage: '玩家说“这门要听”/“摩斯门怎么敲”时使用；提醒他戴耳机、别被枪声盖住。',
    tone: '中性',
    sceneTags: ['password_update', 'game_start'],
    example: '这扇是摩斯声音门，得听滴嗒节奏敲，短的算点、长的算杠，跟今日密码不是一回事。',
    sensitivity: 'safe',
  },
  {
    id: 'da_baoxianxiang',
    term: '大保险箱（滚轮锁）',
    synonyms: ['大保险箱', '大保险', '滚轮保险箱', '时机锁'],
    meaning:
      '局内 5 位滚轮式保险箱，开法是**卡时机而不是输密码**：绿色光标来回移动，移进白色框的瞬间按下锁定，连做 5 组就开。钥匙房、核心区常见，出大红概率高。',
    usage: '玩家问“大保险怎么开”/“卡不进去”时使用；提醒他别贪快按早了。',
    tone: '中性',
    sceneTags: ['red_loot', 'game_start', 'password_update'],
    example: '大保险箱不是输密码，是等绿光标进白框再按，稳着来别手快。',
    sensitivity: 'safe',
  },
  {
    id: 'duobaoche',
    term: '丢包撤',
    synonyms: ['丢包撤离', '弃包撤'],
    meaning:
      '地图中部分特殊撤离点要求不背背包才能触发，适合只靠胸挂和安全箱带走核心贵重物品时使用。航天基地水平试车间丢包撤**开局 9 分钟后才自动开放**，且有名额限制（机密 3 人 / 绝密仅 1 人）；背着塞不进安全箱的大红切忌走丢包撤。',
    usage: '危机时刻保命撤离战术；提醒他先看时间够不够、别跑到了发现还没开。',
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
    meaning:
      '支援干员蜂医三大短视频名梗：跑刀搞笑翻车合集称“哈基蜂 / 小博博”；冲进航天总裁室把地上小蓝小紫扫空不留一丝杂物人称“保洁部部长”；“邪恶绿裤子”指**假装人畜无害的跑刀玩家，在别人放过自己后又从背后击杀**（不是单纯穿默认绿裤子装弱）。',
    usage: '聊到蜂医跑刀扫货、乌龙下饭或伪装背刺时高频调侃。',
    tone: '调侃',
    sceneTags: ['extract_success', 'kia', 'heavy_loss'],
    example: '保洁部部长哈基蜂出动，总裁室连根针都不给你剩！',
    sensitivity: 'safe',
  },
  {
    id: 'jiahao_weilong',
    term: '嘉豪打法 / 嘉豪威龙 / 威龙是龙',
    synonyms: [
      '嘉豪',
      '嘉豪打法',
      '嘉豪威龙',
      '嘉豪改枪',
      '威龙是龙',
      '13抖枪',
      '抖枪',
      '抖猫术',
      '很嘉豪',
      '豪到我了',
      '我来同你玩',
      '我从来都唔会输',
    ],
    meaning:
      '三角洲里“嘉豪”最早指一种改枪思路：把操控速度拉满、稳定性基本放弃（典型如 M14+闪电轻语），看着帅、实际很吃枪法；后来延伸到整套打法——干员用威龙（吴彦祖联动皮肤）、刀皮赤枭/怜悯、画面 4:3、局内英文语音、走路不停 13 抖枪并狂切单点连发、打狙只用镭射据枪。标配语录是吴彦祖联动皮肤粤语台词“我来同你玩”（原话“我嚟同你玩”，致敬《新警察故事》关祖祺）配下一句“我从来都唔会输”。**注意语义已反转**：嘉豪 2025 年 5 月起是贬义（调侃校园里爱装的显眼包），2026 年被称为“嘉豪元年”、全网刷屏 125.7 亿次，官方洲同学派对现场明确表态“嘉豪从来不是贬义词——它代表着青春、个性、做自己的勇气”，虎嗅/腾讯新闻也做过《质疑嘉豪，理解嘉豪，成为嘉豪》专题，嘲讽意味已被大幅稀释、泛化为“特立独行”的中性自嘲。“威龙是龙”则调侃威龙喷气飞天蹲高点的抽象名场面。',
    usage:
      '形容玩家操作花哨、只图帅不图实用时使用；必须落在“这波操作很嘉豪（很帅但没必要）”的行为调侃上，不要指向人——按 2026 年的语境，“你很嘉豪”已经不是骂人，但拿它损人依然容易撞上“损行为不损人”的红线。',
    tone: '中性',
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
    meaning:
      '干员露娜的社区外号：联动红皮「黑·天际线」戴猫耳帽、且配白色紧身裤（与蜂医“绿裤子”对应），加上露娜两个基础技能都是进攻道具、玩家公认“露娜杀心重”，于是有了“邪恶猫猫头 / 邪恶白裤子”的叫法（萌娘百科《三角洲行动/梗》与露娜词条别号栏均收录，别号栏另记“红温猫猫头”）。出处确凿，放心用。',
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
    term: '鸟兽兽 / 堵桥来 / 一勺料汁 / 牙医',
    synonyms: [
      '鸟兽兽',
      '鸟鲁鲁',
      '566',
      '鲁皮子讨封',
      '堵桥来',
      '一勺料汁',
      '天真的橡皮',
      '牙医',
      '假牙流',
      '我的假牙',
      '老黑',
      '牧羊人',
    ],
    meaning:
      '工程干员黑话：乌鲁鲁因名字空耳得名“鸟兽兽 / 鸟鲁鲁”，用巡飞弹封死航天发射桥撤离路线后“堵桥”成了他的代名词（大厅招募定型文常写“堵桥来 / DQL”）；其玩家公认专属 BGM 是《天真的橡皮》DJ 版，因歌词“一勺料汁…”被直接叫成“一勺料汁”，游戏内电台还专门点这首歌送给本名大卫·费莱尔的乌鲁鲁。牧羊人（老黑）的“牙医 / 假牙流”是打法流派：用破片手雷 + 声波陷阱 + 提水桶举重动作持续磨对手护甲和弹药、搞心态；得名于破片手雷出色的甲伤能力与“我的假牙”音效梗结合——“我的假牙”本是牧羊人游戏内语音（“老天保佑你，我的假牙~!”），主播千岁把它当口头禅带火，另有主播“俭条/剪条”专精这套打法被称为“航天牙医”。',
    usage: '讨论乌鲁鲁巡飞弹堵桥、或牧羊人消耗对手护甲恶心人战术时使用。',
    tone: '调侃',
    sceneTags: ['game_start', 'kia'],
    example: '发射桥那边飞过来一串巡飞弹——是鸟兽兽在堵桥来，先别硬过！',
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
    meaning: '“八宝粥”是《三角洲行动》的戏称/彩蛋词（五谷杂粮 + 银鹭联动梗，绝不是早餐喝的粥）；“认祖归洲 / 各地彦祖”源自吴彦祖代言引发的玩家以“XX 彦祖”认亲的社区狂欢。别编“聊天框输入自动替换”这类没根据的具体机制。',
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
    meaning:
      '“曼波了”指呆萌或下饭失误；“鸡爪流”指刻意压低战损骗匹配机制；被红狼夺舍扒光后拉起来毫无战斗力叫“扶起来也是流口水 / 成阿萨拉小兵”。骇爪本人的公认外号是**麦小鼠 / 麦鼠鼠 / 白毛 / 贪吃麦 / 女鬼**；“红皮大蟑螂”指骇爪联动皮肤「维什戴尔」——保留原型角色的蟑螂毛发型，加上骇爪设定出身美洲大蠊泛滥成梗的广东省，玩家按整体红色调戏称（萌娘百科《三角洲行动/梗》有收录）。这个外号带地域梗意味，只在玩家自己先这么叫时接，别主动拿来调侃。',
    usage: '调侃失误、匹配玄学、夺舍名场面及骇爪外号。',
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
    term: '牢太 / 牢赛 / 牢大 / 格赫罗斯 / 德穆艳',
    synonyms: ['牢太', '牢赛', '牢大', '德穆兰', '赛伊德', '雷斯', '格赫罗斯', '德穆艳', '英语总监'],
    meaning: '各大地图首领 Boss 外号：零号大坝「老赛/牢赛」（赛伊德）、长弓溪谷「老雷/牢大」（雷斯，会肘击）、航天基地发射区「牢太/超雄老太」（德穆兰）、潮汐监狱真正典狱长 Boss「格赫罗斯」（区别于航天玩家外号中控典狱长）。「德穆艳/英语总监」是 2026 年 10 月后的新二创外号：考研英语名师刘晓艳叼笔照片被指神似德穆兰，AI 融图成“英语总监德穆艳”，12 月官方还请本人到场 Cos——**是玩家二创 + 真人整活，不是游戏内配音**。',
    usage: '区分各图 Boss 刷新点与规避高伤锁头时使用；听到“德穆艳”别当成新干员。',
    tone: '调侃',
    sceneTags: ['game_start', 'kia'],
    example: '发射桥上面架着牢太德穆兰呢，想混烟上去先看清楚有没有人被她锁头抽了！',
    sensitivity: 'safe',
  },
  {
    id: 'peak_league_wanghou',
    term: '纵横巅峰赛 / 王后棋子',
    synonyms: ['巅峰赛', '纵横巅峰', '纵横币', '王后棋子', '王后'],
    meaning:
      'S12 的限时独立段位赛：12 月 11 日开到 2027 年 1 月 11 日，每天 12:00–次日 02:00，60 级入场，门票每人 50 万哈夫币（单双排不补队友也按三人份交），战备 ≤250 万且头甲弹最高 5 级。带入装备对局结束原样返还、局内物资不带出只折积分，所以是“零损耗刚枪”。段位五档（士兵→骑士→主牧→堡垒→纵横王权），跟常规机密/绝密不互通。「王后棋子」是这模式新出的 **1×2 红色收藏品**（国际象棋“后”的造型，水晶底座 + 鎏金冠顶），只能靠巅峰赛的纵横币预选、赛季结算邮件发放，不是普通对局能摸到的。',
    usage: '聊巅峰赛门槛、战备配装、零损耗机制或王后棋子怎么来时使用；价格别报数，让他看交易行。',
    tone: '中性',
    sceneTags: ['game_start', 'red_loot'],
    example: '今晚巅峰赛门票五十万一个人，头甲弹只能五级、战备别超两百五十万，带超了门口直接给你拦下来。',
    sensitivity: 'safe',
  },
  {
    id: 'functional_drinks',
    term: '苦旅 / 热带（功能性饮品）',
    synonyms: ['苦旅', '热带', '功能性饮品', '特调饮品'],
    meaning:
      'S12 新增的两款“收益绑定负面”的博弈消耗品：**苦旅** 移速 +2 级，代价是视野模糊；**热带** 后坐力控制 +2 级，代价是持续打嗝、容易暴露位置。两者都算特调饮品，**带不进纵横巅峰赛**。',
    usage: '讲解新消耗品取舍、或提醒巅峰赛禁带特调时使用。',
    tone: '中性',
    sceneTags: ['game_start', 'in_game'],
    example: '苦旅是跑得快但看不清，热带是枪稳但一直打嗝暴露位置，自己掂量着吃。',
    sensitivity: 'safe',
  },
  {
    id: 'an94_two_stage',
    term: 'AN94（两段射速）',
    synonyms: ['AN94', 'AN-94', '两段射速', '二连发'],
    meaning:
      'S12 新加的 5.45×39 突击步枪，口碑两极。核心机制是**两段射速**：前 2~3 发能到 1800 发/分，**打着打着全自动直接掉到 600 发/分**。所以它是「点」的不是「扫」的——两连发点一组、停一下再点，才吃得到那个爆发窗口；按住不松等于把窗口扔掉，还得吃后半段的后坐惩罚。裸枪优势射程约 30 米，长枪管能拉到 46~52 米；甲伤高，破甲快，但**容错很低**，前三发没打中就很被动。只能突击位干员用（威龙、红狼、无名、疾风、野火这一类）。',
    usage: '聊 AN94 好不好用、怎么改、为什么一梭子打不死人时使用；**别报改动造价**，各攻略说法不一。',
    tone: '中性',
    sceneTags: ['game_start', 'in_game'],
    example: 'AN94 别按住不松，前两发 1800 打完就掉 600 了，两连发点着打才稳。',
    sensitivity: 'safe',
  },
  {
    id: 'yilibudao_mode',
    term: '屹立不倒',
    synonyms: ['屹立不倒', '屋顶模式', '隐匿协议箱'],
    meaning:
      '全面战场新增的 4V4 限时娱乐模式，共 3 张图。**只能选威龙或深蓝**，不能带枪、不能穿装备，全靠一二手技能加近战刀。规则很硬：双方只在屋顶打，**掉出战斗区域就算淘汰**（自己失足也算），对面直接 +1 分；两边各有一名 VIP，**击杀 VIP 一次 +5 分**；先到 100 分获胜。开场大招是锁着的——威龙放不了虎蹲炮、深蓝开不了盾，得去抢地图上刷新的**隐匿协议箱**解锁，**威龙吃 1 个、深蓝吃 2 个**。中途会有导弹警报，必须进蓝色 ADS 防御区，留外面直接淘汰。',
    usage: '聊这个模式怎么赢、为什么开不了大招、为什么掉下去也算送分时使用。',
    tone: '中性',
    sceneTags: ['game_start', 'in_game'],
    example: '屹立不倒别急着刚枪，先抢箱子——威龙吃一个就能放虎蹲炮，深蓝得吃俩才有盾。',
    sensitivity: 'safe',
  },
  {
    id: 'nuandong_festival',
    term: '暖冬节 / 平安果 / 唐吉的幸运帽',
    synonyms: [
      '暖冬节',
      '阿萨拉暖冬季',
      '平安果',
      '平安树',
      '唐吉',
      '幸运帽',
      '暖冬空投',
      '暖冬币',
      '嗨棒',
      '野玫瑰',
      '关山难越',
      '暖冬特调',
      '特调配方',
    ],
    meaning:
      'S12 的冬季长线活动，**12 月中下旬开**（爆料有 12/19 和 12/24 两版，官方没给定档，问就让他看游戏内活动页）。要点：①**暖冬空投**——地图刷绑着气球的礼物堆，要几名玩家一起跳舞（口径有 3 人/4 人两种）再打爆气球，空投落地，开出金喜礼盒（稳）或红运礼盒（能出炫彩），礼盒可**局内送给队友**；②**唐吉的幸福实验**——做任务攒研究点，限时做「唐吉的幸运帽」（老钢盔改的，无属性纯收藏）；③**平安树 + 平安果**——树上许愿得暖冬代币，平安果能低换高合成，最高可换非洲之心；④**暖冬币**换节日枪皮、挂饰、载具外观；⑤**12/31 晚零号大坝跨年烟花**。节日特饮三款：**嗨棒**（琥珀露+苏打水+柠檬汁，搜索速度）、**野玫瑰**（琥珀露+薄荷+糖浆，搜索速度+后坐力控制）、**关山难越**（琥珀露+柠檬汁+糖浆，搜索速度+虚弱）。',
    usage: '聊暖冬节怎么参与、空投怎么开、平安果怎么换、特调怎么调时使用；**日期别报死**。',
    tone: '中性',
    sceneTags: ['season_event', 'red_loot'],
    example: '暖冬空投得几个人一起在礼物堆前跳舞，跳完打爆气球才掉下来，红运礼盒能开炫彩。',
    sensitivity: 'safe',
  },
  {
    id: 'mgs_delta_collab',
    term: '合金装备Δ联动 / SR-3M 传说皮',
    synonyms: ['合金装备', '食蛇者', 'SR-3M', '裸蛇', '纸箱潜行', '橙枪礼'],
    meaning:
      '三角洲 ×《合金装备Δ：食蛇者》联动，11 月 27 日开到 12 月底。最实在的是**「联动橙枪礼」白送 SR-3M 传说级枪皮**——不用抽不用氪，烽火地带/全面战场/黑潮爆破三个模式的存活时长跨局累计，攒到最后一档里程碑直接领，**12 月 27 日停发**。同期还有纸箱潜行动作（每天登录领，12/17 截止）、地图里刷的联动纸箱容器（**只是有机会**出手办/公仔，不是必出）。注意干员 Nox 的**裸蛇外观是奖池抽的**，跟免费的 SR-3M 完全是两回事，别搞混。',
    usage: '聊联动白嫖、截止日、或区分免费枪皮与抽奖外观时使用。',
    tone: '中性',
    sceneTags: ['season_event'],
    example: 'SR-3M 那把是白送的，三个模式存活时长攒够就领，12 月 27 日之前记得领。',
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
