import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { isFrameSignificantlyChanged } from '@shared/frameDiff';
import { hasActiveQwenEnvKey, resolveActiveQwenApiKey } from '@shared/qwenProfile';
import type { ActionId, EnvKeyStatus, GameProcessStatus, UserSettings } from '@shared/types';
import { runtimeBridge } from '../services/bridge';
import { getTodayDateStr } from '../services/defaults';
import { voiceEngine } from '../services/voiceEngine';
import type { DrawerTab } from '../components/CompanionDrawer';

export const COMBAT_QUIET_HOLD_MS = 10_000;
export const AUTO_WATCH_SPEAK_COOLDOWN_MS = 25_000;

interface UseLiveScreenWatchParams {
  hydrated: boolean;
  inElectron: boolean;
  settings: UserSettings;
  envKeyStatus: EnvKeyStatus;
  gameStatus: GameProcessStatus;
  dailyUsage: { date: string; count: number };
  isSendingRef: MutableRefObject<boolean>;
  handleSendMessage: (
    userText: string,
    imageDataUrl?: string,
    options?: {
      visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
      forceVoice?: boolean;
    },
  ) => Promise<{ spoke: boolean; silent: boolean } | void>;
  onFastReflexEvent?: (kind: 'red_loot_flash' | 'low_hp_danger') => void;
  /** 全局一键闭麦：true 时自动伴看彻底不出声 */
  quickMuted?: boolean;
  setActiveAction: Dispatch<SetStateAction<ActionId>>;
  setDrawerOpen: Dispatch<SetStateAction<boolean>>;
  setDrawerTab: Dispatch<SetStateAction<DrawerTab>>;
  showToast: (msg: string) => void;
}

