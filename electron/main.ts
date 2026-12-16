import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, Tray } from 'electron';
import { aggregateDailyPasswords, fetchCoolxiMarketPrices } from '../shared/dataAggregator';
import { loadLocalEnvFiles } from '../shared/envLoader';
import { isTokenPlanApiKey } from '../shared/qwenProfile';
import {
  callHy4FlashChat,
  callHy4FlashChatStream,
  callMinimaxTts,
  callMinimaxTtsStream,
  callQwenAsr,
  callQwenVoiceCustomization,
  callTts,
  callTtsStream,
  createQwenAudioWsDuplexSession,
} from '../shared/aiClient';
import { isAllowedNavigationUrl } from './navigationGuard';
import { checkDeltaForceProcess, disposeProcessMonitor } from './processMonitor';
import { captureScreenFrame } from './screenCapture';
import { QuickMuteShortcutController } from './shortcutManager';
import { LocalStorageManager } from './storage';
import type {
  AsrRequestPayload,
  ChatRequestPayload,
  DisplayInfo,
  QwenTtsDuplexStartPayload,
  ScreenCaptureOptions,
  TtsRequestPayload,
  VoiceCustomRequestPayload,
} from '../shared/types';

loadLocalEnvFiles([process.cwd(), path.resolve(__dirname, '../..')]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let rebuildTrayMenu: (() => void) | null = null;
let storage: LocalStorageManager;
let monitorTimer: NodeJS.Timeout | null = null;
let manualClickThrough = false;
let windowCaptureProtected = false;
let activeDisplayId: number | null = null;
const activeStreamControllers = new Map<string, AbortController>();
const activeDuplexTtsSessions = new Map<
  string,
  { pushText: (text: string) => void; finish: () => void; cancel: () => void }
>();
const quickMuteController = new QuickMuteShortcutController(
  {
    isRegistered: (acc) => globalShortcut.isRegistered(acc),
    register: (acc, cb) => globalShortcut.register(acc, cb),
    unregister: (acc) => globalShortcut.unregister(acc),
  },
  'Alt+M',
);

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL) || !app.isPackaged;

