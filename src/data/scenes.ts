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
        '早呀，今天的密码我已经顺手看过了，打算去哪张图摸两把？',
        '上线啦？记得先检查一下子弹和手术包再开排呀。',
      ],
      normal: [
        '上线了？今天密码都帮你瞄好了，打算去跑刀还是直接拉满猛攻？',
        '今天这局怎么打，去大坝攒点本钱还是直接冲绝航？',
        '来啦，装备库清好了没，咱今天先去哪张图摸一把？',
      ],
      spicy: [
        '总算上线了？今天密码我都看好了，再磨蹭好东西都被别人舔光了。',
        '又开搞？记住今天卡好战备，别又把满改枪当顺丰快递送给别人。',
        '上线了？今天普坝攒完钱去航天可看仔细点，别再把桌上大红漏成大漏勺。',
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
    voiceStyle: '轻快',
    isCoreP0: true,
    presetCacheable: false,
    lines: {
      gentle: [
        '今天的密码门同步好了，进图前记得顺手抄一下数字。',
        '各地图密码刚更新完，看右面情报面板直接复制就行。',
      ],
      normal: [
        '今天密码门更新了，别忘了记一下数字再进图。',
        '每日密码刚刷出来，今天哪张图顺路可以直接过去摸密码门。',
      ],
      spicy: [
        '今天密码更新了，记清楚四位数，别又跑密码门外边站着发呆。',
        '密码刷出来了，动作麻利点，晚一步房里只剩空箱子。',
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
    voiceStyle: '自然',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '进游戏啦，耳机戴好，记得检查子弹、止痛药和手术包，祝稳稳撤出来。',
        '开整啦，要看今日密码或者查物价随时喊我就行。',
      ],
      normal: [
        '进图啦，记得看一眼战备和保险箱清空没，手术包带够。',
        '戴好耳机了，这把打算低调跑刀摸金还是直接进核心区？',
        '这把是五套金弹直接压核心区，还是拎把小枪跑刀扫小蓝小紫？',
      ],
      spicy: [
        '总算开排了？这把稳点打，可别落地三分钟就开始等队友拉。',
        '保险箱清空没？卡战备别卡歪了，出了大红抓紧往里塞。',
        '绝航走起？防完中控高架狙再防转角双拉，别穿着六套白给当外卖啊。',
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
      gentle: ['嘘，专心听脚步打，我先静静待在旁边不打扰你。'],
      normal: ['局里我先安静待着不抢你脚步声，要看东西再叫我。'],
      spicy: ['行行行，我先闭麦缩边上，省得你没听清老六脚步赖我头上。'],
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
    voiceStyle: '开心',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '漂亮，稳稳撤出来了，这把赚了不少哈夫币吧！',
        '顺利出来啦，这一趟打得真稳。',
      ],
      normal: [
        '撤了撤了！这趟带出来不少货，仓库又厚实一截。',
        '漂亮啊，这波净赚不少，特勤处也能顺手多开两条线。',
        '这把真是肥肥得吃了，直接满载撤出来！',
      ],
      spicy: [
        '还真让你全须全尾撤出来了？不错嘛，这波总算止跌回升了。',
        '撤了撤了，赶紧清仓库，趁手感热再去猛攻一把赚回来。',
        '居然没在发射桥交过路费就溜出来了，这波路线选得挺贼啊。',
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
    voiceStyle: '兴奋',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '卧槽大红？！快塞进安全箱！今天手气也太好了吧！',
        '出红了出红了！快稳住找撤离点走，别恋战了！',
      ],
      normal: [
        '我趣出大红了？！快塞保险箱，能拉闸就赶紧找机会撤！',
        '这把真出货了！赶紧锁进安全箱，稳稳带出去就赚翻。',
        '真出大红触发检视了？！赶紧塞安全箱准备跑路吧！',
      ],
      spicy: [
        '卧槽真出大红了？！你把全房间的手气都吸走了吧，赶紧塞安全箱别浪！',
        '出大红了还愣着干嘛？现在满图都在听枪声赶过来，保住保险箱快走！',
        '对面那队怕是个大漏勺吧！塞不进安全箱就老老实实走拉闸或飞升，千万别走丢包撤！',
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
    voiceStyle: '安慰',
    isCoreP0: true,
    presetCacheable: true,
    lines: {
      gentle: [
        '没事没事，好歹安全箱里的保住了，喘口气咱下把再打回来。',
        '让人阴了确实憋屈，装备没了再赚，先喝口水顺顺气。',
      ],
      normal: [
        '又让拐角老六蹲死了？没事，保险箱里还有点家底，下把赚回来。',
        '这波有点亏，好在安全箱塞了点东西不算全白给。',
        '拐角撞见双拉还是被蹲了？没事，保住安全箱就行，下把先开破译器扫一眼。',
      ],
      spicy: [
        '又给人当快递送温暖了？好歹安全箱塞了点家底，下把长点心别干拉。',
        '这波纯白给啊，装备就当先寄存在对面仓库了，下把再找机会赢回来。',
        '太难顶了，被对面抓着时机直接扒光变盒，下把咱进点先把破译器开起来扫人！',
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
    voiceStyle: '温和',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '都连倒三把了，先喝口水停一停，换轻装跑两把找找手感吧。',
        '连败最容易上头，歇两分钟喝口水，不急着再冲猛攻。',
      ],
      normal: [
        '连着倒三把了，喝口水降降温，要不先去普坝跑两把回回血？',
        '别上头了，手气背的时候越冲越亏，先喝口水歇会儿。',
        '连倒三把先把水喝了，回大坝摸两把攒点启动资金再回绝航。',
      ],
      spicy: [
        '连送三套了，再这样仓库都要送空了！先喝口水停停，下把乖乖跑刀回血。',
        '停停停别上了！现在上头冲进去纯粹给全图发钱，先歇两把找找节奏。',
        '连送三套全装了，再打真要变小老鼠天天捡垃圾了，先喝水冷静冷静。',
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
        '摸摸头，亏多了先去收一圈特勤处，跑两把大坝很快就能缓过来。',
        '亏麻了也别太心塞，咱从零号大坝跑刀重新攒本，慢慢就能涨回来。',
      ],
      normal: [
        '这把口袋是真翻干净了，走，查个今日密码门去大坝摸两把翻盘。',
        '血亏一顿先别急，特勤处收波菜再带小包跑两把很快回本。',
        '真大坝攒钱航天花了，口袋空了咱就拿臭鼬套去总裁当保洁扫垃圾回血。',
      ],
      spicy: [
        '好家伙口袋晒得比脸还干净，去看看今天密码门吧，能白嫖一点是一点。',
        '这是把哈夫币做慈善发完了？拿着便宜冲锋枪进大坝重头攒吧。',
        '一套亏干净了是吧，赶紧去大坝翻翻密码门和免保回回血！',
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
    voiceStyle: '温和',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: [
        '不知不觉连打了两个小时啦，起来倒杯水伸个懒腰，眼睛歇两分钟。',
        '打满两小时了，站起来活动活动肩膀再继续开下一把吧。',
      ],
      normal: [
        '连打了两小时了，去喝口水活动两下，反应恢复了更好压枪。',
        '打太久手感容易木，先起来歇两分钟再进图。',
      ],
      spicy: [
        '都连肝两小时了手不酸啊？快起来喝水活动活动，省得一会儿压枪全描边。',
        '打太久脑子要转不动了，赶紧起来喘口气，不然等会连大坝密码门都能走过头。',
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
        '哈啊……都过零点了，打完这把就早点洗洗睡吧，明天再继续摸。',
        '夜深了，困了就早点关电脑休息，别熬太晚。',
      ],
      normal: [
        '哈啊……这都几点了还在摸金，老六都要睡了，打完这把赶紧睡。',
        '零点过了，再摸一把就准备收工睡觉吧，精神扛不住要白给的。',
      ],
      spicy: [
        '都半夜还在图里逛呢？老六都下班盖被子了，还不赶紧撤了去睡。',
        '熬到这个点还在硬肝，黑眼圈都要掉地上啦，打完这把赶紧睡！',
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
    voiceStyle: '轻声',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: ['……大红……非洲之心……嘿嘿……'],
      normal: ['……非洲之心……别跑……'],
      spicy: ['……别再连送啦……梦里全是海洋之泪……'],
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
      gentle: ['呀，别一直戳啦，差点把东西弄掉咯。'],
      normal: ['别戳了！再乱戳不理你了啊。'],
      spicy: ['手速这么快不去压枪在这儿戳我干嘛？快消停点。'],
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
    voiceStyle: '自然',
    isCoreP0: false,
    presetCacheable: true,
    lines: {
      gentle: ['新活动刚出，记得顺手看看有没有免费福利和补给箱领。'],
      normal: ['新赛季活动上了，仓库腾出格子没有，看看有没有东西值得摸。'],
      spicy: ['出新活动了，免费箱子先领了再说，仓库满的话抓紧清点小垃圾腾地方。'],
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
