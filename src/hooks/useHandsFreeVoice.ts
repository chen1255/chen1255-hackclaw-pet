import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  AdaptiveVoiceDetector,
  matchesWakeWord,
  parseCustomWakeWords,
  shouldAttachScreenForUtterance,
} from '@shared/vadDetector';
import { hasActiveQwenEnvKey, resolveActiveQwenApiKey } from '@shared/qwenProfile';
import type { EnvKeyStatus, UserSettings } from '@shared/types';
import { runtimeBridge } from '../services/bridge';
import { voiceEngine } from '../services/voiceEngine';
import type { DrawerTab } from '../components/CompanionDrawer';

export type HandsFreeStatus = 'off' | 'listening' | 'hearing' | 'transcribing';

const VAD_WORKLET_CODE = `
class HackclawVadProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor('hackclaw-vad-capture', HackclawVadProcessor);
`;

interface UseHandsFreeVoiceParams {
  hydrated: boolean;
  inElectron: boolean;
  settings: UserSettings;
  envKeyStatus: EnvKeyStatus;
  combatQuietActive?: boolean;
  isSending: boolean;
  isSendingRef: MutableRefObject<boolean>;
  handleSendMessage: (
    userText: string,
    imageDataUrl?: string,
    options?: {
      visionMode?: 'screenshot' | 'live_screen' | 'live_watch' | 'settlement';
      forceVoice?: boolean;
    },
  ) => Promise<{ spoke: boolean; silent: boolean } | void>;
  onBargeIn?: () => void;
  setDrawerOpen: Dispatch<SetStateAction<boolean>>;
  setDrawerTab: Dispatch<SetStateAction<DrawerTab>>;
  showToast: (msg: string) => void;
}

