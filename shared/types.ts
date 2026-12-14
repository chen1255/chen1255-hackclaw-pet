import type { VisualTriggerSignal } from './visualTrigger';
import type { VadSensitivity } from './vadDetector';

export type SceneId =
  | 'greeting'
  | 'password_update'
  | 'game_start'
  | 'in_game'
  | 'extract_success'
  | 'red_loot'
  | 'kia'
  | 'loss_streak'
  | 'heavy_loss'
  | 'long_play'
  | 'late_night'
  | 'idle_sleep'
  | 'poked'
  | 'season_event';

export type EmotionId =
  | 'energetic'
  | 'smug'
  | 'excited'
  | 'quiet'
  | 'happy'
  | 'ecstatic'
  | 'sad'
  | 'worried'
  | 'empathetic'
  | 'caring'
  | 'sleepy'
  | 'bored'
  | 'annoyed'
  | 'expectant';

export type ActionId =
  | 'wave'
  | 'decode'
  | 'headphones'
  | 'corner_hide'
  | 'cheer_coins'
  | 'takeoff'
  | 'hold_head'
  | 'pass_water'
  | 'empty_pockets'
  | 'stretch'
  | 'yawn'
  | 'spin_dagger_sleep'
  | 'dodge'
  | 'unbox'
  | 'harmonica'
  | 'heal_medkit'
  | 'gun_shake' | 'hug_red_loot' | 'rat_crouch' | "swipe_card" | "overweight_waddle" | "drop_bag_sprint";

export type ToxicLevel = 'gentle' | 'normal' | 'spicy';

export type QwenVoiceProfileId = 'train_30_plan' | 'prod_31_flash';

export type TtsProvider = 'minimax' | 'qwen';

export type VerificationStatus = 'verified' | 'unverified' | 'manual' | 'unavailable';

export interface MapPasswordEntry {
  mapId: string;
  mapName: string;
  password: string | null;
  status: VerificationStatus;
  sources: string[];
  locationHint?: string;
  conflictNote?: string;
  updatedAt: string;
}

export interface DailyPasswordBundle {
  date: string;
  fetchedAt: string;
  entries: MapPasswordEntry[];
  sourceHealth: {
    coolxi: 'ok' | 'unconfigured' | 'error';
    eleven: 'ok' | 'error';
    tmini: 'ok' | 'error';
  };
  notice?: string;
}

/**
 * 物资条目。
 *
 * 重要（P0 审计结论）：价格字段允许为 null —— 本地**不再存放任何静态报价**。
 * 静态物价随赛季/版本持续波动，任何写死的数字都会在版本更新后变成错误答案
 * （万金泪冠 388 万 → 258 万 → 253~264 万、复苏呼吸机 265 万、非洲之心 1314 万
 * 都曾是仓库里的"死数"并直接污染了下游语料）。因此 price / changePct 一律留空，
 * 只保留占格、产出地图、撤离禁忌等**不随版本失效**的事实；被问到价格时必须
 * 引导用户查游戏内交易行或实时接口，严禁自行报数。
 */
export interface MarketItemPrice {
  id: string;
  name: string;
  category: '大红藏品' | '高价值物资' | '金弹/配件' | '护甲/头盔';
  tier: 'red' | 'gold' | 'purple';
  /** 本地不存报价；仅在实时接口（coolxi）返回时才有值 */
  price: number | null;
  /** 本地不存涨跌幅；仅在实时接口（coolxi）返回时才有值 */
  changePct: number | null;
  updatedAt: string;
  source: string;
  note?: string;
}

export interface BlackSiteProfit {
  benchId: 'tech' | 'workbench' | 'pharmacy' | 'armory';
  benchName: string;
  itemName: string;
  profitPerHour: number;
  totalProfit: number;
  craftMinutes: number;
  updatedAt: string;
  source: string;
}

export interface GunBuildCode {
  id: string;
  weapon: string;
  title: string;
  playstyle: '猛攻' | '跑刀性价比' | '架点狙击' | '近战泼水';
  budget: string;
  code: string;
  tags: string[];
  notes: string;
}

export interface GameAnnouncement {
  id: string;
  title: string;
  tag: '新赛季' | '限时活动' | '维护公告';
  date: string;
  summary: string;
}

