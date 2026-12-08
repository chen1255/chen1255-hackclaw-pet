import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { isFrameSignificantlyChanged } from '@shared/frameDiff';
import type { ActionId, UserSettings } from '@shared/types';
import { runtimeBridge } from '../services/bridge';
import { getTodayDateStr } from '../services/defaults';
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
      visionMode?: 'screenshot' | 'live_screen' | 'live_watch';
      forceVoice?: boolean;
    },
  ) => Promise<void>;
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
  setActiveAction,
  setBubbleText,
  setDrawerOpen,
  setDrawerTab,
  showToast,
}: UseLiveScreenWatchParams) {
  const [isCapturingScreen, setIsCapturingScreen] = useState(false);
  const [liveWatchEnabled, setLiveWatchEnabled] = useState(false);

  const isCapturingRef = useRef(false);
  const liveWatchEnabledRef = useRef(false);
  const lastWatchLumaRef = useRef<number[] | null>(null);
  const captureScreenReactRef = useRef<(mode?: 'manual' | 'auto') => Promise<void>>(async () => {});
  const toggleLiveWatchRef = useRef<() => void>(() => {});
  const autoStartedWatchRef = useRef(false);

  const hasAnyLlmKey = Boolean(
    settings.llmApiKey.trim() ||
      envKeyStatus.hasEnvLlmKey ||
      settings.dashscopeApiKey.trim() ||
      envKeyStatus.hasEnvDashscopeKey,
  );

  const handleCaptureScreenReact = useCallback(
    async (mode: 'manual' | 'auto' = 'manual') => {
      if (isSendingRef.current || isCapturingRef.current) {
        if (mode === 'manual') {
          showToast('小麦还在回复上一条，稍等一下再看画面～');
        }
        return;
      }

      const today = getTodayDateStr();
      const currentCount = dailyUsage.date === today ? dailyUsage.count : 0;

      if (mode === 'auto') {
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
      isSendingRef,
      hasAnyLlmKey,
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
      lastWatchLumaRef.current = null;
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
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
    showToast(
      `实时伴看已开启（每 ${intervalSec} 秒检测画面变化并自动点评，暂停画面自动跳过；Alt+Shift+W 随时关闭）`,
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

  useEffect(() => {
    liveWatchEnabledRef.current = liveWatchEnabled;
    if (!liveWatchEnabled) return;
    const intervalMs = Math.max(6, Math.min(60, settings.liveWatchIntervalSec || 12)) * 1000;
    const timer = window.setInterval(() => {
      void captureScreenReactRef.current('auto');
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveWatchEnabled, settings.liveWatchIntervalSec]);

  useEffect(() => {
    if (!hydrated || !inElectron || autoStartedWatchRef.current) return;
    if (!settings.autoStartLiveWatch) return;
    if (!hasAnyLlmKey) return;
    autoStartedWatchRef.current = true;
    lastWatchLumaRef.current = null;
    liveWatchEnabledRef.current = true;
    setLiveWatchEnabled(true);
  }, [hydrated, inElectron, settings.autoStartLiveWatch, hasAnyLlmKey]);

  return {
    isCapturingScreen,
    liveWatchEnabled,
    handleCaptureScreenReact,
    handleToggleLiveWatch,
    captureScreenReactRef,
    toggleLiveWatchRef,
  };
}
