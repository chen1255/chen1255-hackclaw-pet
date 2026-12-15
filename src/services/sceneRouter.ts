import type { DailyBattleMemory, SceneId } from '@shared/types';
import type { MemeStyle } from './exampleRetriever';

/**
 * 4 大类场景前置路由器（粗路由 + 细因子）。
 *
 * 设计原则：
 *   1. **粗路由只分 4 类**，用「信号加权打分」而不是十几个 if/else 堆叠——新增场景只需
 *      往 SCENE_SIGNALS 里加一行，不动判定主干。
 *   2. **细因子只调参数不改分类**（isFragile / 是否有图 / 是否全屏），保证路由结果可预测。
 *   3. 只调整动态上下文与采样参数，**绝不改动 buildHackclawSystemPrompt 最前面的静态人设
 *      与规则前缀**，保住 hy4-flash 的 Prompt Cache 命中。
 */

export type RouteCategory = 'combat_brief' | 'settlement_emotion' | 'intel_query' | 'lobby_chat';

export interface RouteInput {
  /** 当前场景（来自动作/状态机） */
  scene: SceneId;
  /** 用户本轮文本（伴看抓帧时是内部提示词） */
  userText: string;
  /** 视觉模式：主动看屏 / 自动伴看 / 结算截图 / 普通截图 */
  visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
  /** 是否带图 */
  hasImage?: boolean;
  /** 游戏是否在前台 */
  isGameForeground?: boolean;
  /** 游戏是否全屏（交火时听脚步最敏感） */
  isGameFullscreen?: boolean;
  /** 当日战况（用于 isFragile 判定） */
  battleMemory: Pick<
    DailyBattleMemory,
    'extractions' | 'redLoots' | 'deaths' | 'consecutiveDeaths' | 'heavyLosses'
  >;
}

export interface RouteConfig {
  category: RouteCategory;
  /** 下发给模型的 max_tokens */
  maxTokens: number;
  /** 是否注入 memeBank 热梗 */
  injectMemes: boolean;
  /** 热梗条数（injectMemes=false 时恒为 0） */
  memeCount: number;
  /** 是否注入长期记忆 */
  injectLongTermMemory: boolean;
  /** 是否注入地图/钥匙房/撤离点知识 */
  injectMapKnowledge: boolean;
  /** 是否挂载本局战报与连败状态 */
  injectMatchReport: boolean;
  /** 召回示范组数 */
  exampleCount: number;
  /** 示范单句字数上限（局内报点要极短；undefined = 不截断） */
  exampleMaxChars?: number;
  /** 是否允许反问接茬 */
  allowFollowUpQuestion: boolean;
  /** 是否要求首句用 4~10 字短句抢播 */
  firstSentenceShort: boolean;
  /** 细因子：连跪/重亏/破防 → 强制"轻损半句 + 拉一把"护短 */
  isFragile: boolean;
  /** 细因子：热梗优先风格 */
  preferMemeStyle?: MemeStyle;
  /** 命中原因，供验收与日志 */
  reason: string;
  /** 打分明细（调试用） */
  scores: Record<RouteCategory, number>;
}

/* ------------------------------------------------------------------ */
/* 硬配置表：4 类各自一套参数，改参数只动这里                                   */
/* ------------------------------------------------------------------ */

interface BaseConfig {
  maxTokens: number;
  injectMemes: boolean;
  memeCount: number;
  injectLongTermMemory: boolean;
  injectMapKnowledge: boolean;
  injectMatchReport: boolean;
  exampleCount: number;
  exampleMaxChars?: number;
  allowFollowUpQuestion: boolean;
  firstSentenceShort: boolean;
}

export const ROUTE_BASE_CONFIGS: Record<RouteCategory, BaseConfig> = {
  // 局内紧张 / 报点 / 全屏交火：极速短平快，不反问、不玩梗、不带长期记忆
  combat_brief: {
    maxTokens: 120,
    injectMemes: false,
    memeCount: 0,
    injectLongTermMemory: false,
    injectMapKnowledge: false,
    injectMatchReport: false,
    exampleCount: 1,
    exampleMaxChars: 28,
    allowFollowUpQuestion: false,
    firstSentenceShort: true,
  },
  // 出大红 / 撤离成功 / 白给破防 / 结算截图：情绪优先，挂战报与连败状态
  settlement_emotion: {
    maxTokens: 260,
    injectMemes: true,
    memeCount: 1,
    injectLongTermMemory: false,
    injectMapKnowledge: false,
    injectMatchReport: true,
    exampleCount: 2,
    allowFollowUpQuestion: true,
    firstSentenceShort: true,
  },
  // 查密码 / 物价 / 改枪 / 地图撤离点 / 攻略：先准确结论，再顺嘴吐槽
  intel_query: {
    maxTokens: 480,
    injectMemes: true,
    memeCount: 1,
    injectLongTermMemory: false,
    injectMapKnowledge: true,
    injectMatchReport: false,
    exampleCount: 2,
    allowFollowUpQuestion: false,
    firstSentenceShort: false,
  },
  // 大厅整备 / 深夜闲聊 / 插科打诨：全开，允许自然反问接茬
  lobby_chat: {
    maxTokens: 360,
    injectMemes: true,
    memeCount: 2,
    injectLongTermMemory: true,
    injectMapKnowledge: true,
    injectMatchReport: true,
    exampleCount: 3,
    allowFollowUpQuestion: true,
    firstSentenceShort: true,
  },
};