export interface CraftTimer {
  id: string;
  benchName: string;
  itemName: string;
  durationMinutes: number;
  startedAt: number;
  endsAt: number;
  notified: boolean;
}

export interface SlangEntry {
  id: string;
  term: string;
  synonyms: string[];
  meaning: string;
  usage: string;
  tone: '自嘲' | '调侃' | '鼓励' | '吐槽' | '庆祝' | '中性' | '安慰';
  sceneTags: SceneId[];
  example: string;
  sensitivity: 'safe' | 'mild';
  isCustom?: boolean;
}

export interface StreamerQuoteEntry {
  id: string;
  streamer: string;
  streamerAliases?: string[];
  quote: string;
  triggerSituation: string;
  triggerKeywords: string[];
  hackclawDelivery: string;
  origin: string;
  sceneTags: SceneId[];
  emotion: EmotionId;
  actionId: ActionId;
  isCustom?: boolean;
}

export interface BattleRecord {
  id: string;
  type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss';
  note?: string;
  lootName?: string;
  timestamp: number;
}

export interface DailyBattleMemory {
  date: string;
  extractions: number;
  redLoots: number;
  deaths: number;
  consecutiveDeaths: number;
  heavyLosses: number;
  records: BattleRecord[];
}

export interface MatchReportDetail {
  mapName?: string;
  lootValue?: number;
  kills?: number;
  causeOfDeath?: string;
  redLootItem?: string;
}

export interface StructuredMatchRecord extends MatchReportDetail {
  id: string;
  date: string;
  outcome: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss';
  summary?: string;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  ttsText?: string;
  emotion?: EmotionId;
  actionId?: ActionId;
  noiseTier?: CompanionNoiseTier;
  interactionId?: "jiahao_shake";
  sceneId?: SceneId;
  imagePreview?: string;
  toolUsed?: string[];
  timestamp: number;
  isDemo?: boolean;
}

export interface EnvKeyStatus {
  hasEnvLlmKey: boolean;
  hasEnvDashscopeKey: boolean;
  hasEnvTokenPlanKey?: boolean;
  hasEnvPaygKey?: boolean;
  hasEnvMinimaxKey?: boolean;
}

export interface DisplayInfo {
  id: number;
  label: string;
  width: number;
  height: number;
  isPrimary: boolean;
  isPetDisplay: boolean;
}

export interface VadTelemetry {
  rms: number;
  noiseFloor: number;
  speechThreshold: number;
  bargeInThreshold: number;
  isSpeaking: boolean;
  source: 'hands_free' | 'mic_test';
}

export interface GameProcessStatus {
  isRunning: boolean;
  isForeground?: boolean;
  isForegroundFullscreen: boolean;
  processName: string | null;
  checkedAt: number;
  mode: 'electron-windows' | 'web-simulation';
}

export interface ScreenCaptureOptions {
  lightOnly?: boolean;
  prevLuma?: number[] | null;
  cropRegion?: 'full' | 'inventory' | 'settlement';
  displayId?: number | null;
}

export interface ScreenCaptureResult {
  ok: boolean;
  dataUrl?: string;
  width?: number;
  height?: number;
  lumaSamples?: number[];
  visualSignal?: VisualTriggerSignal;
  error?: string;
}

export interface UserSettings {
  // Persona
  userTitle: string;
  toxicLevel: ToxicLevel;
  favoriteMap: string;
  favoriteWeapon: string;

  // Hy4 flash (Tencent Cloud TokenHub)
  llmBaseUrl: string;
  llmApiKey: string;
  llmModel: string;
  disableThinking: boolean;
  dailyMessageLimit: number;

