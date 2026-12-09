import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { isFrameSignificantlyChanged } from '@shared/frameDiff';
import { resolveActiveQwenApiKey } from '@shared/qwenProfile';
import type { ActionId, UserSettings } from '@shared/types';
import { runtimeBridge } from '../services/bridge';
import { getTodayDateStr } from '../services/defaults';
import { voiceEngine } from '../services/voiceEngine';
import type { DrawerTab } from '../components/CompanionDrawer';

interface UseLiveScreenWatchParams {
  hydrated: boolean;
  inElectron: boolean;
  settings: UserSettings;
  envKeyStatus: { hasEnvLlmKey: boolean; hasEnvDashscopeKey: boolean };
  dailyUsage: { date: string; count: number };
  isSendingRef: MutableRefObject<boolean>;
  handleSendMessage: (
    userText: string,
    imageDataUrl?: string,
    options?: {
      visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
      forceVoice?: boolean;
    },
  ) => Promise<void>;
  onFastReflexEvent?: (kind: 'red_loot_flash' | 'low_hp_danger') => void;
  setActiveAction: Dispatch<SetStateAction<ActionId>>;
  setBubbleText: Dispatch<SetStateAction<string | null>>;
  setDrawerOpen: Dispatch<SetStateAction<boolean>>;
  setDrawerTab: Dispatch<SetStateAction<DrawerTab>>;
  showToast: (msg: string) => void;
}

