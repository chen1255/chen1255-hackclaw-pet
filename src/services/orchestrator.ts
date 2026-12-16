import type {
  ActionId,
  AssistantStructuredReply,
  BlackSiteProfit,
  ChatMessage,
  CompanionNoiseTier,
  DailyBattleMemory,
  DailyPasswordBundle,
  EmotionId,
  GunBuildCode,
  LongTermMemoryNote,
  MarketItemPrice,
  MatchReportDetail,
  SceneId,
  SlangEntry,
  StreamerQuoteEntry,
  StructuredMatchRecord,
  UserSettings,
} from '@shared/types';
import { DELTA_MAPS } from '@shared/dataAggregator';
import { resolveActiveQwenApiKey } from '@shared/qwenProfile';
import { stripSpeechPerformanceTagsForDisplay } from '@shared/speechTags';
import { buildHackclawSystemPrompt, filterInputSafety, filterOutputSafety } from '../data/persona';
import { detectExplainIntent, detectSlangInText } from '../data/slang';
import {
  DEFAULT_STREAMER_QUOTES,
  detectStreamerQuoteInText,
  renderQuoteDelivery,
} from '../data/streamerQuotes';
import { GEAR_VALUE_THRESHOLDS } from '../data/gameKnowledge';
import { searchMapKnowledge } from '../data/mapKnowledge';
import { runtimeBridge } from './bridge';
import { describeRoute, routeScene, type RouteConfig } from './sceneRouter';

export interface OrchestratorContext {
  settings: UserSettings;
  hasEnvLlmKey?: boolean;
  hasEnvDashscopeKey?: boolean;
  activeScene: SceneId;
  activeEmotion: EmotionId;
  battleMemory: DailyBattleMemory;
  longTermNotes?: LongTermMemoryNote[];
  passwordBundle: DailyPasswordBundle | null;
  marketPrices: MarketItemPrice[];
  blackSiteProfits: BlackSiteProfit[];
  gunBuilds: GunBuildCode[];
  slangDictionary: SlangEntry[];
  streamerQuotes?: StreamerQuoteEntry[];
  recentMessages: ChatMessage[];
  matchTimeline?: string[];
  matchArchive?: StructuredMatchRecord[];
  onCreateCraftTimer?: (benchName: string, itemName: string, durationMinutes: number) => void;
  /** 游戏是否在前台（sceneRouter 用：全屏交火要压成极简报点） */
  isGameForeground?: boolean;
  /** 游戏是否全屏 */
  isGameFullscreen?: boolean;
}

const VALID_EMOTIONS = new Set<EmotionId>([
  'energetic',
  'smug',
  'excited',
  'quiet',
  'happy',
  'ecstatic',
  'sad',
  'worried',
  'empathetic',
  'caring',
  'sleepy',
  'bored',
  'annoyed',
  'expectant',
]);

const VALID_ACTIONS = new Set<ActionId>([
  'wave',
  'decode',
  'headphones',
  'corner_hide',
  'cheer_coins',
  'takeoff',
  'hold_head',
  'pass_water',
  'empty_pockets',
  'stretch',
  'yawn',
  'spin_dagger_sleep',
  'dodge',
  'unbox',
  'harmonica', 'heal_medkit', 'gun_shake', 'hug_red_loot', 'rat_crouch', "swipe_card", "overweight_waddle", "drop_bag_sprint",
]);

type ReplyAction = ActionId | "jiahao_shake";
const EMOTION_ACTION_POOLS: Record<EmotionId, ReplyAction[]> = {
  ecstatic: ['takeoff', 'cheer_coins', 'unbox', "gun_shake", "jiahao_shake", 'hug_red_loot'],
  excited: ['cheer_coins', 'wave', 'unbox', 'decode', "gun_shake", "jiahao_shake", 'hug_red_loot', "drop_bag_sprint"],
  happy: ['wave', 'cheer_coins', 'unbox', 'rat_crouch', "overweight_waddle"],
  smug: ['decode', 'wave', 'cheer_coins', "gun_shake", "jiahao_shake", 'rat_crouch', "overweight_waddle"],
  expectant: ['decode', 'corner_hide', 'wave', 'unbox', "swipe_card"],
  energetic: ['wave', 'decode', 'cheer_coins', "gun_shake", "jiahao_shake", 'rat_crouch', "swipe_card", "overweight_waddle", "drop_bag_sprint"],
  worried: ['hold_head', 'dodge', 'corner_hide', 'pass_water', "drop_bag_sprint"],
  sad: ['pass_water', 'hold_head', 'empty_pockets'],
  empathetic: ['pass_water', 'empty_pockets', 'wave'],
  caring: ['pass_water', 'wave', 'stretch'],
  annoyed: ['dodge', 'corner_hide', 'hold_head'],
  quiet: ['corner_hide', 'headphones', 'decode'],
  sleepy: ['yawn', 'spin_dagger_sleep', 'stretch'],
  bored: ['spin_dagger_sleep', 'yawn', 'stretch'],
};

/**
 * Prevents over-repetitive idle animations (e.g. awake spin_dagger_sleep loops or 3+ repeats in a row).
 */
export function diversifyActionId(
  actionId: ActionId,
  emotion: EmotionId,
  recentActions: ActionId[],
): ActionId {
  const isAwakeSleepLoop =
    actionId === 'spin_dagger_sleep' && emotion !== 'sleepy' && emotion !== 'bored';
  const isThreeInARow =
    recentActions.length >= 2 &&
    recentActions[recentActions.length - 1] === actionId &&
    recentActions[recentActions.length - 2] === actionId;

  if (!isAwakeSleepLoop && !isThreeInARow) {
    return actionId;
  }

  const pool = EMOTION_ACTION_POOLS[emotion] ?? ['wave', 'decode', 'dodge'];
  const lastAction = recentActions[recentActions.length - 1];
  const candidate = pool.find((a): a is ActionId => a !== "jiahao_shake" && a !== actionId && a !== lastAction);
  return candidate ?? actionId;
}

