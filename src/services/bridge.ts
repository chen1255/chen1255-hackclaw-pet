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
  VoiceCustomResponse,
} from '@shared/types';
import type { DataSourceConfig } from '@shared/dataAggregator';

interface ElectronBridgeApi {
  isElectron: true;
  setIgnoreMouse: (ignore: boolean) => Promise<boolean>;
  setManualClickThrough: (enabled: boolean) => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  getGameStatus: () => Promise<GameProcessStatus>;
  listDisplays?: () => Promise<DisplayInfo[]>;
  captureActiveScreen: (options?: ScreenCaptureOptions) => Promise<ScreenCaptureResult>;
  fetchPasswords: (
    config: DataSourceConfig,
  ) => Promise<{ bundle: DailyPasswordBundle; liveProfits: BlackSiteProfit[] }>;
  fetchCoolxiMarket: (coolxiBaseUrl: string) => Promise<MarketItemPrice[] | null>;
  getEnvKeyStatus: () => Promise<EnvKeyStatus>;
  chatWithHy4Flash: (payload: ChatRequestPayload) => Promise<any>;
  cancelAiStream?: (streamId: string) => Promise<boolean>;
  chatStreamWithHy4Flash: (
    payload: ChatRequestPayload,
    onEvent: (ev: StreamChatEvent) => void,
    customStreamId?: string,
  ) => Promise<void>;
  synthesizeQwenTts: (payload: TtsRequestPayload) => Promise<any>;
  synthesizeMinimaxTts?: (payload: TtsRequestPayload) => Promise<any>;
  synthesizeQwenTtsStream?: (
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    customStreamId?: string,
  ) => Promise<void>;
  synthesizeMinimaxTtsStream?: (
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    customStreamId?: string,
  ) => Promise<void>;
  openQwenTtsDuplexSession?: (
    payload: QwenTtsDuplexStartPayload,
    onEvent: (ev: StreamTtsEvent) => void,
  ) => Promise<{
    pushText: (text: string) => void;
    finish: () => void;
    cancel: () => void;
    done: Promise<void>;
  } | null>;
  transcribeQwenAsr: (payload: AsrRequestPayload) => Promise<any>;
  manageQwenCustomVoice?: (payload: VoiceCustomRequestPayload) => Promise<VoiceCustomResponse>;
  storageRead: <T>(key: string, fallback: T) => Promise<T>;
  storageWrite: <T>(key: string, value: T) => Promise<boolean>;
  storageClear: (keys: string[]) => Promise<boolean>;
  audioCacheGet: (cacheKey: string) => Promise<string | null>;
  audioCacheSet: (cacheKey: string, dataUrl: string) => Promise<boolean>;
  audioCacheClear: () => Promise<number>;
  onGameStatusChanged: (callback: (status: GameProcessStatus) => void) => () => void;
  onTrayCommand: (callback: (cmd: { type: string; value?: boolean }) => void) => () => void;
  setQuickMuteShortcut?: (accelerator: string) => Promise<string>;
}

declare global {
  interface Window {
    hackclawBridge?: ElectronBridgeApi;
  }
}

const memoryAudioCache = new Map<string, string>();
const LS_PREFIX = 'hackclaw_pet_v02_';

function getElectronBridge(): ElectronBridgeApi | null {
  if (typeof window !== 'undefined' && window.hackclawBridge?.isElectron) {
    return window.hackclawBridge;
  }
  return null;
}

export const isElectronEnv = (): boolean => Boolean(getElectronBridge());

