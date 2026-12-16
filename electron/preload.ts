import { contextBridge, ipcRenderer } from 'electron';
import type {
  AsrRequestPayload,
  BlackSiteProfit,
  ChatRequestPayload,
  DailyPasswordBundle,
  DisplayInfo,
  EnvKeyStatus,
  GameProcessStatus,
  MarketItemPrice,
  QwenTtsDuplexStartPayload,
  ScreenCaptureOptions,
  ScreenCaptureResult,
  StreamChatEvent,
  StreamTtsEvent,
  TtsRequestPayload,
  VoiceCustomRequestPayload,
} from '../shared/types';
import type { DataSourceConfig } from '../shared/dataAggregator';

const hackclawBridge = {
  isElectron: true,
  setIgnoreMouse: (ignore: boolean): Promise<boolean> =>
    ipcRenderer.invoke('pet:set-ignore-mouse', ignore),
  setManualClickThrough: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('pet:set-manual-click-through', enabled),
  setAutoLaunch: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('pet:set-auto-launch', enabled),
  /** 注册/更新全局一键闭麦快捷键；返回最终生效的快捷键（注册失败时回退旧值） */
  setQuickMuteShortcut: (accelerator: string): Promise<string> =>
    ipcRenderer.invoke('pet:set-quick-mute-shortcut', accelerator),
  getGameStatus: (): Promise<GameProcessStatus> => ipcRenderer.invoke('pet:get-game-status'),
  listDisplays: (): Promise<DisplayInfo[]> => ipcRenderer.invoke('pet:list-displays'),
  captureActiveScreen: (options?: ScreenCaptureOptions): Promise<ScreenCaptureResult> =>
    ipcRenderer.invoke('pet:capture-screen', options),
  fetchPasswords: (
    config: DataSourceConfig,
  ): Promise<{ bundle: DailyPasswordBundle; liveProfits: BlackSiteProfit[] }> =>
    ipcRenderer.invoke('data:get-passwords', config),
  fetchCoolxiMarket: (coolxiBaseUrl: string): Promise<MarketItemPrice[] | null> =>
    ipcRenderer.invoke('data:get-market', coolxiBaseUrl),
  getEnvKeyStatus: (): Promise<EnvKeyStatus> => ipcRenderer.invoke('ai:env-status'),
  chatWithHy4Flash: (payload: ChatRequestPayload) => ipcRenderer.invoke('ai:chat', payload),
  cancelAiStream: (streamId: string): Promise<boolean> =>
    ipcRenderer.invoke('ai:stream-cancel', streamId),
  chatStreamWithHy4Flash: (
    payload: ChatRequestPayload,
    onEvent: (ev: StreamChatEvent) => void,
    customStreamId?: string,
  ): Promise<void> => {
    const streamId = customStreamId || `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      const listener = (_e: Electron.IpcRendererEvent, id: string, chunk: StreamChatEvent) => {
        if (id !== streamId) return;
        onEvent(chunk);
        if (chunk.type === 'done') {
          ipcRenderer.removeListener('ai:chat-stream-event', listener);
          resolve();
        }
      };
      ipcRenderer.on('ai:chat-stream-event', listener);
      ipcRenderer.invoke('ai:chat-stream', streamId, payload).catch((err) => {
        ipcRenderer.removeListener('ai:chat-stream-event', listener);
        onEvent({ type: 'done', ok: false, error: String(err) });
        resolve();
      });
    });
  },
  synthesizeQwenTts: (payload: TtsRequestPayload) => ipcRenderer.invoke('ai:tts', payload),
  synthesizeMinimaxTts: (payload: TtsRequestPayload) => ipcRenderer.invoke('ai:minimax-tts', payload),
  synthesizeQwenTtsStream: (
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    customStreamId?: string,
  ): Promise<void> => {
    const streamId = customStreamId || `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      const listener = (_e: Electron.IpcRendererEvent, id: string, chunk: StreamTtsEvent) => {
        if (id !== streamId) return;
        onEvent(chunk);
        if (chunk.type === 'done') {
          ipcRenderer.removeListener('ai:tts-stream-event', listener);
          resolve();
        }
      };
      ipcRenderer.on('ai:tts-stream-event', listener);
      ipcRenderer.invoke('ai:tts-stream', streamId, payload).catch((err) => {
        ipcRenderer.removeListener('ai:tts-stream-event', listener);
        onEvent({ type: 'done', ok: false, error: String(err) });
        resolve();
      });
    });
  },
  synthesizeMinimaxTtsStream: (
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    customStreamId?: string,
  ): Promise<void> => {
    const streamId =
      customStreamId || `mm-tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      const listener = (_e: Electron.IpcRendererEvent, id: string, chunk: StreamTtsEvent) => {
        if (id !== streamId) return;
        onEvent(chunk);
        if (chunk.type === 'done') {
          ipcRenderer.removeListener('ai:tts-stream-event', listener);
          resolve();
        }
      };
      ipcRenderer.on('ai:tts-stream-event', listener);
      ipcRenderer.invoke('ai:minimax-tts-stream', streamId, payload).catch((err) => {
        ipcRenderer.removeListener('ai:tts-stream-event', listener);
        onEvent({ type: 'done', ok: false, error: String(err) });
        resolve();
      });
    });
  },
  openQwenTtsDuplexSession: async (
    payload: QwenTtsDuplexStartPayload,
    onEvent: (ev: StreamTtsEvent) => void,
  ): Promise<{
    pushText: (text: string) => void;
    finish: () => void;
    cancel: () => void;
    done: Promise<void>;
  } | null> => {
    const streamId = `dpx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let resolveDone!: () => void;
    const done = new Promise<void>((res) => {
      resolveDone = res;
    });

    const listener = (_e: Electron.IpcRendererEvent, id: string, chunk: StreamTtsEvent) => {
      if (id !== streamId) return;
      onEvent(chunk);
      if (chunk.type === 'done') {
        ipcRenderer.removeListener('ai:tts-stream-event', listener);
        resolveDone();
      }
    };
    ipcRenderer.on('ai:tts-stream-event', listener);

    try {
      const started = await ipcRenderer.invoke('ai:tts-duplex-start', streamId, payload);
      if (!started) {
        ipcRenderer.removeListener('ai:tts-stream-event', listener);
        resolveDone();
        return null;
      }
    } catch {
      ipcRenderer.removeListener('ai:tts-stream-event', listener);
      resolveDone();
      return null;
    }

    return {
      pushText: (text: string) => {
        void ipcRenderer.invoke('ai:tts-duplex-push', streamId, text);
      },
      finish: () => {
        void ipcRenderer.invoke('ai:tts-duplex-finish', streamId);
      },
      cancel: () => {
        void ipcRenderer.invoke('ai:tts-duplex-cancel', streamId);
        ipcRenderer.removeListener('ai:tts-stream-event', listener);
        resolveDone();
      },
      done,
    };
  },
  transcribeQwenAsr: (payload: AsrRequestPayload) => ipcRenderer.invoke('ai:asr', payload),
  manageQwenCustomVoice: (payload: VoiceCustomRequestPayload) =>
    ipcRenderer.invoke('ai:voice-custom', payload),
  storageRead: <T>(key: string, fallback: T): Promise<T> =>
    ipcRenderer.invoke('storage:read', key, fallback),
  storageWrite: <T>(key: string, value: T): Promise<boolean> =>
    ipcRenderer.invoke('storage:write', key, value),
  storageClear: (keys: string[]): Promise<boolean> => ipcRenderer.invoke('storage:clear', keys),
  audioCacheGet: (cacheKey: string): Promise<string | null> =>
    ipcRenderer.invoke('audio-cache:get', cacheKey),
  audioCacheSet: (cacheKey: string, dataUrl: string): Promise<boolean> =>
    ipcRenderer.invoke('audio-cache:set', cacheKey, dataUrl),
  audioCacheClear: (): Promise<number> => ipcRenderer.invoke('audio-cache:clear'),
  onGameStatusChanged: (callback: (status: GameProcessStatus) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: GameProcessStatus) => callback(status);
    ipcRenderer.on('game:status-changed', listener);
    return () => ipcRenderer.removeListener('game:status-changed', listener);
  },
  onTrayCommand: (callback: (cmd: { type: string; value?: boolean }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, cmd: { type: string; value?: boolean }) =>
      callback(cmd);
    ipcRenderer.on('tray:command', listener);
    return () => ipcRenderer.removeListener('tray:command', listener);
  },
};

contextBridge.exposeInMainWorld('hackclawBridge', hackclawBridge);

export type HackclawElectronBridge = typeof hackclawBridge;