const HY4_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_daily_passwords',
      description: '查询《三角洲行动》今日各地图密码门密码（零号大坝、长弓溪谷、巴克什、航天基地、潮汐监狱、AZ3核电站）。事实查询必须调用此工具，严禁编造密码。',
      parameters: {
        type: 'object',
        properties: {
          map_name: {
            type: 'string',
            description: '可选地图名称，例如 零号大坝、长弓溪谷、航天基地、巴克什、潮汐监狱、AZ3核电站；留空返回全部地图。',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_market_prices',
      description: '查询交易行热门大红藏品、金弹或装备的价格行情。严禁凭空编造价格。',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '物品关键词，如 非洲之心、显卡、M995、五级甲' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_blacksite_profits',
      description: '查询特勤处四个制造台（技术中心、工作台、制药台、防具台）当前最赚钱的制造产物与利润。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_gun_builds',
      description: '查询《三角洲行动》热门改枪方案与改枪码。',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '武器名或流派，如 M4A1、MP5、猛攻、跑刀、狙击' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lookup_slang',
      description: '查询三角洲黑话与短视频热梗词典，获取准确释义与用法；仅当系统上下文【已识别的用户三角洲黑话】尚未包含该词条时再调用。',
      parameters: {
        type: 'object',
        properties: {
          term: {
            type: 'string',
            description: '黑话或热梗词条，如 卡战备、普坝、绝航、吴涛、仙丹、自闭头、哈基蜂、嘉豪打法、盾构、大漏勺、中控典狱长、八宝粥',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_craft_timer',
      description: '为用户登记一个特勤处收菜倒计时提醒（无需游戏账号）。',
      parameters: {
        type: 'object',
        properties: {
          bench_name: { type: 'string', description: '制造台名称，如 工作台、制药台、技术中心、防具台' },
          item_name: { type: 'string', description: '正在制造的物品名称' },
          duration_minutes: { type: 'number', description: '剩余制造分钟数' },
        },
        required: ['bench_name', 'item_name', 'duration_minutes'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_map_intel',
      description: '检索《三角洲行动》全 6 张地图的钥匙房推荐、出红点位、撤离点条件、战备门槛与骇爪技巧（F-26 知识库）。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '地图名或关键词，如 零号大坝、航天基地、钥匙房、丢包撤、总裁室' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lookup_streamer_quote',
      description: '查询《三角洲行动》知名主播名台词与抖音/B站热梗语录（如杨齐家「金图纸一个宝贝～」、苏醒「花来」、老飞宇「肥肥得吃」、保洁部部长哈基蜂、嘉豪威龙、剥蒜的情谊、航天公式化、大漏勺、中控典狱长、八宝粥等）及其出处与触发场景。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '主播名、热梗或触发场景，如 杨齐家、花来、肥肥得吃、哈基蜂、嘉豪、剥蒜的情谊、航天公式化、大漏勺、八宝粥',
          },
        },
      },
    },
  },
];

export function selectToolsForTurn(userText: string, recentMessages?: ChatMessage[]) {
  const trimmed = userText.trim();
  const prevUser =
    trimmed.length <= 16 && recentMessages
      ? [...recentMessages]
          .reverse()
          .find((m) => m.role === 'user' && m.text.trim() && m.text.trim() !== trimmed)?.text || ''
      : '';
  const intentText = prevUser ? `${prevUser} ${trimmed}` : trimmed;

  const isPasswordAsk = /(?:密码|密码门|门在哪|摩斯|破译门|暗号|四位数)/.test(intentText);
  const isPurePasswordOnly =
    /(?:密码|密码门)/.test(trimmed) &&
    !/(?:钥匙|撤离|丢包|拉闸|保险柜|打法|攻略|战备|boss|典狱长|乌鲁鲁|老太|赛伊德|德穆兰|格赫罗斯)/i.test(
      trimmed,
    );

  const wanted = new Set<string>();
  if (isPasswordAsk) wanted.add('get_daily_passwords');
  if (
    /(?:价格|多少钱|物价|行情|交易行|值多少|值钱|贵不贵|涨|跌|拍卖|卖多少|哈夫币|多少万|先锁哪个|哪个贵|哪个值|值不值|值得买|回本)/.test(
      intentText,
    )
  ) {
    wanted.add('get_market_prices');
  }
  if (/(?:特勤处|制造|工作台|制药台|技术中心|防具台|搓|生产|利润|赚多少|做啥赚)/.test(intentText)) {
    wanted.add('get_blacksite_profits');
  }
  if (/(?:改枪|改枪码|配枪|配件|满改|半改|丐版|方案|枪码|怎么改)/.test(intentText)) {
    wanted.add('get_gun_builds');
  }
  if (/(?:提醒|倒计时|闹钟|定时|收菜|分钟后|小时后|做好叫我|计时)/.test(intentText)) {
    wanted.add('create_craft_timer');
  }
  const hasDirectMapTacticalIntent =
    /(?:钥匙|钥匙房|刷卡|开卡|房卡|丢包|拉闸|飞升|翼装|发射桥|堵桥|攻略|打法|路线|怎么走|点位|哪肥|去哪搜|战备|门槛|卡多少|boss|典狱长|乌鲁鲁|老太|牢太|赛伊德|老赛|德穆兰|格赫罗斯|雷斯|火箭燃料|az3|核电站)/i.test(
      intentText,
    );
  const hasLandmarkLookupIntent =
    /(?:撤离|保险柜|行政楼|总裁室|酒店|巴别塔|经理室)/.test(intentText) &&
    /(?:怎么|哪|行不行|能不能|值不值|值得|回本|路线|条件|推荐|买|划算|肥不肥|怎么撤|在哪)/.test(
      intentText,
    ) &&
    !/先锁哪个/.test(intentText);
  if (!isPurePasswordOnly && (hasDirectMapTacticalIntent || hasLandmarkLookupIntent)) {
    wanted.add('get_map_intel');
  }
  if (
    /(?:什么意思|啥意思|什么梗|啥梗|黑话|外号|科普|解释|词典|典狱长|哈基蜂|保洁|嘉豪|盾构|大漏勺|八宝粥|鸡爪流|食人鼠|曼波|臭鼬套|电子宠物)/.test(
      intentText,
    )
  ) {
    wanted.add('lookup_slang');
  }
  if (
    /(?:主播|语录|名台词|杨齐家|苏醒|老飞宇|花来|金图纸|肥肥得吃|剥蒜|公式化|义乌之心|大沙匕)/.test(
      intentText,
    )
  ) {
    wanted.add('lookup_streamer_quote');
  }

  return HY4_TOOLS.filter((tool) => wanted.has(tool.function.name));
}

function formatNumber(n: number): string {
  if (n >= 10000) {
    return `${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)} 万`;
  }
  return n.toLocaleString('zh-CN');
}

function executeLocalTool(
  name: string,
  rawArgs: string,
  ctx: OrchestratorContext,
): { result: string; hintedScene?: SceneId } {
  let args: Record<string, any> = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    args = {};
  }

  if (name === 'get_daily_passwords') {
    const bundle = ctx.passwordBundle;
    if (!bundle) {
      return {
        result: JSON.stringify({ status: 'unavailable', message: '暂未拉取到密码数据，请提醒用户点击刷新或人工录入。' }),
        hintedScene: 'password_update',
      };
    }
    const query = String(args.map_name || '').trim();
    const matchedDef = query
      ? DELTA_MAPS.find(
          (m) => m.name.includes(query) || query.includes(m.name) || m.aliases.some((a) => query.includes(a)),
        )
      : undefined;
    const matched = query
      ? bundle.entries.filter((e) => {
          const mapDef = DELTA_MAPS.find((m) => m.name === e.mapName);
          return (
            e.mapName.includes(query) ||
            query.includes(e.mapName) ||
            Boolean(mapDef?.aliases.some((a) => query.includes(a)))
          );
        })
      : bundle.entries;
    const list =
      matched.length > 0
        ? matched
        : matchedDef
          ? [
              {
                mapId: matchedDef.id,
                mapName: matchedDef.name,
                password: null,
                status: 'unverified' as const,
                sources: [],
                updatedAt: bundle.fetchedAt,
              },
            ]
          : bundle.entries;
    return {
      result: JSON.stringify({
        date: bundle.date,
        fetchedAt: bundle.fetchedAt,
        entries: list.map((e) => ({
          mapName: e.mapName,
          password: e.password ?? '暂未更新',
          status: e.status,
          sources: e.sources,
          locationHint: e.locationHint,
        })),
      }),
      hintedScene: 'password_update',
    };
  }

  if (name === 'get_market_prices') {
    const keyword = String(args.keyword || '').trim().toLowerCase();
    const matches = keyword
      ? ctx.marketPrices.filter(
          (item) =>
            item.name.toLowerCase().includes(keyword) || item.category.toLowerCase().includes(keyword),
        )
      : ctx.marketPrices.slice(0, 6);
    if (matches.length === 0) {
      return {
        result: JSON.stringify({
          status: 'not_found',
          message: `本地参考物价库暂未收录「${args.keyword}」的行情：请直接如实说明“本地物价库暂未收录这件的参考价”，严禁编造价格，也严禁质疑玩家叫错了名字或硬猜成别的物品！`,
        }),
      };
    }
    // 本地已不存任何静态报价（P0 审计）：只有实时接口（coolxi）返回的条目才有 price。
    // 命中清单但没有实时价时，只给占格/撤离等不随版本失效的事实，严禁给价格或区间。
    const priced = matches.filter((i) => typeof i.price === 'number');
    const unpriced = matches.filter((i) => typeof i.price !== 'number');
    if (priced.length === 0) {
      return {
        result: JSON.stringify({
          status: 'no_live_price',
          items: unpriced.map((i) => ({
            name: i.name,
            category: i.category,
            note: i.note,
          })),
          message:
            `本地物价库只存清单、不存报价（静态价格随赛季过时，已全部清除）。` +
            `被问到「${args.keyword || '这些物资'}」的价格时，必须回答“我查一下实时价”——` +
            `让玩家去看游戏内交易行或配置实时接口。严禁自行报数字、严禁凭记忆给区间、严禁说“大概多少万”。` +
            `可以照常告知占格、产出地图、撤离禁忌等非价格事实。`,
        }),
      };
    }
    return {
      result: JSON.stringify({
        status: 'live',
        items: priced.map((i) => ({
          name: i.name,
          price: `${formatNumber(i.price as number)} 哈夫币`,
          changePct:
            typeof i.changePct === 'number'
              ? `${i.changePct >= 0 ? '+' : ''}${i.changePct}%`
              : '暂无涨跌数据',
          source: i.source,
          updatedAt: i.updatedAt,
          note: i.note,
        })),
      }),
    };
  }

  if (name === 'get_blacksite_profits') {
    return {
      result: JSON.stringify({
        benches: ctx.blackSiteProfits.map((b) => ({
          benchName: b.benchName,
          itemName: b.itemName,
          totalProfit: `${formatNumber(b.totalProfit)} 哈夫币`,
          profitPerHour: `${formatNumber(b.profitPerHour)}/时`,
          source: b.source,
        })),
      }),
    };
  }

  if (name === 'get_gun_builds') {
    const kw = String(args.keyword || '').trim().toLowerCase();
    const list = kw
      ? ctx.gunBuilds.filter(
          (g) =>
            g.weapon.toLowerCase().includes(kw) ||
            g.title.toLowerCase().includes(kw) ||
            g.playstyle.toLowerCase().includes(kw) ||
            g.tags.some((t) => t.toLowerCase().includes(kw)),
        )
      : ctx.gunBuilds.slice(0, 3);
    return {
      result: JSON.stringify({ builds: list.length > 0 ? list : ctx.gunBuilds.slice(0, 2) }),
    };
  }

  if (name === 'lookup_slang') {
    const kw = String(args.term || '').trim();
    const hits = detectSlangInText(kw, ctx.slangDictionary);
    if (hits.length === 0) {
      const fuzzy = ctx.slangDictionary.find(
        (s) => s.term.includes(kw) || s.meaning.includes(kw),
      );
      if (!fuzzy) {
        return { result: JSON.stringify({ found: false, term: kw }) };
      }
      return { result: JSON.stringify({ found: true, entry: fuzzy }) };
    }
    if (hits.length > 1) {
      return {
        result: JSON.stringify({
          found: true,
          entry: hits[0].entry,
          entries: hits.slice(0, 3).map((h) => h.entry),
        }),
      };
    }
    return { result: JSON.stringify({ found: true, entry: hits[0].entry }) };
  }

  if (name === 'create_craft_timer') {
    const benchName = String(args.bench_name || '工作台');
    const itemName = String(args.item_name || '特勤处产物');
    const mins = Math.max(1, Math.min(2880, Number(args.duration_minutes || 60)));
    ctx.onCreateCraftTimer?.(benchName, itemName, mins);
    return {
      result: JSON.stringify({ created: true, benchName, itemName, durationMinutes: mins }),
    };
  }

  if (name === 'get_map_intel') {
    const query = String(args.query || '').trim();
    const guides = searchMapKnowledge(query).slice(0, 2);
    return {
      result: JSON.stringify({
        guides: guides.map((g) => ({
          mapName: g.mapName,
          difficulty: g.difficulty,
          gearThresholds: g.gearThresholds,
          keyRooms: g.keyRooms,
          extractions: g.extractions,
          hackclawTip: g.hackclawTip,
        })),
      }),
    };
  }

  if (name === 'lookup_streamer_quote') {
    const query = String(args.query || '').trim();
    const quotes = ctx.streamerQuotes ?? DEFAULT_STREAMER_QUOTES;
    const hits = query
      ? detectStreamerQuoteInText(query, quotes).slice(0, 3)
      : quotes.slice(0, 3).map((entry) => ({ entry, matchedText: entry.quote, matchType: 'quote' as const }));
    if (hits.length === 0) {
      return { result: JSON.stringify({ found: false, query }) };
    }
    return {
      result: JSON.stringify({
        found: true,
        quotes: hits.map((h) => ({
          streamer: h.entry.streamer,
          quote: h.entry.quote,
          triggerSituation: h.entry.triggerSituation,
          origin: h.entry.origin,
          suggestedDelivery: renderQuoteDelivery(h.entry, ctx.settings.userTitle),
        })),
      }),
      hintedScene: hits[0].entry.sceneTags[0],
    };
  }

  return { result: JSON.stringify({ error: `Unknown tool: ${name}` }) };
}

const VALID_OUTCOMES = new Set(['extract_success', 'red_loot', 'kia', 'heavy_loss'] as const);
const VALID_NOISE_TIERS = new Set<CompanionNoiseTier>([
  'S0_silent',
  'S1_combat_brief',
  'S2_loot_highlight',
  'S3_settlement',
  'S4_lobby_chat',
]);

const LEAKED_META_SENTENCE_RE =
  /^(?:用户(?:问的是|正在问|询问|问了|提到|想要|说的是)|(?:我|现在)?需要(?:先)?调用\s*[a-z_]+|需要先调用\s*[a-z_]+|根据(?:实时)?快照|我有实时快照数据|需要按(?:麦晓雯|骇爪|角色|人设)风格|直接引用快照|带门位描述|(?:严格)?按(?:照)?(?:人设|协议|要求)|(?:不能|严禁)编造)[^。！？\n]*(?:[。！？\n]+|$)/;

/**
 * Removes `<think>` blocks and leaked Chinese chain-of-thought prefixes before spoken text renders or goes to TTS.
 */
export function stripLeakedReasoningText(raw: string, suppressTrailingPartial = false): string {
  if (!raw) return '';
  let text = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .replace(/^\s*[\[【](?:调用工具|已注入的权威工具结果|工具返回|系统提示)[\]】][^\n]*(?:\n+|$)/gm, '')
    .replace(/^\s*以下是系统已调用工具返回的真实数据[^\n]*(?:\n+|$)/gm, '')
    .replace(/^\s*-\s*(?:lookup_slang|get_map_intel|get_market_prices|get_daily_passwords|get_blacksite_profits|get_gun_builds|lookup_streamer_quote)\([^\n]*(?:\n+|$)/gm, '')
    .replace(/^\s*[\[【]工具结果[\]】]\s*/gm, '')
    .replace(/^\s*S[0-4]_[a-z_]+[^。！？\n]*?(?:进行时态|已完成时态|\d+~\d+字)[^。！？\n]*[。！？\n]+/i, '')
    .trimStart();

  for (let i = 0; i < 6; i += 1) {
    const match = text.match(LEAKED_META_SENTENCE_RE);
    if (!match) break;
    const isCompleteSentence = /[。！？\n]$/.test(match[0]);
    if (!isCompleteSentence && !suppressTrailingPartial) break;
    const rest = text.slice(match[0].length).trimStart();
    if (!rest && !suppressTrailingPartial) break;
    text = rest;
  }

  return text;
}

export function looksLikeLeakedReasoning(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    /(?:让我根据上下文|根据上下文信息|上下文明确提到|上下文中提到了|上下文(?:里|中)?(?:已经)?有|我上下文里|我需要控制字数|我应该用\s*\d+|用户语气偏|属于大厅闲聊场景|(?:无需|不需要|不用|不必)(?:额外)?调用?工具|(?:^|[，,。；;:\s])直接回答[。！!]?$|直接切入要点|用大白话把这|让我按(?:照)?(?:要求|人设)|[\[【](?:已注入的权威工具结果|调用工具|工具结果|工具返回)[\]】]|以下是系统已调用工具|\bS[0-4]_[a-z_]+\b|进行时态|已完成时态|\d+~\d+字|无匹配结果|热门钥匙房[=：]|(?:^|\n)\s*🗺️\s*(?:零号大坝|长弓溪谷|巴克什|航天基地|潮汐监狱|AZ3))/.test(
      trimmed,
    )
  ) {
    return true;
  }
  return /^\s*1\.\s+[^\n]+\n[\s\S]*?(?:让我|我应该|我需要|上下文)/.test(trimmed);
}

function unescapeBackslashJson(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const inner = JSON.parse(trimmed);
      if (typeof inner === 'string' && inner.trim()) {
        return inner.trim();
      }
    } catch {
      // fall through to manual unescape
    }
  }
  if (/^\s*\{\\"/.test(trimmed) || /\\"(?:noise_tier|text|silent|emotion)\\"\s*:/.test(trimmed)) {
    const core =
      trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
    return core
      .replace(/\\\\/g, '\\')
      .replace(/\\"/g, '"')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, ' ');
  }
  return null;
}

/**
 * Live streaming extractor: reads the growing `"text": "..."` value out of a partially streamed
 * JSON object so users see smooth Chinese text streaming instead of raw JSON syntax.
 */
export function extractPartialJsonText(rawStream: string): string {
  let withoutThink = rawStream
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trimStart()
    .replace(/^```(?:json)?\s*/i, '');
  if (!withoutThink) return '';
  const maybeUnescaped = unescapeBackslashJson(withoutThink);
  if (maybeUnescaped) {
    withoutThink = maybeUnescaped.trimStart();
  } else if (/^"?\{\\"/.test(withoutThink)) {
    withoutThink = withoutThink.replace(/^"/, '').replace(/\\"/g, '"');
  }
  const laterJsonIdx = withoutThink.search(/\{\s*"(?:noise_tier|silent|emotion|action_id|text)"/);
  if (laterJsonIdx > 0) {
    withoutThink = withoutThink.slice(laterJsonIdx);
  }
  if (/"silent"\s*:\s*true\b/i.test(withoutThink) || /"noise_tier"\s*:\s*"S0_silent"/i.test(withoutThink)) {
    return '';
  }
  if (!withoutThink.startsWith('{')) {
    if (
      /^[\[【](?:调用工具|工具结果|已注入的权威工具结果|工具返回)[\]】]/.test(withoutThink) ||
      looksLikeLeakedReasoning(withoutThink) ||
      /^\s*1\.\s+/.test(withoutThink)
    ) {
      return '';
    }
    return stripLeakedReasoningText(withoutThink, true);
  }
  const match = withoutThink.match(/"text"\s*:\s*"/);
  if (!match || match.index === undefined) return '';
  const start = match.index + match[0].length;
  let out = '';
  let escaped = false;
  for (let i = start; i < withoutThink.length; i += 1) {
    const ch = withoutThink[i];
    if (escaped) {
      if (ch === 'n') out += '\n';
      else if (ch === 't') out += ' ';
      else out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      break;
    }
    out += ch;
  }
  return stripLeakedReasoningText(out, true);
}

export interface PartialStructuredReply {
  text: string;
  emotion?: EmotionId;
  actionId?: ActionId;
  /** 协议里 noise_tier 排在 text 之前，首句抢播时就能拿到，用于决定 TTS 腔调 */
  noiseTier?: CompanionNoiseTier;
}

export function extractPartialStructuredReply(rawStream: string): PartialStructuredReply {
  let trimmed = rawStream
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trimStart()
    .replace(/^```(?:json)?\s*/i, '');
  if (/^"?\{\\"/.test(trimmed)) {
    trimmed = trimmed.replace(/^"/, '').replace(/\\"/g, '"');
  }
  if (/"silent"\s*:\s*true\b/i.test(trimmed) || /"noise_tier"\s*:\s*"S0_silent"/i.test(trimmed)) {
    return { text: '', emotion: 'quiet', actionId: 'headphones' };
  }
  const text = extractPartialJsonText(rawStream);
  if (!trimmed.startsWith('{')) {
    return { text };
  }
  const emoMatch = trimmed.match(/"emotion"\s*:\s*"([a-z_]+)"/i);
  const actMatch = trimmed.match(/"action_id"\s*:\s*"([a-z_]+)"/i);
  const tierMatch = trimmed.match(/"noise_tier"\s*:\s*"([a-z0-9_]+)"/i);
  const rawEmo = emoMatch?.[1]?.toLowerCase() as EmotionId | undefined;
  const rawAct = actMatch?.[1]?.toLowerCase() as ActionId | undefined;
  const rawTier = tierMatch?.[1] as CompanionNoiseTier | undefined;
  const emotion = rawEmo && VALID_EMOTIONS.has(rawEmo) ? rawEmo : undefined;
  const actionId = rawAct && VALID_ACTIONS.has(rawAct) ? rawAct : undefined;
  const noiseTier =
    rawTier && VALID_NOISE_TIERS.has(rawTier) ? rawTier : undefined;
  return {
    text,
    ...(emotion ? { emotion } : {}),
    ...(actionId ? { actionId } : {}),
    ...(noiseTier ? { noiseTier } : {}),
  };
}

export function inferEmotionFromPartialText(text: string, fallback: EmotionId): EmotionId {
  if (!text) return fallback;
  if (/(?:出大红|大红|非洲之心|海洋之泪|呼吸机|起飞|发财|暴富|百万|千万|肥肥得吃|大漏勺)/.test(text)) {
    return 'ecstatic';
  }
  if (/(?:连倒|连败|别上头|喝口水|深呼吸|稳住心态|先歇|别急|抱抱|缓缓)/.test(text)) {
    return 'worried';
  }
  if (/(?:丢包|撤离失败|行动失败|被淘汰|阵亡|寄了|盒了|亏麻|没撤出来|太惨|流口水|剥蒜|典狱长|曼波了|被堵桥)/.test(text)) {
    return 'sad';
  }
  if (/(?:嘘|小声|别出声|静步|听脚步|老六|小心身后)/.test(text)) {
    return 'quiet';
  }
  if (/(?:别戳|烦死|哼|切|别乱摸|发型会乱|耳麦要歪)/.test(text)) {
    return 'annoyed';
  }
  if (/(?:哈欠|太晚了|早点睡|困了|熬夜|修仙)/.test(text)) {
    return 'sleepy';
  }
  if (/(?:恭喜|撤离成功|太秀了|漂亮|稳稳撤|嘿嘿|哈哈|不错嘛|满载而归)/.test(text)) {
    return 'happy';
  }
  return fallback;
}

function extractReadableTextFromObject(obj: Record<string, any>): string | null {
  for (const key of ['text', 'reply', 'content', 'message', 'answer']) {
    if (typeof obj[key] === 'string' && obj[key].trim()) {
      return obj[key].trim();
    }
  }
  if (typeof obj.meaning === 'string' && obj.meaning.trim()) {
    const prefix = typeof obj.term === 'string' ? `「${obj.term}」：` : '';
    const extra = typeof obj.detail === 'string' ? ` ${obj.detail.trim()}` : '';
    return `${prefix}${obj.meaning.trim()}${extra}`;
  }
  return null;
}

const EMPTY_SIGNAL_FALLBACK = '信号不太稳，刚刚没听清，你再说一遍？';

export function parseStructuredReply(
  rawText: string,
  fallbackEmotion: EmotionId,
  fallbackAction: ActionId,
): AssistantStructuredReply {
  const withoutThink = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '');
  const trimmed = withoutThink.trim();
  const unwrapped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

  const tryObject = (candidate: string, depth = 0): AssistantStructuredReply | null => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (typeof parsed === 'string' && depth < 2) {
        const inner = parsed.trim();
        if (inner.startsWith('{') || inner.startsWith('"')) {
          return tryObject(inner, depth + 1);
        }
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const obj = parsed as Record<string, any>;
      const readable = extractReadableTextFromObject(obj);
      const noiseTier =
        typeof obj.noise_tier === 'string' && VALID_NOISE_TIERS.has(obj.noise_tier as CompanionNoiseTier)
          ? (obj.noise_tier as CompanionNoiseTier)
          : undefined;
      if (obj.silent === true || noiseTier === 'S0_silent' || (obj.need_tts === false && !readable)) {
        return {
          text: '',
          emotion:
            typeof obj.emotion === 'string' && VALID_EMOTIONS.has(obj.emotion as EmotionId)
              ? (obj.emotion as EmotionId)
              : 'quiet',
          action_id:
            typeof obj.action_id === 'string' && VALID_ACTIONS.has(obj.action_id as ActionId)
              ? (obj.action_id as ActionId)
              : 'headphones',
          need_tts: false,
          silent: true,
          noise_tier: 'S0_silent',
        };
      }
      if (!readable) return null;
      const cleanedReadable = stripLeakedReasoningText(readable) || readable;
      const outcome =
        typeof obj.battle_outcome === 'string' && VALID_OUTCOMES.has(obj.battle_outcome as any)
          ? (obj.battle_outcome as AssistantStructuredReply['battle_outcome'])
          : undefined;
      const rawDetail = obj.match_detail;
      let matchDetail: MatchReportDetail | undefined;
      if (rawDetail && typeof rawDetail === 'object' && !Array.isArray(rawDetail)) {
        const d = rawDetail as Record<string, unknown>;
        const cleanDetailStr = (v: unknown): string | undefined => {
          if (typeof v !== 'string') return undefined;
          const s = filterOutputSafety(v.replace(/\s+/g, ' ').trim());
          if (!s || /^(?:null|undefined|unknown|none|未知|无|暂无)$/i.test(s)) return undefined;
          return s.slice(0, 24);
        };
        const cleanDetailNum = (v: unknown, max: number): number | undefined => {
          if (v === null || v === undefined || v === '') return undefined;
          const n =
            typeof v === 'number'
              ? v
              : typeof v === 'string'
                ? Number(v.replace(/[,_\s]/g, ''))
                : NaN;
          if (!Number.isFinite(n) || n < 0 || n > max) return undefined;
          return Math.round(n);
        };
        const mapName = cleanDetailStr(d.map_name ?? d.mapName);
        const lootValue = cleanDetailNum(d.loot_value ?? d.lootValue, 500_000_000);
        const kills = cleanDetailNum(d.kills, 99);
        const causeOfDeath = cleanDetailStr(d.cause_of_death ?? d.causeOfDeath);
        const redLootItem = cleanDetailStr(d.red_loot_item ?? d.redLootItem);
        const detail: MatchReportDetail = {
          ...(mapName ? { mapName } : {}),
          ...(lootValue !== undefined ? { lootValue } : {}),
          ...(kills !== undefined ? { kills } : {}),
          ...(causeOfDeath ? { causeOfDeath } : {}),
          ...(redLootItem ? { redLootItem } : {}),
        };
        if (Object.keys(detail).length > 0) {
          matchDetail = detail;
        }
      }
      return {
        text: filterOutputSafety(cleanedReadable),
        emotion:
          typeof obj.emotion === 'string' && VALID_EMOTIONS.has(obj.emotion as EmotionId)
            ? (obj.emotion as EmotionId)
            : fallbackEmotion,
        action_id:
          typeof obj.action_id === 'string' && VALID_ACTIONS.has(obj.action_id as ActionId)
            ? (obj.action_id as ActionId)
            : fallbackAction,
        need_tts: obj.need_tts !== false,
        ...(noiseTier ? { noise_tier: noiseTier } : {}),
        battle_outcome: outcome,
        ...(matchDetail ? { match_detail: matchDetail } : {}),
      };
    } catch {
      return null;
    }
  };

  const direct = tryObject(unwrapped);
  if (direct) return direct;

  const jsonMatch = unwrapped.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    const embedded = tryObject(jsonMatch[0]);
    if (embedded) return embedded;
  }

  const unescaped = unescapeBackslashJson(unwrapped);
  if (unescaped) {
    const fromUnescaped = tryObject(unescaped);
    if (fromUnescaped) return fromUnescaped;
    const unescapedJsonMatch = unescaped.match(/\{[\s\S]*\}/);
    if (unescapedJsonMatch) {
      const embeddedUnescaped = tryObject(unescapedJsonMatch[0]);
      if (embeddedUnescaped) return embeddedUnescaped;
    }
  }

  // Last-resort partial JSON text salvage if response truncated mid-JSON (including after leaked prefix)
  const partialJsonIdx = unwrapped.search(/\{\s*"(?:noise_tier|silent|emotion|action_id|text)"/);
  const salvagedSource = partialJsonIdx >= 0 ? unwrapped.slice(partialJsonIdx) : unwrapped;
  const salvaged = extractPartialJsonText(salvagedSource);
  if (salvaged && (salvagedSource.trimStart().startsWith('{') || partialJsonIdx >= 0)) {
    const partialMeta = extractPartialStructuredReply(salvagedSource);
    const cleanedSalvaged = stripLeakedReasoningText(salvaged) || salvaged;
    return {
      text: filterOutputSafety(cleanedSalvaged),
      emotion: partialMeta.emotion ?? fallbackEmotion,
      action_id: partialMeta.actionId ?? fallbackAction,
      need_tts: true,
    };
  }

  const cleanedFallback = stripLeakedReasoningText(trimmed) || trimmed;
  return {
    text: filterOutputSafety(cleanedFallback || EMPTY_SIGNAL_FALLBACK),
    emotion: fallbackEmotion,
    action_id: fallbackAction,
    need_tts: true,
  };
}