export function useLiveScreenWatch({
  hydrated,
  inElectron,
  settings,
  envKeyStatus,
  dailyUsage,
  isSendingRef,
  handleSendMessage,
  onFastReflexEvent,
  setActiveAction,
  setBubbleText,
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
  const lastRedReflexAtRef = useRef(0);
  const lastLowHpReflexAtRef = useRef(0);
  const consecutiveCombatProbesRef = useRef(0);
  const prevEdgeMotionRef = useRef(0);
  const lastSettlementCaptureAtRef = useRef(0);

  const captureScreenReactRef = useRef<(mode?: 'manual' | 'auto' | 'settlement') => Promise<void>>(
    async () => {},
  );
  const toggleLiveWatchRef = useRef<() => void>(() => {});
  const autoStartedWatchRef = useRef(false);
  const onFastReflexRef = useRef(onFastReflexEvent);
  onFastReflexRef.current = onFastReflexEvent;

  const hasAnyLlmKey = Boolean(
    settings.llmApiKey.trim() ||
      envKeyStatus.hasEnvLlmKey ||
      resolveActiveQwenApiKey(settings) ||
      envKeyStatus.hasEnvDashscopeKey,
  );

  const handleCaptureScreenReact = useCallback(
    async (mode: 'manual' | 'auto' | 'settlement' = 'manual') => {
      const isWatchLike = mode === 'auto' || mode === 'settlement';
      if (
        mode === 'auto' &&
        settings.enableCombatQuietMode !== false &&
        Date.now() < inCombatUntilRef.current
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
        const cap = await runtimeBridge.captureActiveScreen();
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
          setBubbleText('正在瞄一眼当前画面……');
        }

        const promptText =
          mode === 'settlement'
            ? '（检测到疑似对局结算画面）判断撤离成败、收益或淘汰结果并给出反应！'
            : mode === 'auto'
              ? '（伴看抓帧）看看当前画面里正在发生什么？'
              : '看看当前画面，帮我点评一下！';

        await handleSendMessage(promptText, cap.dataUrl, {
          visionMode: mode === 'settlement' ? 'settlement' : mode === 'auto' ? 'live_watch' : 'live_screen',
          forceVoice: true,
        });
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
      settings.enableCombatQuietMode,
      settings.dailyMessageLimit,
      dailyUsage,
      handleSendMessage,
      setActiveAction,
      setBubbleText,
      showToast,
    ],
  );

  const handleToggleLiveWatch = useCallback(() => {
    if (liveWatchEnabled) {
      liveWatchEnabledRef.current = false;
      setLiveWatchEnabled(false);
      setCombatQuietActive(false);
      combatQuietRef.current = false;
      inCombatUntilRef.current = 0;
      consecutiveCombatProbesRef.current = 0;
      prevEdgeMotionRef.current = 0;
      lastWatchLumaRef.current = null;
      lastEdgeLumaRef.current = null;
      showToast('实时伴看已关闭');
      return;
    }

    if (!hasAnyLlmKey) {
      showToast('开启实时伴看前，请先在「设置」中配置 Hy4 flash 或千问 API Key');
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
    lastEdgeLumaRef.current = null;
    consecutiveCombatProbesRef.current = 0;
    prevEdgeMotionRef.current = 0;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
    showToast(
      `实时伴看已开启（含出红秒级快触发 + 交火自动静默；每 ${intervalSec} 秒伴看巡检；Alt+Shift+W 关闭）`,
    );
    void handleCaptureScreenReact('auto');
  }, [
    liveWatchEnabled,
    hasAnyLlmKey,
    settings.liveWatchIntervalSec,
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
      void captureScreenReactRef.current('auto');
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveWatchEnabled, settings.liveWatchIntervalSec]);

  // High-frequency 2.5s zero-flicker edge ROI probe for <150ms red-loot reflex, combat quiet & settlement fast-path
  useEffect(() => {
    if (!liveWatchEnabled || !inElectron || settings.enableEdgeFastTrigger === false) {
      if (combatQuietRef.current) {
        combatQuietRef.current = false;
        setCombatQuietActive(false);
      }
      return;
    }

    let cancelled = false;
    let probing = false;

    const probeTimer = window.setInterval(async () => {
      if (cancelled || probing || !liveWatchEnabledRef.current) return;
      probing = true;
      try {
        const res = await runtimeBridge.captureActiveScreen({
          lightOnly: true,
          prevLuma: lastEdgeLumaRef.current,
        });
        if (cancelled || !res.ok) return;
        lastEdgeLumaRef.current = res.lumaSamples ?? null;

        const sig = res.visualSignal;
        const now = Date.now();
        if (!sig) return;

        const prevMotion = prevEdgeMotionRef.current;
        prevEdgeMotionRef.current = sig.motionScore;

        if (sig.event === 'high_action_combat' && settings.enableCombatQuietMode !== false) {
          consecutiveCombatProbesRef.current += 1;
          if (
            consecutiveCombatProbesRef.current >= 2 ||
            (sig.motionScore >= 52 && sig.darkUiRatio < 0.45)
          ) {
            inCombatUntilRef.current = now + 6000;
            if (!combatQuietRef.current) {
              combatQuietRef.current = true;
              setCombatQuietActive(true);
            }
          }
        } else {
          consecutiveCombatProbesRef.current = 0;
          if (combatQuietRef.current && (sig.motionScore <= 14 || now >= inCombatUntilRef.current)) {
            inCombatUntilRef.current = 0;
            combatQuietRef.current = false;
            setCombatQuietActive(false);
          }
        }

        if (sig.event === 'red_loot_flash' && now - lastRedReflexAtRef.current >= 35000) {
          lastRedReflexAtRef.current = now;
          if (!settings.ttsMuted) {
            voiceEngine.playRedLootChime(settings.ttsVolume);
          }
          onFastReflexRef.current?.('red_loot_flash');

          // Follow up asynchronously with full 720p frame detail
          if (hasAnyLlmKey && !isSendingRef.current && !isCapturingRef.current) {
            isCapturingRef.current = true;
            try {
              const cap = await runtimeBridge.captureActiveScreen();
              if (!cancelled && cap.ok && cap.dataUrl) {
                lastWatchLumaRef.current = cap.lumaSamples ?? null;
                await handleSendMessage(
                  '（本地已秒级触发出大红提醒）请看清背包里具体是什么红色品质大红物资和大概价值，顺口补一句25字以内的具体夸夸或提醒撤离，不要重复说“出大红了”。',
                  cap.dataUrl,
                  { visionMode: 'live_watch', forceVoice: true },
                );
              }
            } finally {
              isCapturingRef.current = false;
            }
          }
        } else if (sig.event === 'low_hp_danger' && now - lastLowHpReflexAtRef.current >= 25000) {
          lastLowHpReflexAtRef.current = now;
          onFastReflexRef.current?.('low_hp_danger');
        } else {
          const settledOnDarkScreen =
            prevMotion >= 26 &&
            sig.motionScore <= 8 &&
            sig.darkUiRatio >= 0.45 &&
            !sig.isInventoryOpen;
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
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(probeTimer);
    };
  }, [
    liveWatchEnabled,
    inElectron,
    settings.enableEdgeFastTrigger,
    settings.enableCombatQuietMode,
    settings.ttsMuted,
    settings.ttsVolume,
    hasAnyLlmKey,
    isSendingRef,
    handleSendMessage,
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
    combatQuietActive,
    handleCaptureScreenReact,
    handleToggleLiveWatch,
    captureScreenReactRef,
    toggleLiveWatchRef,
  };
}