/* ------------------------------------------------------------------ */
/* 信号提取：每类一个正则/集合，判定主干只做加权求和                             */
/* ------------------------------------------------------------------ */

const COMBAT_TEXT_RE =
  /倒了|倒地|等拉|救我|残血|一丝|大残|老六|脚步声|架枪|交火|开枪|压枪|补枪|封烟|闪了|被闪|黑白|去色|守撤离|守点|读秒|拉闸|蹲点|阴了|贴脸|近点|楼里有人|前面有人|背后有人|救一下|拉我|有人|脚步|打药|没甲了|碎甲|黑胸|丢雷|补人|架住|撤不撤|开卡|刷卡|保险箱|舔包|超重|扒甲|赛伊德|雷斯|德穆兰|劝架|飞升|丢包撤|鼠鼠暗号/;

const INTEL_TEXT_RE =
  /密码|密码门|门在哪|物价|多少钱|价格|行情|值多少|改枪|配装|枪码|配件|几套|战备|门槛|撤离点|怎么撤|丢包撤|拉闸撤|飞升|钥匙房|房卡|开卡|攻略|打法|路线|怎么走|哪肥|去哪搜|点位|怎么改|怎么配|带什么|推荐|哪个好|买哪个/;

const SETTLEMENT_TEXT_RE =
  /出大红|大红|非洲之心|海洋之泪|撤离成功|撤出来了|带出来了|白给|破防|不玩了|退游|删游戏|气死|难受|哭了|连跪|又白给|血亏|亏麻|送包|淘汰|阵亡|寄了|盒了|结算/;

const FRAGILE_TEXT_RE = /破防|不玩了|退游|删游戏|气死|难受|哭了|连跪|又白给|血亏|亏麻|心态崩/;

/** 场景 → 粗分类归属（新增场景只改这里） */
const SCENE_SIGNALS: Record<SceneId, RouteCategory> = {
  greeting: 'lobby_chat',
  game_start: 'lobby_chat',
  late_night: 'lobby_chat',
  long_play: 'lobby_chat',
  idle_sleep: 'lobby_chat',
  poked: 'lobby_chat',
  season_event: 'lobby_chat',
  password_update: 'intel_query',
  in_game: 'combat_brief',
  extract_success: 'settlement_emotion',
  red_loot: 'settlement_emotion',
  kia: 'settlement_emotion',
  loss_streak: 'settlement_emotion',
  heavy_loss: 'settlement_emotion',
};

/**
 * 每类路由的信号权重。
 * 关键：intel 权重高于 settlement —— 复合句「又白给了，顺便问下 M4 怎么改」
 * 会同时命中情绪与情报信号，必须让"先答准确结论"胜出。
 */
const WEIGHTS: Record<RouteCategory, Partial<Record<string, number>>> = {
  combat_brief: {
    scene: 3,
    combatText: 3,
    fullscreenTension: 2,
    liveScreen: 4,
  },
  settlement_emotion: {
    scene: 3,
    settlementVision: 4,
    liveWatch: 4,
    settlementText: 3,
    fragile: 2,
  },
  intel_query: {
    scene: 3,
    // 明确情报意图必须覆盖结算场景与破防信号：先答准确结论，再处理情绪
    intelText: 9,
  },
  lobby_chat: {
    scene: 3,
    idleText: 1,
  },
};

/** 同分时的固定优先级：交火 > 情报 > 结算 > 闲聊（宁可少说，不可耽误报点） */
const TIE_PRIORITY: RouteCategory[] = [
  'combat_brief',
  'intel_query',
  'settlement_emotion',
  'lobby_chat',
];