  // TTS Provider & MiniMax Speech 2.8 (default) / Qwen TTS & ASR (fallback)
  ttsProvider: TtsProvider;
  minimaxApiKey: string;
  minimaxBaseUrl: string;
  minimaxModel: string;
  minimaxVoiceId: string;
  qwenVoiceProfile: QwenVoiceProfileId;
  dashscopeApiKey: string;
  dashscopeTokenPlanApiKey: string;
  dashscopeRegion: 'beijing' | 'singapore' | 'custom';
  dashscopeCustomUrl: string;
  ttsWsUrl: string;
  ttsModel: string;
  ttsVoiceId: string;
  customVoiceId?: string;
  actionSfxEnabled?: boolean;
  ttsVoiceId30: string;
  ttsVoiceId31: string;
  ttsModel31?: string;
  ttsEnableEmotionInstruction: boolean;
  asrModel: string;
  ttsEnabled: boolean;
  ttsVolume: number;
  ttsMuted: boolean;
  muteInGame: boolean;
  /** 全局一键闭麦快捷键（Electron globalShortcut 语法，默认 Alt+M） */
  quickMuteShortcut: string;
  useBrowserSpeechFallback: boolean;

  // Live Data Sources
  coolxiBaseUrl: string;
  enableElevenBackup: boolean;
  enableTminiBackup: boolean;
  passwordPollMinutes: number;

  // Desktop Pet UX
  petScale: number;
  clickThrough: boolean;
  autoHideInGame: boolean;
  autoLaunch: boolean;
  longPlayReminderMinutes: number;
  avatarMode: 'photo_scene' | 'chibi_svg' | 'live2d_custom';
  outfit: 'ai_unified';
  live2dModelPath: string;
  collectUnknownSlang: boolean;
  enableStreamerQuotes: boolean;
  liveWatchIntervalSec: number;
  autoStartLiveWatch: boolean;
  liveWatchOnlyInGame?: boolean;
  liveWatchDisplayId?: number | null;
  minimalPetUi: boolean;
  petOpacity: number;
  lockPetDrag: boolean;
  enableAutoRoam: boolean;
  reducedMotion?: boolean;
  ttsSpeechRate: number;
  ttsPitch: number;
  ttsStylePreset: 'natural' | 'lively' | 'cool' | 'sweet';
  enableEdgeFastTrigger: boolean;
  enableCombatQuietMode: boolean;
  handsFreeVoiceEnabled: boolean;
  handsFreeRequireWakeWord: boolean;
  handsFreeSensitivity: VadSensitivity;
  handsFreeThresholdScale?: number;
  customWakeWords?: string;
  preferredMicDeviceId?: string;
  handsFreeAllowBargeIn: boolean;
  handsFreeAlwaysAttachScreen?: boolean;
}

export type OutfitId = UserSettings['outfit'];
export type AvatarMode = UserSettings['avatarMode'];

export interface PetPositionState {
  x: number;
  y: number;
  snappedEdge: 'left' | 'right' | null;
}

export interface BattleHistoryDay {
  date: string;
  extractions: number;
  redLoots: number;
  deaths: number;
  heavyLosses: number;
}

export interface LongTermMemoryNote {
  id: string;
  category: 'map' | 'weapon' | 'style' | 'note';
  content: string;
  createdAt: number;
}

export interface UnknownSlangCandidate {
  term: string;
  sampleQuery: string;
  count: number;
  firstSeenAt: number;
}

export interface MapKeyRoom {
  name: string;
  tier: 'S' | 'A' | 'B';
  lootHighlight: string;
  tip: string;
}

export interface MapExtractionInfo {
  name: string;
  condition: string;
  risk: '低' | '中' | '高';
}

export interface MapIntelGuide {
  mapId: string;
  mapName: string;
  aliases: string[];
  difficulty: string;
  gearThresholds: string;
  keyRooms: MapKeyRoom[];
  extractions: MapExtractionInfo[];
  hackclawTip: string;
}

export type CompanionNoiseTier =
  | 'S0_silent'
  | 'S1_combat_brief'
  | 'S2_loot_highlight'
  | 'S3_settlement'
  | 'S4_lobby_chat';

export interface AssistantStructuredReply {
  text: string;
  emotion: EmotionId;
  action_id: ActionId;
  interactionId?: "jiahao_shake";
  need_tts: boolean;
  silent?: boolean;
  noise_tier?: CompanionNoiseTier;
  scene_id?: SceneId;
  battle_outcome?: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss';
  match_detail?: MatchReportDetail;
  toolUsed?: string[];
  isDemo?: boolean;
}

export type StreamChatEvent =
  | { type: 'delta'; content: string }
  | {
      type: 'done';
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
    };

