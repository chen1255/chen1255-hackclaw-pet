import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isGunShakeBanter, pickCompanionClip, timedClips } from './data/animationManifest';
import type {
  ActionId,
  BattleHistoryDay,
  BlackSiteProfit,
  ChatMessage,
  CompanionNoiseTier,
  CraftTimer,
  DailyBattleMemory,
  DailyPasswordBundle,
  EmotionId,
  EnvKeyStatus,
  GameAnnouncement,
  GameProcessStatus,
  LongTermMemoryNote,
  MarketItemPrice,
  PetPositionState,
  SceneId,
  SlangEntry,
  StreamerQuoteEntry,
  StructuredMatchRecord,
  UnknownSlangCandidate,
  UserSettings,
} from '@shared/types';
import { DELTA_MAPS } from '@shared/dataAggregator';
import {
  QWEN_VOICE_PROFILES,
  buildQwenProfileSwitchPatch,
  hasActiveQwenEnvKey,
  inferTargetModelFromCustomVoiceId,
  isTokenPlanApiKey,
  normalizeTtsVoiceForModel,
  resolveActiveQwenApiKey,
} from '@shared/qwenProfile';
import { stripSpeechPerformanceTagsForDisplay } from '@shared/speechTags';
import { SCENE_MATRIX, pickSceneLine } from './data/scenes';
import { DEFAULT_SLANG_DICTIONARY } from './data/slang';
import { DEFAULT_STREAMER_QUOTES, renderQuoteDelivery } from './data/streamerQuotes';
import {
  detectUnknownSlangCandidate,
  extractLongTermMemoryFromText,
  extractMatchDetailFallback,
  mergeLongTermMemoryNotes,
} from './data/memory';
import {
  META_GUN_BUILDS,
  REFERENCE_BLACKSITE_PROFITS,
  REFERENCE_MARKET_PRICES,
} from './data/gameKnowledge';
import type { DailyLootFortune } from '@shared/petBehavior';
import { useBattleMemory } from './hooks/useBattleMemory';
import { useHandsFreeVoice } from './hooks/useHandsFreeVoice';
import { useLiveScreenWatch } from './hooks/useLiveScreenWatch';
import { isElectronEnv, runtimeBridge } from './services/bridge';
import {
  DEFAULT_KID1_VOICE_ID,
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  getTodayDateStr,
  E_DEFAULTS,
} from './services/defaults';
import {
  inferEmotionFromPartialText,
  isPassiveUnreadableReply,
  reflectLongTermMemory,
  sendHackclawMessage,
} from './services/orchestrator';
import { extractNextStreamableSentence, voiceEngine } from './services/voiceEngine';
import { PetShell } from './components/PetShell';
import type { PetInteractionAnim } from './components/HackclawAvatar';
import type { DrawerTab } from './components/CompanionDrawer';
import { PreviewToolbar } from './components/PreviewToolbar';