/**
 * Offline / Fallback Persona Engine (runs when no Hy4 flash API key is set or when LLM times out).
 * Strictly factual for passwords/prices/blacksite/builds — never fabricates data!
 */
export function runOfflinePersonaReply(
  userText: string,
  ctx: OrchestratorContext,
  imageDataUrl?: string,
): AssistantStructuredReply {
  const title = ctx.settings.userTitle || '长官';
  const toxic = ctx.settings.toxicLevel;

  // 1. Screenshot / live screen capture without Hy4 flash key
  if (imageDataUrl) {
    return {
      text: '截图收到啦，不过现在处于离线演示模式，还没配模型密钥——去「设置」填上之后，我就能直接看懂对局画面和结算一起聊了。',
      emotion: 'expectant',
      action_id: 'decode',
      need_tts: true,
      isDemo: true,
    };
  }

  // 2. Daily password query
  if (/(?:密码|密码门|大坝|长弓|溪谷|航天|巴克什|监狱|核电站|az3)/i.test(userText) && /密码|多少|今日|今天/.test(userText)) {
    const bundle = ctx.passwordBundle;
    const requestedMap = DELTA_MAPS.find(
      (m) => userText.includes(m.name) || m.aliases.some((a) => userText.includes(a)),
    );

    if (!bundle) {
      return {
        text: '今天的密码还没拉到呢，点一下右边「实时情报 → 刷新」或者手动记一下，咱不瞎猜四位数。',
        emotion: 'worried',
        action_id: 'decode',
        need_tts: true,
        scene_id: 'password_update',
        toolUsed: ['get_daily_passwords'],
        isDemo: true,
      };
    }

    if (requestedMap) {
      const entry = bundle.entries.find((e) => e.mapName === requestedMap.name);
      if (entry?.password) {
        const tag =
          entry.status === 'verified'
            ? '多源已核实'
            : entry.status === 'manual'
              ? '人工录入'
              : '单源待核实';
        const quip =
          toxic === 'spicy'
            ? '记好别站门口发呆吃枪子！'
            : toxic === 'gentle'
              ? '记好进门快搜快撤哦。'
              : '记好直接冲门，别在门口站着。';
        const locNote = entry.locationHint ? ` 在${entry.locationHint}。` : '';
        return {
          text: `${entry.mapName}今天密码是 ${entry.password}（${tag}，${entry.sources.join('/')}）。${locNote}${quip}`,
          emotion: 'smug',
          action_id: 'decode',
          need_tts: true,
          scene_id: 'password_update',
          toolUsed: ['get_daily_passwords'],
          isDemo: true,
        };
      }
      return {
        text: `${requestedMap.name}今天的密码暂未更新，先别白跑门口干等，可以在右边点刷新或者手填记一下。`,
        emotion: 'worried',
        action_id: 'decode',
        need_tts: true,
        scene_id: 'password_update',
        toolUsed: ['get_daily_passwords'],
        isDemo: true,
      };
    }

    const available = bundle.entries.filter((e) => e.password);
    if (available.length === 0) {
      return {
        text: '今天这几张图密码都暂未更新，可能上游还没刷出来，去右边点一下刷新或者手填记一下吧。',
        emotion: 'worried',
        action_id: 'decode',
        need_tts: true,
        scene_id: 'password_update',
        toolUsed: ['get_daily_passwords'],
        isDemo: true,
      };
    }

    const summary = available.map((e) => `${e.mapName} ${e.password}`).join('｜');
    return {
      text: `今天几张图的密码是：${summary}。右边「实时情报」直接就能复制。`,
      emotion: 'smug',
      action_id: 'decode',
      need_tts: true,
      scene_id: 'password_update',
      toolUsed: ['get_daily_passwords'],
      isDemo: true,
    };
  }

  // 3. Beginner slang & streamer quote explanation mode (F-33)
  const quotesPool = ctx.streamerQuotes ?? DEFAULT_STREAMER_QUOTES;
  const streamerQuoteHits = detectStreamerQuoteInText(userText, quotesPool);
  const isQuoteOriginQuery = /(?:什么梗|啥梗|出处|谁说的|哪里来的|科普一下|解释一下)/.test(userText);
  const explain = detectExplainIntent(userText, ctx.slangDictionary);
  if (explain.isExplain || (isQuoteOriginQuery && streamerQuoteHits.length > 0)) {
    if (streamerQuoteHits.length > 0 && (!explain.target || isQuoteOriginQuery)) {
      const q = streamerQuoteHits[0].entry;
      return {
        text: `「${q.quote}」出自【${q.streamer}】（${q.triggerSituation}）——${q.origin} 平时语音里顺嘴一接就是：“${renderQuoteDelivery(q, title)}”`,
        emotion: q.emotion,
        action_id: q.actionId,
        need_tts: true,
        scene_id: q.sceneTags[0],
        toolUsed: ['lookup_streamer_quote'],
        isDemo: true,
      };
    }
    if (explain.targets && explain.targets.length > 1) {
      const multiDefs = explain.targets
        .map((entry) => `${entry.term}说的是${entry.meaning.replace(/。$/, '')}`)
        .join('；');
      return {
        text: `${multiDefs}。`,
        emotion: 'energetic',
        action_id: 'decode',
        need_tts: true,
        noise_tier: 'S4_lobby_chat',
        toolUsed: ['lookup_slang'],
        isDemo: true,
      };
    }
    if (explain.target) {
      const extraGear =
        explain.target.id === 'kazhanbei'
          ? ` 常见门槛：${GEAR_VALUE_THRESHOLDS.slice(0, 3)
              .map((g) => `${g.tier} ${formatNumber(g.minValue)}`)
              .join('、')}。`
          : '';
      return {
        text: `「${explain.target.term}」就是${explain.target.meaning}${extraGear} 平时常听人说：“${explain.target.example}”`,
        emotion: 'energetic',
        action_id: 'wave',
        need_tts: true,
        toolUsed: ['lookup_slang'],
        isDemo: true,
      };
    }
    return {
      text: `「${explain.rawTerm || '这个词'}」我这小本本里还没收着，你可以在「黑话名梗」里顺手加一条，或者连上模型一起聊。`,
      emotion: 'caring',
      action_id: 'decode',
      need_tts: true,
      toolUsed: ['lookup_slang'],
      isDemo: true,
    };
  }

  // 4. Market price query (F-21)
  if (/(?:多少|价格|物价|行情|多少钱|值多少)/.test(userText)) {
    const matched = ctx.marketPrices.find(
      (item) =>
        userText.includes(item.name) ||
        (userText.includes('金弹') && item.category === '金弹/配件') ||
        (userText.includes('五级甲') && item.id === 'armor-t5') ||
        (userText.includes('房卡') && item.id === 'key-admin-mgr'),
    );
    if (matched) {
      // 本地不存报价（P0 审计）：只有实时接口给了 price 才报数，否则一律引导查实时价。
      if (typeof matched.price !== 'number') {
        return {
          text: `「${matched.name}」的价格我查一下实时价——本地只记着它的占格和出货点，报价随赛季浮动太大，我不报死数。${matched.note || ''}你瞄一眼游戏内交易行最准。`,
          emotion: 'caring',
          action_id: 'decode',
          need_tts: true,
          toolUsed: ['get_market_prices'],
          isDemo: true,
        };
      }
      const trend =
        typeof matched.changePct === 'number'
          ? matched.changePct >= 0
            ? `涨 ${matched.changePct}%`
            : `跌 ${Math.abs(matched.changePct)}%`
          : '暂无涨跌数据';
      return {
        text: `看了眼交易行实时价，「${matched.name}」大概 ${formatNumber(matched.price)} 哈夫币（${trend}）。${matched.note || ''}`,
        emotion: matched.tier === 'red' ? 'excited' : 'smug',
        action_id: 'decode',
        need_tts: true,
        toolUsed: ['get_market_prices'],
        isDemo: true,
      };
    }
    const liveTop = ctx.marketPrices
      .filter((i) => typeof i.price === 'number')
      .slice(0, 3)
      .map((i) => `${i.name} 约${formatNumber(i.price as number)}`)
      .join('、');
    return {
      text: liveTop
        ? `几样热门大红的实时价大概在：${liveTop}（哈夫币），以游戏内交易行为准。`
        : `物价我这边不存死数——静态报价随赛季过时得厉害。你想看哪件？我查一下实时价，或者你直接瞄游戏内交易行最准。`,
      emotion: 'caring',
      action_id: 'decode',
      need_tts: true,
      toolUsed: ['get_market_prices'],
      isDemo: true,
    };
  }

  // 5. Black Site crafting profit (F-22)
  if (/(?:特勤处|制造|利润|做什么赚钱|收菜|工作台|制药台|技术中心|防具台)/.test(userText)) {
    const sorted = [...ctx.blackSiteProfits].sort((a, b) => b.profitPerHour - a.profitPerHour);
    const top2 = sorted
      .slice(0, 2)
      .map((b) => `${b.benchName}做「${b.itemName}」（总利约 ${formatNumber(b.totalProfit)}，${formatNumber(b.profitPerHour)}/时）`)
      .join('；');
    return {
      text: `看了下特勤处收益，现在优先搓：${top2}，右边可以顺手挂个收菜提醒省得忘了。`,
      emotion: 'smug',
      action_id: 'decode',
      need_tts: true,
      toolUsed: ['get_blacksite_profits'],
      isDemo: true,
    };
  }

  // 6. Gun build code query (F-23)
  if (/(?:改枪|配枪|改枪码|枪械|推荐.*枪|M4|K416|MP5|SCAR|SR-25)/i.test(userText)) {
    const matched =
      ctx.gunBuilds.find(
        (g) =>
          userText.toLowerCase().includes(g.weapon.slice(0, 3).toLowerCase()) ||
          (userText.includes('跑刀') && g.playstyle === '跑刀性价比') ||
          (userText.includes('狙') && g.playstyle === '架点狙击') ||
          (userText.includes('猛攻') && g.playstyle === '猛攻'),
      ) || ctx.gunBuilds[0];
    return {
      text: `可以试试这套「${matched.weapon} · ${matched.title}」（预算 ${matched.budget}）。${matched.notes} 改枪码随时版本变，别照抄静态码——去 g.aitags.cn/delta-force-code 按当前版本核对再导入，免得白给一次。`,

      emotion: 'excited',
      action_id: 'headphones',
      need_tts: true,
      toolUsed: ['get_gun_builds'],
      isDemo: true,
    };
  }

  // 6.5 Streamer catchphrase & viral meme auto-trigger
  if (ctx.settings.enableStreamerQuotes !== false && streamerQuoteHits.length > 0) {
    const topHit = streamerQuoteHits[0];
    const asksQuoteList =
      topHit.matchType === 'streamer' && /(?:台词|语录|口头禅|名言|名句|梗|金句)/.test(userText);
    if (asksQuoteList) {
      const sameStreamer = streamerQuoteHits
        .filter((h) => h.entry.streamer === topHit.entry.streamer)
        .slice(0, 3);
      const listStr = sameStreamer
        .map((h) => `「${h.entry.quote}」（${h.entry.triggerSituation}）`)
        .join('、');
      return {
        text: `${topHit.entry.streamer}这几句常见：${listStr}。最经典就是那句——${renderQuoteDelivery(topHit.entry, title)}`,
        emotion: topHit.entry.emotion,
        action_id: topHit.entry.actionId,
        need_tts: true,
        scene_id: topHit.entry.sceneTags[0],
        toolUsed: ['lookup_streamer_quote'],
        isDemo: true,
      };
    }

    return {
      text: renderQuoteDelivery(topHit.entry, title),
      emotion: topHit.entry.emotion,
      action_id: topHit.entry.actionId,
      need_tts: true,
      scene_id: topHit.entry.sceneTags[0],
      toolUsed: ['lookup_streamer_quote'],
      isDemo: true,
    };
  }

  // 7. Battle story / slang understanding (F-31)
  if (/(?:出红|大红|非洲之心|海洋之泪|呼吸机)/.test(userText)) {
    return {
      text: '卧槽出大红了？！快塞安全箱锁死，能撤就赶紧找机会撤！',
      emotion: 'ecstatic',
      action_id: 'takeoff',
      need_tts: true,
      scene_id: 'red_loot',
      isDemo: true,
    };
  }

  if (/(?:撤离|撤了|赚了|舔包)/.test(userText)) {
    return {
      text: `漂亮，稳稳撤出来了！今天都撤 ${ctx.battleMemory.extractions} 把了，状态挺好啊。`,
      emotion: 'happy',
      action_id: 'cheer_coins',
      need_tts: true,
      scene_id: 'extract_success',
      isDemo: true,
    };
  }

  if (/(?:老六|阵亡|白给|落地成盒|死了|被阴|亏麻|破产|流口水|曼波了|被堵桥|双拉)/.test(userText)) {
    const isBroke = /(?:亏麻|破产|没钱)/.test(userText);
    return {
      text: isBroke
        ? '这回口袋是真翻干净了。没事，查个今日密码门或者拿便宜装备跑两把大坝很快就能缓过来。'
        : '又让人蹲死或者拐角撞见双拉了？别气别气，安全箱保住就不算全亏，下把进房前先开破译器扫一眼。',
      emotion: isBroke ? 'empathetic' : 'sad',
      action_id: isBroke ? 'empty_pockets' : 'hold_head',
      need_tts: true,
      scene_id: isBroke ? 'heavy_loss' : 'kia',
      isDemo: true,
    };
  }

  // 7.5 Map / Key-room / Extraction RAG knowledge query (F-26)
  if (/(?:钥匙|钥匙房|撤离点|怎么撤|丢包撤|拉闸|总裁室|经理室|攻略|打法|巴别塔)/.test(userText)) {
    const matched = searchMapKnowledge(userText)[0];
    if (matched) {
      const topRooms = matched.keyRooms
        .slice(0, 2)
        .map((r) => `「${r.name}」（${r.tier}级：${r.lootHighlight}）`)
        .join('、');
      const topExt = matched.extractions
        .map((e) => `${e.name}[风险:${e.risk}]`)
        .join(' / ');
      return {
        text: `${matched.mapName}（${matched.gearThresholds}）：钥匙房推荐 ${topRooms}；撤离留意 ${topExt}。打法注意：${matched.hackclawTip}`,
        emotion: 'smug',
        action_id: 'decode',
        need_tts: true,
        toolUsed: ['get_map_intel'],
        isDemo: true,
      };
    }
  }

  if (/(?:黑胸|黑腹|黑腿|断腿|甲碎|碎甲)/.test(userText)) {
    return {
      noise_tier: 'S1_combat_brief',
      silent: false,
      text: '躲掩体打手术包，没包先吃止痛药',
      emotion: 'worried',
      action_id: 'corner_hide',
      need_tts: true,
      isDemo: true,
    };
  }

  // 8. General banter acknowledging slang if detected
  const slangHits = detectSlangInText(userText, ctx.slangDictionary);
  if (slangHits.length > 0) {
    const first = slangHits[0];
    const extraHint = slangHits
      .slice(0, 2)
      .map((h) => `${h.matchedText}（${h.entry.term}）`)
      .join('、');
    return {
      text: `懂，聊到 ${extraHint}——${first.entry.meaning} 今天已经撤离 ${ctx.battleMemory.extractions} 把了，要查密码或找改枪码随时说。`,
      emotion: 'energetic',
      action_id: 'wave',
      need_tts: true,
      toolUsed: ['lookup_slang'],
      isDemo: true,
    };
  }

  const idleQuip =
    toxic === 'spicy'
      ? '在呢，要查密码、看物价还是找改枪码直接说，别瞎逛白给就行。'
      : '在呢，查今日密码、物价行情、改枪码或者随便聊三角洲都行；去「设置」里把模型 Key 填上还能实时看屏开麦陪玩。';

  return {
    text: idleQuip,
    emotion: 'energetic',
    action_id: 'wave',
    need_tts: true,
    isDemo: true,
  };
}