export type StreamTtsEvent =
  | { type: 'chunk'; pcmBase64: string; sampleRate: number }
  | { type: 'done'; ok: boolean; reusedSocket?: boolean; error?: string };

export interface ChatRequestPayload {
  messages: Array<{
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
    tool_call_id?: string;
    name?: string;
    tool_calls?: unknown[];
  }>;
  settings: Pick<UserSettings, 'llmBaseUrl' | 'llmApiKey' | 'llmModel' | 'disableThinking'> &
    Partial<
      Pick<
        UserSettings,
        | 'qwenVoiceProfile'
        | 'dashscopeApiKey'
        | 'dashscopeTokenPlanApiKey'
        | 'dashscopeRegion'
        | 'dashscopeCustomUrl'
      >
    >;
  /** 仅用于离线批量任务（如语料扩增）；不传时保持运行时对话的 480 上限 */
  maxTokens?: number;
  tools?: unknown[];
  enableTools?: boolean;
}

export interface TtsRequestPayload {
  text: string;
  emotion?: EmotionId;
  voiceStyle?: string;
  /** 噪声档位：S1 交火报点压低声线快语速、S3 结算放松、S4 大厅松弛 */
  noiseTier?: CompanionNoiseTier;
  suppressEmotionTags?: boolean;
  settings: Pick<
    UserSettings,
    | 'dashscopeApiKey'
    | 'dashscopeRegion'
    | 'dashscopeCustomUrl'
    | 'ttsWsUrl'
    | 'ttsModel'
    | 'ttsVoiceId'
    | 'ttsEnableEmotionInstruction'
  > & {
    qwenVoiceProfile?: QwenVoiceProfileId;
    dashscopeTokenPlanApiKey?: string;
    ttsProvider?: TtsProvider;
    minimaxApiKey?: string;
    minimaxBaseUrl?: string;
    minimaxModel?: string;
    minimaxVoiceId?: string;
    ttsSpeechRate?: number;
    ttsPitch?: number;
    ttsStylePreset?: 'natural' | 'lively' | 'cool' | 'sweet';
  };
}

export interface QwenTtsDuplexStartPayload {
  emotion?: EmotionId;
  voiceStyle?: string;
  noiseTier?: CompanionNoiseTier;
  settings: TtsRequestPayload['settings'];
}

export interface AsrRequestPayload {
  audioBase64: string;
  mimeType?: string;
  hotwords: string[];
  settings: Pick<UserSettings, 'dashscopeApiKey' | 'dashscopeRegion' | 'dashscopeCustomUrl' | 'asrModel'> & {
    qwenVoiceProfile?: QwenVoiceProfileId;
    dashscopeTokenPlanApiKey?: string;
  };
}

export type VoiceCustomTargetModel =
  | 'cosyvoice-v3.5-plus'
  | 'cosyvoice-v3.5-flash'
  | 'qwen-audio-3.1-tts-plus'
  | 'qwen-audio-3.1-tts-flash';

export interface VoiceCustomItem {
  voiceId: string;
  targetModel?: string;
  status: 'OK' | 'DEPLOYING' | 'UNDEPLOYED' | string;
  gmtCreate?: string;
  gmtModified?: string;
  resourceLink?: string;
  voicePrompt?: string;
  previewText?: string;
}

export interface VoiceCustomRequestPayload {
  action: 'create_voice' | 'design_voice' | 'query_voice' | 'list_voice' | 'delete_voice';
  targetModel?: string;
  prefix?: string;
  audio?: string;
  voicePrompt?: string;
  previewText?: string;
  languageHints?: string[];
  enablePreprocess?: boolean;
  voiceId?: string;
  pageIndex?: number;
  pageSize?: number;
  settings: Pick<UserSettings, 'dashscopeApiKey' | 'dashscopeRegion' | 'dashscopeCustomUrl'> & {
    dashscopeTokenPlanApiKey?: string;
    qwenVoiceProfile?: QwenVoiceProfileId;
  };
}

export interface VoiceCustomResponse {
  ok: boolean;
  requestId?: string;
  voiceId?: string;
  targetModel?: string;
  status?: string;
  voice?: VoiceCustomItem;
  voices?: VoiceCustomItem[];
  previewAudioDataUrl?: string;
  error?: string;
}
