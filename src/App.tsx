import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActionId,
  BattleHistoryDay,
  BlackSiteProfit,
  BondProgress,
  ChatMessage,
  CraftTimer,
  DailyBattleMemory,
  DailyPasswordBundle,
  EmotionId,
  GameAnnouncement,
  GameProcessStatus,
  LongTermMemoryNote,
  MarketItemPrice,
  PetPositionState,
  SceneId,
  SlangEntry,
  StreamerQuoteEntry,
  UnknownSlangCandidate,
  UserSettings,
} from '@shared/types';
import { DELTA_MAPS } from '@shared/dataAggregator';
import { isFrameSignificantlyChanged } from '@shared/frameDiff';
import { SCENE_MATRIX, pickSceneLine } from './data/scenes';
import { DEFAULT_SLANG_DICTIONARY } from './data/slang';
import { DEFAULT_STREAMER_QUOTES, renderQuoteDelivery } from './data/streamerQuotes';
import {
  detectUnknownSlangCandidate,
  extractLongTermMemoryFromText,
  grantBondXp,
  upsertBattleHistory,
} from './data/bond';
import {
  META_GUN_BUILDS,
  REFERENCE_BLACKSITE_PROFITS,
  REFERENCE_MARKET_PRICES,
} from './data/gameKnowledge';
import { isElectronEnv, runtimeBridge } from './services/bridge';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  createEmptyDailyMemory,
  createInitialBondProgress,
  getTodayDateStr,
} from './services/defaults';
import { sendHackclawMessage } from './services/orchestrator';
import { voiceEngine } from './services/voiceEngine';
import { PetShell } from './components/PetShell';
import { CompanionDrawer, type DrawerTab } from './components/CompanionDrawer';
import { PreviewToolbar } from './components/PreviewToolbar';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const App: React.FC = () => {
  const inElectron = isElectronEnv();

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [envKeyStatus, setEnvKeyStatus] = useState({
    hasEnvLlmKey: false,
    hasEnvDashscopeKey: false,
  });
  const [hydrated, setHydrated] = useState(false);

  // Pet state machine
  const [activeScene, setActiveScene] = useState<SceneId>('greeting');
  const [activeEmotion, setActiveEmotion] = useState<EmotionId>('energetic');
  const [activeAction, setActiveAction] = useState<ActionId>('wave');
  const [bubbleText, setBubbleText] = useState<string | null>(
    pickSceneLine('greeting', DEFAULT_SETTINGS.toxicLevel, DEFAULT_SETTINGS.userTitle, 0),
  );

  // Drawer & notifications
  const [drawerOpen, setDrawerOpen] = useState(!inElectron);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('chat');
  const [toast, setToast] = useState<string | null>(null);

  // Core data stores
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isCapturingScreen, setIsCapturingScreen] = useState(false);
  const [liveWatchEnabled, setLiveWatchEnabled] = useState(false);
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
  const [battleMemory, setBattleMemory] = useState<DailyBattleMemory>(() => createEmptyDailyMemory());
  const [battleHistory, setBattleHistory] = useState<BattleHistoryDay[]>([]);
  const [bondProgress, setBondProgress] = useState<BondProgress>(() => createInitialBondProgress());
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
  const isCapturingRef = useRef(false);
  const liveWatchEnabledRef = useRef(false);
  const lastWatchLumaRef = useRef<number[] | null>(null);
  const captureScreenReactRef = useRef<(mode?: 'manual' | 'auto') => Promise<void>>(async () => {});
  const toggleLiveWatchRef = useRef<() => void>(() => {});

  const slangDictionary = useMemo(
    () => [...customSlang, ...DEFAULT_SLANG_DICTIONARY],
    [customSlang],
  );

  const streamerQuotes = useMemo(
    () => [...customStreamerQuotes, ...DEFAULT_STREAMER_QUOTES],
    [customStreamerQuotes],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const addBondXp = useCallback(
    (xpDelta: number, options?: { addInteraction?: boolean; addMinutes?: number }) => {
      setBondProgress((prev) => {
        const { next, leveledUpTo } = grantBondXp(prev, xpDelta, options);
        if (leveledUpTo) {
          showToast(`亲密度升级！Lv.${leveledUpTo.level}「${leveledUpTo.title}」——${leveledUpTo.perk}`);
        }
        return next;
      });
    },
    [showToast],
  );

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
        savedBond,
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
        runtimeBridge.storageRead<BondProgress | null>(STORAGE_KEYS.BOND, null),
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
      const mergedSettings: UserSettings = { ...DEFAULT_SETTINGS, ...savedSettings };
      if (
        !savedSettings.dashscopeApiKey &&
        savedSettings.ttsModel === 'qwen3-tts-flash' &&
        savedSettings.ttsVoiceId === 'Cherry'
      ) {
        mergedSettings.ttsModel = DEFAULT_SETTINGS.ttsModel;
        mergedSettings.ttsVoiceId = DEFAULT_SETTINGS.ttsVoiceId;
        mergedSettings.ttsWsUrl = DEFAULT_SETTINGS.ttsWsUrl;
        mergedSettings.ttsEnableEmotionInstruction = DEFAULT_SETTINGS.ttsEnableEmotionInstruction;
      }
      try {
        if (!localStorage.getItem('hackclaw_photo_2d_v1') && savedSettings.avatarMode === 'chibi_svg') {
          mergedSettings.avatarMode = 'photo_scene';
          localStorage.setItem('hackclaw_photo_2d_v1', '1');
        }
      } catch {
        // ignore storage restrictions
      }
      setSettings(mergedSettings);

      const validMemory =
        savedMemory && savedMemory.date === today ? savedMemory : createEmptyDailyMemory(today);
      setBattleMemory(validMemory);

      let initialHistory = Array.isArray(savedHistory) ? savedHistory : [];
      if (savedMemory && savedMemory.date !== today) {
        initialHistory = upsertBattleHistory(initialHistory, savedMemory);
      }
      initialHistory = upsertBattleHistory(initialHistory, validMemory);
      setBattleHistory(initialHistory);

      const baseBond = savedBond ?? createInitialBondProgress(today);
      if (baseBond.lastCheckInDate !== today) {
        const checked = grantBondXp(
          { ...baseBond, lastCheckInDate: today },
          10,
          { addInteraction: true },
        );
        setBondProgress(checked.next);
      } else {
        setBondProgress(baseBond);
      }

      setLongTermNotes(Array.isArray(savedLongTerm) ? savedLongTerm : []);
      setUnknownSlangQueue(Array.isArray(savedUnknownSlang) ? savedUnknownSlang : []);
      setPetPosition(savedPetPos ?? null);
      setCraftTimers(Array.isArray(savedTimers) ? savedTimers : []);
      setCustomSlang(Array.isArray(savedSlang) ? savedSlang : []);
      setCustomStreamerQuotes(Array.isArray(savedQuotes) ? savedQuotes : []);
      setManualPasswords(savedManualPwds || {});
      setDailyUsage(savedUsage?.date === today ? savedUsage : { date: today, count: 0 });

      const greetingText = pickSceneLine('greeting', mergedSettings.toxicLevel, mergedSettings.userTitle, 0);
      setBubbleText(greetingText);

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
  }, []);

  // Companion Bond passive ticker (+2 XP & +1 companion minute every 60s)
  useEffect(() => {
    if (!hydrated) return;
    const id = window.setInterval(() => {
      addBondXp(2, { addMinutes: 1 });
    }, 60 * 1000);
    return () => window.clearInterval(id);
  }, [hydrated, addBondXp]);

  // Persist changes when hydrated
  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.SETTINGS, settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.MEMORY, battleMemory);
    setBattleHistory((prev) => upsertBattleHistory(prev, battleMemory));
  }, [battleMemory, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.BATTLE_HISTORY, battleHistory);
  }, [battleHistory, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.BOND, bondProgress);
  }, [bondProgress, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.LONG_TERM_MEMORY, longTermNotes);
  }, [longTermNotes, hydrated]);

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
        el?.closest('.pet-shell, .pet-context-menu, .companion-drawer, .edge-peek-tab, .toast-banner'),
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

    const INTERACTIVE_SELECTOR =
      '.pet-shell, .pet-context-menu, .companion-drawer, .edge-peek-tab, .toast-banner';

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
        showToast(
          res.mode === 'browser_tts'
            ? '千问语音额度已用完或受限，已自动熔断停止调用，并切至免费本地语音'
            : `千问语音已自动熔断（停止继续请求）：${res.error || '请检查额度/Key'}`,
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
      setBubbleText(text);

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
        setDrawerOpen(true);
        setDrawerTab('chat');
        showToast('语音问话就绪：按住左下角麦克风按钮说话即可（Alt+Shift+V）');
      } else if (cmd.type === 'open_intel') {
        setDrawerOpen(true);
        setDrawerTab('intel');
      } else if (cmd.type === 'set_click_through') {
        setSettings((prev) => ({ ...prev, clickThrough: Boolean(cmd.value) }));
      } else if (cmd.type === 'toggle_mute') {
        setSettings((prev) => ({ ...prev, ttsMuted: !prev.ttsMuted }));
      } else if (cmd.type === 'capture_screen_react') {
        void captureScreenReactRef.current('manual');
      } else if (cmd.type === 'toggle_live_watch') {
        toggleLiveWatchRef.current();
      }
    });
    return () => {
      unsubGame();
      unsubTray();
    };
  }, [handleGameStatusTransition, broadcastTodayPasswords]);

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

      // 2. Long play reminder (default >= 120 minutes)
      if (
        gameSessionStartRef.current &&
        !longPlayAlertedRef.current &&
        now - gameSessionStartRef.current >= settings.longPlayReminderMinutes * 60 * 1000
      ) {
        longPlayAlertedRef.current = true;
        triggerScene('long_play', { appendToChat: true });
      }

      // 3. Late-night check (00:00 ~ 04:59, once per night)
      const hour = new Date(now).getHours();
      const today = getTodayDateStr();
      if (hour >= 0 && hour < 5 && lateNightAlertedDateRef.current !== today) {
        lateNightAlertedDateRef.current = today;
        triggerScene('late_night', { appendToChat: true });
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

  const recordBattleOutcome = useCallback(
    (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss'): SceneId => {
      const today = getTodayDateStr();
      const predictedLossStreak =
        type === 'kia' &&
        (battleMemory.date === today ? battleMemory.consecutiveDeaths : 0) + 1 >= 3;

      setBattleMemory((prev) => {
        const base = prev.date === today ? prev : createEmptyDailyMemory(today);
        const next: DailyBattleMemory = {
          ...base,
          records: [
            { id: makeId('rec'), type, timestamp: Date.now() },
            ...base.records.slice(0, 29),
          ],
        };

        if (type === 'extract_success') {
          next.extractions += 1;
          next.consecutiveDeaths = 0;
        } else if (type === 'red_loot') {
          next.redLoots += 1;
          next.extractions += 1;
          next.consecutiveDeaths = 0;
        } else if (type === 'kia') {
          next.deaths += 1;
          next.consecutiveDeaths += 1;
        } else if (type === 'heavy_loss') {
          next.heavyLosses += 1;
        }
        return next;
      });

      addBondXp(type === 'red_loot' ? 15 : 8, { addInteraction: true });
      return predictedLossStreak ? 'loss_streak' : type;
    },
    [battleMemory.date, battleMemory.consecutiveDeaths, addBondXp],
  );

  // Send chat message (Hy4 flash SSE Streaming + Function Calling + Multimodal Screenshot/Live Screen + Offline Fallback)
  const handleSendMessage = useCallback(
    async (
      userText: string,
      imageDataUrl?: string,
      options?: {
        visionMode?: 'screenshot' | 'live_screen' | 'live_watch';
        forceVoice?: boolean;
      },
    ) => {
      lastActivityRef.current = Date.now();
      const today = getTodayDateStr();
      const currentCount = dailyUsage.date === today ? dailyUsage.count : 0;

      if (
        (settings.llmApiKey.trim() || envKeyStatus.hasEnvLlmKey) &&
        currentCount >= settings.dailyMessageLimit
      ) {
        showToast(`已达到今日对话额度上限 (${settings.dailyMessageLimit})，可在设置中调整`);
        return;
      }

      const isSyntheticLiveCapture =
        options?.visionMode === 'live_screen' || options?.visionMode === 'live_watch';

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

      addBondXp(isSyntheticLiveCapture ? 3 : 5, { addInteraction: true });

      const userMsg: ChatMessage = {
        id: makeId('u'),
        role: 'user',
        text: userText,
        imagePreview: imageDataUrl,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      isSendingRef.current = true;
      setIsSending(true);
      setStreamingText(null);
      setDailyUsage({ date: today, count: currentCount + 1 });

      try {
        const reply = await sendHackclawMessage({
          userText,
          imageDataUrl,
          visionMode: options?.visionMode,
          ctx: {
            settings: nextSettingsForTurn,
            hasEnvLlmKey: envKeyStatus.hasEnvLlmKey,
            activeScene,
            activeEmotion,
            battleMemory,
            bondProgress,
            longTermNotes,
            passwordBundle: effectivePasswordBundle,
            marketPrices,
            blackSiteProfits,
            gunBuilds: META_GUN_BUILDS,
            slangDictionary,
            streamerQuotes,
            recentMessages: messages,
            onCreateCraftTimer: handleAddCraftTimer,
          },
          onPartialText: (partial) => {
            setStreamingText(partial);
            setBubbleText(partial);
          },
        });

        let nextScene = reply.scene_id ?? activeScene;
        let nextEmotion = reply.emotion;
        let nextAction = reply.action_id;

        if (reply.battle_outcome) {
          const recordedScene = recordBattleOutcome(reply.battle_outcome);
          nextScene = recordedScene;
          if (recordedScene === 'loss_streak') {
            nextEmotion = 'worried';
            nextAction = 'pass_water';
          }
          const outcomeLabels: Record<NonNullable<typeof reply.battle_outcome>, string> = {
            extract_success: '撤离成功',
            red_loot: '出大红',
            kia: '阵亡',
            heavy_loss: '亏麻了',
          };
          showToast(`已自动将「${outcomeLabels[reply.battle_outcome]}」记入今日战况`);
        }

        setActiveScene(nextScene);
        setActiveEmotion(nextEmotion);
        setActiveAction(nextAction);
        setBubbleText(reply.text);

        const botMsg: ChatMessage = {
          id: makeId('a'),
          role: 'assistant',
          text: reply.text,
          emotion: nextEmotion,
          actionId: nextAction,
          sceneId: nextScene,
          toolUsed: reply.toolUsed,
          isDemo: reply.isDemo,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, botMsg]);

        if (reply.need_tts) {
          speakLine(
            reply.text,
            nextEmotion,
            SCENE_MATRIX[nextScene]?.voiceStyle,
            false,
            Boolean(options?.forceVoice),
          );
        }
      } finally {
        setStreamingText(null);
        isSendingRef.current = false;
        setIsSending(false);
      }
    },
    [
      dailyUsage,
      settings,
      envKeyStatus.hasEnvLlmKey,
      activeScene,
      activeEmotion,
      battleMemory,
      bondProgress,
      longTermNotes,
      effectivePasswordBundle,
      marketPrices,
      blackSiteProfits,
      slangDictionary,
      streamerQuotes,
      messages,
      handleAddCraftTimer,
      recordBattleOutcome,
      addBondXp,
      speakLine,
      showToast,
    ],
  );

  // Capture current screen (manual Alt+Shift+S / button, or opt-in 12s live-watch polling)
  const handleCaptureScreenReact = useCallback(
    async (mode: 'manual' | 'auto' = 'manual') => {
      if (isSendingRef.current || isCapturingRef.current) {
        if (mode === 'manual') {
          showToast('小麦还在回复上一条，稍等一下再看画面～');
        }
        return;
      }

      const hasLlmKey = Boolean(settings.llmApiKey.trim() || envKeyStatus.hasEnvLlmKey);
      const today = getTodayDateStr();
      const currentCount = dailyUsage.date === today ? dailyUsage.count : 0;

      if (mode === 'auto') {
        if (!hasLlmKey) {
          liveWatchEnabledRef.current = false;
          setLiveWatchEnabled(false);
          showToast('实时伴看已停止：请先在「设置」中配置 Hy4 flash API Key');
          return;
        }
        if (currentCount >= settings.dailyMessageLimit) {
          liveWatchEnabledRef.current = false;
          setLiveWatchEnabled(false);
          showToast(`实时伴看已暂停：已达到今日对话额度上限 (${settings.dailyMessageLimit})`);
          return;
        }
      } else if (hasLlmKey && currentCount >= settings.dailyMessageLimit) {
        showToast(`已达到今日对话额度上限 (${settings.dailyMessageLimit})，可在设置中调整`);
        return;
      }

      isCapturingRef.current = true;
      if (mode === 'manual') {
        setIsCapturingScreen(true);
      }

      try {
        const cap = await runtimeBridge.captureActiveScreen();
        if (!cap.ok || !cap.dataUrl) {
          if (mode === 'manual') {
            showToast(cap.error || '截取当前画面失败，请重试');
          }
          return;
        }

        if (mode === 'auto' && !liveWatchEnabledRef.current) {
          return;
        }

        if (
          mode === 'auto' &&
          !isFrameSignificantlyChanged(lastWatchLumaRef.current, cap.lumaSamples, 7)
        ) {
          return;
        }
        lastWatchLumaRef.current = cap.lumaSamples ?? null;

        if (mode === 'manual') {
          setActiveAction('decode');
          setBubbleText('正在瞄一眼当前画面……');
        }

        await handleSendMessage(
          mode === 'auto'
            ? '（伴看抓帧）看看当前画面里正在发生什么？'
            : '看看当前画面，帮我点评一下！',
          cap.dataUrl,
          {
            visionMode: mode === 'auto' ? 'live_watch' : 'live_screen',
            forceVoice: true,
          },
        );
      } finally {
        isCapturingRef.current = false;
        if (mode === 'manual') {
          setIsCapturingScreen(false);
        }
      }
    },
    [
      settings.llmApiKey,
      settings.dailyMessageLimit,
      envKeyStatus.hasEnvLlmKey,
      dailyUsage,
      handleSendMessage,
      showToast,
    ],
  );

  const handleToggleLiveWatch = useCallback(() => {
    if (liveWatchEnabled) {
      liveWatchEnabledRef.current = false;
      setLiveWatchEnabled(false);
      lastWatchLumaRef.current = null;
      showToast('实时伴看已关闭');
      return;
    }

    const hasLlmKey = Boolean(settings.llmApiKey.trim() || envKeyStatus.hasEnvLlmKey);
    if (!hasLlmKey) {
      showToast('开启实时伴看前，请先在「设置」中配置 Hy4 flash API Key');
      setDrawerOpen(true);
      setDrawerTab('settings');
      return;
    }

    if (!inElectron) {
      showToast('网页预览请用「看当前画面」或 Ctrl+V；自动轮询伴看请在 Windows 客户端使用');
      return;
    }

    const intervalSec = Math.max(6, Math.min(60, settings.liveWatchIntervalSec || 12));
    lastWatchLumaRef.current = null;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
    showToast(
      `实时伴看已开启（每 ${intervalSec} 秒检测画面变化并自动点评，暂停画面自动跳过；Alt+Shift+W 随时关闭）`,
    );
    void handleCaptureScreenReact('auto');
  }, [
    liveWatchEnabled,
    settings.llmApiKey,
    settings.liveWatchIntervalSec,
    envKeyStatus.hasEnvLlmKey,
    inElectron,
    handleCaptureScreenReact,
    showToast,
  ]);

  useEffect(() => {
    captureScreenReactRef.current = handleCaptureScreenReact;
  }, [handleCaptureScreenReact]);

  useEffect(() => {
    toggleLiveWatchRef.current = handleToggleLiveWatch;
  }, [handleToggleLiveWatch]);

  useEffect(() => {
    liveWatchEnabledRef.current = liveWatchEnabled;
    if (!liveWatchEnabled) return;
    const intervalMs = Math.max(6, Math.min(60, settings.liveWatchIntervalSec || 12)) * 1000;
    const timer = window.setInterval(() => {
      void captureScreenReactRef.current('auto');
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveWatchEnabled, settings.liveWatchIntervalSec]);

  const autoStartedWatchRef = useRef(false);
  useEffect(() => {
    if (!hydrated || !inElectron || autoStartedWatchRef.current) return;
    if (!settings.autoStartLiveWatch) return;
    const hasLlmKey = Boolean(settings.llmApiKey.trim() || envKeyStatus.hasEnvLlmKey);
    if (!hasLlmKey) return;
    autoStartedWatchRef.current = true;
    lastWatchLumaRef.current = null;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
  }, [hydrated, inElectron, settings.autoStartLiveWatch, settings.llmApiKey, envKeyStatus.hasEnvLlmKey]);

  // Manual battle report buttons (F-41 + F-15 short-term memory + >=3 consecutive deaths trigger)
  const handleBattleReport = useCallback(
    (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss') => {
      lastActivityRef.current = Date.now();
      const finalScene = recordBattleOutcome(type);
      triggerScene(finalScene, { appendToChat: true });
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
          patch.dashscopeApiKey !== undefined ||
          patch.ttsModel !== undefined ||
          patch.ttsVoiceId !== undefined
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
      setBubbleText(text);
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
      addBondXp(2, { addInteraction: true });
      speakLine(text, entry.emotion, SCENE_MATRIX[sceneId]?.voiceStyle, false);
    },
    [settings.userTitle, addBondXp, speakLine],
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

  const handlePetHeadpat = useCallback(() => {
    addBondXp(3, { addInteraction: true });
    triggerScene('greeting', {
      customText: `唔……${settings.userTitle}别老揉我头发啦，小辫子要散了！不过看在今天配合这么默契的份上，下把密码门优先给你报点～`,
      appendToChat: false,
    });
  }, [addBondXp, settings.userTitle, triggerScene]);

  const handleClearAllLocalData = useCallback(async () => {
    await runtimeBridge.storageClear(Object.values(STORAGE_KEYS));
    await runtimeBridge.audioCacheClear();
    setSettings(DEFAULT_SETTINGS);
    setBattleMemory(createEmptyDailyMemory());
    setBattleHistory([]);
    setBondProgress(createInitialBondProgress());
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
    setBubbleText(greet);
    showToast('已彻底清空本机聊天记录、亲密度、战况记忆、缓存和配置');
  }, [showToast]);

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
            onChangeOutfit={(outfit) => {
              handleUpdateSettings({ outfit });
              const labels = {
                ai_unified: 'AI统一精绘版',
                tactical: '战术原版',
                ink_cloud: '水墨云图风',
                crimson_horn: '红角联动风',
              } as const;
              showToast(`已切换外观：${labels[outfit]}`);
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
        <CompanionDrawer
          activeTab={drawerTab}
          onChangeTab={setDrawerTab}
          onClose={() => setDrawerOpen(false)}
          messages={messages}
          battleMemory={battleMemory}
          battleHistory={battleHistory}
          bondProgress={bondProgress}
          longTermNotes={longTermNotes}
          unknownSlangQueue={unknownSlangQueue}
          settings={settings}
          envKeyStatus={envKeyStatus}
          isSending={isSending}
          isCapturingScreen={isCapturingScreen}
          liveWatchEnabled={liveWatchEnabled}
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
          onReplayMessageVoice={(msg) =>
            speakLine(msg.text, msg.emotion || 'energetic', undefined, false)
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
          onPetHeadpat={handlePetHeadpat}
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
            setBattleMemory(createEmptyDailyMemory());
            showToast('今日战况记忆已重置');
          }}
          onUpdateSettings={handleUpdateSettings}
          onTestVoice={async () => {
            voiceEngine.resetQwenCircuit();
            const sample = `通讯频道测试正常！${settings.userTitle}，我是骇爪小麦，今天的密码我已经准备帮你破译啦～`;
            setBubbleText(sample);
            const res = await voiceEngine.speak({
              text: sample,
              emotion: 'energetic',
              voiceStyle: '轻快',
              cacheable: false,
              settings,
            });
            if (res.error) {
              showToast(`试听提示：${res.error}`);
            } else if (res.mode === 'qwen_live' || res.mode === 'qwen_cached') {
              showToast(`千问专属音色 (${settings.ttsVoiceId}) 试听播放中`);
            } else if (res.mode === 'browser_tts') {
              showToast('已使用本地免费语音（Windows/浏览器女声）播报');
            } else if (res.mode === 'muted') {
              showToast('当前处于静音状态，请先取消静音');
            } else {
              showToast('未填写千问 API Key，已触发口型演示（填 Key 或开启本地语音可出声）');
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
                const msg = res.lastError
                  ? `预热已中止：${res.lastError}`
                  : '预热失败：请先配置千问 DashScope API Key 或检查网络';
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
      )}

      {/* Draggable / Scalable / Edge-Snapping Desktop Pet */}
      <PetShell
        sceneId={activeScene}
        emotion={activeEmotion}
        actionId={activeAction}
        bubbleText={bubbleText}
        settings={settings}
        bondLevel={bondProgress.level}
        savedPosition={petPosition}
        isGameFullscreen={gameStatus.isForegroundFullscreen}
        liveWatchEnabled={liveWatchEnabled}
        isCapturingScreen={isCapturingScreen}
        drawerOpen={drawerOpen}
        onPositionChange={(nextPos) => setPetPosition(nextPos)}
        onPokeSpam={() => {
          addBondXp(3, { addInteraction: true });
          triggerScene('poked', { appendToChat: true });
        }}
        onPetHeadpat={() => {
          addBondXp(3, { addInteraction: true });
          setActiveEmotion('happy');
          setActiveAction('wave');
        }}
        onFeedRedLoot={() => {
          addBondXp(6, { addInteraction: true });
          triggerScene('red_loot', {
            customText: `哇哇哇谢谢${settings.userTitle}投喂的大红！金条呼吸机非洲之心全抱怀里啦，金图纸一个宝贝！`,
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
        onToggleMute={() => {
          const nextMuted = !settings.ttsMuted;
          handleUpdateSettings({ ttsMuted: nextMuted });
          showToast(nextMuted ? '已一键静音' : '已恢复语音播报');
        }}
        onReplayVoice={() => {
          if (bubbleText) {
            speakLine(bubbleText, activeEmotion, SCENE_MATRIX[activeScene]?.voiceStyle, false);
          }
        }}
        onDismissBubble={() => setBubbleText(null)}
        onFallbackToChibi={() => handleUpdateSettings({ avatarMode: 'photo_scene' })}
        onLayoutChanged={recomputeClickThrough}
      />

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};