export function useLiveScreenWatch({
  hydrated,
  inElectron,
  settings,
  envKeyStatus,
  gameStatus,
  dailyUsage,
  isSendingRef,
  handleSendMessage,
  onFastReflexEvent,
  quickMuted = false,
  setActiveAction,
  setDrawerOpen,
  setDrawerTab,
  showToast,
}: UseLiveScreenWatchParams) {
  const [isCapturingScreen, setIsCapturingScreen] = useState(false);
  const [liveWatchEnabled, setLiveWatchEnabled] = useState(false);
  const [combatQuietActive, setCombatQuietActive] = useState(false);

  const isCapturingRef = useRef(false);
  const liveWatchEnabledRef = useRef(false);
  const lastWatchLumaRef = useRef<number[] | null>(null);
  const lastEdgeLumaRef = useRef<number[] | null>(null);
  const inCombatUntilRef = useRef(0);
  const combatQuietRef = useRef(false);
  const lastAutoSpokeAtRef = useRef(0);
  const lastRedReflexAtRef = useRef(0);
  const lastLowHpReflexAtRef = useRef(0);
  const consecutiveCombatProbesRef = useRef(0);
  const redLootStreakRef = useRef(0);
  const recentActiveAtRef = useRef(0);
  const quietDarkStreakRef = useRef(0);
  const lastSettlementCaptureAtRef = useRef(0);

  const isGameInForeground = Boolean(
    gameStatus.isRunning && (gameStatus.isForeground ?? gameStatus.isForegroundFullscreen),
  );
  const isGameInForegroundRef = useRef(isGameInForeground);
  isGameInForegroundRef.current = isGameInForeground;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const quickMutedRef = useRef(quickMuted);
  quickMutedRef.current = quickMuted;

  const liveWatchPausedOffGame = Boolean(
    liveWatchEnabled && settings.liveWatchOnlyInGame !== false && !isGameInForeground,
  );

  const captureScreenReactRef = useRef<(mode?: 'manual' | 'auto' | 'settlement') => Promise<void>>(
    async () => {},
  );
  const toggleLiveWatchRef = useRef<() => void>(() => {});
  const autoStartedWatchRef = useRef(false);
  const onFastReflexRef = useRef(onFastReflexEvent);
  onFastReflexRef.current = onFastReflexEvent;
  const handleSendMessageRef = useRef(handleSendMessage);
  handleSendMessageRef.current = handleSendMessage;

  const hasAnyLlmKey = Boolean(
    settings.llmApiKey.trim() ||
      envKeyStatus.hasEnvLlmKey ||
      resolveActiveQwenApiKey(settings) ||
      hasActiveQwenEnvKey(settings.qwenVoiceProfile, envKeyStatus),
  );

  const handleCaptureScreenReact = useCallback(
    async (mode: 'manual' | 'auto' | 'settlement' = 'manual') => {
      const isWatchLike = mode === 'auto' || mode === 'settlement';
      // 一键闭麦：伴看与结算播报一律不出声（手动「看当前画面」不受影响）
      if (isWatchLike && quickMutedRef.current) {
        return;
      }
      if (isWatchLike && settings.liveWatchOnlyInGame !== false && !isGameInForegroundRef.current) {
        return;
      }
      if (
        mode === 'auto' &&
        settings.enableCombatQuietMode !== false &&
        Date.now() < inCombatUntilRef.current
      ) {
        return;
      }
      if (
        mode === 'auto' &&
        lastAutoSpokeAtRef.current > 0 &&
        Date.now() - lastAutoSpokeAtRef.current < AUTO_WATCH_SPEAK_COOLDOWN_MS
      ) {
        return;
      }

      if (isSendingRef.current || isCapturingRef.current) {
        if (mode === 'manual') {
          showToast('小麦还在回复上一条，稍等一下再看画面～');
        }
        return;
      }

      const today = getTodayDateStr();
      const currentCount = dailyUsage.date === today ? dailyUsage.count : 0;

      if (isWatchLike) {
        if (!hasAnyLlmKey) {
          liveWatchEnabledRef.current = false;
          setLiveWatchEnabled(false);
          showToast('实时伴看已停止：请先在「设置」中配置 Hy4 flash 或千问 API Key');
          return;
        }
        if (currentCount >= settings.dailyMessageLimit) {
          liveWatchEnabledRef.current = false;
          setLiveWatchEnabled(false);
          showToast(`实时伴看已暂停：已达到今日对话额度上限 (${settings.dailyMessageLimit})`);
          return;
        }
      } else if (hasAnyLlmKey && currentCount >= settings.dailyMessageLimit) {
        showToast(`已达到今日对话额度上限 (${settings.dailyMessageLimit})，可在设置中调整`);
        return;
      }

      isCapturingRef.current = true;
      if (mode === 'manual') {
        setIsCapturingScreen(true);
      }

      try {
        const targetDisplayId = settingsRef.current.liveWatchDisplayId ?? undefined;
        const cap = await runtimeBridge.captureActiveScreen(
          mode === 'settlement'
            ? { cropRegion: 'settlement', displayId: targetDisplayId }
            : targetDisplayId !== undefined
              ? { displayId: targetDisplayId }
              : undefined,
        );
        if (!cap.ok || !cap.dataUrl) {
          if (mode === 'manual') {
            showToast(cap.error || '截取当前画面失败，请重试');
          }
          return;
        }

        if (isWatchLike && !liveWatchEnabledRef.current) {
          return;
        }

        if (
          isWatchLike &&
          !isFrameSignificantlyChanged(lastWatchLumaRef.current, cap.lumaSamples, 7)
        ) {
          return;
        }
        lastWatchLumaRef.current = cap.lumaSamples ?? null;

        if (mode === 'manual') {
          setActiveAction('decode');
        }

        // 全屏交火时进一步收紧：只准极短报点或静默，严禁长闲聊打断听脚步
        const fullscreenTight = Boolean(gameStatus.isForegroundFullscreen);
        const promptText =
          mode === 'settlement'
            ? '（检测到疑似对局结算画面）只有清晰看清绿标「撤离成功」或红标「撤离失败/淘汰者」时，才用已完成时态短评（绝不说“赶紧撤”）。若画面模糊、过暗、文字看不清、并非结算页或分不清绿撤还是红淘汰，一律静默返回 {"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}，严禁输出“看不清/先不下结论/不做评价/是绿撤还是红淘汰”。'
            : mode === 'auto'
              ? fullscreenTight
                ? '（伴看抓帧·全屏交火收紧）只允许两种输出：① 交火/倒地/守撤离点/跑图/听脚步/加载或画面模糊看不清无法确认 → 一律静默 {"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}；② 确实在报点或打开背包出大红 → 只给 ≤12 字的极短一句（S1_combat_brief / S2_loot_highlight）。**严禁长闲聊、严禁安慰说教、严禁反问、严禁久玩/熬夜提醒、严禁输出“看不清/先不下结论/不做评价”**。'
                : '（伴看抓帧）先判场景层级：第一人称交火/倒地/守撤离点倒计时/跑图/加载、局外装备价值仓库，或画面模糊看不清、难以分辨是否结算/出红时一律静默 {"noise_tier":"S0_silent","silent":true,"emotion":"quiet","action_id":"headphones","text":"","need_tts":false}（严禁说出“看不清/先不下结论/不做评价/是绿撤还是红淘汰”）；仅当清晰看见局内「个人物资」背包出大红（见本局收获+红品）或明确绿/红赛后结算页时，才开口说一句短人话。'
              : '看看当前画面，按场景层级给一句贴合战况的简短点评。';

        const sendResult = await handleSendMessage(promptText, cap.dataUrl, {
          visionMode: mode === 'settlement' ? 'settlement' : mode === 'auto' ? 'live_watch' : 'live_screen',
          forceVoice: true,
        });
        if (mode === 'auto' && sendResult && sendResult.spoke) {
          lastAutoSpokeAtRef.current = Date.now();
        }
      } finally {
        isCapturingRef.current = false;
        if (mode === 'manual') {
          setIsCapturingScreen(false);
        }
      }
    },
    [
      isSendingRef,
      hasAnyLlmKey,
      settings.liveWatchOnlyInGame,
      settings.enableCombatQuietMode,
      settings.dailyMessageLimit,
      dailyUsage,
      handleSendMessage,
      setActiveAction,
      showToast,
      gameStatus.isForegroundFullscreen,
    ],
  );

  const handleToggleLiveWatch = useCallback(() => {
    if (liveWatchEnabled) {
      liveWatchEnabledRef.current = false;
      setLiveWatchEnabled(false);
      setCombatQuietActive(false);
      combatQuietRef.current = false;
      inCombatUntilRef.current = 0;
      lastAutoSpokeAtRef.current = 0;
      consecutiveCombatProbesRef.current = 0;
      redLootStreakRef.current = 0;
      recentActiveAtRef.current = 0;
      quietDarkStreakRef.current = 0;
      lastWatchLumaRef.current = null;
      lastEdgeLumaRef.current = null;
      showToast('实时伴看已关闭');
      return;
    }

    if (!hasAnyLlmKey) showToast("本地伴看：仅启用画面提示，不发送云端截图");

    if (!inElectron) {
      showToast('网页预览请用「看当前画面」或 Ctrl+V；自动轮询伴看请在 Windows 客户端使用');
      return;
    }

    const intervalSec = Math.max(6, Math.min(60, settings.liveWatchIntervalSec || 12));
    lastWatchLumaRef.current = null;
    lastEdgeLumaRef.current = null;
    lastAutoSpokeAtRef.current = 0;
    consecutiveCombatProbesRef.current = 0;
    redLootStreakRef.current = 0;
    recentActiveAtRef.current = 0;
    quietDarkStreakRef.current = 0;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
    const guardNote =
      settings.liveWatchOnlyInGame !== false && !isGameInForegroundRef.current
        ? '（仅游戏前台时自动抓屏，切入游戏后立即开始）'
        : `（含出红秒级快触发 + 交火自动静默；每 ${intervalSec} 秒伴看巡检；Alt+Shift+W 关闭）`;
    showToast(`实时伴看已开启${guardNote}`);
    void handleCaptureScreenReact('auto');
  }, [
    liveWatchEnabled,
    hasAnyLlmKey,
    settings.liveWatchIntervalSec,
    settings.liveWatchOnlyInGame,
    inElectron,
    handleCaptureScreenReact,
    setDrawerOpen,
    setDrawerTab,
    showToast,
  ]);

  useEffect(() => {
    captureScreenReactRef.current = handleCaptureScreenReact;
  }, [handleCaptureScreenReact]);

  useEffect(() => {
    toggleLiveWatchRef.current = handleToggleLiveWatch;
  }, [handleToggleLiveWatch]);

  // Regular live-watch cloud narration interval
  useEffect(() => {
    liveWatchEnabledRef.current = liveWatchEnabled;
    if (!liveWatchEnabled) return;
    const intervalMs = Math.max(6, Math.min(60, settings.liveWatchIntervalSec || 12)) * 1000;
    const timer = window.setInterval(() => {
      if (hasAnyLlmKey) void captureScreenReactRef.current('auto');
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveWatchEnabled, settings.liveWatchIntervalSec, hasAnyLlmKey]);

  // Adaptive zero-flicker edge ROI probe: 1.2s while searching inventory, 2.5s active game, 3s paused off-game
  useEffect(() => {
    if (!liveWatchEnabled || !inElectron || settings.enableEdgeFastTrigger === false) {
      redLootStreakRef.current = 0;
      if (combatQuietRef.current) {
        combatQuietRef.current = false;
        setCombatQuietActive(false);
      }
      return;
    }

    let cancelled = false;
    let probing = false;
    let timerId = 0;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        void runProbe();
      }, delayMs);
    };

    const runProbe = async () => {
      if (cancelled || !liveWatchEnabledRef.current) return;

      if (settings.liveWatchOnlyInGame !== false && !isGameInForegroundRef.current) {
        redLootStreakRef.current = 0;
        consecutiveCombatProbesRef.current = 0;
        if (combatQuietRef.current) {
          inCombatUntilRef.current = 0;
          combatQuietRef.current = false;
          setCombatQuietActive(false);
        }
        scheduleNext(3000);
        return;
      }

      if (probing) {
        scheduleNext(1200);
        return;
      }

      probing = true;
      let nextDelayMs = 2500;
      try {
        const res = await runtimeBridge.captureActiveScreen({
          lightOnly: true,
          prevLuma: lastEdgeLumaRef.current,
          displayId: settingsRef.current.liveWatchDisplayId ?? undefined,
        });
        if (cancelled || !res.ok) return;
        lastEdgeLumaRef.current = res.lumaSamples ?? null;

        const sig = res.visualSignal;
        const now = Date.now();
        if (!sig) return;

        if (sig.isInventoryOpen) {
          nextDelayMs = 1200;
        }

        if (sig.motionScore >= 20 || sig.event === "high_action_combat") recentActiveAtRef.current = now;
        quietDarkStreakRef.current = sig.motionScore <= 8 && sig.darkUiRatio >= 0.45 && !sig.isInventoryOpen
          ? quietDarkStreakRef.current + 1 : 0;

        if (sig.event === 'high_action_combat' && settings.enableCombatQuietMode !== false) {
          consecutiveCombatProbesRef.current += 1;
          if (
            consecutiveCombatProbesRef.current >= 2 ||
            (sig.motionScore >= 52 && sig.darkUiRatio < 0.45)
          ) {
            inCombatUntilRef.current = now + COMBAT_QUIET_HOLD_MS;
            if (!combatQuietRef.current) {
              combatQuietRef.current = true;
              setCombatQuietActive(true);
            }
          }
        } else {
          consecutiveCombatProbesRef.current = 0;
          if (combatQuietRef.current && now >= inCombatUntilRef.current) {
            inCombatUntilRef.current = 0;
            combatQuietRef.current = false;
            setCombatQuietActive(false);
          }
        }

        if (sig.event === 'red_loot_flash') {
          redLootStreakRef.current += 1;
        } else {
          redLootStreakRef.current = 0;
        }

        const redLootConfirmed =
          sig.event === 'red_loot_flash' &&
          (redLootStreakRef.current >= 2 || sig.confidence >= 0.78);

        if (redLootConfirmed && now - lastRedReflexAtRef.current >= 35000 &&
            (!hasAnyLlmKey || (!isSendingRef.current && !isCapturingRef.current))) {
          redLootStreakRef.current = 0;
          lastRedReflexAtRef.current = now;
          if (!hasAnyLlmKey && !settings.ttsMuted) {
            voiceEngine.playRedLootChime(settings.ttsVolume);
          }
          onFastReflexRef.current?.('red_loot_flash');

          // Follow up asynchronously with cropped inventory ROI detail
          if (hasAnyLlmKey) {
            isCapturingRef.current = true;
            try {
              const cap = await runtimeBridge.captureActiveScreen({
                cropRegion: 'inventory',
                displayId: settingsRef.current.liveWatchDisplayId ?? undefined,
              });
              if (!cancelled && cap.ok && cap.dataUrl) {
                lastWatchLumaRef.current = cap.lumaSamples ?? null;
                const redResult = await handleSendMessageRef.current(
                  "【背包复核】仅当背包或安全箱格内明确出现红底大红时返回 battle_outcome=red_loot，用10~22字夸一句：只报清晰可读的红品名（3×3三层横排金属方箱是便携军用雷达，非人形雕像半身像），字糊看不清就直接说“大红”并念顶部「本局收获/战局总收益」约数，严禁盲猜品名或自编单品估价。医疗包、红色界面、仓库或无法确认时必须 silent=true、need_tts=false，省略 battle_outcome。",
                  cap.dataUrl,
                  { visionMode: 'live_watch', forceVoice: true },
                );
                if (redResult && redResult.spoke) {
                  lastAutoSpokeAtRef.current = Date.now();
                }
              }
            } finally {
              isCapturingRef.current = false;
            }
          }
        } else if (sig.event === 'low_hp_danger' && now - lastLowHpReflexAtRef.current >= 25000) {
          lastLowHpReflexAtRef.current = now;
          if (settings.enableCombatQuietMode !== false) {
            inCombatUntilRef.current = Math.max(inCombatUntilRef.current, now + COMBAT_QUIET_HOLD_MS);
            if (!combatQuietRef.current) {
              combatQuietRef.current = true;
              setCombatQuietActive(true);
            }
          }
          onFastReflexRef.current?.('low_hp_danger');
        } else {
          const settledOnDarkScreen = recentActiveAtRef.current > 0 &&
            now - recentActiveAtRef.current <= 15000 && quietDarkStreakRef.current >= 2;
          if (
            settledOnDarkScreen &&
            hasAnyLlmKey &&
            !isSendingRef.current &&
            !isCapturingRef.current &&
            now - lastSettlementCaptureAtRef.current >= 20000
          ) {
            lastSettlementCaptureAtRef.current = now;
            inCombatUntilRef.current = 0;
            if (combatQuietRef.current) {
              combatQuietRef.current = false;
              setCombatQuietActive(false);
            }
            void captureScreenReactRef.current('settlement');
          }
        }
      } finally {
        probing = false;
        scheduleNext(nextDelayMs);
      }
    };

    scheduleNext(900);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [
    liveWatchEnabled,
    inElectron,
    settings.enableEdgeFastTrigger,
    settings.enableCombatQuietMode,
    settings.liveWatchOnlyInGame,
    settings.ttsMuted,
    settings.ttsVolume,
    hasAnyLlmKey,
    isSendingRef,
  ]);

  useEffect(() => {
    if (!hydrated || !inElectron || autoStartedWatchRef.current) return;
    if (!settings.autoStartLiveWatch) return;
    if (!hasAnyLlmKey) return;
    autoStartedWatchRef.current = true;
    lastWatchLumaRef.current = null;
    lastEdgeLumaRef.current = null;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
  }, [hydrated, inElectron, settings.autoStartLiveWatch, hasAnyLlmKey]);

  return {
    isCapturingScreen,
    liveWatchEnabled,
    liveWatchPausedOffGame,
    combatQuietActive,
    handleCaptureScreenReact,
    handleToggleLiveWatch,
    captureScreenReactRef,
    toggleLiveWatchRef,
  };
}