export function useHandsFreeVoice({
  hydrated,
  inElectron,
  settings,
  envKeyStatus,
  combatQuietActive = false,
  isSending,
  isSendingRef,
  handleSendMessage,
  onBargeIn,
  setDrawerOpen,
  setDrawerTab,
  showToast,
}: UseHandsFreeVoiceParams) {
  const [handsFreeEnabled, setHandsFreeEnabled] = useState(false);
  const [handsFreeStatus, setHandsFreeStatus] = useState<HandsFreeStatus>('off');

  const detectorRef = useRef<AdaptiveVoiceDetector | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const legacyNodeRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const enabledRef = useRef(false);
  const pendingTranscriptRef = useRef<{ text: string; at: number; buffered: boolean } | null>(null);
  const sessionRef = useRef(0);
  const sendingVoiceRef = useRef(false);
  const latestSpeechRef = useRef(0);
  const expiryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toggleHandsFreeVoiceRef = useRef<() => void>(() => {});
  const autoAppliedRef = useRef(false);
  const lastTelemetryEmitRef = useRef(0);
  const prevMicDeviceRef = useRef<string | undefined>(settings.preferredMicDeviceId);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const handleSendRef = useRef(handleSendMessage);
  handleSendRef.current = handleSendMessage;
  const onBargeInRef = useRef(onBargeIn);
  onBargeInRef.current = onBargeIn;

  const hasDashscopeKey = Boolean(
    resolveActiveQwenApiKey(settings) || hasActiveQwenEnvKey(settings.qwenVoiceProfile, envKeyStatus),
  );

  const flushTranscript = useCallback(async function flush() {
    const item = pendingTranscriptRef.current;
    if (!item || !enabledRef.current || isSendingRef.current || sendingVoiceRef.current) return;
    const session = sessionRef.current;
    sendingVoiceRef.current = true;
    try {
      const cur = settingsRef.current;
      const vision = inElectron && (shouldAttachScreenForUtterance(item.text) || cur.handsFreeAlwaysAttachScreen);
      const cap = vision ? await runtimeBridge.captureActiveScreen({ displayId: cur.liveWatchDisplayId ?? undefined }).catch(() => null) : null;
      if (session !== sessionRef.current || !enabledRef.current || pendingTranscriptRef.current !== item) return;
      if (isSendingRef.current) { item.buffered = true; return; }
      pendingTranscriptRef.current = null;
      if (item.buffered && Date.now() - item.at >= 6000) return;
      if (cap?.ok && cap.dataUrl) {
        await handleSendRef.current(item.text, cap.dataUrl, { visionMode: "live_screen", forceVoice: true });
      } else {
        await handleSendRef.current(item.text, undefined, { forceVoice: true });
      }
    } catch {
      if (pendingTranscriptRef.current === item) pendingTranscriptRef.current = null;
    } finally {
      if (session === sessionRef.current) {
        sendingVoiceRef.current = false;
        if (pendingTranscriptRef.current && !isSendingRef.current) void flush();
      }
    }
  }, [inElectron, isSendingRef]);

  useEffect(() => {
    if (!isSending) void flushTranscript();
  }, [isSending, flushTranscript]);

  const stopMonitor = useCallback(async () => {
    enabledRef.current = false;
    sessionRef.current++;
    pendingTranscriptRef.current = null;
    sendingVoiceRef.current = false;
    if (expiryRef.current !== null) clearTimeout(expiryRef.current);
    setHandsFreeEnabled(false);
    setHandsFreeStatus('off');
    voiceEngine.emitVadTelemetry(null);
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      workletNodeRef.current = null;
    }
    if (legacyNodeRef.current) {
      try {
        legacyNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      legacyNodeRef.current = null;
    }
    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // ignore
      }
      muteGainRef.current = null;
    }
    if (audioCtxRef.current) {
      await audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    detectorRef.current?.reset();
    detectorRef.current = null;
  }, []);

  const processPcmFrame = useCallback(
    (pcm: Float32Array, sampleRate: number) => {
      if (!enabledRef.current || !detectorRef.current) return;
      const isAssistantSpeaking = voiceEngine.isCurrentlySpeaking();
      const events = detectorRef.current.push(pcm, isAssistantSpeaking);
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowPerf - lastTelemetryEmitRef.current >= 100) {
        lastTelemetryEmitRef.current = nowPerf;
        voiceEngine.emitVadTelemetry(detectorRef.current.getTelemetry('hands_free'));
      }

      for (const ev of events) {
        if (ev.type === 'barge_in') {
          voiceEngine.stopSpeaking();
          onBargeInRef.current?.();
          setHandsFreeStatus('hearing');
        } else if (ev.type === 'speech_start') {
          if (enabledRef.current) {
            setHandsFreeStatus('hearing');
          }
        } else if (ev.type === 'speech_end') {
          const session = sessionRef.current;
          const seq = ++latestSpeechRef.current;
          const at = Date.now();
          const buffered = isSendingRef.current || sendingVoiceRef.current;
          setHandsFreeStatus('transcribing');
          void (async () => {
            try {
              const curSettings = settingsRef.current;
              const res = await voiceEngine.transcribePcmChunks(
                ev.chunks,
                sampleRate,
                curSettings,
              );
              const transcript = res.text?.trim() || '';
              if (session !== sessionRef.current || !enabledRef.current || seq !== latestSpeechRef.current) return;
              if (res.ok && transcript) {
                const customWake = parseCustomWakeWords(curSettings.customWakeWords);
                if (
                  curSettings.handsFreeRequireWakeWord &&
                  !matchesWakeWord(transcript, customWake)
                ) {
                  return;
                }
                const item = { text: transcript, at, buffered: buffered || isSendingRef.current || sendingVoiceRef.current };
                const remaining = 6000 - (Date.now() - at);
                if (item.buffered && remaining <= 0) return;
                pendingTranscriptRef.current = item;
                if (expiryRef.current !== null) clearTimeout(expiryRef.current);
                expiryRef.current = setTimeout(() => {
                  if (pendingTranscriptRef.current === item) pendingTranscriptRef.current = null;
                }, Math.max(0, remaining));
                void flushTranscript();
              }
            } catch {
              // A failed transcription must not block the next utterance.
            } finally {
              if (session === sessionRef.current && seq === latestSpeechRef.current) {
                setHandsFreeStatus(enabledRef.current ? "listening" : "off");
              }
            }
          })();
        }
      }
    },
    [flushTranscript, isSendingRef],
  );

  const startMonitor = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('当前环境不支持麦克风连麦，请改用按住说话或文字输入');
      return false;
    }

    await stopMonitor();

    try {
      const preferredMic = settingsRef.current.preferredMicDeviceId?.trim();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(preferredMic ? { deviceId: { ideal: preferredMic } } : {}),
        },
      });
      streamRef.current = stream;

      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new AudioContextCtor({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const sr = ctx.sampleRate || 16000;

      detectorRef.current = new AdaptiveVoiceDetector(
        sr,
        settingsRef.current.handsFreeSensitivity ?? 'normal',
        settingsRef.current.handsFreeAllowBargeIn !== false,
        settingsRef.current.handsFreeThresholdScale ?? 1.0,
      );
      enabledRef.current = true;
      setHandsFreeEnabled(true);
      setHandsFreeStatus('listening');

      const source = ctx.createMediaStreamSource(stream);
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;
      silentSink.connect(ctx.destination);
      muteGainRef.current = silentSink;

      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        const blob = new Blob([VAD_WORKLET_CODE], { type: 'application/javascript' });
        const moduleUrl = URL.createObjectURL(blob);
        try {
          await ctx.audioWorklet.addModule(moduleUrl);
          if (!enabledRef.current) return false;
          const worklet = new AudioWorkletNode(ctx, 'hackclaw-vad-capture');
          workletNodeRef.current = worklet;
          worklet.port.onmessage = (ev: MessageEvent<Float32Array>) => {
            if (ev.data && ev.data.length > 0) {
              processPcmFrame(ev.data, sr);
            }
          };
          source.connect(worklet);
          worklet.connect(silentSink);
          return true;
        } finally {
          URL.revokeObjectURL(moduleUrl);
        }
      }

      const legacy = ctx.createScriptProcessor(2048, 1, 1);
      legacyNodeRef.current = legacy;
      legacy.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        if (ch && ch.length > 0) {
          processPcmFrame(new Float32Array(ch), sr);
        }
      };
      source.connect(legacy);
      legacy.connect(silentSink);
      return true;
    } catch (err) {
      await stopMonitor();
      const reason = err instanceof Error ? err.message : String(err);
      showToast(`无法开启免按键连麦：${reason}`);
      return false;
    }
  }, [processPcmFrame, showToast, stopMonitor]);

  const handleToggleHandsFreeVoice = useCallback(() => {
    if (enabledRef.current || handsFreeEnabled) {
      void stopMonitor();
      showToast('免按键语音连麦已关闭');
      return;
    }

    if (!hasDashscopeKey) {
      showToast('免按键连麦需要千问百炼 API Key 做语音识别，请先在「设置」中填写');
      setDrawerOpen(true);
      setDrawerTab('settings');
      return;
    }

    void startMonitor().then((ok) => {
      if (ok) {
        showToast('免按键连麦已开启（直接开口说话即可，Alt+Shift+L 随时关闭）');
      }
    });
  }, [handsFreeEnabled, hasDashscopeKey, setDrawerOpen, setDrawerTab, showToast, startMonitor, stopMonitor]);

  useEffect(() => {
    const effectiveSensitivity =
      combatQuietActive && !settings.handsFreeRequireWakeWord
        ? 'low'
        : settings.handsFreeSensitivity ?? 'normal';
    detectorRef.current?.setSensitivity(effectiveSensitivity);
  }, [combatQuietActive, settings.handsFreeRequireWakeWord, settings.handsFreeSensitivity]);

  useEffect(() => {
    detectorRef.current?.setAllowBargeIn(settings.handsFreeAllowBargeIn !== false);
  }, [settings.handsFreeAllowBargeIn]);

  useEffect(() => {
    detectorRef.current?.setThresholdScale(settings.handsFreeThresholdScale ?? 1.0);
  }, [settings.handsFreeThresholdScale]);

  useEffect(() => {
    if (prevMicDeviceRef.current === settings.preferredMicDeviceId) return;
    prevMicDeviceRef.current = settings.preferredMicDeviceId;
    if (enabledRef.current) {
      void startMonitor();
    }
  }, [settings.preferredMicDeviceId, startMonitor]);

  useEffect(() => {
    toggleHandsFreeVoiceRef.current = handleToggleHandsFreeVoice;
  }, [handleToggleHandsFreeVoice]);

  useEffect(() => {
    if (!hydrated || autoAppliedRef.current) return;
    if (!settings.handsFreeVoiceEnabled || !hasDashscopeKey) return;
    autoAppliedRef.current = true;
    void startMonitor();
  }, [hydrated, settings.handsFreeVoiceEnabled, hasDashscopeKey, startMonitor]);

  useEffect(() => {
    return () => {
      void stopMonitor();
    };
  }, [stopMonitor]);

  return {
    handsFreeEnabled,
    handsFreeStatus,
    handleToggleHandsFreeVoice,
    toggleHandsFreeVoiceRef,
  };
}