function scoreRoute(input: RouteInput): {
  scores: Record<RouteCategory, number>;
  signals: string[];
} {
  const text = input.userText || '';
  const sceneCategory = SCENE_SIGNALS[input.scene] ?? 'lobby_chat';
  const isFullscreenTension = Boolean(
    input.isGameFullscreen && (input.visionMode === 'live_screen' || input.scene === 'in_game'),
  );
  const isAutoVisionPrompt = input.visionMode === 'live_watch' || input.visionMode === 'settlement';
  const isFragileByText = FRAGILE_TEXT_RE.test(text);
  const isFragileByMemory =
    input.battleMemory.consecutiveDeaths >= 2 || input.battleMemory.heavyLosses >= 1;

  const signals: string[] = [];
  const signalMap: Record<string, boolean> = {
    scene: true,
    combatText: COMBAT_TEXT_RE.test(text),
    fullscreenTension: isFullscreenTension,
    liveScreen: input.visionMode === 'live_screen',
    settlementVision: input.visionMode === 'settlement',
    liveWatch: input.visionMode === 'live_watch',
    settlementText: SETTLEMENT_TEXT_RE.test(text),
    fragile: isFragileByText || isFragileByMemory,
    intelText: !isAutoVisionPrompt && INTEL_TEXT_RE.test(text),
    idleText: !COMBAT_TEXT_RE.test(text) && !INTEL_TEXT_RE.test(text) && !SETTLEMENT_TEXT_RE.test(text),
  };

  const scores = {} as Record<RouteCategory, number>;
  (Object.keys(WEIGHTS) as RouteCategory[]).forEach((category) => {
    let score = 0;
    for (const [signal, weight] of Object.entries(WEIGHTS[category])) {
      if (signal === 'scene') {
        if (sceneCategory === category) {
          score += weight ?? 0;
          signals.push(`scene:${input.scene}→${category}`);
        }
        continue;
      }
      if (signalMap[signal]) {
        score += weight ?? 0;
        signals.push(`${signal}→${category}+${weight}`);
      }
    }
    scores[category] = score;
  });

  return { scores, signals };
}

/**
 * 场景前置路由：返回粗分类 + 下发硬配置。
 * 纯函数、无副作用，便于单测与验收打印。
 */
export function routeScene(input: RouteInput): RouteConfig {
  const { scores, signals } = scoreRoute(input);

  let best: RouteCategory = 'lobby_chat';
  let bestScore = -1;
  for (const category of TIE_PRIORITY) {
    if (scores[category] > bestScore) {
      best = category;
      bestScore = scores[category];
    }
  }

  const base = ROUTE_BASE_CONFIGS[best];
  const isVisionTurn =
    input.visionMode === 'live_screen' ||
    input.visionMode === 'live_watch' ||
    input.visionMode === 'settlement';
  const leanVisionOverride =
    isVisionTurn && best !== 'intel_query'
      ? {
          maxTokens: Math.min(base.maxTokens, 200),
          injectMapKnowledge: false,
          injectLongTermMemory: false,
        }
      : {};
  const isFragile =
    FRAGILE_TEXT_RE.test(input.userText || '') ||
    input.battleMemory.consecutiveDeaths >= 2 ||
    input.battleMemory.heavyLosses >= 1;

  return {
    category: best,
    ...base,
    ...leanVisionOverride,
    isFragile,
    // 细因子：破防/连跪时热梗强制走「先损后拉」，损完必须给台阶
    preferMemeStyle: best === 'settlement_emotion' && isFragile ? 'roast_then_lift' : undefined,
    reason:
      signals.filter((s) => s.endsWith(`→${best}`) || s.includes(`→${best}+`)).join('；') ||
      '无信号命中，按大厅闲聊兜底',
    scores,
  };
}

/** 供日志/验收用的一行摘要 */
export function describeRoute(route: RouteConfig): string {
  return [
    `路由=${route.category}`,
    `max_tokens=${route.maxTokens}`,
    `热梗=${route.injectMemes ? route.memeCount : '关'}`,
    `长期记忆=${route.injectLongTermMemory ? '开' : '关'}`,
    `地图知识=${route.injectMapKnowledge ? '开' : '关'}`,
    `战报=${route.injectMatchReport ? '开' : '关'}`,
    `示范=${route.exampleCount}组${route.exampleMaxChars ? `(≤${route.exampleMaxChars}字)` : ''}`,
    `反问=${route.allowFollowUpQuestion ? '允许' : '禁止'}`,
    `首句短句=${route.firstSentenceShort ? '是' : '否'}`,
    `isFragile=${route.isFragile ? '是' : '否'}`,
  ].join(' | ');
}