/**
 * Sanitize conversation history for Hunyuan / OpenAI Chat Completions:
 * - Drops leading assistant messages (e.g., startup greeting) so non-system turns start with `user`.
 * - Merges consecutive same-role messages (e.g., multiple battle report announcements).
 * - Drops any dangling trailing `user` message right before appending the current user turn.
 */
/** 对话历史窗口：默认回溯 14 条（约 7 轮问答），比原来的 8 条更能记住前文 */
export const HISTORY_MAX_TURNS = 14;
/** 历史总字符预算：防止 14 条长回复把 prompt 撑爆（约 6k 中文字符） */
export const HISTORY_MAX_CHARS = 6000;
/** 单条历史消息上限：一条超长战报不该吃掉整个窗口 */
const HISTORY_SINGLE_MSG_MAX_CHARS = 700;

type HistoryTurn = { role: "user" | "assistant"; content: string } &
  Pick<ChatMessage, "emotion" | "actionId" | "interactionId" | "noiseTier">;

export function sanitizeHistoryForLlm(
  recentMessages: ChatMessage[],
  maxTurns = HISTORY_MAX_TURNS,
  maxChars = HISTORY_MAX_CHARS,
): HistoryTurn[] {
  const normalized: HistoryTurn[] = [];
  for (const m of recentMessages.slice(-maxTurns)) {
    const raw = m.text?.trim();
    if (!raw) continue;
    const content =
      raw.length > HISTORY_SINGLE_MSG_MAX_CHARS
        ? `${raw.slice(0, HISTORY_SINGLE_MSG_MAX_CHARS)}…`
        : raw;
    const role: 'user' | 'assistant' = m.role === 'assistant' ? 'assistant' : 'user';
    if (normalized.length === 0 && role === 'assistant') {
      continue;
    }
    const last = normalized[normalized.length - 1];
    if (last && last.role === role) {
      last.content = `${last.content}\n${content}`;
    } else {
      normalized.push({ role, content });
    }
    if (role === "assistant") {
      const turn = normalized[normalized.length - 1];
      turn.emotion = m.emotion ?? turn.emotion;
      turn.noiseTier = m.noiseTier ?? turn.noiseTier;
      if (m.actionId || m.interactionId) {
        turn.actionId = m.actionId;
        turn.interactionId = m.interactionId;
      }
    }
  }
  // 丢弃未完成的最后一轮（只有用户提问、没有回复）
  while (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
    normalized.pop();
  }

  // 字符预算：从最新一条往前累加，超预算就丢掉更早的整条
  let total = 0;
  let firstKept = 0;
  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    total += normalized[i].content.length;
    if (total > maxChars) {
      firstKept = i + 1;
      break;
    }
  }
  let trimmed = firstKept > 0 ? normalized.slice(firstKept) : normalized;
  // 裁剪后若以 assistant 开头，去掉它，保证首条永远是用户
  while (trimmed.length > 0 && trimmed[0].role === 'assistant') {
    trimmed = trimmed.slice(1);
  }
  return trimmed;
}