async function postSseTtsStream(
  url: string,
  payload: TtsRequestPayload,
  onEvent: (ev: StreamTtsEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: 'done', ok: false, error: 'ABORTED' });
    return;
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const onAbort = () => {
    void reader?.cancel().catch(() => {});
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!resp.ok || !resp.body) {
      onEvent({ type: 'done', ok: false, error: `HTTP ${resp.status} 流式语音不可用` });
      return;
    }

    reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let gotDone = false;

    const processBlock = (block: string) => {
      for (const line of block.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const ev = JSON.parse(jsonStr) as StreamTtsEvent;
          if (ev.type === 'done') gotDone = true;
          onEvent(ev);
        } catch {
          // ignore partial frame
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() ?? '';
      for (const block of parts) {
        processBlock(block);
      }
    }

    if (signal?.aborted) {
      if (!gotDone) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      }
      return;
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processBlock(buffer);
    }

    if (!gotDone) {
      onEvent({ type: 'done', ok: false, error: '流式语音连接提前结束' });
    }
  } catch (err) {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    throw err;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

export const runtimeBridge = {
  async setIgnoreMouse(ignore: boolean): Promise<void> {
    const eb = getElectronBridge();
    if (eb) {
      await eb.setIgnoreMouse(ignore);
    }
  },

  async setManualClickThrough(enabled: boolean): Promise<void> {
    const eb = getElectronBridge();
    if (eb) {
      await eb.setManualClickThrough(enabled);
    }
  },

  async setAutoLaunch(enabled: boolean): Promise<boolean> {
    const eb = getElectronBridge();
    if (eb && typeof eb.setAutoLaunch === 'function') {
      return eb.setAutoLaunch(enabled);
    }
    return enabled;
  },

  async getGameStatus(): Promise<GameProcessStatus> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.getGameStatus();
    }
    return {
      isRunning: false,
      isForegroundFullscreen: false,
      processName: null,
      checkedAt: Date.now(),
      mode: 'web-simulation',
    };
  },

  async listDisplays(): Promise<DisplayInfo[]> {
    const eb = getElectronBridge();
    if (eb && typeof eb.listDisplays === 'function') {
      return eb.listDisplays();
    }
    return [];
  },

  async captureActiveScreen(options?: ScreenCaptureOptions): Promise<ScreenCaptureResult> {
    const eb = getElectronBridge();
    if (eb && typeof eb.captureActiveScreen === 'function') {
      return eb.captureActiveScreen(options);
    }
    if (options?.lightOnly) {
      return { ok: false, error: 'web_no_light_probe' };
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      return {
        ok: false,
        error: '当前浏览器不支持屏幕抓帧，请直接使用 Ctrl+V 粘贴截图或拖拽图片，或在 Windows 客户端使用 Alt+Shift+S。',
      };
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 120));
      const maxW = 1280;
      const scale = Math.min(1, maxW / Math.max(1, video.videoWidth));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { ok: false, error: '无法初始化画布截取画面' };
      }
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);

      // Compute 16x9 luma fingerprint for consistency with Electron path
      const mini = document.createElement('canvas');
      mini.width = 16;
      mini.height = 9;
      const mctx = mini.getContext('2d');
      let lumaSamples: number[] | undefined;
      if (mctx) {
        mctx.drawImage(video, 0, 0, 16, 9);
        const pixels = mctx.getImageData(0, 0, 16, 9).data;
        lumaSamples = [];
        for (let i = 0; i < pixels.length; i += 4) {
          lumaSamples.push(Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]));
        }
      }
      return { ok: true, dataUrl, width: w, height: h, lumaSamples };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `已取消或无法截取画面：${msg}` };
    } finally {
      if (stream) {
        for (const t of stream.getTracks()) t.stop();
      }
    }
  },

  async fetchPasswords(
    config: DataSourceConfig,
  ): Promise<{ bundle: DailyPasswordBundle; liveProfits: BlackSiteProfit[] }> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.fetchPasswords(config);
    }
    const resp = await fetch('/api/passwords', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.json();
  },

  async fetchCoolxiMarket(coolxiBaseUrl: string): Promise<MarketItemPrice[] | null> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.fetchCoolxiMarket(coolxiBaseUrl);
    }
    const resp = await fetch('/api/market', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coolxiBaseUrl }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { items?: MarketItemPrice[] | null };
    return data.items ?? null;
  },

  async getEnvKeyStatus(): Promise<EnvKeyStatus> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.getEnvKeyStatus();
    }
    try {
      const resp = await fetch('/api/env-status');
      if (!resp.ok) {
        return {
          hasEnvLlmKey: false,
          hasEnvDashscopeKey: false,
          hasEnvTokenPlanKey: false,
          hasEnvPaygKey: false,
          hasEnvMinimaxKey: false,
        };
      }
      return resp.json();
    } catch {
      return {
        hasEnvLlmKey: false,
        hasEnvDashscopeKey: false,
        hasEnvTokenPlanKey: false,
        hasEnvPaygKey: false,
        hasEnvMinimaxKey: false,
      };
    }
  },

  async chatWithHy4Flash(payload: ChatRequestPayload): Promise<{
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
  }> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.chatWithHy4Flash(payload);
    }
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `HTTP ${resp.status} 非 JSON 响应: ${text.slice(0, 80)}`,
      };
    }
  },

  async chatStreamWithHy4Flash(
    payload: ChatRequestPayload,
    onEvent: (ev: StreamChatEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }

    const eb = getElectronBridge();
    if (eb && typeof eb.chatStreamWithHy4Flash === 'function') {
      const streamId = `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const onAbort = () => {
        void eb.cancelAiStream?.(streamId);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        return await eb.chatStreamWithHy4Flash(payload, onEvent, streamId);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    }

    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const onAbort = () => {
      void reader?.cancel().catch(() => {});
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const resp = await fetch('/api/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      if (!resp.ok || !resp.body) {
        const fallback = await this.chatWithHy4Flash(payload);
        onEvent({
          type: 'done',
          ok: fallback.ok,
          message: fallback.message,
          error: fallback.error,
        });
        return;
      }

      reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let gotDone = false;

      const processBlock = (block: string) => {
        for (const line of block.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const ev = JSON.parse(jsonStr) as StreamChatEvent;
            if (ev.type === 'done') gotDone = true;
            onEvent(ev);
          } catch {
            // ignore partial frame
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? '';
        for (const block of parts) {
          processBlock(block);
        }
      }

      if (signal?.aborted) {
        if (!gotDone) {
          onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        }
        return;
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processBlock(buffer);
      }

      if (!gotDone) {
        const fallback = await this.chatWithHy4Flash(payload);
        onEvent({
          type: 'done',
          ok: fallback.ok,
          message: fallback.message,
          error: fallback.error || '流式连接提前结束',
        });
      }
    } catch (err) {
      if (signal?.aborted) {
        onEvent({ type: 'done', ok: false, error: 'ABORTED' });
        return;
      }
      throw err;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  },

  async synthesizeQwenTts(payload: TtsRequestPayload): Promise<{
    ok: boolean;
    audioDataUrl?: string;
    mimeType?: string;
    reusedSocket?: boolean;
    error?: string;
  }> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.synthesizeQwenTts({
        ...payload,
        settings: { ...payload.settings, ttsProvider: payload.settings.ttsProvider ?? 'qwen' },
      });
    }
    const resp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        settings: { ...payload.settings, ttsProvider: payload.settings.ttsProvider ?? 'qwen' },
      }),
    });
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `HTTP ${resp.status} 非 JSON 响应: ${text.slice(0, 80)}`,
      };
    }
  },

  async synthesizeQwenTtsStream(
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const eb = getElectronBridge();
    const scopedPayload: TtsRequestPayload = {
      ...payload,
      settings: { ...payload.settings, ttsProvider: payload.settings.ttsProvider ?? 'qwen' },
    };
    if (eb?.synthesizeQwenTtsStream) {
      const streamId = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const onAbort = () => {
        void eb.cancelAiStream?.(streamId);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        await eb.synthesizeQwenTtsStream(scopedPayload, onEvent, streamId);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
      return;
    }
    await postSseTtsStream('/api/tts-stream', scopedPayload, onEvent, signal);
  },

  async synthesizeMinimaxTts(payload: TtsRequestPayload): Promise<{
    ok: boolean;
    audioDataUrl?: string;
    mimeType?: string;
    error?: string;
  }> {
    const eb = getElectronBridge();
    const scopedPayload: TtsRequestPayload = {
      ...payload,
      settings: { ...payload.settings, ttsProvider: 'minimax' },
    };
    if (eb?.synthesizeMinimaxTts) {
      return eb.synthesizeMinimaxTts(scopedPayload);
    }
    const resp = await fetch('/api/minimax-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scopedPayload),
    });
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `HTTP ${resp.status} 非 JSON 响应: ${text.slice(0, 80)}`,
      };
    }
  },

  async synthesizeMinimaxTtsStream(
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) {
      onEvent({ type: 'done', ok: false, error: 'ABORTED' });
      return;
    }
    const eb = getElectronBridge();
    const scopedPayload: TtsRequestPayload = {
      ...payload,
      settings: { ...payload.settings, ttsProvider: 'minimax' },
    };
    if (eb?.synthesizeMinimaxTtsStream) {
      const streamId = `mm-tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const onAbort = () => {
        void eb.cancelAiStream?.(streamId);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        await eb.synthesizeMinimaxTtsStream(scopedPayload, onEvent, streamId);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
      return;
    }
    await postSseTtsStream('/api/minimax-tts-stream', scopedPayload, onEvent, signal);
  },

  async synthesizeTts(payload: TtsRequestPayload): Promise<{
    ok: boolean;
    audioDataUrl?: string;
    mimeType?: string;
    reusedSocket?: boolean;
    error?: string;
  }> {
    const provider = payload.settings.ttsProvider ?? 'minimax';
    if (provider === 'minimax') {
      return this.synthesizeMinimaxTts(payload);
    }
    return this.synthesizeQwenTts(payload);
  },

  async synthesizeTtsStream(
    payload: TtsRequestPayload,
    onEvent: (ev: StreamTtsEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const provider = payload.settings.ttsProvider ?? 'minimax';
    if (provider === 'minimax') {
      await this.synthesizeMinimaxTtsStream(payload, onEvent, signal);
      return;
    }
    await this.synthesizeQwenTtsStream(payload, onEvent, signal);
  },

  async openQwenTtsDuplexSession(
    payload: QwenTtsDuplexStartPayload,
    onEvent: (ev: StreamTtsEvent) => void,
  ) {
    const eb = getElectronBridge();
    if (eb?.openQwenTtsDuplexSession) {
      return eb.openQwenTtsDuplexSession(payload, onEvent);
    }
    return null;
  },

  async transcribeQwenAsr(payload: AsrRequestPayload): Promise<{
    ok: boolean;
    text?: string;
    error?: string;
  }> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.transcribeQwenAsr(payload);
    }
    const resp = await fetch('/api/asr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `HTTP ${resp.status} 非 JSON 响应: ${text.slice(0, 80)}`,
      };
    }
  },

  async manageQwenCustomVoice(payload: VoiceCustomRequestPayload): Promise<VoiceCustomResponse> {
    const eb = getElectronBridge();
    if (eb?.manageQwenCustomVoice) {
      return eb.manageQwenCustomVoice(payload);
    }
    const resp = await fetch('/api/voice-custom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `HTTP ${resp.status} 非 JSON 响应: ${text.slice(0, 80)}`,
      };
    }
  },

  async storageRead<T>(key: string, fallback: T): Promise<T> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.storageRead(key, fallback);
    }
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  async storageWrite<T>(key: string, value: T): Promise<boolean> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.storageWrite(key, value);
    }
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  async storageClear(keys: string[]): Promise<boolean> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.storageClear(keys);
    }
    for (const k of keys) {
      localStorage.removeItem(LS_PREFIX + k);
    }
    return true;
  },

  async audioCacheGet(cacheKey: string): Promise<string | null> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.audioCacheGet(cacheKey);
    }
    return memoryAudioCache.get(cacheKey) ?? null;
  },

  async audioCacheSet(cacheKey: string, dataUrl: string): Promise<void> {
    const eb = getElectronBridge();
    if (eb) {
      await eb.audioCacheSet(cacheKey, dataUrl);
      return;
    }
    if (memoryAudioCache.size > 60) {
      const firstKey = memoryAudioCache.keys().next().value;
      if (firstKey) memoryAudioCache.delete(firstKey);
    }
    memoryAudioCache.set(cacheKey, dataUrl);
  },

  async audioCacheClear(): Promise<number> {
    const eb = getElectronBridge();
    if (eb) {
      return eb.audioCacheClear();
    }
    const count = memoryAudioCache.size;
    memoryAudioCache.clear();
    return count;
  },

  onGameStatusChanged(cb: (status: GameProcessStatus) => void): () => void {
    const eb = getElectronBridge();
    if (eb) {
      return eb.onGameStatusChanged(cb);
    }
    return () => {};
  },

  onTrayCommand(cb: (cmd: { type: string; value?: boolean }) => void): () => void {
    const eb = getElectronBridge();
    if (eb) {
      return eb.onTrayCommand(cb);
    }
    return () => {};
  },

  /** 把一键闭麦快捷键同步给主进程注册（仅 Electron 生效） */
  async setQuickMuteShortcut(accelerator: string): Promise<string> {
    const eb = getElectronBridge();
    if (eb && typeof eb.setQuickMuteShortcut === 'function') {
      return eb.setQuickMuteShortcut(accelerator);
    }
    return accelerator;
  },
};