function createTrayIcon() {
  const iconCandidates = [
    path.join(__dirname, '../../build/icon.png'),
    path.join(process.resourcesPath || '', 'build/icon.png'),
  ];
  for (const candidate of iconCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        return img.resize({ width: 32, height: 32 });
      }
    }
  }
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#12161B" stroke="#2DD4BF" stroke-width="2"/>
      <path d="M9 12 L16 8 L23 12 L21 22 L16 25 L11 22 Z" fill="#1E293B" stroke="#2DD4BF" stroke-width="1.5"/>
      <circle cx="13" cy="15" r="2" fill="#2DD4BF"/>
      <circle cx="19" cy="15" r="2" fill="#2DD4BF"/>
      <path d="M13 20 Q16 22 19 20" stroke="#EEF2F5" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    </svg>
  `.trim();
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl);
}

function moveWindowToDisplay(displayId: number) {
  if (!mainWindow) return;
  const target = screen.getAllDisplays().find((d) => d.id === displayId) || screen.getPrimaryDisplay();
  activeDisplayId = target.id;
  storage?.writeJson('active_display_id', activeDisplayId);
  const { x, y, width, height } = target.workArea;
  mainWindow.setBounds({ x, y, width, height });
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
}

function createPetWindow() {
  const savedDisplayId = storage?.readJson<number | null>('active_display_id', null);
  const displays = screen.getAllDisplays();
  const targetDisplay =
    (savedDisplayId ? displays.find((d) => d.id === savedDisplayId) : null) ||
    screen.getPrimaryDisplay();
  activeDisplayId = targetDisplay.id;
  const { x, y, width, height } = targetDisplay.workArea;

  mainWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: false,
    backgroundColor: '#00000000',
    icon: createTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const prodIndexPath = path.join(__dirname, '../../dist/index.html');
  const allowedTarget = isDev ? devUrl : pathToFileURL(prodIndexPath).toString();
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigationUrl(url, allowedTarget, isDev)) {
      event.preventDefault();
    }
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  windowCaptureProtected = false;
  if (process.platform === 'win32') {
    try {
      mainWindow.setContentProtection(true);
      windowCaptureProtected = true;
    } catch {
      windowCaptureProtected = false;
    }
  }

  if (isDev) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(prodIndexPath);
  }

  mainWindow.on('closed', () => {
    windowCaptureProtected = false;
    mainWindow = null;
  });
}

function registerQuickMuteShortcut(accelerator: string): string {
  return quickMuteController.apply(accelerator, () => {
    // 立即打断正在播报的 TTS 由渲染进程处理（voiceEngine.setQuickMuted）
    mainWindow?.webContents.send('tray:command', { type: 'toggle_quick_mute' });
  });
}

function registerGlobalShortcuts() {
  // Works even while Delta Force is fullscreen (no alt-tab required!)
  try {
    registerQuickMuteShortcut(quickMuteController.getCurrent());
    globalShortcut.register('Alt+Shift+P', () => {
      mainWindow?.webContents.send('tray:command', { type: 'broadcast_passwords' });
    });
    globalShortcut.register('Alt+Shift+H', () => {
      mainWindow?.show();
      mainWindow?.webContents.send('tray:command', { type: 'toggle_drawer' });
    });
    globalShortcut.register('Alt+Shift+V', () => {
      mainWindow?.show();
      mainWindow?.webContents.send('tray:command', { type: 'trigger_voice_input' });
    });
    globalShortcut.register('Alt+Shift+M', () => {
      mainWindow?.webContents.send('tray:command', { type: 'toggle_mute' });
    });
    globalShortcut.register('Alt+Shift+X', () => {
      manualClickThrough = !manualClickThrough;
      mainWindow?.setIgnoreMouseEvents(true, { forward: true });
      mainWindow?.webContents.send('tray:command', {
        type: 'set_click_through',
        value: manualClickThrough,
      });
      rebuildTrayMenu?.();
    });
    globalShortcut.register('Alt+Shift+S', () => {
      mainWindow?.webContents.send('tray:command', { type: 'capture_screen_react' });
    });
    globalShortcut.register('Alt+Shift+W', () => {
      mainWindow?.webContents.send('tray:command', { type: 'toggle_live_watch' });
    });
    globalShortcut.register('Alt+Shift+L', () => {
      mainWindow?.webContents.send('tray:command', { type: 'toggle_hands_free_voice' });
    });
  } catch {
    // Ignore shortcut registration failures on restricted OS environments
  }
}

function createSystemTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('骇爪小麦 · 三角洲行动桌宠助手（粉丝二创）');

  const rebuildMenu = () => {
    const displays = screen.getAllDisplays();
    const displaySubmenu: Electron.MenuItemConstructorOptions[] = displays.map((d, idx) => ({
      label: `${d.id === activeDisplayId ? '● ' : ''}屏幕 ${idx + 1}（${d.bounds.width}×${d.bounds.height}${d.id === screen.getPrimaryDisplay().id ? ' 主屏' : ' 副屏'}）`,
      click: () => {
        moveWindowToDisplay(d.id);
        rebuildMenu();
      },
    }));

    const menu = Menu.buildFromTemplate([
      {
        label: '显示 / 切换面板 (Alt+Shift+H)',
        click: () => {
          if (!mainWindow) return;
          mainWindow.show();
          mainWindow.setAlwaysOnTop(true, 'screen-saver');
          mainWindow.webContents.send('tray:command', { type: 'toggle_drawer' });
        },
      },
      {
        label: '看一眼当前画面并点评 (Alt+Shift+S)',
        click: () => {
          mainWindow?.webContents.send('tray:command', { type: 'capture_screen_react' });
        },
      },
      {
        label: '开启 / 关闭实时画面伴看 (Alt+Shift+W)',
        click: () => {
          mainWindow?.webContents.send('tray:command', { type: 'toggle_live_watch' });
        },
      },
      {
        label: '开启 / 关闭免按键语音连麦 (Alt+Shift+L)',
        click: () => {
          mainWindow?.webContents.send('tray:command', { type: 'toggle_hands_free_voice' });
        },
      },
      {
        label: '语音播报今日密码 (Alt+Shift+P)',
        click: () => {
          mainWindow?.webContents.send('tray:command', { type: 'broadcast_passwords' });
        },
      },
      {
        label: '打开今日密码情报面板',
        click: () => {
          mainWindow?.show();
          mainWindow?.webContents.send('tray:command', { type: 'open_intel' });
        },
      },
      {
        label: '切换显示屏幕（多屏支持）',
        submenu: displaySubmenu,
      },
      { type: 'separator' },
      {
        label: manualClickThrough ? '✓ 点击穿透已开启 (Alt+Shift+X)' : '开启全局点击穿透 (Alt+Shift+X)',
        click: () => {
          manualClickThrough = !manualClickThrough;
          mainWindow?.setIgnoreMouseEvents(true, { forward: true });
          mainWindow?.webContents.send('tray:command', {
            type: 'set_click_through',
            value: manualClickThrough,
          });
          rebuildMenu();
        },
      },
      {
        label: '切换语音静音 (Alt+Shift+M)',
        click: () => {
          mainWindow?.webContents.send('tray:command', { type: 'toggle_mute' });
        },
      },
      { type: 'separator' },
      {
        label: '退出骇爪小麦',
        click: () => {
          app.quit();
        },
      },
    ]);
    tray?.setContextMenu(menu);
  };

  rebuildTrayMenu = rebuildMenu;
  rebuildMenu();
  screen.on('display-added', rebuildMenu);
  screen.on('display-removed', rebuildMenu);
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.webContents.send('tray:command', { type: 'focus_pet' });
  });
}

function listDisplays(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => {
    const isPrimary = d.id === primaryId;
    const isPetDisplay = d.id === activeDisplayId;
    return {
      id: d.id,
      label: `屏幕 ${idx + 1}（${d.bounds.width}×${d.bounds.height}${isPrimary ? ' 主屏' : ' 副屏'}）`,
      width: d.bounds.width,
      height: d.bounds.height,
      isPrimary,
      isPetDisplay,
    };
  });
}

function registerIpcHandlers() {
  ipcMain.handle('pet:set-ignore-mouse', (_event, ignore: boolean) => {
    if (!mainWindow) return false;
    const effective = manualClickThrough ? true : Boolean(ignore);
    mainWindow.setIgnoreMouseEvents(effective, { forward: true });
    return true;
  });

  ipcMain.handle('pet:set-manual-click-through', (_event, enabled: boolean) => {
    manualClickThrough = Boolean(enabled);
    mainWindow?.setIgnoreMouseEvents(true, { forward: true });
    rebuildTrayMenu?.();
    return manualClickThrough;
  });

  ipcMain.handle('pet:set-quick-mute-shortcut', (_event, accelerator: string) =>
    registerQuickMuteShortcut(String(accelerator ?? '')),
  );
  ipcMain.handle('pet:set-auto-launch', (_event, enabled: boolean) => {
    const openAtLogin = Boolean(enabled);
    try {
      if (process.platform === 'win32' || process.platform === 'darwin') {
        app.setLoginItemSettings({ openAtLogin });
      }
      return openAtLogin;
    } catch {
      return false;
    }
  });

  ipcMain.handle('pet:get-game-status', async () => {
    return checkDeltaForceProcess();
  });

  ipcMain.handle('pet:list-displays', () => {
    return listDisplays();
  });

  ipcMain.handle('pet:capture-screen', async (_event, options?: ScreenCaptureOptions) => {
    const targetDisplayId = options?.displayId ?? activeDisplayId;
    const skipFade = windowCaptureProtected || targetDisplayId !== activeDisplayId;
    return captureScreenFrame(mainWindow, targetDisplayId, options, skipFade);
  });

  ipcMain.handle('data:get-passwords', async (_event, config) => {
    return aggregateDailyPasswords(config || {});
  });

  ipcMain.handle('data:get-market', async (_event, coolxiBaseUrl: string) => {
    return fetchCoolxiMarketPrices(coolxiBaseUrl || '');
  });

  ipcMain.handle('ai:env-status', () => {
    const hasEnvTokenPlanKey = Boolean(
      process.env.TOKEN_PLAN_API_KEY?.trim() || isTokenPlanApiKey(process.env.DASHSCOPE_API_KEY),
    );
    const hasEnvPaygKey = Boolean(
      process.env.DASHSCOPE_API_KEY?.trim() && !isTokenPlanApiKey(process.env.DASHSCOPE_API_KEY),
    );
    return {
      hasEnvLlmKey: Boolean(process.env.TOKENHUB_API_KEY?.trim() || process.env.HY4_API_KEY?.trim()),
      hasEnvDashscopeKey: hasEnvTokenPlanKey || hasEnvPaygKey,
      hasEnvTokenPlanKey,
      hasEnvPaygKey,
      hasEnvMinimaxKey: Boolean(process.env.MINIMAX_API_KEY?.trim()),
    };
  });

  ipcMain.handle('ai:chat', async (_event, payload: ChatRequestPayload) => {
    return callHy4FlashChat(payload);
  });

  const runTrackedStream = async (
    streamId: string,
    fn: (signal: AbortSignal) => Promise<void>,
  ) => {
    const existing = activeStreamControllers.get(streamId);
    if (existing) {
      existing.abort();
      activeStreamControllers.delete(streamId);
    }
    const controller = new AbortController();
    activeStreamControllers.set(streamId, controller);
    try {
      await fn(controller.signal);
    } finally {
      if (activeStreamControllers.get(streamId) === controller) {
        activeStreamControllers.delete(streamId);
      }
    }
  };

  ipcMain.handle('ai:stream-cancel', (_event, streamId: string) => {
    const controller = activeStreamControllers.get(streamId);
    if (controller) {
      activeStreamControllers.delete(streamId);
      controller.abort();
      return true;
    }
    return false;
  });

  ipcMain.handle('ai:chat-stream', async (event, streamId: string, payload: ChatRequestPayload) => {
    await runTrackedStream(streamId, (signal) =>
      callHy4FlashChatStream(
        payload,
        (chunk) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:chat-stream-event', streamId, chunk);
          }
        },
        signal,
      ),
    );
    return true;
  });

  ipcMain.handle('ai:tts', async (_event, payload: TtsRequestPayload) => {
    return callTts(payload);
  });

  ipcMain.handle('ai:tts-stream', async (event, streamId: string, payload: TtsRequestPayload) => {
    await runTrackedStream(streamId, (signal) =>
      callTtsStream(
        payload,
        (chunk) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:tts-stream-event', streamId, chunk);
          }
        },
        signal,
      ),
    );
    return true;
  });

  ipcMain.handle('ai:minimax-tts', async (_event, payload: TtsRequestPayload) => {
    return callMinimaxTts(payload);
  });

  ipcMain.handle('ai:minimax-tts-stream', async (event, streamId: string, payload: TtsRequestPayload) => {
    await runTrackedStream(streamId, (signal) =>
      callMinimaxTtsStream(
        payload,
        (chunk) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:tts-stream-event', streamId, chunk);
          }
        },
        signal,
      ),
    );
    return true;
  });

  ipcMain.handle(
    'ai:tts-duplex-start',
    async (event, streamId: string, payload: QwenTtsDuplexStartPayload) => {
      const existing = activeDuplexTtsSessions.get(streamId);
      if (existing) {
        activeDuplexTtsSessions.delete(streamId);
        existing.cancel();
      }
      const session = await createQwenAudioWsDuplexSession(payload, (chunk) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send('ai:tts-stream-event', streamId, chunk);
        }
        if (chunk.type === 'done') {
          activeDuplexTtsSessions.delete(streamId);
        }
      });
      if (!session) return false;
      activeDuplexTtsSessions.set(streamId, session);
      return true;
    },
  );

  ipcMain.handle('ai:tts-duplex-push', (_event, streamId: string, text: string) => {
    activeDuplexTtsSessions.get(streamId)?.pushText(text);
    return true;
  });

  ipcMain.handle('ai:tts-duplex-finish', (_event, streamId: string) => {
    activeDuplexTtsSessions.get(streamId)?.finish();
    return true;
  });

  ipcMain.handle('ai:tts-duplex-cancel', (_event, streamId: string) => {
    const session = activeDuplexTtsSessions.get(streamId);
    if (session) {
      activeDuplexTtsSessions.delete(streamId);
      session.cancel();
    }
    return true;
  });

  ipcMain.handle('ai:asr', async (_event, payload: AsrRequestPayload) => {
    return callQwenAsr(payload);
  });

  ipcMain.handle('ai:voice-custom', async (_event, payload: VoiceCustomRequestPayload) => {
    return callQwenVoiceCustomization(payload);
  });

  ipcMain.handle('storage:read', (_event, key: string, fallback: unknown) => {
    return storage.readJson(key, fallback);
  });

  ipcMain.handle('storage:write', (_event, key: string, value: unknown) => {
    return storage.writeJson(key, value);
  });

  ipcMain.handle('storage:clear', (_event, keys: string[]) => {
    return storage.clearKeys(keys);
  });

  ipcMain.handle('audio-cache:get', (_event, cacheKey: string) => {
    return storage.getCachedAudioAsync(cacheKey);
  });

  ipcMain.handle('audio-cache:set', (_event, cacheKey: string, dataUrl: string) => {
    return storage.setCachedAudioAsync(cacheKey, dataUrl);
  });

  ipcMain.handle('audio-cache:clear', () => {
    return storage.clearAudioCacheAsync();
  });
}

function startProcessMonitorLoop() {
  let lastKey = '';
  let polling = false;
  const poll = async () => {
    if (polling || !mainWindow || mainWindow.isDestroyed()) return;
    polling = true;
    try {
      const status = await checkDeltaForceProcess();
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const key = `${status.isRunning}|${status.isForeground}|${status.isForegroundFullscreen}|${status.processName}`;
      if (key !== lastKey) {
        lastKey = key;
        mainWindow.webContents.send('game:status-changed', status);
      }
    } finally {
      polling = false;
    }
  };
  monitorTimer = setInterval(poll, 5000);
  void poll();
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      mainWindow.webContents.send('tray:command', { type: 'focus_pet' });
    }
  });

  app.whenReady().then(() => {
    storage = new LocalStorageManager(app.getPath('userData'));
    registerIpcHandlers();
    createPetWindow();
    createSystemTray();
    registerGlobalShortcuts();
    startProcessMonitorLoop();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createPetWindow();
      }
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  quickMuteController.resetOnUnregisterAll();
  disposeProcessMonitor();
  for (const controller of activeStreamControllers.values()) {
    controller.abort();
  }
  activeStreamControllers.clear();
  for (const session of activeDuplexTtsSessions.values()) {
    session.cancel();
  }
  activeDuplexTtsSessions.clear();
});

app.on('window-all-closed', () => {
  if (monitorTimer) clearInterval(monitorTimer);
  disposeProcessMonitor();
  for (const controller of activeStreamControllers.values()) {
    controller.abort();
  }
  activeStreamControllers.clear();
  for (const session of activeDuplexTtsSessions.values()) {
    session.cancel();
  }
  activeDuplexTtsSessions.clear();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