/**
 * 增量检测「第一个可播报的完整短句」。
 *
 * 阈值与 voiceEngine.extractNextStreamableSentence 对齐：强感叹 ≥5 字、普通句末 ≥8 字、
 * 逗号停顿 ≥28 字、波浪号 ≥12 字。返回 null 表示还没攒够一句。
 */
export function detectFirstSentence(partialText: string): { sentence: string; nextConsumed: number } | null {
  if (!partialText || partialText.startsWith('破译器正在检索')) return null;
  for (let i = 0; i < partialText.length; i += 1) {
    const ch = partialText[i];
    const len = i + 1;
    const isTerminal = /[。！？!?\n;；]/.test(ch);
    const isStrongExclaim = /[！？!?]/.test(ch);
    const isCommaPause = /[，,]/.test(ch);
    const isTilde = /[～~]/.test(ch);
    if (!isTerminal && !isStrongExclaim && !isCommaPause && !isTilde) {
      continue;
    }
    const candidate = partialText.slice(0, len).trim();
    if (/<#[\d.]*$/.test(candidate) || /\(\s*[a-z-]{0,14}$/i.test(candidate)) {
      continue;
    }
    const visibleLen = [...stripSpeechPerformanceTagsForDisplay(candidate)].length;
    if (
      (isStrongExclaim && visibleLen >= 5) ||
      (isTerminal && visibleLen >= 6) ||
      (isCommaPause && visibleLen >= 11) ||
      (isTilde && visibleLen >= 12 && len < partialText.length)
    ) {
      if (visibleLen >= 4) {
        return { sentence: candidate, nextConsumed: len };
      }
    }
  }
  return null;
}

export interface StreamingRoundHooks {
  onPartialText?: (
    text: string,
    meta?: { emotion?: EmotionId; actionId?: ActionId; noiseTier?: CompanionNoiseTier },
  ) => void;
  /** 首个完整短句就绪：不等整段 JSON 吐完，立即送 TTS 抢播 */
  onFirstSentence?: (
    sentence: string,
    meta: {
      emotion?: EmotionId;
      actionId?: ActionId;
      noiseTier?: CompanionNoiseTier;
      nextConsumed: number;
      elapsedMs: number;
    },
  ) => void;
  /** 请求发起时刻（performance.now()），用于计算首句延迟 */
  requestStartedAt?: number;
  /**
   * 协议里 `need_tts` 排在 `text` 之后，所以首句抢播时它还没出现。
   * 若最终发现 `need_tts:false`，这里回调上层立即打断已抢播的首句。
   */
  onTtsDisabled?: () => void;
  /** 被动伴看 / 结算模式下屏蔽“看不清/先不下结论”类首句抢播 */
  suppressPassiveUnreadable?: boolean;
  /** 上层主动中止对话/伴看请求的取消信号 */
  signal?: AbortSignal;
}

