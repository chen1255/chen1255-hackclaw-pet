import { contextBridge, ipcRenderer } from 'electron';
import type {
  AsrRequestPayload,
  BlackSiteProfit,
  ChatRequestPayload,
  DailyPasswordBundle,
  GameProcessStatus,
  MarketItemPrice,
  ScreenCaptureOptions,
  ScreenCaptureResult,
  StreamChatEvent,
  StreamTtsEvent,
  TtsRequestPayload,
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
  getGameStatus: (): Promise<GameProcessStatus> => ipcRenderer.invoke('pet:get-game-status'),
  captureActiveScreen: (options?: ScreenCaptureOptions): Promise<ScreenCaptureResult> =>
    ipcRenderer.invoke('pet:capture-screen', options),
  fetchPasswords: (
    config: DataSourceConfig,
  ): Promise<{ bundle: DailyPasswordBundle; liveProfits: BlackSiteProfit[] }> =>
    ipcRenderer.invoke('data:get-passwords', config),
  fetchCoolxiMarket: (coolxiBaseUrl: string): Promise<MarketItemPrice[] | null> =>
    ipcRenderer.invoke('data:get-market', coolxiBaseUrl),
  getEnvKeyStatus: (): Promise<{ hasEnvLlmKey: boolean; hasEnvDashscopeKey: boolean }> =>
    ipcRenderer.invoke('ai:env-status'),
  chatWithHy4Flash: (payload: ChatRequestPayload) => ipcRenderer.invoke('ai:chat', payload),
  chatStreamWithHy4Flash: (
    payload: ChatRequestPayload,
    onEvent: (ev: StreamChatEvent) => void,
  ): Promise<void> => {
    const streamId = `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
  synthesizeQwenTtsStream: (
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
  ): Promise<void> => {
    const streamId = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
  transcribeQwenAsr: (payload: AsrRequestPayload) => ipcRenderer.invoke('ai:asr', payload),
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