const CompanionDrawer = React.lazy(() =>
  import('./components/CompanionDrawer').then((m) => ({ default: m.CompanionDrawer })),
);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const App: React.FC = () => {
  const inElectron = isElectronEnv();

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [envKeyStatus, setEnvKeyStatus] = useState<EnvKeyStatus>({
    hasEnvLlmKey: false,
    hasEnvDashscopeKey: false,
    hasEnvTokenPlanKey: false,
    hasEnvPaygKey: false,
    hasEnvMinimaxKey: false,
  });
  const [hydrated, setHydrated] = useState(false);

  // Pet state machine
  const [activeScene, setActiveScene] = useState<SceneId>('greeting');
  const [activeEmotion, setActiveEmotion] = useState<EmotionId>('energetic');
  const [activeAction, setActiveAction] = useState<ActionId>('wave');

  // Drawer & notifications
  const [drawerOpen, setDrawerOpen] = useState(!inElectron);
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('chat');
  const [toast, setToast] = useState<string | null>(null);

  // Core data stores
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [prewarmState, setPrewarmState] = useState<{
    running: boolean;
    done: number;
    total: number;
    summary?: string;
  }>({ running: false, done: 0, total: 5 });
  const [dailyUsage, setDailyUsage] = useState<{ date: string; count: number }>({
    date: getTodayDateStr(),
    count: 0,
  });
  const {
    battleMemory,
    battleHistory,
    hydrateBattleMemory,
    recordBattleOutcome,
    resetBattleMemory,
    clearAllBattleMemory,
  } = useBattleMemory(hydrated);
  const [matchArchive, setMatchArchive] = useState<StructuredMatchRecord[]>([]);
  const [longTermNotes, setLongTermNotes] = useState<LongTermMemoryNote[]>([]);
  const [unknownSlangQueue, setUnknownSlangQueue] = useState<UnknownSlangCandidate[]>([]);
  const [petPosition, setPetPosition] = useState<PetPositionState | null>(null);
  const [customSlang, setCustomSlang] = useState<SlangEntry[]>([]);
  const [customStreamerQuotes, setCustomStreamerQuotes] = useState<StreamerQuoteEntry[]>([]);
  const [manualPasswords, setManualPasswords] = useState<
    Record<string, { password: string; updatedAt: string }>
  >({});
  const [passwordBundle, setPasswordBundle] = useState<DailyPasswordBundle | null>(null);
  const [isFetchingPasswords, setIsFetchingPasswords] = useState(false);
  const [marketPrices, setMarketPrices] = useState<MarketItemPrice[]>(REFERENCE_MARKET_PRICES);
  const [blackSiteProfits, setBlackSiteProfits] = useState<BlackSiteProfit[]>(
    REFERENCE_BLACKSITE_PROFITS,
  );
  const [craftTimers, setCraftTimers] = useState<CraftTimer[]>([]);
  /** 全局一键闭麦：立即打断 TTS + 暂停伴看主动插嘴 */
  const [quickMuted, setQuickMuted] = useState(false);
  const quickMutedRef = useRef(false);
  quickMutedRef.current = quickMuted;
  /** 交火静默状态由 useLiveScreenWatch 提供，这里用 ref 镜像给前置的定时器读取 */
  const combatQuietActiveRef = useRef(false);

  const [gameStatus, setGameStatus] = useState<GameProcessStatus>({
    isRunning: false,
    isForegroundFullscreen: false,
    processName: null,
    checkedAt: Date.now(),
    mode: inElectron ? 'electron-windows' : 'web-simulation',
  });

  const lastActivityRef = useRef<number>(Date.now());
  const gameSessionStartRef = useRef<number | null>(null);
  const longPlayAlertedRef = useRef(false);
  const lateNightAlertedDateRef = useRef<string>('');
  const lastVerifiedDigestRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isPointerDownInteractiveRef = useRef(false);
  const lastIgnoreMouseRef = useRef<boolean | null>(null);
  const isSendingRef = useRef(false);
  const activeChatAbortRef = useRef<{ controller: AbortController; isAutoWatch: boolean } | null>(
    null,
  );

  const slangDictionary = useMemo(
    () => [...customSlang, ...DEFAULT_SLANG_DICTIONARY],
    [customSlang],
  );

  const streamerQuotes = useMemo(
    () => [...customStreamerQuotes, ...DEFAULT_STREAMER_QUOTES],
    [customStreamerQuotes],
  );

  const showToast = useCallback((msg: string) => {
    if (!drawerOpenRef.current) return;
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    if (!drawerOpen) {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast(null);
    }
  }, [drawerOpen]);

  // Set transparent vs web-preview body class
  useEffect(() => {
    document.body.classList.toggle('electron-transparent', inElectron);
    document.body.classList.toggle('web-preview', !inElectron);
  }, [inElectron]);

  // Hydrate persisted state on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      const today = getTodayDateStr();
      const [
        savedSettings,
        savedMemory,
        savedHistory,
        savedMatchArchive,
        savedLongTerm,
        savedUnknownSlang,
        savedPetPos,
        savedChat,
        savedTimers,
        savedSlang,
        savedQuotes,
        savedManualPwds,
        savedUsage,
        envStatus,
      ] = await Promise.all([
        runtimeBridge.storageRead<Partial<UserSettings>>(STORAGE_KEYS.SETTINGS, {}),
        runtimeBridge.storageRead<DailyBattleMemory | null>(STORAGE_KEYS.MEMORY, null),
        runtimeBridge.storageRead<BattleHistoryDay[]>(STORAGE_KEYS.BATTLE_HISTORY, []),
        runtimeBridge.storageRead<StructuredMatchRecord[]>(STORAGE_KEYS.MATCH_ARCHIVE, []),
        runtimeBridge.storageRead<LongTermMemoryNote[]>(STORAGE_KEYS.LONG_TERM_MEMORY, []),
        runtimeBridge.storageRead<UnknownSlangCandidate[]>(STORAGE_KEYS.UNKNOWN_SLANG, []),
        runtimeBridge.storageRead<PetPositionState | null>(STORAGE_KEYS.PET_POS, null),
        runtimeBridge.storageRead<ChatMessage[]>(STORAGE_KEYS.CHAT, []),
        runtimeBridge.storageRead<CraftTimer[]>(STORAGE_KEYS.TIMERS, []),
        runtimeBridge.storageRead<SlangEntry[]>(STORAGE_KEYS.CUSTOM_SLANG, []),
        runtimeBridge.storageRead<StreamerQuoteEntry[]>(STORAGE_KEYS.CUSTOM_QUOTES, []),
        runtimeBridge.storageRead<Record<string, { password: string; updatedAt: string }>>(
          STORAGE_KEYS.MANUAL_PASSWORDS,
          {},
        ),
        runtimeBridge.storageRead<{ date: string; count: number }>(STORAGE_KEYS.DAILY_USAGE, {
          date: today,
          count: 0,
        }),
        runtimeBridge.getEnvKeyStatus(),
      ]);

      if (!mounted) return;
      setEnvKeyStatus(envStatus);
      const mergedSettings: UserSettings = { ...DEFAULT_SETTINGS, ...savedSettings, outfit: 'ai_unified' };
      if (!savedSettings.qwenVoiceProfile) {
        if (
          savedSettings.dashscopeApiKey &&
          isTokenPlanApiKey(savedSettings.dashscopeApiKey) &&
          !savedSettings.dashscopeTokenPlanApiKey
        ) {
          mergedSettings.dashscopeTokenPlanApiKey = savedSettings.dashscopeApiKey.trim();
          mergedSettings.dashscopeApiKey = '';
          mergedSettings.qwenVoiceProfile = 'train_30_plan';
          mergedSettings.ttsModel = QWEN_VOICE_PROFILES.train_30_plan.ttsModel;
          mergedSettings.ttsVoiceId = normalizeTtsVoiceForModel(
            savedSettings.ttsVoiceId || QWEN_VOICE_PROFILES.train_30_plan.defaultVoiceId,
            mergedSettings.ttsModel,
          );
          mergedSettings.ttsVoiceId30 = mergedSettings.ttsVoiceId;
          mergedSettings.asrModel = QWEN_VOICE_PROFILES.train_30_plan.asrModel;
        } else if (
          savedSettings.dashscopeApiKey?.trim() &&
          savedSettings.ttsModel?.startsWith('qwen-audio-3.1-')
        ) {
          mergedSettings.qwenVoiceProfile = 'prod_31_flash';
          mergedSettings.ttsModel = savedSettings.ttsModel;
          mergedSettings.ttsVoiceId31 = normalizeTtsVoiceForModel(
            savedSettings.ttsVoiceId || QWEN_VOICE_PROFILES.prod_31_flash.defaultVoiceId,
            mergedSettings.ttsModel,
          );
          mergedSettings.ttsVoiceId = mergedSettings.ttsVoiceId31;
          mergedSettings.asrModel =
            savedSettings.asrModel || QWEN_VOICE_PROFILES.prod_31_flash.asrModel;
        } else {
          mergedSettings.qwenVoiceProfile = 'train_30_plan';
          mergedSettings.ttsModel = DEFAULT_SETTINGS.ttsModel;
          mergedSettings.ttsVoiceId = normalizeTtsVoiceForModel(
            savedSettings.ttsVoiceId || DEFAULT_SETTINGS.ttsVoiceId,
            mergedSettings.ttsModel,
          );
          mergedSettings.ttsVoiceId30 = mergedSettings.ttsVoiceId;
          mergedSettings.asrModel = DEFAULT_SETTINGS.asrModel;
        }
      } else {
        mergedSettings.ttsVoiceId = normalizeTtsVoiceForModel(
          mergedSettings.ttsVoiceId,
          mergedSettings.ttsModel,
        );
        mergedSettings.ttsVoiceId30 = normalizeTtsVoiceForModel(
          mergedSettings.ttsVoiceId30 || QWEN_VOICE_PROFILES.train_30_plan.defaultVoiceId,
          QWEN_VOICE_PROFILES.train_30_plan.ttsModel,
        );
        mergedSettings.ttsModel31 =
          savedSettings.ttsModel31?.trim() ||
          (!mergedSettings.ttsModel.startsWith('qwen-audio-3.0-')
            ? mergedSettings.ttsModel
            : '') ||
          inferTargetModelFromCustomVoiceId(mergedSettings.ttsVoiceId31) ||
          QWEN_VOICE_PROFILES.prod_31_flash.ttsModel;
        mergedSettings.ttsVoiceId31 = normalizeTtsVoiceForModel(
          mergedSettings.ttsVoiceId31 || QWEN_VOICE_PROFILES.prod_31_flash.defaultVoiceId,
          mergedSettings.ttsModel31,
        );
      }
      try {
        if (!localStorage.getItem('hackclaw_photo_2d_v1') && savedSettings.avatarMode === 'chibi_svg') {
          mergedSettings.avatarMode = 'photo_scene';
          localStorage.setItem('hackclaw_photo_2d_v1', '1');
        }
        if (!localStorage.getItem('hackclaw_voice_style_a_v1')) {
          if (mergedSettings.ttsVoiceId30 === 'longanlingxin') {
            mergedSettings.ttsVoiceId30 = QWEN_VOICE_PROFILES.train_30_plan.defaultVoiceId;
          }
          if (mergedSettings.ttsVoiceId31 === 'longanhuan_v3.1') {
            mergedSettings.ttsVoiceId31 = QWEN_VOICE_PROFILES.prod_31_flash.defaultVoiceId;
          }
          if (
            mergedSettings.qwenVoiceProfile === 'train_30_plan' &&
            mergedSettings.ttsVoiceId === 'longanlingxin'
          ) {
            mergedSettings.ttsVoiceId = mergedSettings.ttsVoiceId30;
          }
          if (
            mergedSettings.qwenVoiceProfile === 'prod_31_flash' &&
            mergedSettings.ttsVoiceId === 'longanhuan_v3.1'
          ) {
            mergedSettings.ttsVoiceId = mergedSettings.ttsVoiceId31;
          }
          if (mergedSettings.ttsStylePreset === 'natural') {
            mergedSettings.ttsStylePreset = 'lively';
          }
          localStorage.setItem('hackclaw_voice_style_a_v1', '1');
        }
        if (!localStorage.getItem('hackclaw_compact_topright_v1')) {
          if (savedSettings.petScale === undefined || savedSettings.petScale >= 0.85) {
            mergedSettings.petScale = DEFAULT_SETTINGS.petScale;
          }
          localStorage.setItem('hackclaw_compact_topright_v1', '1');
        }
        if (!savedSettings.ttsVoiceId31 && !savedSettings.ttsVoiceId && !savedSettings.customVoiceId && !localStorage.getItem('hackclaw_kid1_voice_v1')) {
          mergedSettings.ttsModel31 = 'cosyvoice-v3.5-plus';
          mergedSettings.ttsVoiceId31 = DEFAULT_KID1_VOICE_ID;
          if (mergedSettings.qwenVoiceProfile === 'prod_31_flash') {
            mergedSettings.ttsModel = 'cosyvoice-v3.5-plus';
            mergedSettings.ttsVoiceId = DEFAULT_KID1_VOICE_ID;
          }
          localStorage.setItem('hackclaw_kid1_voice_v1', '1');
        }
      } catch {
        // ignore storage restrictions
      }
      if (!localStorage.getItem("hackclaw_e_voice_v1")) {
        Object.assign(mergedSettings, E_DEFAULTS);
        localStorage.setItem("hackclaw_e_voice_v1", "1");
      }
      mergedSettings.ttsSpeechRate = Math.min(1.18, mergedSettings.ttsSpeechRate ?? 1.05);
      if (mergedSettings.customVoiceId && inferTargetModelFromCustomVoiceId(mergedSettings.customVoiceId) === mergedSettings.ttsModel) {
        mergedSettings.ttsVoiceId = mergedSettings.customVoiceId;
      }
      mergedSettings.ttsProvider = savedSettings.ttsProvider === 'qwen' ? 'qwen' : 'minimax';
      if (!mergedSettings.minimaxBaseUrl?.trim()) {
        mergedSettings.minimaxBaseUrl = DEFAULT_SETTINGS.minimaxBaseUrl;
      }
      if (!mergedSettings.minimaxModel?.trim()) {
        mergedSettings.minimaxModel = DEFAULT_SETTINGS.minimaxModel;
      }
      if (!mergedSettings.minimaxVoiceId?.trim()) {
        mergedSettings.minimaxVoiceId = DEFAULT_SETTINGS.minimaxVoiceId;
      }
      setSettings(mergedSettings);

      hydrateBattleMemory(savedMemory, savedHistory, today);

      setMatchArchive(Array.isArray(savedMatchArchive) ? savedMatchArchive.slice(0, 60) : []);
      setLongTermNotes(Array.isArray(savedLongTerm) ? savedLongTerm : []);
      setUnknownSlangQueue(Array.isArray(savedUnknownSlang) ? savedUnknownSlang : []);
      let initialPetPos = savedPetPos ?? null;
      try {
        if (!localStorage.getItem('hackclaw_top_right_v2')) {
          initialPetPos = null;
          localStorage.setItem('hackclaw_top_right_v2', '1');
        }
      } catch {
        // ignore storage restrictions
      }
      setPetPosition(initialPetPos);
      setCraftTimers(Array.isArray(savedTimers) ? savedTimers : []);
      setCustomSlang(Array.isArray(savedSlang) ? savedSlang : []);
      setCustomStreamerQuotes(Array.isArray(savedQuotes) ? savedQuotes : []);
      setManualPasswords(savedManualPwds || {});
      setDailyUsage(savedUsage?.date === today ? savedUsage : { date: today, count: 0 });

      const greetingText = pickSceneLine('greeting', mergedSettings.toxicLevel, mergedSettings.userTitle, 0);

      if (Array.isArray(savedChat) && savedChat.length > 0) {
        setMessages(savedChat);
      } else {
        setMessages([
          {
            id: makeId('msg'),
            role: 'assistant',
            text: greetingText,
            emotion: 'energetic',
            actionId: 'wave',
            sceneId: 'greeting',
            timestamp: Date.now(),
          },
        ]);
      }

      setHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateBattleMemory]);

  // Persist changes when hydrated
  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.SETTINGS, settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.LONG_TERM_MEMORY, longTermNotes);
  }, [longTermNotes, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.MATCH_ARCHIVE, matchArchive.slice(0, 60));
  }, [matchArchive, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.UNKNOWN_SLANG, unknownSlangQueue);
  }, [unknownSlangQueue, hydrated]);

  useEffect(() => {
    if (!hydrated || !petPosition) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.PET_POS, petPosition);
  }, [petPosition, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.CHAT, messages.slice(-60));
  }, [messages, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.TIMERS, craftTimers);
  }, [craftTimers, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.CUSTOM_SLANG, customSlang);
  }, [customSlang, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.CUSTOM_QUOTES, customStreamerQuotes);
  }, [customStreamerQuotes, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.MANUAL_PASSWORDS, manualPasswords);
  }, [manualPasswords, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.DAILY_USAGE, dailyUsage);
  }, [dailyUsage, hydrated]);

  // Electron dynamic mouse click-through management (stateless DOM hit-test, immune to unmount drift)
  const syncIgnoreMouse = useCallback(
    (ignore: boolean) => {
      if (!inElectron) return;
      const effective = settings.clickThrough ? true : ignore;
      if (lastIgnoreMouseRef.current === effective) return;
      lastIgnoreMouseRef.current = effective;
      runtimeBridge.setIgnoreMouse(effective);
    },
    [inElectron, settings.clickThrough],
  );

  const evaluateHitAtPoint = useCallback(
    (x: number, y: number) => {
      if (!inElectron) return;
      if (settings.clickThrough) {
        syncIgnoreMouse(true);
        return;
      }
      if (isPointerDownInteractiveRef.current) {
        syncIgnoreMouse(false);
        return;
      }
      const el = document.elementFromPoint(x, y);
      const isOverInteractive = Boolean(
        el?.closest('.pet-shell, .companion-drawer, .edge-peek-tab'),
      );
      syncIgnoreMouse(!isOverInteractive);
    },
    [inElectron, settings.clickThrough, syncIgnoreMouse],
  );

  const recomputeClickThrough = useCallback(() => {
    if (!inElectron) return;
    window.requestAnimationFrame(() => {
      const pt = lastPointerRef.current;
      if (!pt) {
        syncIgnoreMouse(true);
        return;
      }
      evaluateHitAtPoint(pt.x, pt.y);
    });
  }, [inElectron, evaluateHitAtPoint, syncIgnoreMouse]);

  useEffect(() => {
    if (!inElectron) return;

    const INTERACTIVE_SELECTOR = '.pet-shell, .companion-drawer, .edge-peek-tab';

    const onPointerMove = (e: MouseEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      if (settings.clickThrough) {
        syncIgnoreMouse(true);
        return;
      }
      if (isPointerDownInteractiveRef.current) {
        syncIgnoreMouse(false);
        return;
      }
      const target = e.target as Element | null;
      const isOverInteractive = Boolean(target?.closest?.(INTERACTIVE_SELECTOR));
      syncIgnoreMouse(!isOverInteractive);
    };

    const onPointerDown = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      const target = e.target as Element | null;
      if (target?.closest?.(INTERACTIVE_SELECTOR)) {
        isPointerDownInteractiveRef.current = true;
        syncIgnoreMouse(false);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      isPointerDownInteractiveRef.current = false;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      evaluateHitAtPoint(e.clientX, e.clientY);
    };

    const onLeaveOrBlur = () => {
      if (!isPointerDownInteractiveRef.current) {
        syncIgnoreMouse(true);
      }
    };

    window.addEventListener('mousemove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('blur', onLeaveOrBlur);
    document.addEventListener('mouseleave', onLeaveOrBlur);

    return () => {
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onLeaveOrBlur);
      document.removeEventListener('mouseleave', onLeaveOrBlur);
    };
  }, [inElectron, settings.clickThrough, evaluateHitAtPoint, syncIgnoreMouse]);

  // Re-evaluate hit target immediately whenever overlays open/close or manual click-through toggles
  useEffect(() => {
    lastIgnoreMouseRef.current = null;
    recomputeClickThrough();
  }, [drawerOpen, toast, settings.clickThrough, recomputeClickThrough]);

  const speakLine = useCallback(
    async (
      text: string,
      emotion: EmotionId,
      voiceStyle?: string,
      cacheable = false,
      forceVoice = false,
    ) => {
      const res = await voiceEngine.speak({
        text,
        emotion,
        voiceStyle,
        cacheable,
        settings,
        isGameFullscreen: forceVoice ? false : gameStatus.isForegroundFullscreen,
      });
      if (res.trippedCircuit) {
        const ttsLabel =
          (settings.ttsProvider ?? 'minimax') === 'minimax' ? 'MiniMax 语音' : '千问语音';
        showToast(
          res.mode === 'browser_tts'
            ? `${ttsLabel}额度已用完或受限，已自动熔断停止调用，并切至免费本地语音`
            : `${ttsLabel}已自动熔断（停止继续请求）：${res.error || '请检查额度/Key'}`,
        );
      }
    },
    [settings, gameStatus.isForegroundFullscreen, showToast],
  );

  // Trigger any of the 14 scenes cleanly (emotion + action + dialogue + voice)
  const triggerScene = useCallback(
    (
      sceneId: SceneId,
      options?: {
        customText?: string;
        appendToChat?: boolean;
        speak?: boolean;
        forceVoice?: boolean;
      },
    ) => {
      lastActivityRef.current = Date.now();
      const def = SCENE_MATRIX[sceneId];
      const text =
        options?.customText ?? pickSceneLine(sceneId, settings.toxicLevel, settings.userTitle);

      setActiveScene(sceneId);
      setActiveEmotion(def.emotion);
      setActiveAction(def.actionId);

      if (options?.appendToChat) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeId('msg'),
            role: 'assistant',
            text,
            emotion: def.emotion,
            actionId: def.actionId,
            sceneId,
            timestamp: Date.now(),
          },
        ]);
      }

      if (options?.speak !== false) {
        speakLine(
          text,
          def.emotion,
          def.voiceStyle,
          def.presetCacheable && !options?.customText,
          Boolean(options?.forceVoice),
        );
      }
    },
    [settings.toxicLevel, settings.userTitle, speakLine],
  );

  // Derived password bundle: applies local manual overrides instantaneously (works 100% offline!)
  const effectivePasswordBundle = useMemo<DailyPasswordBundle | null>(() => {
    if (!passwordBundle) {
      const hasManual = Object.keys(manualPasswords).length > 0;
      if (!hasManual) return null;
      const nowIso = new Date().toISOString();
      return {
        date: getTodayDateStr(),
        fetchedAt: nowIso,
        entries: DELTA_MAPS.map((m) => {
          const ov = manualPasswords[m.name];
          return ov
            ? {
                mapId: m.id,
                mapName: m.name,
                password: ov.password,
                status: 'manual' as const,
                sources: ['人工录入兜底'],
                updatedAt: ov.updatedAt || nowIso,
              }
            : {
                mapId: m.id,
                mapName: m.name,
                password: null,
                status: 'unavailable' as const,
                sources: [],
                updatedAt: nowIso,
              };
        }),
        sourceHealth: { coolxi: 'unconfigured', eleven: 'error', tmini: 'error' },
      };
    }

    return {
      ...passwordBundle,
      entries: passwordBundle.entries.map((entry) => {
        const ov = manualPasswords[entry.mapName];
        if (ov && /^\d{4,6}$/.test(ov.password)) {
          return {
            ...entry,
            password: ov.password.trim(),
            status: 'manual',
            sources: ['人工录入兜底'],
            conflictNote: undefined,
            updatedAt: ov.updatedAt || entry.updatedAt,
          };
        }
        return entry;
      }),
    };
  }, [passwordBundle, manualPasswords]);

  const effectivePasswordsRef = useRef<DailyPasswordBundle | null>(effectivePasswordBundle);
  useEffect(() => {
    effectivePasswordsRef.current = effectivePasswordBundle;
  }, [effectivePasswordBundle]);

  // Fetch multi-source daily passwords + eleven profits + optional coolxi market.
  // Background 'poll' mode NEVER triggers TTS so idling consumes 0 Qwen quota.
  const refreshPasswords = useCallback(
    async (mode: 'silent' | 'poll' | 'manual' = 'silent') => {
      setIsFetchingPasswords(true);
      try {
        const res = await runtimeBridge.fetchPasswords({
          coolxiBaseUrl: settings.coolxiBaseUrl,
          enableElevenBackup: settings.enableElevenBackup,
          enableTminiBackup: settings.enableTminiBackup,
        });
        setPasswordBundle(res.bundle);

        if (res.liveProfits && res.liveProfits.length > 0) {
          setBlackSiteProfits(res.liveProfits);
        }

        if (settings.coolxiBaseUrl.trim()) {
          const liveMarket = await runtimeBridge.fetchCoolxiMarket(settings.coolxiBaseUrl);
          if (liveMarket && liveMarket.length > 0) {
            setMarketPrices(liveMarket);
          }
        }

        const verifiedList = res.bundle.entries.filter((e) => e.password);
        const digest = verifiedList.map((e) => `${e.mapName}:${e.password}`).join('|');
        const hasChanged = Boolean(digest && digest !== lastVerifiedDigestRef.current);

        if (hasChanged) {
          lastVerifiedDigestRef.current = digest;
          if (mode === 'manual') {
            const first = verifiedList[0];
            const announceText = `破解完成！今日 ${first.mapName} 密码 ${first.password}（已同步 ${verifiedList.length} 张地图），别再站密码门门口当雕塑啦～`;
            triggerScene('password_update', { customText: announceText, appendToChat: true });
          } else if (mode === 'poll') {
            const first = verifiedList[0];
            const announceText = `今日密码已更新：${first.mapName} ${first.password}（共同步 ${verifiedList.length} 张地图），按 Alt+Shift+P 可随时语音播报。`;
            triggerScene('password_update', {
              customText: announceText,
              appendToChat: true,
              speak: false,
            });
            showToast(`今日密码已自动更新（${verifiedList.length} 张地图）`);
          }
        } else if (mode === 'manual') {
          if (verifiedList.length === 0) {
            showToast('外部数据源暂未返回今日密码，可点击「人工录入」兜底');
          } else {
            showToast(`今日密码已是最新（已同步 ${verifiedList.length} 张地图，未消耗语音额度）`);
          }
        }
      } catch {
        if (mode === 'manual') {
          showToast('同步外部数据源失败，请检查网络连接或使用「人工录入兜底」');
        }
      } finally {
        setIsFetchingPasswords(false);
      }
    },
    [
      settings.coolxiBaseUrl,
      settings.enableElevenBackup,
      settings.enableTminiBackup,
      triggerScene,
      showToast,
    ],
  );

  const refreshPasswordsRef = useRef(refreshPasswords);
  useEffect(() => {
    refreshPasswordsRef.current = refreshPasswords;
  }, [refreshPasswords]);

  // Initial fetch + silent periodic polling (stable across unrelated setting changes, 0 background TTS)
  useEffect(() => {
    if (!hydrated) return;
    void refreshPasswordsRef.current('silent');
    const intervalMs = Math.max(5, settings.passwordPollMinutes) * 60 * 1000;
    const id = window.setInterval(() => void refreshPasswordsRef.current('poll'), intervalMs);
    return () => window.clearInterval(id);
  }, [
    hydrated,
    settings.passwordPollMinutes,
    settings.coolxiBaseUrl,
    settings.enableElevenBackup,
    settings.enableTminiBackup,
  ]);

  // Listen to Electron safe Windows game process monitor & tray commands
  const handleGameStatusTransition = useCallback(
    (nextStatus: GameProcessStatus) => {
      setGameStatus((prev) => {
        if (!prev.isRunning && nextStatus.isRunning) {
          gameSessionStartRef.current = Date.now();
          longPlayAlertedRef.current = false;
          triggerScene('game_start', { appendToChat: true });
        } else if (prev.isRunning && !nextStatus.isRunning) {
          gameSessionStartRef.current = null;
          longPlayAlertedRef.current = false;
        }

        if (!prev.isForegroundFullscreen && nextStatus.isForegroundFullscreen) {
          triggerScene('in_game', { speak: false });
          if (settings.muteInGame) {
            voiceEngine.stopSpeaking();
          }
        }
        return nextStatus;
      });
    },
    [triggerScene, settings.muteInGame],
  );

  const broadcastTodayPasswords = useCallback(() => {
    const bundle = effectivePasswordsRef.current;
    const validEntries = bundle?.entries.filter((e) => e.password) || [];
    if (validEntries.length === 0) {
      triggerScene('password_update', {
        customText: '破译器还没同步到今日密码，暂未更新哦，点右侧实时情报刷新或人工录入吧！',
        appendToChat: true,
        forceVoice: true,
      });
      return;
    }
    const summary = validEntries.map((e) => `${e.mapName} ${e.password}`).join('，');
    triggerScene('password_update', {
      customText: `破译完成！今日密码播报：${summary}。别站门口当雕塑啦！`,
      appendToChat: true,
      forceVoice: true,
    });
  }, [triggerScene]);

  // 把设置里的一键闭麦快捷键同步给主进程注册（默认 Alt+M）
  useEffect(() => {
    if (!inElectron) return;
    const accelerator = settings.quickMuteShortcut?.trim() || 'Alt+M';
    void runtimeBridge
      .setQuickMuteShortcut(accelerator)
      .then((applied) => {
        if (applied && applied !== accelerator) {
          showToast(`一键闭麦快捷键「${accelerator}」被占用，已沿用「${applied}」`);
        }
      })
      .catch(() => {});
  }, [inElectron, settings.quickMuteShortcut, showToast]);

  useEffect(() => {
    const unsubGame = runtimeBridge.onGameStatusChanged(handleGameStatusTransition);
    const unsubTray = runtimeBridge.onTrayCommand((cmd) => {
      if (cmd.type === 'focus_pet') {
        setDrawerOpen(true);
      } else if (cmd.type === 'toggle_drawer') {
        setDrawerOpen((v) => !v);
      } else if (cmd.type === 'broadcast_passwords') {
        broadcastTodayPasswords();
      } else if (cmd.type === 'trigger_voice_input') {
        drawerOpenRef.current = true;
        setDrawerOpen(true);
        setDrawerTab('chat');
        showToast('语音问话就绪：按住左下角麦克风按钮说话即可（Alt+Shift+V）');
      } else if (cmd.type === 'open_intel') {
        setDrawerOpen(true);
        setDrawerTab('intel');
      } else if (cmd.type === 'set_click_through') {
        setSettings((prev) => ({ ...prev, clickThrough: Boolean(cmd.value) }));
      } else if (cmd.type === 'toggle_mute') {
        setSettings((prev) => {
          const nextMuted = !prev.ttsMuted;
          if (nextMuted) {
            voiceEngine.stopSpeaking();
          }
          return { ...prev, ttsMuted: nextMuted };
        });
      } else if (cmd.type === 'toggle_quick_mute') {
        const next = !quickMutedRef.current;
        quickMutedRef.current = next;
        setQuickMuted(next);
        voiceEngine.setQuickMuted(next);
        if (next && activeChatAbortRef.current?.isAutoWatch) {
          activeChatAbortRef.current.controller.abort();
        }
        showToast(next ? '已闭麦：正在播报已打断，伴看不再主动插嘴（再按一次恢复）' : '已恢复开麦');
      } else if (cmd.type === 'capture_screen_react') {
        void captureScreenReactRef.current('manual');
      } else if (cmd.type === 'toggle_live_watch') {
        toggleLiveWatchRef.current();
      } else if (cmd.type === 'toggle_hands_free_voice') {
        toggleHandsFreeVoiceRef.current();
      }
    });
    return () => {
      unsubGame();
      unsubTray();
    };
  }, [handleGameStatusTransition, broadcastTodayPasswords]);

  useEffect(() => {
    return () => {
      activeChatAbortRef.current?.controller.abort();
      voiceEngine.stopSpeaking();
    };
  }, []);

  // Watch craft timers, idle 10m sleep, late-night 00:00+, and 2h play reminder (F-25, F-42)
  useEffect(() => {
    const ticker = window.setInterval(() => {
      const now = Date.now();

      // 1. Craft timers due check
      setCraftTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.notified && now >= t.endsAt) {
            changed = true;
            const alertLine = `${settings.userTitle}，特勤处收菜时间到！${t.benchName}的「${t.itemName}」完工啦，快去收了续上下一单！`;
            triggerScene('extract_success', { customText: alertLine, appendToChat: true });
            showToast(`收菜提醒：${t.benchName} · ${t.itemName} 已完成！`);
            return { ...t, notified: true };
          }
          return t;
        });
        return changed ? next : prev;
      });

      // 全屏交火 / 一键闭麦时：久玩、深夜提醒只留文字，绝不出声打断听脚步
      const quietNow =
        quickMutedRef.current ||
        (combatQuietActiveRef.current && gameStatus.isForegroundFullscreen);

      // 2. Long play reminder (default >= 120 minutes)
      if (
        gameSessionStartRef.current &&
        !longPlayAlertedRef.current &&
        now - gameSessionStartRef.current >= settings.longPlayReminderMinutes * 60 * 1000
      ) {
        longPlayAlertedRef.current = true;
        triggerScene('long_play', { appendToChat: true, speak: !quietNow });
      }

      // 3. Late-night check (00:00 ~ 04:59, once per night)
      const hour = new Date(now).getHours();
      const today = getTodayDateStr();
      if (hour >= 0 && hour < 5 && lateNightAlertedDateRef.current !== today) {
        lateNightAlertedDateRef.current = today;
        triggerScene('late_night', { appendToChat: true, speak: !quietNow });
      }

      // 4. 10-minute idle sleep (spin dagger / dream)
      if (
        !gameStatus.isForegroundFullscreen &&
        activeScene !== 'idle_sleep' &&
        now - lastActivityRef.current >= 10 * 60 * 1000
      ) {
        triggerScene('idle_sleep', { speak: false });
      }
    }, 2000);

    return () => window.clearInterval(ticker);
  }, [
    settings.userTitle,
    settings.longPlayReminderMinutes,
    gameStatus.isForegroundFullscreen,
    activeScene,
    triggerScene,
    showToast,
  ]);

  // Add craft timer helper
  const handleAddCraftTimer = useCallback(
    (benchName: string, itemName: string, durationMinutes: number) => {
      const now = Date.now();
      const timer: CraftTimer = {
        id: makeId('timer'),
        benchName,
        itemName,
        durationMinutes,
        startedAt: now,
        endsAt: now + Math.round(durationMinutes * 60 * 1000),
        notified: false,
      };
      setCraftTimers((prev) => [timer, ...prev]);
      showToast(`已登记收菜提醒：${benchName} · ${itemName}`);
    },
    [showToast],
  );

  // Send chat message (Hy4 flash / DashScope SSE Streaming + Function Calling + Multimodal Screenshot/Live Screen + Offline Fallback)
  const matchTimelineRef = useRef<Array<{ at: number; note: string }>>([]);
  const naturalTurnsSinceReflectRef = useRef(0);
  const lastReflectAtRef = useRef(0);
  const reflectingRef = useRef(false);

  const handleSendMessage = useCallback(
    async (
      userText: string,
      imageDataUrl?: string,
      options?: {
        visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
        forceVoice?: boolean;
      },
    ): Promise<{ spoke: boolean; silent: boolean }> => {
      lastActivityRef.current = Date.now();
      const today = getTodayDateStr();
      const currentCount = dailyUsage.date === today ? dailyUsage.count : 0;

      const hasEnvQwenForActiveProfile = hasActiveQwenEnvKey(settings.qwenVoiceProfile, envKeyStatus);
      const hasCloudKey = Boolean(
        settings.llmApiKey.trim() ||
          envKeyStatus.hasEnvLlmKey ||
          resolveActiveQwenApiKey(settings) ||
          hasEnvQwenForActiveProfile,
      );
      if (hasCloudKey && currentCount >= settings.dailyMessageLimit) {
        showToast(`已达到今日对话额度上限 (${settings.dailyMessageLimit})，可在设置中调整`);
        return { spoke: false, silent: true };
      }

      const isSyntheticLiveCapture =
        options?.visionMode === 'live_screen' ||
        options?.visionMode === 'live_watch' ||
        options?.visionMode === 'settlement';

      // F-16: Auto-learn long-term user preferences from natural chat (skip synthetic capture prompts)
      let nextSettingsForTurn = settings;
      if (!isSyntheticLiveCapture) {
        const learned = extractLongTermMemoryFromText(userText);
        if (Object.keys(learned.settingsPatch).length > 0) {
          nextSettingsForTurn = { ...settings, ...learned.settingsPatch };
          setSettings(nextSettingsForTurn);
        }
        if (learned.notes.length > 0) {
          setLongTermNotes((prev) => {
            const existingContents = new Set(prev.map((n) => n.content));
            const fresh = learned.notes
              .filter((n) => !existingContents.has(n.content))
              .map((n) => ({ ...n, id: makeId('mem'), createdAt: Date.now() }));
            if (fresh.length > 0) {
              showToast(`小麦记住了：${fresh.map((f) => f.content).join('；')}`);
            }
            return [...fresh, ...prev].slice(0, 20);
          });
        }

        // F-34: Capture unknown slang candidates when opt-in toggle is enabled
        if (settings.collectUnknownSlang) {
          const candidate = detectUnknownSlangCandidate(userText, slangDictionary);
          if (candidate) {
            setUnknownSlangQueue((prev) => {
              const idx = prev.findIndex((item) => item.term === candidate);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], count: copy[idx].count + 1 };
                return copy;
              }
              return [
                { term: candidate, sampleQuery: userText.slice(0, 60), count: 1, firstSeenAt: Date.now() },
                ...prev,
              ].slice(0, 25);
            });
          }
        }
      }

      const isAutoWatch =
        options?.visionMode === 'live_watch' || options?.visionMode === 'settlement';
      const userMsg: ChatMessage = {
        id: makeId('u'),
        role: 'user',
        text: userText,
        imagePreview: imageDataUrl,
        timestamp: Date.now(),
      };
      if (!isAutoWatch) {
        setMessages((prev) => [...prev, userMsg]);
      }
      isSendingRef.current = true;
      setIsSending(true);
      setStreamingText(null);
      setDailyUsage({ date: today, count: currentCount + 1 });

      // 一键闭麦期间：自动伴看的主动插嘴一律不出声（手动发消息仍可文字回复）
      if (isAutoWatch && quickMutedRef.current) {
        return { spoke: false, silent: true };
      }

      const nowMs = Date.now();
      matchTimelineRef.current = matchTimelineRef.current.filter((e) => nowMs - e.at <= 15 * 60 * 1000);
      const currentMatchTimeline = matchTimelineRef.current.map((e) => e.note);
      const hasEnvQwenForTurn = hasActiveQwenEnvKey(
        nextSettingsForTurn.qwenVoiceProfile,
        envKeyStatus,
      );

      const streamSpeaker = voiceEngine.createStreamSpeaker({
        emotion: activeEmotion,
        voiceStyle: SCENE_MATRIX[activeScene]?.voiceStyle,
        settings: nextSettingsForTurn,
        isGameFullscreen: options?.forceVoice ? false : gameStatus.isForegroundFullscreen,
        hasEnvDashscopeKey: hasEnvQwenForTurn,
        hasEnvMinimaxKey: Boolean(envKeyStatus.hasEnvMinimaxKey),
      });
      let streamConsumedLen = 0;
      let streamedEmotion: EmotionId | undefined;
      let streamedAction: ActionId | undefined;
      let streamedNoiseTier: CompanionNoiseTier | undefined;
      let firstSentencePushed = false;
      const inventoryCheck = isAutoWatch && userText.startsWith("【背包复核】");
      const holdForCue = () => inventoryCheck || options?.visionMode === 'settlement' || (nextSettingsForTurn.actionSfxEnabled !== false && !isAutoWatch && !imageDataUrl &&
        (!streamedAction || ["gun_shake", "harmonica", "heal_medkit"].includes(streamedAction) ||
         !!pickCompanionClip(userText) || isGunShakeBanter(userText)));

      const turnAbortController = new AbortController();
      activeChatAbortRef.current?.controller.abort();
      activeChatAbortRef.current = { controller: turnAbortController, isAutoWatch };

      try {
        const reply = await sendHackclawMessage({
          userText,
          imageDataUrl,
          visionMode: options?.visionMode,
          signal: turnAbortController.signal,
          ctx: {
            settings: nextSettingsForTurn,
            hasEnvLlmKey: envKeyStatus.hasEnvLlmKey,
            hasEnvDashscopeKey: hasEnvQwenForTurn,
            activeScene,
            activeEmotion,
            battleMemory,
            longTermNotes,
            passwordBundle: effectivePasswordBundle,
            marketPrices,
            blackSiteProfits,
            gunBuilds: META_GUN_BUILDS,
            slangDictionary,
            streamerQuotes,
            recentMessages: messages,
            matchTimeline: currentMatchTimeline,
            matchArchive,
            onCreateCraftTimer: handleAddCraftTimer,
            isGameForeground: Boolean(
              gameStatus.isRunning && (gameStatus.isForeground ?? gameStatus.isForegroundFullscreen),
            ),
            isGameFullscreen: gameStatus.isForegroundFullscreen,
          },
          onTtsDisabled: () => {
            // 协议里 need_tts 在 text 之后：发现不需要播报就立刻打断已抢播的首句
            streamSpeaker.cancel();
            voiceEngine.stopSpeaking();
          },
          onStreamReset: () => {
            streamConsumedLen = 0;
            firstSentencePushed = false;
          },
          onFirstSentence: (sentence, meta) => {
            // 首句抢播：不等整段 JSON 吐完，先把第一句送进 TTS 队列
            if (
              turnAbortController.signal.aborted ||
              holdForCue() ||
              firstSentencePushed ||
              streamConsumedLen >= meta.nextConsumed ||
              quickMutedRef.current
            ) {
              return;
            }
            if (isAutoWatch && isPassiveUnreadableReply(sentence)) return;
            firstSentencePushed = true;
            streamConsumedLen = Math.max(streamConsumedLen, meta.nextConsumed);
            voiceEngine.recordFirstChunkLatency(meta.elapsedMs);
            const chunkEmotion =
              meta.emotion ?? streamedEmotion ?? inferEmotionFromPartialText(sentence, activeEmotion);
            streamSpeaker.pushChunk(sentence, chunkEmotion, undefined, meta.noiseTier);
          },
          onPartialText: (partial, meta) => {
            if (turnAbortController.signal.aborted) return;
            if (meta?.emotion && meta.emotion !== streamedEmotion) {
              streamedEmotion = meta.emotion;
              setActiveEmotion(meta.emotion);
            }
            if (meta?.actionId && meta.actionId !== streamedAction) {
              streamedAction = meta.actionId;
              if (!['hug_red_loot', 'rat_crouch', "swipe_card", "overweight_waddle", "drop_bag_sprint", 'gun_shake', 'harmonica', 'heal_medkit'].includes(meta.actionId)) setActiveAction(meta.actionId);
            }
            if (meta?.noiseTier) streamedNoiseTier = meta.noiseTier;
            if (partial) {
              if (isAutoWatch && isPassiveUnreadableReply(partial)) {
                setStreamingText('');
                return;
              }
              setStreamingText(stripSpeechPerformanceTagsForDisplay(partial, true));
              if (holdForCue() || quickMutedRef.current) return;
              while (true) {
                const next = extractNextStreamableSentence(partial, streamConsumedLen);
                if (!next) break;
                streamConsumedLen = next.nextConsumed;
                if (isAutoWatch && isPassiveUnreadableReply(next.sentence)) {
                  continue;
                }
                firstSentencePushed = true;
                const chunkEmotion =
                  streamedEmotion ?? inferEmotionFromPartialText(next.sentence, activeEmotion);
                streamSpeaker.pushChunk(
                  next.sentence,
                  chunkEmotion,
                  undefined,
                  streamedNoiseTier,
                );
              }
            }
          },
        });

        if (turnAbortController.signal.aborted) {
          streamSpeaker.cancel();
          return { spoke: false, silent: true };
        }

        if (inventoryCheck && (reply.isDemo || reply.battle_outcome !== "red_loot")) {
          streamSpeaker.cancel();
          setActiveAction("wave");
          setActiveEmotion("quiet");
          return { spoke: false, silent: true };
        }
        if (reply.silent || reply.need_tts === false || (!reply.text.trim() && !reply.need_tts)) {
          streamSpeaker.cancel();
          setActiveEmotion(reply.emotion || 'quiet');
          setActiveAction(reply.action_id === 'jiahao_shake' || ['hug_red_loot', 'rat_crouch', "swipe_card", "overweight_waddle", "drop_bag_sprint", 'gun_shake', 'harmonica', 'heal_medkit'].includes(reply.action_id) ? 'wave' : reply.action_id || 'headphones');
          return { spoke: false, silent: true };
        }

        let nextScene = reply.scene_id ?? activeScene;
        let nextEmotion = reply.emotion;
        let nextAction: ActionId | "jiahao_shake" = reply.action_id;
        const lootSignalText = [reply.match_detail?.redLootItem, reply.text,
          ...Object.values(reply.match_detail ?? {}).filter(v => typeof v === "string")].join(" ");
        const positiveOutcome = reply.battle_outcome === "red_loot" || reply.battle_outcome === "extract_success";

        const displayText = stripSpeechPerformanceTagsForDisplay(reply.text) || reply.text.trim();
        let archivedRecordForReflect: StructuredMatchRecord | null = null;
        if (reply.battle_outcome) {
          const outcome = reply.battle_outcome;
          if (outcome === "red_loot" && !reply.isDemo && !settings.ttsMuted && !quickMutedRef.current) {
            voiceEngine.playRedLootChime(settings.ttsVolume);
          }
          const recordedScene = recordBattleOutcome(outcome);
          nextScene = recordedScene;
          if (recordedScene === 'loss_streak') {
            nextEmotion = 'worried';
            nextAction = 'pass_water';
          } else if (outcome === "red_loot" && /非洲之心|海洋之泪/.test(lootSignalText)) {
            nextAction = "hug_red_loot";
          } else if (positiveOutcome && /非洲之心|海洋之泪|大红|爽吃|肥肥|红皮|起飞/.test(lootSignalText)) {
            nextAction = "jiahao_shake";
          } else if (outcome === "red_loot") {
            nextAction = nextAction === "takeoff" ? "takeoff" : "cheer_coins";
          }
          const detail = extractMatchDetailFallback(displayText, reply.match_detail);
          const recordTs = Date.now();
          const newRecord: StructuredMatchRecord = {
            id: makeId('raid'),
            date: today,
            outcome,
            ...detail,
            summary: displayText.replace(/\s+/g, ' ').trim().slice(0, 60),
            timestamp: recordTs,
          };
          archivedRecordForReflect = newRecord;
          setMatchArchive((prev) => {
            const dup = prev.find(
              (r) =>
                r.outcome === outcome &&
                (r.mapName || '') === (detail.mapName || '') &&
                recordTs - r.timestamp <= 25_000,
            );
            if (dup) return prev;
            return [newRecord, ...prev].slice(0, 60);
          });
          const outcomeLabels: Record<NonNullable<typeof reply.battle_outcome>, string> = {
            extract_success: '撤离成功',
            red_loot: '出大红',
            kia: '阵亡',
            heavy_loss: '亏麻了',
          };
          showToast(
            `已自动将「${outcomeLabels[reply.battle_outcome]}${detail.mapName ? `·${detail.mapName}` : ''}」记入今日战况`,
          );
        }

        if (
          reply.battle_outcome === 'extract_success' ||
          reply.battle_outcome === 'kia' ||
          reply.battle_outcome === 'heavy_loss'
        ) {
          matchTimelineRef.current = [];
        } else if (imageDataUrl && displayText.trim()) {
          const d = new Date();
          const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          const compact = displayText.replace(/\s+/g, ' ').trim().slice(0, 42);
          matchTimelineRef.current = [
            ...matchTimelineRef.current.slice(-4),
            { at: Date.now(), note: `${hhmm} ${compact}` },
          ];
        }

        setActiveScene(nextScene);
        setActiveEmotion(nextEmotion);
        const newClip = nextAction === "hug_red_loot" || nextAction === "rat_crouch" ||
          nextAction === "swipe_card" || nextAction === "overweight_waddle" || nextAction === "drop_bag_sprint" ? nextAction : null;
        const special = newClip ?? (reply.battle_outcome || isAutoWatch || imageDataUrl ? null : pickCompanionClip(userText, displayText, nextAction));
        if (nextAction === 'harmonica' || nextAction === 'heal_medkit') nextAction = 'wave';
        const canCelebrate = nextScene !== "loss_streak" && (!reply.battle_outcome || positiveOutcome);
        const shake = !special && canCelebrate && (nextAction === "jiahao_shake" || nextAction === "gun_shake" ||
          (!reply.battle_outcome && reply.noise_tier !== "S1_combat_brief" &&
           !["worried", "sad", "empathetic", "quiet"].includes(nextEmotion) && isGunShakeBanter(userText + " " + displayText)));
        const jiahao = shake && nextAction === "jiahao_shake";
        const pose: ActionId = special ?? (nextAction === "jiahao_shake" || nextAction === "gun_shake"
          ? (shake ? "gun_shake" : "wave") : nextAction);
        setActiveAction(special || shake ? "wave" : pose);
        const ts = Date.now();
        if (special) {
          setExternalInteraction({ id: ts, interaction: special, durationMs: timedClips[special] });
        } else if (shake) {
          setExternalInteraction({ id: ts, interaction: jiahao ? "jiahao_shake" : "gun_shake",
            durationMs: jiahao ? 3600 : timedClips.gun_shake });
        }
        if ((!special || newClip) && canCelebrate && (positiveOutcome || !imageDataUrl)) {
          const signal = positiveOutcome ? lootSignalText : lootSignalText + " " + userText;
          if (/纵横棋盘|国际象棋|纵横/.test(signal)) {
            if (!shake) setExternalInteraction({ id: ts, interaction: "show_chess", durationMs: 4200 });
            setExternalFloatingTag({ id: ts, text: "出纵横棋盘啦! ♟️" });
          } else if (/复苏呼吸机|呼吸机/.test(signal)) {
            if (!shake) setExternalInteraction({ id: ts, interaction: "show_ventilator", durationMs: 4200 });
            setExternalFloatingTag({ id: ts, text: "出复苏呼吸机啦! 🏥" });
          } else if (positiveOutcome && /非洲之心/.test(signal)) {
            setExternalFloatingTag({ id: ts, text: "💎 出非洲之心啦!!" });
          } else if (positiveOutcome && /海洋之泪/.test(signal)) {
            setExternalFloatingTag({ id: ts, text: "💧 出海洋之泪啦!!" });
          }
        }

        const botMsg: ChatMessage = {
          id: makeId('a'),
          role: 'assistant',
          text: displayText,
          ...(reply.text !== displayText ? { ttsText: reply.text } : {}),
          emotion: nextEmotion,
          actionId: pose,
          noiseTier: reply.noise_tier ?? streamedNoiseTier,
          interactionId: jiahao ? "jiahao_shake" : undefined,
          sceneId: nextScene,
          toolUsed: reply.toolUsed,
          isDemo: reply.isDemo,
          timestamp: Date.now(),
        };
        setMessages((prev) => (isAutoWatch ? [...prev, userMsg, botMsg] : [...prev, botMsg]));

        const isRaidSettled =
          reply.battle_outcome === 'extract_success' ||
          reply.battle_outcome === 'kia' ||
          reply.battle_outcome === 'heavy_loss';
        if (!isSyntheticLiveCapture && !reply.isDemo) {
          naturalTurnsSinceReflectRef.current += 1;
        }
        const reflectNow = Date.now();
        if (
          hasCloudKey &&
          !reply.isDemo &&
          !reflectingRef.current &&
          reflectNow - lastReflectAtRef.current >= 90_000 &&
          (isRaidSettled || naturalTurnsSinceReflectRef.current >= 8)
        ) {
          const triggerReason: 'raid_settled' | 'chat_interval' = isRaidSettled
            ? 'raid_settled'
            : 'chat_interval';
          naturalTurnsSinceReflectRef.current = 0;
          lastReflectAtRef.current = reflectNow;
          reflectingRef.current = true;
          const nextArchiveSnapshot = archivedRecordForReflect
            ? [archivedRecordForReflect, ...matchArchive].slice(0, 60)
            : matchArchive;
          const recentSnapshot = [...messages, userMsg, botMsg].slice(-12);
          void reflectLongTermMemory({
            settings: nextSettingsForTurn,
            hasEnvLlmKey: envKeyStatus.hasEnvLlmKey,
            hasEnvDashscopeKey: hasEnvQwenForTurn,
            recentMessages: recentSnapshot,
            existingNotes: longTermNotes,
            battleMemory,
            matchArchive: nextArchiveSnapshot,
            triggerReason,
          })
            .then((distilled) => {
              if (!distilled || distilled.length === 0) return;
              setLongTermNotes((prev) => {
                const { merged, added } = mergeLongTermMemoryNotes(prev, distilled, 20);
                if (added.length > 0) {
                  showToast(`小麦总结了长期记忆：${added.map((a) => a.content).join('；')}`);
                }
                return merged;
              });
            })
            .catch(() => {
              // reflectLongTermMemory logs warnings internally
            })
            .finally(() => {
              reflectingRef.current = false;
            });
        }

        if (reply.need_tts && !turnAbortController.signal.aborted) {
          const cue = special || (shake ? "gun_shake" : null);
          if (cue && !streamConsumedLen) {
            const completed = await voiceEngine.playActionCue(cue, nextSettingsForTurn,
              !options?.forceVoice && gameStatus.isForegroundFullscreen).catch(() => undefined);
            if (completed === false || quickMutedRef.current || turnAbortController.signal.aborted) {
              streamSpeaker.cancel();
            }
          }
          if (!turnAbortController.signal.aborted) {
            void streamSpeaker
              .finish(
                reply.text,
                streamConsumedLen,
                nextEmotion,
                SCENE_MATRIX[nextScene]?.voiceStyle,
                reply.noise_tier ?? streamedNoiseTier,
              )
              .then((res) => {
                if (res.trippedCircuit) {
                  const ttsLabel =
                    (nextSettingsForTurn.ttsProvider ?? 'minimax') === 'minimax'
                      ? 'MiniMax 语音'
                      : '千问语音';
                  showToast(
                    res.mode === 'browser_tts'
                      ? `${ttsLabel}额度已用完或受限，已自动熔断停止调用，并切至免费本地语音`
                      : `${ttsLabel}已自动熔断（停止继续请求）：${res.error || '请检查额度/Key'}`,
                  );
                }
              });
          } else {
            streamSpeaker.cancel();
          }
        } else {
          streamSpeaker.cancel();
        }
        return { spoke: true, silent: false };
      } catch (err) {
        streamSpeaker.cancel();
        throw err;
      } finally {
        if (activeChatAbortRef.current?.controller === turnAbortController) {
          activeChatAbortRef.current = null;
        }
        setStreamingText(null);
        isSendingRef.current = false;
        setIsSending(false);
      }
    },
    [
      dailyUsage,
      settings,
      envKeyStatus,
      gameStatus.isForegroundFullscreen,
      activeScene,
      activeEmotion,
      battleMemory,
      matchArchive,
      longTermNotes,
      effectivePasswordBundle,
      marketPrices,
      blackSiteProfits,
      slangDictionary,
      streamerQuotes,
      messages,
      handleAddCraftTimer,
      recordBattleOutcome,
      showToast,
    ],
  );

  const [externalFloatingTag, setExternalFloatingTag] = useState<{ id: number; text: string } | null>(null);
  const [externalInteraction, setExternalInteraction] = useState<{
    id: number;
    interaction: PetInteractionAnim;
    durationMs?: number;
  } | null>(null);

  const handleFastReflex = useCallback(
    (kind: 'red_loot_flash' | 'low_hp_danger') => {
      if (kind === 'red_loot_flash') {
        if (settings.llmApiKey.trim() || envKeyStatus.hasEnvLlmKey || resolveActiveQwenApiKey(settings) ||
            hasActiveQwenEnvKey(settings.qwenVoiceProfile, envKeyStatus)) {
          setActiveEmotion("expectant");
          setActiveAction("decode");
          setExternalFloatingTag({ id: Date.now(), text: "🔍 盯紧背包…" });
          return;
        }
        const line = '出大红啦！！快往安全箱塞！';
        setActiveScene('red_loot');
        setActiveEmotion('ecstatic');
        setActiveAction('takeoff');
        setExternalFloatingTag({ id: Date.now(), text: '🔴 出红预警!' });
        void speakLine(line, 'ecstatic', SCENE_MATRIX.red_loot?.voiceStyle, true, true);
      } else {
        setActiveEmotion('worried');
        setActiveAction('hold_head');
        setExternalFloatingTag({ id: Date.now(), text: '⚠️ 残血掩体!' });
      }
    },
    [speakLine, settings, envKeyStatus],
  );

  const handleBargeIn = useCallback(() => {
    activeChatAbortRef.current?.controller.abort();
    voiceEngine.stopSpeaking();
    setActiveEmotion('energetic');
    setActiveAction('wave');
    setExternalFloatingTag({ id: Date.now(), text: '🎙️ 听你说…' });
  }, []);

  const lastCheekSpeakAtRef = useRef(0);
  const handleCheekPinch = useCallback(() => {
    const line = `呀、别老捏人家脸啦${settings.userTitle}，再捏真的要变圆了！`;
    setActiveEmotion('happy');
    const now = Date.now();
    if (now - lastCheekSpeakAtRef.current >= 8000) {
      lastCheekSpeakAtRef.current = now;
      void speakLine(line, 'happy', '娇俏羞怯', true, false);
    }
  }, [settings.userTitle, speakLine]);

  const handleDropImageOnPet = useCallback(
    (dataUrl: string, _fileName: string) => {
      if (isSendingRef.current) {
        showToast('小麦正忙着上一条回复，稍等两秒再拖图给我呀～');
        return;
      }
      setActiveEmotion('expectant');
      setExternalFloatingTag({ id: Date.now(), text: '👀 正在看图…' });
      void handleSendMessage(
        '快看看我直接拖到你身上的这张图！如果是《三角洲行动》的结算、仓库、出红或对局截图，帮我锐评一下值不值、赚了还是亏了；如果是别的图，就用可爱又懂梗的语气夸夸或吐槽我～',
        dataUrl,
        { visionMode: 'screenshot', forceVoice: true },
      );
    },
    [handleSendMessage, showToast],
  );

  const handleDrawFortune = useCallback(
    (fortune: DailyLootFortune) => {
      setActiveEmotion(fortune.emotion);
      setActiveAction(fortune.emotion === 'ecstatic' ? 'takeoff' : 'wave');
      void speakLine(fortune.line, fortune.emotion, '俏皮玄学', true, false);
    },
    [speakLine],
  );

  const {
    isCapturingScreen,
    liveWatchEnabled,
    combatQuietActive,
    handleCaptureScreenReact,
    handleToggleLiveWatch,
    captureScreenReactRef,
    toggleLiveWatchRef,
  } = useLiveScreenWatch({
    hydrated,
    inElectron,
    settings,
    envKeyStatus,
    gameStatus,
    dailyUsage,
    isSendingRef,
    handleSendMessage,
    onFastReflexEvent: handleFastReflex,
    quickMuted,
    setActiveAction,
    setDrawerOpen,
    setDrawerTab,
    showToast,
  });
  combatQuietActiveRef.current = combatQuietActive;

  const {
    handsFreeEnabled,
    handsFreeStatus,
    handleToggleHandsFreeVoice,
    toggleHandsFreeVoiceRef,
  } = useHandsFreeVoice({
    hydrated,
    inElectron,
    settings,
    envKeyStatus,
    combatQuietActive,
    isSending,
    isSendingRef,
    handleSendMessage,
    onBargeIn: handleBargeIn,
    setDrawerOpen,
    setDrawerTab,
    showToast,
  });

  // Manual battle report buttons (F-41 + F-15 short-term memory + >=3 consecutive deaths trigger)
  const handleBattleReport = useCallback(
    (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss') => {
      lastActivityRef.current = Date.now();
      const finalScene = recordBattleOutcome(type);
      triggerScene(finalScene, { appendToChat: true });
      const now = Date.now();
      const today = getTodayDateStr();
      setMatchArchive((prev) => {
        const dup = prev.find(
          (r) => r.outcome === type && !r.mapName && now - r.timestamp <= 25_000,
        );
        if (dup) return prev;
        const entry: StructuredMatchRecord = {
          id: makeId('raid'),
          date: today,
          outcome: type,
          mapName: undefined,
          timestamp: now,
        };
        return [entry, ...prev].slice(0, 60);
      });
    },
    [recordBattleOutcome, triggerScene],
  );

  const handleSaveManualPassword = useCallback(
    (mapName: string, password: string) => {
      const nowIso = new Date().toISOString();
      setManualPasswords((prev) => ({
        ...prev,
        [mapName]: { password, updatedAt: nowIso },
      }));
      showToast(`已保存 ${mapName} 人工兜底密码：${password}`);
      triggerScene('password_update', {
        customText: `收到！已把 ${mapName} 的人工核实密码 ${password} 写进破译器啦～`,
        appendToChat: true,
      });
    },
    [showToast, triggerScene],
  );

  const handleClearManualPasswords = useCallback(() => {
    setManualPasswords({});
    showToast('已清除人工兜底密码，已恢复自动多源拉取结果');
  }, [showToast]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.ttsVoiceId !== undefined && patch.customVoiceId === undefined && !patch.ttsModel) {
          next.customVoiceId = inferTargetModelFromCustomVoiceId(patch.ttsVoiceId) ? patch.ttsVoiceId : "";
        }
        if (!next.ttsVoiceId.trim()) next.ttsVoiceId = normalizeTtsVoiceForModel("", next.ttsModel);
        if (typeof patch.clickThrough === 'boolean') {
          runtimeBridge.setManualClickThrough(patch.clickThrough);
        }
        if (typeof patch.autoLaunch === 'boolean') {
          runtimeBridge.setAutoLaunch(patch.autoLaunch);
        }
        if (patch.ttsMuted) {
          voiceEngine.stopSpeaking();
        }
        if (
          patch.ttsProvider !== undefined ||
          patch.minimaxApiKey !== undefined ||
          patch.minimaxBaseUrl !== undefined ||
          patch.minimaxModel !== undefined ||
          patch.minimaxVoiceId !== undefined ||
          patch.qwenVoiceProfile !== undefined ||
          patch.dashscopeApiKey !== undefined ||
          patch.dashscopeTokenPlanApiKey !== undefined ||
          patch.dashscopeRegion !== undefined ||
          patch.dashscopeCustomUrl !== undefined ||
          patch.ttsWsUrl !== undefined ||
          patch.ttsModel !== undefined ||
          patch.ttsVoiceId !== undefined ||
          patch.asrModel !== undefined
        ) {
          voiceEngine.resetQwenCircuit();
        }
        return next;
      });
    },
    [],
  );

  const handleAskExplainSlang = useCallback(
    (term: string) => {
      setDrawerTab('chat');
      handleSendMessage(`什么是${term}？`);
    },
    [handleSendMessage],
  );

  const handleAddCustomSlang = useCallback(
    (entry: Omit<SlangEntry, 'id' | 'isCustom'>) => {
      const created: SlangEntry = {
        ...entry,
        id: makeId('slang'),
        isCustom: true,
      };
      setCustomSlang((prev) => [created, ...prev]);
      showToast(`已入库新黑话：「${created.term}」`);
    },
    [showToast],
  );

  const handlePerformStreamerQuote = useCallback(
    (entry: StreamerQuoteEntry) => {
      lastActivityRef.current = Date.now();
      const text = renderQuoteDelivery(entry, settings.userTitle);
      const sceneId = entry.sceneTags[0] ?? 'extract_success';
      setActiveScene(sceneId);
      setActiveEmotion(entry.emotion);
      setActiveAction(entry.actionId);
      setMessages((prev) => [
        ...prev,
        {
          id: makeId('quote'),
          role: 'assistant',
          text,
          emotion: entry.emotion,
          actionId: entry.actionId,
          sceneId,
          toolUsed: ['lookup_streamer_quote'],
          timestamp: Date.now(),
        },
      ]);
      speakLine(text, entry.emotion, SCENE_MATRIX[sceneId]?.voiceStyle, false);
    },
    [settings.userTitle, speakLine],
  );

  const handleAskExplainQuote = useCallback(
    (entry: StreamerQuoteEntry) => {
      setDrawerTab('chat');
      handleSendMessage(`「${entry.quote}」是什么梗？出自哪里？`);
    },
    [handleSendMessage],
  );

  const handleAddCustomQuote = useCallback(
    (entry: Omit<StreamerQuoteEntry, 'id' | 'isCustom'>) => {
      const created: StreamerQuoteEntry = {
        ...entry,
        id: makeId('quote'),
        isCustom: true,
      };
      setCustomStreamerQuotes((prev) => [created, ...prev]);
      showToast(`已收录「${created.streamer}」名台词：「${created.quote}」`);
    },
    [showToast],
  );

  const handleDeleteCustomQuote = useCallback(
    (id: string) => {
      setCustomStreamerQuotes((prev) => prev.filter((q) => q.id !== id));
      showToast('已删除自定义主播名台词');
    },
    [showToast],
  );

  const handleClearAllLocalData = useCallback(async () => {
    await runtimeBridge.storageClear([...Object.values(STORAGE_KEYS), 'bond_progress']);
    await runtimeBridge.audioCacheClear();
    setSettings(DEFAULT_SETTINGS);
    clearAllBattleMemory();
    setMatchArchive([]);
    setLongTermNotes([]);
    setUnknownSlangQueue([]);
    setPetPosition(null);
    setCraftTimers([]);
    setCustomSlang([]);
    setCustomStreamerQuotes([]);
    setManualPasswords({});
    setDailyUsage({ date: getTodayDateStr(), count: 0 });
    const greet = pickSceneLine('greeting', DEFAULT_SETTINGS.toxicLevel, DEFAULT_SETTINGS.userTitle, 0);
    setMessages([
      {
        id: makeId('msg'),
        role: 'assistant',
        text: greet,
        emotion: 'energetic',
        actionId: 'wave',
        sceneId: 'greeting',
        timestamp: Date.now(),
      },
    ]);
    showToast('已彻底清空本机聊天记录、战况记忆、缓存和配置');
  }, [clearAllBattleMemory, showToast]);

  return (
    <div className="stage-root">
      {/* Web-Preview-Only Simulation Bar & Desktop Backdrop Hint */}
      {!inElectron && (
        <>
          <PreviewToolbar
            activeScene={activeScene}
            gameStatus={gameStatus}
            settings={settings}
            drawerOpen={drawerOpen}
            onTriggerScene={(sceneId) => triggerScene(sceneId, { appendToChat: false })}
            onChangeOutfit={() => {
              handleUpdateSettings({ outfit: 'ai_unified' });
              showToast('当前外观：麦小鼠萌化版');
            }}
            onChangeAvatarMode={(avatarMode) => {
              handleUpdateSettings({ avatarMode });
              showToast(
                avatarMode === 'photo_scene'
                  ? '已切换至「2D 写真差分立绘」模式'
                  : '已切换至「2D 手绘骨骼（按照片重绘）」模式',
              );
            }}
            onToggleSimGame={() => {
              const nextRunning = !gameStatus.isRunning;
              handleGameStatusTransition({
                isRunning: nextRunning,
                isForegroundFullscreen: nextRunning ? gameStatus.isForegroundFullscreen : false,
                processName: nextRunning ? 'DeltaForceClient-Win64-Shipping.exe' : null,
                checkedAt: Date.now(),
                mode: 'web-simulation',
              });
            }}
            onToggleSimFullscreen={() => {
              const nextFs = !gameStatus.isForegroundFullscreen;
              handleGameStatusTransition({
                isRunning: nextFs ? true : gameStatus.isRunning,
                isForegroundFullscreen: nextFs,
                processName: 'DeltaForceClient-Win64-Shipping.exe',
                checkedAt: Date.now(),
                mode: 'web-simulation',
              });
            }}
            onToggleClickThrough={() =>
              handleUpdateSettings({ clickThrough: !settings.clickThrough })
            }
            onToggleDrawer={() => setDrawerOpen((v) => !v)}
          />

          {!drawerOpen && (
            <div className="desktop-watermark">
              <h1>
                <span>「骇爪小麦」三角洲桌宠助手</span>
                <span className="watermark-tag">v0.2 · 粉丝二创</span>
              </h1>
              <p>
                当前为 Web 桌面预览舞台：可直接拖拽右下角小麦、拖至屏幕边缘贴边隐藏、连续快戳触发彩蛋，或用顶部工具栏测试全部 14 个场景、3 套造型皮肤与游戏免打扰状态。在 Windows 下运行{' '}
                <span className="mono">npm run dev:electron</span> 或{' '}
                <span className="mono">npm run package:win</span> 即可作为透明置顶桌面宠运行。
              </p>
            </div>
          )}
        </>
      )}

      {/* Companion Tactical Drawer */}
      {drawerOpen && (
        <React.Suspense fallback={null}>
          <CompanionDrawer
            activeTab={drawerTab}
            onChangeTab={setDrawerTab}
            onClose={() => setDrawerOpen(false)}
            messages={messages}
            battleMemory={battleMemory}
            battleHistory={battleHistory}
            matchArchive={matchArchive}
            longTermNotes={longTermNotes}
            unknownSlangQueue={unknownSlangQueue}
            settings={settings}
            envKeyStatus={envKeyStatus}
            isSending={isSending}
            isCapturingScreen={isCapturingScreen}
            liveWatchEnabled={liveWatchEnabled}
            combatQuietActive={combatQuietActive}
            handsFreeEnabled={handsFreeEnabled}
            handsFreeStatus={handsFreeStatus}
            streamingText={streamingText}
            prewarmState={prewarmState}
            dailyMessageCount={dailyUsage.date === getTodayDateStr() ? dailyUsage.count : 0}
            passwordBundle={effectivePasswordBundle}
            isFetchingPasswords={isFetchingPasswords}
            marketPrices={marketPrices}
            blackSiteProfits={blackSiteProfits}
            gunBuilds={META_GUN_BUILDS}
            craftTimers={craftTimers}
            slangDictionary={slangDictionary}
            streamerQuotes={streamerQuotes}
            onSendMessage={handleSendMessage}
            onBattleReport={handleBattleReport}
            onCaptureScreenReact={() => void handleCaptureScreenReact('manual')}
            onToggleLiveWatch={handleToggleLiveWatch}
            onToggleHandsFreeVoice={handleToggleHandsFreeVoice}
            onReplayMessageVoice={(msg) =>
              speakLine(msg.ttsText || msg.text, msg.emotion || 'energetic', undefined, false)
            }
            onRefreshPasswords={() => refreshPasswords('manual')}
            onSaveManualPassword={handleSaveManualPassword}
            onClearManualPasswords={handleClearManualPasswords}
            onAddCraftTimer={handleAddCraftTimer}
            onDeleteCraftTimer={(id) =>
              setCraftTimers((prev) => prev.filter((t) => t.id !== id))
            }
            onTriggerSeasonEvent={(ann: GameAnnouncement) =>
              triggerScene('season_event', {
                customText: `情报播报【${ann.tag}】：${ann.title}——${ann.summary}`,
                appendToChat: true,
              })
            }
            onAskExplainSlang={handleAskExplainSlang}
            onAddCustomSlang={handleAddCustomSlang}
            onPerformStreamerQuote={handlePerformStreamerQuote}
            onAskExplainQuote={handleAskExplainQuote}
            onAddCustomQuote={handleAddCustomQuote}
            onDeleteCustomQuote={handleDeleteCustomQuote}
            onDismissUnknownSlang={(term) =>
              setUnknownSlangQueue((prev) => prev.filter((item) => item.term !== term))
            }
            onAddLongTermNote={(content) => {
              setLongTermNotes((prev) => [
                { id: makeId('mem'), category: 'note' as const, content, createdAt: Date.now() },
                ...prev,
              ].slice(0, 20));
              showToast(`已写入长期记忆：「${content}」`);
            }}
            onDeleteLongTermNote={(id) =>
              setLongTermNotes((prev) => prev.filter((n) => n.id !== id))
            }
            onResetBattleMemory={() => {
              resetBattleMemory();
              showToast('今日战况记忆已重置');
            }}
            onUpdateSettings={handleUpdateSettings}
            onTestVoice={async (override) => {
              const effectiveSettings = override ? { ...settings, ...override } : settings;
              const isMinimax = (effectiveSettings.ttsProvider ?? 'minimax') === 'minimax';
              const profileCfg =
                QWEN_VOICE_PROFILES[effectiveSettings.qwenVoiceProfile || 'train_30_plan'];
              voiceEngine.resetQwenCircuit();
              const sample = "哟，又穿五套去普坝给人精准扶贫呢？";
              const res = await voiceEngine.speak({
                text: sample,
                emotion: "smug",
                voiceStyle: "嘴角带笑，轻轻调侃",
                cacheable: false,
                settings: effectiveSettings,
              });
              if (res.error) {
                showToast(`试听提示（${isMinimax ? 'MiniMax' : profileCfg.shortLabel}）：${res.error}`);
              } else if (res.mode === 'minimax_live' || res.mode === 'minimax_cached') {
                showToast(
                  `MiniMax 语音 (${effectiveSettings.minimaxModel || 'speech-2.8-hd'} · ${effectiveSettings.minimaxVoiceId || 'Chinese (Mandarin)_Crisp_Girl'}) 试听播放中`,
                );
              } else if (res.mode === 'qwen_live' || res.mode === 'qwen_cached') {
                showToast(
                  `[${profileCfg.shortLabel}] 千问真音色 (${effectiveSettings.ttsModel} · ${effectiveSettings.ttsVoiceId}) 试听播放中`,
                );
              } else if (res.mode === 'browser_tts') {
                showToast('已使用本地免费语音（Windows/浏览器女声）播报');
              } else if (res.mode === 'muted') {
                showToast('当前处于静音状态，请先取消静音');
              } else if (isMinimax) {
                showToast(
                  '未填写「MiniMax API Key」（或 .env.local 的 MINIMAX_API_KEY），已触发口型演示（填 Key 或开启本地语音可出声）',
                );
              } else {
                const keyBoxLabel =
                  profileCfg.id === 'train_30_plan'
                    ? '「3.0 套餐 API Key (sk-sp-...)」'
                    : '「3.1 按量 API Key (sk-ws-...)」';
                showToast(
                  `未填写${keyBoxLabel}，已触发口型演示（填 Key 或开启本地语音可出声）`,
                );
              }
            }}
            onPrewarmVoices={async () => {
              if (prewarmState.running) return;
              voiceEngine.resetQwenCircuit();
              setPrewarmState({ running: true, done: 0, total: 5, summary: '正在后台预合成高频场景语音…' });
              showToast('正在后台预合成 5 条高频场景语音……');
              try {
                const res = await voiceEngine.prewarmCorePresets(settings, (p) => {
                  setPrewarmState({
                    running: true,
                    done: p.done,
                    total: p.total,
                    summary: `预热进度 ${p.done}/${p.total}（新合成 ${p.warmed}，已命中 ${p.skipped}）…`,
                  });
                });
                if (res.failed > 0 && res.warmed === 0 && res.skipped === 0) {
                  const keyHint =
                    (settings.ttsProvider ?? 'minimax') === 'minimax'
                      ? 'MiniMax API Key'
                      : '千问 DashScope API Key';
                  const msg = res.lastError
                    ? `预热已中止：${res.lastError}`
                    : `预热失败：请先配置${keyHint}或检查网络`;
                  setPrewarmState({ running: false, done: 0, total: 5, summary: msg });
                  showToast(msg);
                } else {
                  const msg = `✓ 高频语音预热完成：新缓存 ${res.warmed} 条，已命中 ${res.skipped} 条${res.failed ? `，失败 ${res.failed} 条` : ''}（触发即 0ms 秒播）`;
                  setPrewarmState({ running: false, done: 5, total: 5, summary: msg });
                  showToast(msg);
                }
              } catch (err) {
                const reason = err instanceof Error ? err.message : String(err);
                const msg = `预热异常：${reason}`;
                setPrewarmState({ running: false, done: 0, total: 5, summary: msg });
                showToast(msg);
              }
            }}
            onClearAudioCache={async () => {
              const count = await runtimeBridge.audioCacheClear();
              setPrewarmState({ running: false, done: 0, total: 5, summary: undefined });
              showToast(`已清理 ${count} 条本地预合成语音缓存`);
            }}
            onClearAllLocalData={handleClearAllLocalData}
            onNotify={showToast}
          />
        </React.Suspense>
      )}

      {/* Draggable / Scalable / Edge-Snapping Desktop Pet */}
      <PetShell
        sceneId={activeScene}
        emotion={activeEmotion}
        actionId={activeAction}
        settings={settings}
        savedPosition={petPosition}
        isGameFullscreen={gameStatus.isForegroundFullscreen}
        liveWatchEnabled={liveWatchEnabled}
        combatQuietActive={combatQuietActive}
        handsFreeStatus={handsFreeStatus}
        externalTag={externalFloatingTag}
        externalInteraction={externalInteraction}
        isCapturingScreen={isCapturingScreen}
        drawerOpen={drawerOpen}
        onPositionChange={(nextPos) => setPetPosition(nextPos)}
        onPokeSpam={() => {
          triggerScene('poked', { appendToChat: true });
        }}
        onPetHeadpat={() => {
          setActiveEmotion('happy');
          setActiveAction('wave');
        }}
        onCheekPinch={handleCheekPinch}
        onDropImageFile={handleDropImageOnPet}
        onDrawFortune={handleDrawFortune}
        onFeedRedLoot={() => {
          triggerScene('red_loot', {
            customText: `哇哇哇谢谢${settings.userTitle}投喂的大红！金条呼吸机非洲之心全抱怀里啦，金图纸一个宝贝！`,
            appendToChat: true,
          });
        }}
        onTeaHeal={() => {
          triggerScene('long_play', {
            customText: `${settings.userTitle}辛苦啦，先喝口小麦泡的温热绿茶回回血，稳住心态下把必肥肥得吃！`,
            appendToChat: true,
          });
        }}
        onToggleClickThrough={() => {
          const next = !settings.clickThrough;
          handleUpdateSettings({ clickThrough: next });
          showToast(
            next
              ? '已开启透明防误触穿透（按 Alt+Shift+X 或托盘菜单随时恢复）'
              : '已恢复桌宠正常点击互动',
          );
        }}
        onOpenDrawer={(tab) => {
          setDrawerOpen(true);
          if (tab) setDrawerTab(tab);
        }}
        onCaptureScreenReact={() => void handleCaptureScreenReact('manual')}
        onToggleHandsFreeVoice={handleToggleHandsFreeVoice}
        onToggleMute={() => {
          const nextMuted = !settings.ttsMuted;
          handleUpdateSettings({ ttsMuted: nextMuted });
          showToast(nextMuted ? '已一键静音' : '已恢复语音播报');
        }}
        onFallbackToChibi={() => handleUpdateSettings({ avatarMode: 'photo_scene' })}
        onLayoutChanged={recomputeClickThrough}
      />

      {drawerOpen && toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};