const PASSIVE_UNREADABLE_RE =
  /(?:看不清|看不太清|没太?看清|辨认不出|识别不出|画面(?:太?暗|太?模糊|太?糊)|太糊了|黑屏了?|先不下结论|不做评价|不好判断|无法(?:判断|确认|识别|分辨)|分不清.*(?:撤离|淘汰|结算|绿|红)|不确定是不是.*(?:结算|撤离|淘汰|大红)|截得太糊)/;

export function isPassiveUnreadableReply(text: string): boolean {
  const normalized = (text || '').trim();
  if (!normalized) return false;
  return PASSIVE_UNREADABLE_RE.test(normalized);
}

export async function runStreamingRound(
  payload: Parameters<typeof runtimeBridge.chatWithHy4Flash>[0],
  onPartialText?: (
    text: string,
    meta?: { emotion?: EmotionId; actionId?: ActionId; noiseTier?: CompanionNoiseTier },
  ) => void,
  hooks?: StreamingRoundHooks,
) {
  let rawBuffer = '';
  let firstSentenceSent = false;
  let ttsDisabled = false;
  const startedAt = hooks?.requestStartedAt ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let result: {
    ok: boolean;
    message?: {
      role: string;
      content: string | null;
      tool_calls?: Array<{
        id: string;
        type: 'function';
        function: { name: string; arguments: string };
      }>;
    };
    error?: string;
  } = { ok: false, error: '未收到流式结束信号' };

  await runtimeBridge.chatStreamWithHy4Flash(
    payload,
    (ev) => {
      if (hooks?.signal?.aborted) return;
      if (ev.type === 'delta') {
        rawBuffer += ev.content;
        const partial = extractPartialStructuredReply(rawBuffer);
        // 首句抢播必须先于 onPartialText 消费标记，避免同一 delta 里被 onPartialText 的 extractNextStreamableSentence 重复送播
        if (!firstSentenceSent && !ttsDisabled) {
          if (/"need_tts"\s*:\s*false/i.test(rawBuffer)) {
            ttsDisabled = true;
            hooks?.onTtsDisabled?.();
          } else if (partial.text) {
            const first = detectFirstSentence(partial.text);
            if (first && hooks?.suppressPassiveUnreadable && isPassiveUnreadableReply(first.sentence)) {
              ttsDisabled = true;
              hooks?.onTtsDisabled?.();
            } else if (first) {
              firstSentenceSent = true;
              const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
              const elapsedMs = Math.round(now - startedAt);
              console.log(
                `[Hackclaw][perf] 发出请求 → 首句进入 TTS：${elapsedMs}ms（首句「${first.sentence}」）`,
              );
              hooks?.onFirstSentence?.(first.sentence, {
                emotion: partial.emotion,
                actionId: partial.actionId,
                noiseTier: partial.noiseTier,
                nextConsumed: first.nextConsumed,
                elapsedMs,
              });
            }
          }
        }
        if ((partial.text || partial.emotion || partial.actionId) && onPartialText) {
          onPartialText(partial.text, {
            emotion: partial.emotion,
            actionId: partial.actionId,
            noiseTier: partial.noiseTier,
          });
        }
      } else if (ev.type === 'done') {
        result = { ok: ev.ok, message: ev.message, error: ev.error };
        // 收尾再确认一次：整段 JSON 里 need_tts:false 就打断已抢播的首句
        if (!ttsDisabled && /"need_tts"\s*:\s*false/i.test(rawBuffer)) {
          ttsDisabled = true;
          hooks?.onTtsDisabled?.();
        }
      }
    },
    hooks?.signal,
  );

  return result;
}

function preferredActionForTurn(userText: string, reply: AssistantStructuredReply): ReplyAction | undefined {
  for (const line of [userText, reply.text]) {
    if (/开卡|刷卡|房卡|总裁室|变电站|滴卡/.test(line)) return "swipe_card";
    if (/超重|舔包|满编包|装不下|背不动|肥肥/.test(line)) return "overweight_waddle";
    if (/丢包撤|拉闸|飞升|快撤|跑路|撤离/.test(line)) return "drop_bag_sprint";
  }
  const text = userText + " " + reply.text;
  if (/非洲之心|海洋之泪|塞保险|塞安全箱/.test(text)) return "hug_red_loot";
  if (/鼠鼠|暗号|蹲起|停火|别打自己人/.test(text)) return "rat_crouch";
  if (/嘉豪|摇摇乐|红皮|墨镜/.test(text)) return "jiahao_shake";
  if (/抖枪|歪头|架枪|猛攻/.test(text)) return "gun_shake";
}

export async function sendHackclawMessage(params: {
  userText: string;
  imageDataUrl?: string;
  visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
  ctx: OrchestratorContext;
  signal?: AbortSignal;
  onPartialText?: (
    partialText: string,
    meta?: { emotion?: EmotionId; actionId?: ActionId; noiseTier?: CompanionNoiseTier },
  ) => void;
  /** 首个完整短句就绪回调：立即送 TTS 抢播，不等整段 JSON */
  onFirstSentence?: (
    sentence: string,
    meta: {
      emotion?: EmotionId;
      actionId?: ActionId;
      noiseTier?: CompanionNoiseTier;
      nextConsumed: number;
      elapsedMs: number;
    },
  ) => void;
  /** 最终发现 need_tts:false 时回调：立即打断已抢播的首句 */
  onTtsDisabled?: () => void;
  /** 工具调用进入二轮流式输出前重置前端流式偏移 */
  onStreamReset?: () => void;
}): Promise<Omit<AssistantStructuredReply, "action_id"> & { action_id: ReplyAction }> {
  const reply = await resolveTurn(params);
  const isPassiveWatch =
    params.visionMode === 'live_watch' || params.visionMode === 'settlement';
  if (isPassiveWatch && !reply.silent && isPassiveUnreadableReply(reply.text)) {
    params.onTtsDisabled?.();
    return {
      ...reply,
      noise_tier: 'S0_silent',
      silent: true,
      need_tts: false,
      text: '',
      emotion: 'quiet',
      action_id: 'headphones',
      battle_outcome: undefined,
    };
  }
  if (reply.silent || reply.noise_tier === "S0_silent" || reply.action_id === "dodge" && reply.scene_id === "poked") return reply;
  const shake = preferredActionForTurn(params.userText, reply);
  if (!shake) return reply;
  return shake === "jiahao_shake"
    ? { ...reply, action_id: shake, interactionId: shake }
    : { ...reply, action_id: shake };
}

