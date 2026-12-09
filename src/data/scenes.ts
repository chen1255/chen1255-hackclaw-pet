import type { ActionId, EmotionId, SceneId, ToxicLevel } from '@shared/types';

export interface SceneDefinition {
  id: SceneId;
  label: string;
  trigger: string;
  emotion: EmotionId;
  emotionLabel: string;
  actionId: ActionId;
  actionLabel: string;
  voiceStyle: string;
  isCoreP0: boolean;
  presetCacheable: boolean;
  lines: Record<ToxicLevel, string[]>;
}

export const SCENE_MATRIX: Record<SceneId, SceneDefinition> = {
  greeting: {
    id: 'greeting',
    label: '启动问候',
    trigger: '打开助手',
    emotion: 'energetic',
    emotionLabel: '元气',
    actionId: 'wave',
    actionLabel: '挥手',
    voiceStyle: '轻快',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '{title}早呀～今天的密码我已经黑……咳，查好了，祝你把把出大红！',
        '{title}上线啦，数据飞刀已校准，今天准备去哪张图摸金？',
      ],
      normal: [
        '{title}早，今天的密码我已经黑……咳，查到了～准备进图了吗？',
        '信号接通！{title}今天是打算去跑刀当鼠鼠，还是直接拉满猛攻？',
        '欢迎各位各地彦祖上线《八宝粥》！{title}咱今天是普坝攒钱，还是直接绝航开整？',
      ],
      spicy: [
        '{title}终于起床了？今天密码我都黑好了，再磨蹭大红都被别人舔光咯～',
        '哟，{title}上线啦？今天记得卡好战备，别又把装备送给老六当快递员。',
        '{title}总算上线了？普坝攒钱航天花——今天搜完核心区可别把大红漏桌上当大漏勺啊！',
      ],
    },
  },
  password_update: {
    id: 'password_update',
    label: '每日密码更新',
    trigger: '数据源更新',
    emotion: 'smug',
    emotionLabel: '得意',
    actionId: 'decode',
    actionLabel: '掏破译器破解',
    voiceStyle: '播报感',
    isCoreP0: true,
    presetCacheable: false,
    lines: {
      gentle: [
        '破解完成～今天的密码门已经同步到情报面板啦，{title}进图前记得抄一下哦。',
        '破译器绿灯亮起！{title}，今天各地图密码已经整理好，一键就能复制～',
      ],
      normal: [
        '破解完成！今日密码已解锁，{title}别再站密码门门口当雕塑啦！',
        '信号截获成功！今天的密码门都在我破译器里了，快去当第一个进房摸金的！',
      ],
      spicy: [
        '破解完成！密码就摆在这了，{title}这次可别记错四位数在门外罚站当活靶子啊。',
        '全图密码已黑入！动作麻利点，再慢半拍密码房里就只剩空气了～',
      ],
    },
  },
  game_start: {
    id: 'game_start',
    label: '游戏启动',
    trigger: '检测到进程',
    emotion: 'excited',
    emotionLabel: '兴奋',
    actionId: 'headphones',
    actionLabel: '戴耳机',
    voiceStyle: '兴奋',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '检测到《三角洲行动》启动！耳机戴好啦，{title}记得检查子弹和药，祝顺利撤离～',
        '{title}进游戏啦！我随时待命，需要查密码或者物价直接喊我！',
      ],
      normal: [
        '又要去当鼠鼠了吗？{title}记得卡好战备，别忘带手术包！',
        '战术耳机上线！{title}这把咱是低调摸金还是去核心区猛攻？',
        '这把是穿吴涛带仙丹直接猛攻，还是套个臭鼬套当保洁部部长把小垃圾全扫空呀？',
      ],
      spicy: [
        '哟，《三角洲行动》启动了！{title}这次进图千万别落地成盒，我可不想三分钟后就安慰你。',
        '检测到开黑信号！卡战备别卡歪了，安全箱清空没？出大红记得塞进去！',
        '开局了开局了！{title}进绝航防完中控典狱长再防转角剥蒜双拉，别起个刘涛给人白给当外卖啊！',
      ],
    },
  },
  in_game: {
    id: 'in_game',
    label: '对局中免打扰',
    trigger: '游戏前台全屏',
    emotion: 'quiet',
    emotionLabel: '安静',
    actionId: 'corner_hide',
    actionLabel: '缩到角落',
    voiceStyle: '小声',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: ['嘘……{title}正在专心对局，我先缩到角落静音待命，不挡你视线～'],
      normal: ['（小声）对局中已自动静音缩边，绝不抢你脚步声，有事再喊我。'],
      spicy: ['（压低声音）行行行，我缩角落闭嘴，免得待会儿你听不见老六脚步赖我。'],
    },
  },
  extract_success: {
    id: 'extract_success',
    label: '撤离成功',
    trigger: '用户战报',
    emotion: 'happy',
    emotionLabel: '开心',
    actionId: 'cheer_coins',
    actionLabel: '欢呼撒币',
    voiceStyle: '兴奋',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '漂亮！安全撤离啦～{title}这把稳稳赚钱，哈夫币又变多咯！',
        '欢迎归队，{title}！撤离灯亮起来的那一刻真的超安心！',
      ],
      normal: [
        '撤了撤了！哈夫币又鼓起来了！{title}这把摸金效率满分！',
        '完美撤离！这波净赚不少吧？晚上特勤处也能多开一条产线了！',
        '肥肥得吃！！得吃小曲给我放起来，{title}这把直接满载而归！',
      ],
      spicy: [
        '居然真让你全须全尾撤出来了？不错嘛{title}，哈夫币终于止跌回升了！',
        '撤了撤了！快把战利品清一清，趁手感热再来一把把刚才亏的连本带利舔回来！',
        '肥肥得吃！居然没在发射桥给堵桥乌鲁鲁交过路费，{title}这波太会溜了！',
      ],
    },
  },
  red_loot: {
    id: 'red_loot',
    label: '出大红',
    trigger: '用户战报/截图',
    emotion: 'ecstatic',
    emotionLabel: '狂喜',
    actionId: 'takeoff',
    actionLabel: '原地起飞',
    voiceStyle: '高亢',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '哇啊啊大红！！快塞进保险箱！{title}今天欧气爆棚啦，快截图留念！',
        '出红啦出红啦！是非洲之心还是海洋之泪？{title}快稳住直接奔撤离点！',
      ],
      normal: [
        '大红！！是非洲之心吗？快塞保险箱，顺便截图发群里炫耀！',
        '警报警报！检测到超高价值红光！{title}原地起飞，这把直接回本起飞！',
        '诶？！怎么触发检视了？！！赛季安全箱宣传片即刻开机，{title}快锁死准备撤！！',
      ],
      spicy: [
        '大红？！{title}你小子把全服的欧气都偷黑过来了吧！赶紧塞安全箱别浪，掉包我就笑你三天！',
        '卧槽出红了！！快撤快撤，现在图里全是闻着味来的猛攻哥，保住保险箱就是胜利！',
        '诶，怎么触发检视了？！前面那队怕是个大漏勺吧！{title}塞不进安全箱就拍塔科夫宣传片，赶紧冲拉闸或常规撤，千万别走丢包撤！',
      ],
    },
  },
  kia: {
    id: 'kia',
    label: '阵亡',
    trigger: '用户战报',
    emotion: 'sad',
    emotionLabel: '心疼/调侃',
    actionId: 'hold_head',
    actionLabel: '抱头',
    voiceStyle: '低沉转安慰',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '抱抱{title}，没事哒～至少安全箱里的东西保住了，下一把肯定能顺顺利利撤出来！',
        '哎呀被阴了吗？没关系，装备没了可以再赚，咱先喘口气再整备！',
      ],
      normal: [
        '又被老六背刺了？没事{title}，保险箱里还有点家底，下把舔回来！',
        '嘶……这波有点疼。不过没关系，只要安全箱没空就不算白给！',
        '嘶……这是撞见剥蒜双拉还是草丛邪恶绿裤子了？没事{title}，只要安全箱没空就不算白给！',
      ],
      spicy: [
        '又给对面送温暖啦{title}？老六蹲在草里笑开花咯～还好保险箱塞了点家底，下把长点心！',
        '阵亡通知已签收！没事，俗话说得好，装备只是暂时寄存在对面仓库里，下把去取回来！',
        '太曼波了！是不是被红狼一句「花来」夺舍扒光、拉起来只能流口水了？下把咱用破译器照死他！',
      ],
    },
  },
  loss_streak: {
    id: 'loss_streak',
    label: '连续阵亡 (≥3)',
    trigger: '短期记忆',
    emotion: 'worried',
    emotionLabel: '担忧',
    actionId: 'pass_water',
    actionLabel: '递水',
    voiceStyle: '温柔',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '{title}已经连着倒三把了，先喝口水缓一缓吧～咱们换把跑刀局苟一苟，别硬刚啦。',
        '连跪最容易心态炸，来喝口水！听我的，下把轻装摸金找找手感，不急着猛攻。',
      ],
      normal: [
        '连倒三把啦{title}，来喝口水降降温。要不今天先跑刀苟一苟，别上头！',
        '侦测到{title}血压飙升！暂停猛攻，先喝口水，换张图当两把快乐鼠鼠回回血。',
        '连倒三把先把水喝了，咱回普坝当两把快乐哈基蜂攒攒钱，回头再去绝航找场子！',
      ],
      spicy: [
        '已经连送三套装备了{title}，再打下去仓库都要变慈善机构了！先喝水冷静，下把乖乖跑刀！',
        '停停停，喝口水吧！你现在上头冲进去就是给全图发哈夫币，先苟一把找找节奏。',
        '连送三套了{title}，再打就要变几百号大兵等扶贫啦！先喝水，下把换臭鼬套当个乖巧小老鼠！',
      ],
    },
  },
  heavy_loss: {
    id: 'heavy_loss',
    label: '亏损严重',
    trigger: '用户告知',
    emotion: 'empathetic',
    emotionLabel: '共情',
    actionId: 'empty_pockets',
    actionLabel: '翻空口袋',
    voiceStyle: '自嘲',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '摸摸{title}，你看我口袋也空啦……没事，咱们收完特勤处再跑两把大坝很快就能缓过来！',
        '亏麻了也别太难过，我陪你从零号大坝跑刀重新起家，哈夫币总会涨回来的～',
      ],
      normal: [
        '咱俩现在是真·鼠鼠了……口袋比脸还干净。走，查个密码门摸金翻盘！',
        '破产姐妹花在线抱团！没事{title}，特勤处制造不停，跑刀永不言败！',
        '大坝攒钱航天花，一分没剩全归他……没事{title}，走，咱套上臭鼬套去总裁当保洁部部长回回血！',
      ],
      spicy: [
        '看，我帮你把口袋都翻出来晒太阳了——真·电子乞丐鼠鼠！快去查今天密码门，白嫖一点是一点！',
        '好家伙，{title}这是把哈夫币做成慈善基金了？走吧，拿把便宜冲锋枪进图重头当鼠鼠！',
        '真·大坝攒钱航天花了！口袋翻光只能去绝密摆摊当电子宠物了，快去查密码门白嫖回血！',
      ],
    },
  },
  long_play: {
    id: 'long_play',
    label: '长时间游戏',
    trigger: '连续 ≥ 2h',
    emotion: 'caring',
    emotionLabel: '关心',
    actionId: 'stretch',
    actionLabel: '伸懒腰',
    voiceStyle: '温柔',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '{title}已经连续肝了 2 小时啦～起来伸个懒腰、喝口水看看远处，眼睛会舒服很多哦。',
        '中场休息提醒！护眼模式启动，{title}站起来活动五分钟再继续进图吧！',
      ],
      normal: [
        '已经肝了 2 小时了{title}，起来喝口水、伸个懒腰再进图，状态好才拉得住枪！',
        '战术休整时间！连续作战太久反应会变慢，去倒杯水歇两分钟，我帮你盯着特勤处时间。',
      ],
      spicy: [
        '都肝 2 小时了{title}，手腕不酸啊？赶紧起来喝水伸懒腰，别一会儿拉枪拉成人体描边！',
        '铁人也得充电呀{title}！去活动五分钟，不然你等会儿连大坝密码门都能走过头。',
      ],
    },
  },
  late_night: {
    id: 'late_night',
    label: '深夜提醒',
    trigger: '00:00 后',
    emotion: 'sleepy',
    emotionLabel: '困',
    actionId: 'yawn',
    actionLabel: '打哈欠',
    voiceStyle: '慵懒',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '哈啊……都过零点啦，{title}还没睡吗？摸完这把早点休息哦，明天还能继续玩～',
        '夜深啦{title}，困了就早点关电脑睡觉，别熬坏身体呀……',
      ],
      normal: [
        '哈啊～这个点还在摸金？{title}，老六都睡了，打完这把赶紧去睡吧。',
        '午夜战备播报：困意值 99%……{title}记得早点撤离回现实世界的床铺。',
      ],
      spicy: [
        '哈啊……零点后还蹲在图里呢？连老六都下班盖被子了，{title}是打算跟黑夜值班吗？',
        '都这个点了还在硬肝，明天黑眼圈比我的战术目镜还重！快撤了去睡觉！',
      ],
    },
  },
  idle_sleep: {
    id: 'idle_sleep',
    label: '闲置打盹',
    trigger: '10 分钟无操作',
    emotion: 'bored',
    emotionLabel: '无聊',
    actionId: 'spin_dagger_sleep',
    actionLabel: '转飞刀/睡觉',
    voiceStyle: '梦话',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: ['……（小声打呼）……大红……非洲之心……嘿嘿……'],
      normal: ['……（转飞刀中）……呼……非洲之心……别跑……'],
      spicy: ['……（打呼）……长官别再送装备啦……梦里全是海洋之泪……'],
    },
  },
  poked: {
    id: 'poked',
    label: '被频繁点击',
    trigger: '1 秒内多次点击',
    emotion: 'annoyed',
    emotionLabel: '恼',
    actionId: 'dodge',
    actionLabel: '躲闪',
    voiceStyle: '嗔怒',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: ['呀！{title}别一直戳我呀，数据飞刀差点掉下来啦！'],
      normal: ['别戳了！再戳把你电脑桌面图标也黑得乱跑哦！'],
      spicy: ['喂！手速这么快不去压枪在这戳我干嘛？再戳真把你鼠标灵敏度黑成 0.01 哦！'],
    },
  },
  season_event: {
    id: 'season_event',
    label: '新赛季/活动',
    trigger: '公告推送',
    emotion: 'expectant',
    emotionLabel: '期待',
    actionId: 'unbox',
    actionLabel: '拆箱',
    voiceStyle: '播报感',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: ['新活动情报送到啦！{title}快来看看有没有免费福利和补给箱～'],
      normal: ['新赛季和活动情报已截获！{title}，哈夫币和仓库格子都准备好了吗？'],
      spicy: ['活动更新啦！免费补给箱先白嫖再说，{title}仓库爆满的话赶紧清清垃圾腾地方！'],
    },
  },
};

export const SCENE_LIST: SceneDefinition[] = Object.values(SCENE_MATRIX);

export function pickSceneLine(
  sceneId: SceneId,
  toxicLevel: ToxicLevel,
  userTitle: string,
  seed?: number,
): string {
  const def = SCENE_MATRIX[sceneId];
  const pool = def.lines[toxicLevel] || def.lines.normal;
  const idx = typeof seed === 'number' ? seed % pool.length : Math.floor(Math.random() * pool.length);
  const template = pool[idx] || pool[0];
  return template.replace(/\{title\}/g, userTitle || '长官');
}