async function resolveTurn(params: Parameters<typeof sendHackclawMessage>[0]): Promise<AssistantStructuredReply> {
  const {
    userText,
    imageDataUrl,
    visionMode = 'screenshot',
    ctx,
    onPartialText,
    onFirstSentence,
    onTtsDisabled,
    onStreamReset,
  } = params;

  // Step 1.5: 场景前置路由（粗路由 + 细因子）——只调动态上下文与采样参数，不动稳定前缀
  const route: RouteConfig = routeScene({
    scene: ctx.activeScene,
    userText,
    visionMode,
    hasImage: Boolean(imageDataUrl),
    isGameForeground: ctx.isGameForeground,
    isGameFullscreen: ctx.isGameFullscreen,
    battleMemory: ctx.battleMemory,
  });
  console.log(`[Hackclaw][route] ${describeRoute(route)}｜命中：${route.reason}`);

  // Step 1: Input safety guard (PRD §11)
  const safety = filterInputSafety(userText);
  if (!safety.safe) {
    return {
      text: safety.refusalReply!,
      emotion: 'annoyed',
      action_id: 'dodge',
      need_tts: true,
      scene_id: 'poked',
    };
  }

  const recentAssistantTexts = ctx.recentMessages
    .filter((m) => m.role === 'assistant' && !m.isDemo && m.text.trim())
    .slice(-4)
    .map((m) => m.text.trim());
  const recentAssistantTtsTexts = ctx.recentMessages
    .filter((m) => m.role === 'assistant' && !m.isDemo && (m.ttsText || m.text).trim())
    .slice(-4)
    .map((m) => (m.ttsText || m.text).trim());

  // Step 2: Build system prompt (including live verified password, map RAG, streamer quotes, memory & match timeline)
  const injectedTools = new Set<string>();
  const systemPrompt = buildHackclawSystemPrompt({
    injectedTools,
    settings: ctx.settings,
    activeScene: ctx.activeScene,
    activeEmotion: ctx.activeEmotion,
    battleMemory: ctx.battleMemory,
    userText,
    slangDictionary: ctx.slangDictionary,
    streamerQuotes: ctx.streamerQuotes ?? DEFAULT_STREAMER_QUOTES,
    passwordBundle: ctx.passwordBundle,
    longTermNotes: ctx.longTermNotes,
    matchTimeline: ctx.matchTimeline,
    matchArchive: ctx.matchArchive,
    recentAssistantTexts,
    recentAssistantTtsTexts,
    promptMode:
      visionMode === 'live_watch' || visionMode === 'live_screen' || visionMode === 'settlement'
        ? visionMode
        : 'full',
    route,
  });

  const history = sanitizeHistoryForLlm(ctx.recentMessages).map((h) =>
    h.role === 'assistant'
      ? {
          role: 'assistant' as const,
          content: JSON.stringify({
            noise_tier: h.noiseTier,
            silent: false,
            emotion: h.emotion ?? "energetic",
            action_id: h.interactionId ?? h.actionId ?? "wave",
            text: h.content,
            need_tts: true,
          }),
        }
      : h,
  );
  const recentAssistantActions: ActionId[] = ctx.recentMessages
    .filter((m): m is ChatMessage & { actionId: ActionId } => m.role === 'assistant' && Boolean(m.actionId))
    .slice(-3)
    .map((m) => m.actionId);

  const defaultVisionPrompt =
    visionMode === 'settlement'
      ? '【S3 赛后结算】只有清晰看清绿色「撤离成功」或红色「撤离失败/淘汰者」结算页时，才准确填 battle_outcome、noise_tier 填 "S3_settlement"，用 12~30 字已完成时态短评（撤离成功说“带出来了/撤出来了/吃爽了”，严禁再喊“赶紧撤/快走/塞安全箱”！只说大数约数、血量消耗，忽略负重公斤和小数耐久；勿把「个人物资」左下角负数「当前战局消耗」误判亏损，局外「装备价值」仓库页勿填 extract_success）。若画面模糊看不清、过暗、遮挡严重、不是结算页或分不清绿撤还是红淘汰，必须静默返回 {"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}，严禁说出“看不清/先不下结论/不做评价/是绿撤还是红淘汰”。'
      : visionMode === 'live_watch'
        ? '【自动伴看·先分层降噪】先判 noise_tier：① 处于第一人称（交火/开镜/黑白去色倒地/顶部「驻守区域」守撤离点倒计时，哪怕左下角飘过普通拾取提示条也必须静默！/跑图/加载）、局外 `装备价值` 仓库浏览，或画面模糊看不清/遮挡无法分辨是否结算或出红 → 一律静默：{"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}（严禁输出“看不清/先不下结论/不做评价/是绿撤还是红淘汰”！）；② 只要清晰打开局内「个人物资/背包/安全箱/容器」界面（见 `本局收获`、`战局总收益` 或 `当前战局消耗` 且格内有暗红底大红品如便携军用雷达/主战坦克模型/火箭燃料/超算单元等） → 必须开口且 `noise_tier":"S2_loot_highlight"`、`silent":false`、`battle_outcome":"red_loot"`（10~22字局内进行时，绝不静默！）；仅文字清晰或外形确定才报红品名（3×3三层金属方箱是便携军用雷达，非人形半身像），看不清只说“大红”+顶部总收益约数，严禁盲猜品名或编造单品估价；③ 清晰看到绿标「撤离成功」或红标「撤离失败/淘汰者」结算页 → `S3_settlement`（12~30字已完成时态，严禁对已撤离页喊“赶紧撤”！）。只看收获约数/消耗/血量，彻底忽略负重公斤、小数耐久与配件清单；勿把当前战局消耗误判亏损，局外装备价值仓库页静默且勿填 extract_success。'
        : visionMode === 'live_screen'
          ? '**⚠️ 当前是玩家主动点击「看屏」，严禁返回 S0_silent 或 silent:true（必须开口回复）！**【主动看屏·按场景分层】先判 noise_tier：① 只要画面是第一人称正在打架、残血、**整个画面黑白/灰白去色且视角偏低（已倒地等拉救，此时自己按不了手术包/打药！）**或顶部有「驻守区域」等守撤离点倒计时 → **最高优先归 `S1_combat_brief`（silent 必须为 false）**，严控 ≤12 字（黑白倒地必须叫“倒了/倒地”如“倒了，报点等拉”，**严禁沉默、严禁说“打手术包/打药”或“趴地上”**；守撤离点倒计时直接叫守点如“守住这二十秒”，**严禁被地上摆件/拾取提示条带偏去聊大红**！）；② 局内「个人物资」背包/开箱/安全箱出大红（见 `本局收获`、`战局总收益` 或 `当前战局消耗` 且格内有红底大红如便携军用雷达/火箭燃料/主战坦克模型/超算单元）→ `S2_loot_highlight`，10~22 字局内口语（“摸出/塞保险/找机会撤”）；仅文字清晰或外形确定才报红品名（3×3三层金属方箱是便携军用雷达，非人形半身像），看不清只说“大红”+顶部总收益约数，严禁盲猜品名或编造单品估价；③ 绿色撤离成功/红色失败结算 → `S3_settlement`，12~30 字已完成时态（已撤离严禁再喊“赶紧撤”！）；④ 大厅仓库配装 → `S4_lobby_chat`，吐槽羡慕且严禁填 `extract_success`。只说大数约数和消耗血量，彻底忽略负重几公斤、小数耐久和配件名；勿把当前战局消耗误判亏损。'
          : '【截图点评·按场景分层】先判场景再说话：局内出大红用 S2_loot_highlight（局内时态“摸出/塞保险/找机会撤”）；绿色撤离成功/失败结算用 S3_settlement（已完成时态“带出来了/撤出来了”，严禁喊“赶紧撤”！）；第一人称战斗/黑白倒地用 S1_combat_brief（≤12字，叫“倒了”绝不叫“趴地上”）；局外仓库配装用 S4_lobby_chat（严禁填 extract_success）。只看大红、收获约数、血量或战备消耗赔赚，忽略负重公斤数与小数耐久，准确填 battle_outcome（勿把当前战局消耗误判亏损）。';

  const userContent:
    | string
    | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> =
    imageDataUrl
      ? [
          {
            type: 'text',
            text:
              visionMode === 'screenshot'
                ? userText.trim() || defaultVisionPrompt
                : userText.trim()
                  ? `${userText.trim()}\n（附加指令：${defaultVisionPrompt}）`
                  : defaultVisionPrompt,
          },
          {
            type: 'image_url',
            image_url: { url: imageDataUrl },
          },
        ]
      : userText;

  const messages: Array<any> = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userContent },
  ];

  const toolsUsed: string[] = [];
  let hintedScene: SceneId | undefined;
  const isPasswordQuery = /(?:密码|密码门|门在哪|大坝|长弓|溪谷|航天|巴克什|监狱|核电站|az3)/i.test(userText);

  const callRoundWithSyncFallback = async (
    roundPayload: Parameters<typeof runtimeBridge.chatWithHy4Flash>[0],
  ) => {
    // 路由下发的 max_tokens 一律生效（局内报点压到 120，情报查询放宽到 480）
    const payloadWithRoute = { ...roundPayload, maxTokens: route.maxTokens };
    if (params.signal?.aborted) {
      return { ok: false, error: 'ABORTED' };
    }
    try {
      const streamed = await runStreamingRound(payloadWithRoute, onPartialText, {
        onFirstSentence,
        onTtsDisabled,
        suppressPassiveUnreadable:
          visionMode === 'live_watch' || visionMode === 'settlement',
        requestStartedAt:
          typeof performance !== 'undefined' ? performance.now() : Date.now(),
        signal: params.signal,
      });
      if (streamed.ok && streamed.message) {
        return streamed;
      }
      if (
        params.signal?.aborted ||
        streamed.error === 'ABORTED' ||
        streamed.error === 'NO_API_KEY'
      ) {
        return streamed;
      }
      const syncFallback = await runtimeBridge.chatWithHy4Flash(payloadWithRoute);
      return syncFallback.ok ? syncFallback : streamed;
    } catch {
      if (params.signal?.aborted) {
        return { ok: false, error: 'ABORTED' };
      }
      return runtimeBridge.chatWithHy4Flash(payloadWithRoute);
    }
  };

  const llmSettings = {
    llmBaseUrl: ctx.settings.llmBaseUrl,
    llmApiKey: ctx.settings.llmApiKey,
    llmModel: ctx.settings.llmModel,
    disableThinking: ctx.settings.disableThinking,
    qwenVoiceProfile: ctx.settings.qwenVoiceProfile,
    dashscopeApiKey: ctx.settings.dashscopeApiKey,
    dashscopeTokenPlanApiKey: ctx.settings.dashscopeTokenPlanApiKey,
    dashscopeRegion: ctx.settings.dashscopeRegion,
    dashscopeCustomUrl: ctx.settings.dashscopeCustomUrl,
  };

  const looksLikeUnstructuredMarkdownEssay = (reply: AssistantStructuredReply): boolean => {
    if (reply.silent || reply.noise_tier) return false;
    const t = reply.text.trim();
    return /\*\*[^*\n]{2,}\*\*/.test(t) || /(?:^|\n)\s*[-*•]\s+/.test(t) || t.length > 105;
  };

  const userAskedQuestion =
    visionMode !== 'live_watch' &&
    !imageDataUrl &&
    /[?？]|咋办|怎么办|买哪个|多少钱|密码|怎么|几套|多少|行不行|是不是|啥意思|什么梗|黑胸|黑腿|黑腹|碎甲|甲碎/.test(
      userText,
    );
  const isImproperSilentOnQuestion = (reply: AssistantStructuredReply): boolean =>
    userAskedQuestion && (Boolean(reply.silent) || !reply.text.trim());

  const repairIfReasoningLeaked = async (
    rawContent: string,
    parsed: AssistantStructuredReply,
    fallbackEmotion: EmotionId,
    fallbackAction: ActionId,
  ): Promise<AssistantStructuredReply> => {
    if (params.signal?.aborted) {
      return {
        text: '',
        emotion: fallbackEmotion,
        action_id: fallbackAction,
        silent: true,
        need_tts: false,
      };
    }
    const improperSilent = isImproperSilentOnQuestion(parsed);
    const needsRepair =
      improperSilent ||
      (!parsed.silent &&
        (looksLikeLeakedReasoning(parsed.text) ||
          (!parsed.noise_tier && looksLikeLeakedReasoning(rawContent)) ||
          looksLikeUnstructuredMarkdownEssay(parsed) ||
          !rawContent.trim() ||
          parsed.text === EMPTY_SIGNAL_FALLBACK));
    if (!needsRepair) {
      return parsed;
    }
    try {
      const retryInstruction = improperSilent
        ? '玩家刚才提出了明确问题，严禁静默（必须 silent:false；如果在局内应急问伤情/怎么打，用 S1_combat_brief 极简 6~14 字直答）。请直接输出一行严格合法 JSON。'
        : '请直接输出一行严格合法的 JSON 对象（第一个字符必须是 {），把像平时一起打游戏的正常好友一样的简短口语（不要用 Markdown 加粗 ** 或项目符号列表）写在 text 字段里，严禁写分析草稿、S0~S4规则标签或[调用工具]日志。';
      const retryMessages = rawContent.trim()
        ? [
            ...messages,
            { role: 'assistant', content: '好的，我直接用 JSON 回复。' },
            {
              role: 'user',
              content: retryInstruction,
            },
          ]
        : messages;
      const retry = await runtimeBridge.chatWithHy4Flash({
        messages: retryMessages,
        settings: llmSettings,
        enableTools: false,
      });
      if (retry.ok && retry.message?.content) {
        const reparsed = parseStructuredReply(
          retry.message.content,
          fallbackEmotion,
          fallbackAction,
        );
        if (
          !isImproperSilentOnQuestion(reparsed) &&
          (reparsed.silent ||
            (reparsed.text !== EMPTY_SIGNAL_FALLBACK &&
              !looksLikeLeakedReasoning(reparsed.text) &&
              !looksLikeUnstructuredMarkdownEssay(reparsed)))
        ) {
          return reparsed;
        }
      }
    } catch {
      // Fall through to safe local fallback so CoT/empty fallback never reaches UI/TTS
    }
    return {
      ...runOfflinePersonaReply(userText, ctx, imageDataUrl),
      isDemo: false,
    };
  };

  try {
    // Round 1 (streaming SSE with non-streaming fallback & intent-gated Function Calling unless image analysis)
    const activeTools = imageDataUrl ? [] : selectToolsForTurn(userText, ctx.recentMessages)
      .filter(tool => !injectedTools.has(tool.function.name));
    const firstResp = await callRoundWithSyncFallback({
      messages,
      settings: llmSettings,
      tools: activeTools,
      enableTools: activeTools.length > 0,
    });

    if (params.signal?.aborted || firstResp.error === 'ABORTED') {
      return {
        text: '',
        emotion: ctx.activeEmotion,
        action_id: 'headphones',
        silent: true,
        need_tts: false,
      };
    }

    if (!firstResp.ok || !firstResp.message) {
      const fallback = runOfflinePersonaReply(userText, ctx, imageDataUrl);
      if (firstResp.error === 'NO_API_KEY') {
        return fallback;
      }
      return {
        ...fallback,
        text: `${fallback.text}（注：云端模型暂未连通，已自动降级本地回复：${firstResp.error || '请检查 Key/网络'}）`,
      };
    }

    const msg1 = firstResp.message;
    if (Array.isArray(msg1.tool_calls) && msg1.tool_calls.length > 0) {
      onStreamReset?.();
      onPartialText?.('破译器正在检索实时情报……');
      messages.push({
        role: 'assistant',
        content: msg1.content || '',
        tool_calls: msg1.tool_calls,
      });

      for (const tc of msg1.tool_calls) {
        const toolName = tc?.function?.name;
        if (!toolName) continue;
        toolsUsed.push(toolName);
        const exec = executeLocalTool(toolName, tc.function.arguments || '{}', ctx);
        if (exec.hintedScene) hintedScene = exec.hintedScene;
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: toolName,
          content: exec.result,
        });
      }

      const secondResp = await callRoundWithSyncFallback({
        messages,
        settings: llmSettings,
        tools: HY4_TOOLS,
        enableTools: false,
      });

      if (params.signal?.aborted || secondResp.error === 'ABORTED') {
        return {
          text: '',
          emotion: ctx.activeEmotion,
          action_id: 'headphones',
          silent: true,
          need_tts: false,
        };
      }

      if (secondResp.ok && secondResp.message) {
        const secondContent = secondResp.message.content || '';
        const parsedRaw = parseStructuredReply(secondContent, 'smug', 'decode');
        const parsed = await repairIfReasoningLeaked(
          secondContent,
          parsedRaw,
          'smug',
          'decode',
        );
        return {
          ...parsed,
          action_id: diversifyActionId(parsed.action_id, parsed.emotion, recentAssistantActions),
          scene_id: hintedScene,
          toolUsed: toolsUsed,
        };
      }
    }

    const finalContent = msg1.content || '';
    const defaultEmo = imageDataUrl ? 'excited' : isPasswordQuery ? 'smug' : 'energetic';
    const defaultAct = imageDataUrl ? 'cheer_coins' : isPasswordQuery ? 'decode' : 'wave';
    const parsedRaw = parseStructuredReply(finalContent, defaultEmo, defaultAct);
    const parsed = await repairIfReasoningLeaked(finalContent, parsedRaw, defaultEmo, defaultAct);
    const hasFakeToolLeak =
      /[\[【](?:调用工具|工具结果|已注入的权威工具结果|工具返回)[\]】]/.test(parsed.text) ||
      (/[\[【](?:调用工具|工具结果|已注入的权威工具结果|工具返回)[\]】]/.test(finalContent) &&
        !parsed.noise_tier &&
        parsed.text.length < 68);
    if (!imageDataUrl && toolsUsed.length === 0) {
      const explainCheck = detectExplainIntent(userText, ctx.slangDictionary);
      if (
        explainCheck.isExplain &&
        explainCheck.targets &&
        explainCheck.targets.length > 0 &&
        (hasFakeToolLeak ||
          (parsed.text.length < 68 &&
            /(?:翻词典|查词典|查一下|帮你查|这就查|查一查|上下文|唠明白|讲明白|说清楚|给你解释|给你唠|这就说)/.test(
              parsed.text,
            )) ||
          (explainCheck.targets.length >= 2 && parsed.text.length < 34))
      ) {
        const dictReply = runOfflinePersonaReply(userText, ctx);
        return {
          ...dictReply,
          isDemo: false,
          noise_tier: 'S4_lobby_chat',
          emotion: parsed.emotion,
          action_id: diversifyActionId(dictReply.action_id, parsed.emotion, recentAssistantActions),
        };
      }
    }
    return {
      ...parsed,
      action_id: diversifyActionId(parsed.action_id, parsed.emotion, recentAssistantActions),
      scene_id: hintedScene ?? (isPasswordQuery ? 'password_update' : undefined),
      toolUsed: toolsUsed.length > 0 ? toolsUsed : undefined,
    };
  } catch (err) {
    if (params.signal?.aborted) {
      return {
        text: '',
        emotion: ctx.activeEmotion,
        action_id: 'headphones',
        silent: true,
        need_tts: false,
      };
    }
    const reason = err instanceof Error ? err.message : String(err);
    console.error('[Hackclaw] LLM orchestrator fallback:', err);
    const fallback = runOfflinePersonaReply(userText, ctx, imageDataUrl);
    if (
      ctx.settings.llmApiKey.trim() ||
      ctx.hasEnvLlmKey ||
      resolveActiveQwenApiKey(ctx.settings) ||
      ctx.hasEnvDashscopeKey
    ) {
      return {
        ...fallback,
        text: `${fallback.text}（注：云端模型请求异常，已降级本地回复：${reason}）`,
      };
    }
    return fallback;
  }
}

const VALID_MEMORY_CATEGORIES = new Set<LongTermMemoryNote['category']>([
  'map',
  'weapon',
  'style',
  'note',
]);

const GENERIC_MEMORY_FILLER_RE =
  /^(?:暂无|没有|无新增|无需|继续加油|玩得开心|注意安全|一切正常|普通对话|随便聊聊|日常对话|今天玩|三角洲|玩家不错|表现不错|继续努力|待观察|未知|无)$/;

function cleanReflectedNoteText(raw: string): string {
  const cleaned = filterOutputSafety(
    raw
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/^[「"“'•\-*\d.、\s]+|[」"”'\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  if (cleaned.length < 5 || cleaned.length > 48) return '';
  if (GENERIC_MEMORY_FILLER_RE.test(cleaned)) return '';
  if (/^(?:无|暂无|没有)(?:新增|可记录|长期|新)/.test(cleaned)) return '';
  if (/TODO|示例|某地图|某武器|占位/i.test(cleaned)) return '';
  return cleaned;
}

export interface ReflectLongTermMemoryParams {
  settings: UserSettings;
  hasEnvLlmKey?: boolean;
  hasEnvDashscopeKey?: boolean;
  recentMessages: ChatMessage[];
  existingNotes: LongTermMemoryNote[];
  battleMemory?: DailyBattleMemory;
  matchArchive?: StructuredMatchRecord[];
  triggerReason: 'raid_settled' | 'chat_interval';
}

export async function reflectLongTermMemory(
  params: ReflectLongTermMemoryParams,
): Promise<Array<{ category: LongTermMemoryNote['category']; content: string }>> {
  const hasCloudKey = Boolean(
    params.settings.llmApiKey?.trim() ||
      params.hasEnvLlmKey ||
      resolveActiveQwenApiKey(params.settings) ||
      params.hasEnvDashscopeKey,
  );
  if (!hasCloudKey) return [];

  const recentDialogue = params.recentMessages
    .filter((m) => m.text && m.text.trim() && !m.isDemo)
    .slice(-12)
    .map((m) => `${m.role === 'assistant' ? '麦晓雯' : '长官'}: ${m.text.trim().slice(0, 140)}`);

  const recentRaids = (params.matchArchive ?? []).slice(0, 5).map((r) => {
    const parts = [
      r.mapName || '未知地图',
      r.outcome === 'red_loot'
        ? `大红撤离(${r.redLootItem || '高价值'})`
        : r.outcome === 'extract_success'
          ? '成功撤离'
          : r.outcome === 'kia'
            ? '阵亡/丢包'
            : '大亏/战损',
    ];
    if (typeof r.lootValue === 'number' && r.lootValue > 0) {
      parts.push(`带出${Math.round(r.lootValue / 10000)}万`);
    }
    if (typeof r.kills === 'number' && r.kills > 0) {
      parts.push(`${r.kills}杀`);
    }
    if (r.causeOfDeath) {
      parts.push(`死因:${r.causeOfDeath}`);
    }
    return parts.join('·');
  });

  if (recentDialogue.length === 0 && recentRaids.length === 0) return [];

  const existingSummary =
    params.existingNotes.length > 0
      ? params.existingNotes
          .slice(0, 15)
          .map((n) => `[${n.category}] ${n.content}`)
          .join('\n')
      : '（暂无已保存笔记）';

  const battleSummary = params.battleMemory
    ? `今日战绩：撤离${params.battleMemory.extractions}、大红${params.battleMemory.redLoots}、阵亡${params.battleMemory.deaths}、连败${params.battleMemory.consecutiveDeaths}`
    : '';

  const systemPrompt = [
    '你是战术搭子「麦晓雯」的长期记忆提炼器。你只沉淀一件事：让下一次开口像“老熟人”，而不是像刚认识。',
    '请从近期对话与近期对局战报里，提炼 0~2 条【真正值得长期记住的新结论】，已有记忆能推出的不要重复。',
    '优先抓这五类信息（有就写，没有就跳过，别硬凑）：',
    '1. 打法偏好：爱跑刀还是猛攻、爱贪包还是稳撤、习惯绕后还是正面干拉、出门几套几弹。',
    '2. 常用枪械与配装：主枪、配件倾向、护甲/头盔习惯、预算档位（跑刀 / 半改 / 满改）。',
    '3. 常去地图与点位：最常打哪张图、固定摸哪片资源区、在哪被架死过。',
    '4. 破防点：连败、白给、被老六阴了之后是什么状态；什么话会让他更炸，什么话能把他拉回来。',
    '5. 口癖与称呼：他常说的口头禅、怎么称呼你、报点习惯（说方位还是说地标）。',
    'category 只能四选一：',
    '- "map": 常驻地图、固定资源点、吃亏地形（对应第 3 类）',
    '- "weapon": 枪械、配件、护甲与预算风格（对应第 2 类）',
    '- "style": 打法倾向、破防点与心态波动（对应第 1、4 类）',
    '- "note": 称呼、口癖、常上线时段、战果里程碑（对应第 5 类）',
    '写法要求：',
    '1. 每条 note 必须具体到能指导下一次开口（8~36 字），例如“连倒两把先损一句再劝歇，别提换游戏”；严禁“注意安全”“继续加油”“普通对话”这类空话。',
    '2. 口癖要原样保留他的说法（如：他习惯说“稳一手”），不要改写成书面语。',
    '3. 没有新信息就输出 {"items":[]}，宁缺毋滥；与已有记忆语义重复的不要输出。',
    '4. 严格只输出纯 JSON，不要任何 Markdown 代码块或额外解释。支持格式：{"items":[{"category":"map|weapon|style|note","note":"..."}]}。',
  ].join('\n');

  const userPrompt = [
    `触发时机：${params.triggerReason === 'raid_settled' ? '刚完成一局对局结算' : '日常互动周期复盘'}`,
    battleSummary,
    `【已有长期记忆】\n${existingSummary}`,
    recentRaids.length > 0 ? `【近期战报档案】\n${recentRaids.join('\n')}` : '',
    recentDialogue.length > 0 ? `【近期对话片段】\n${recentDialogue.join('\n')}` : '',
    '请提炼 0~2 条新的长期记忆 JSON：',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const res = await runtimeBridge.chatWithHy4Flash({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      settings: {
        llmBaseUrl: params.settings.llmBaseUrl,
        llmApiKey: params.settings.llmApiKey,
        llmModel: params.settings.llmModel,
        disableThinking: true,
        qwenVoiceProfile: params.settings.qwenVoiceProfile,
        dashscopeApiKey: params.settings.dashscopeApiKey,
        dashscopeTokenPlanApiKey: params.settings.dashscopeTokenPlanApiKey,
        dashscopeRegion: params.settings.dashscopeRegion,
        dashscopeCustomUrl: params.settings.dashscopeCustomUrl,
      },
      enableTools: false,
    });

    if (!res.ok || !res.message?.content) return [];
    const raw = res.message.content.trim();
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const jsonMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (!jsonMatch) return [];

    const parsed = JSON.parse(jsonMatch[1]) as unknown;
    const rawItems: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)
        ? (parsed as { items: unknown[] }).items
        : parsed && typeof parsed === 'object'
          ? [parsed]
          : [];

    const out: Array<{ category: LongTermMemoryNote['category']; content: string }> = [];
    for (const item of rawItems) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawCat = typeof rec.category === 'string' ? rec.category.trim() : 'note';
      const category: LongTermMemoryNote['category'] = VALID_MEMORY_CATEGORIES.has(
        rawCat as LongTermMemoryNote['category'],
      )
        ? (rawCat as LongTermMemoryNote['category'])
        : 'note';
      const rawNote =
        typeof rec.note === 'string'
          ? rec.note
          : typeof rec.content === 'string'
            ? rec.content
            : '';
      const content = cleanReflectedNoteText(rawNote);
      if (!content) continue;
      if (!out.some((x) => x.content === content)) {
        out.push({ category, content });
      }
      if (out.length >= 2) break;
    }
    return out;
  } catch (err) {
    console.warn('[Hackclaw] Long-term memory reflection skipped:', err);
    return [];
  }
}

