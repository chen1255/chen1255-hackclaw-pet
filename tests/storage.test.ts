import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (val: string) => Buffer.from(`mock_enc:${val}`, 'utf-8'),
    decryptString: (buf: Buffer) => {
      const s = buf.toString('utf-8');
      return s.startsWith('mock_enc:') ? s.slice('mock_enc:'.length) : s;
    },
  },
}));

import { LocalStorageManager } from '../electron/storage';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('LocalStorageManager Atomic Persistence & Audio Cache Eviction', () => {
  it('atomically writes settings with encrypted secrets and leaves no .tmp artifacts behind', () => {
    const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hackclaw-storage-'));
    tempDirs.push(baseDir);

    const mgr = new LocalStorageManager(baseDir);
    const ok = mgr.writeJson('settings', {
      userTitle: '指挥官',
      llmApiKey: 'sk-test-secret-123',
      dashscopeApiKey: 'ds-secret-456',
      dashscopeTokenPlanApiKey: 'sk-sp-test-secret-789',
      minimaxApiKey: 'mm-secret-xyz',
    });
    expect(ok).toBe(true);

    const dataDir = path.join(baseDir, 'hackclaw-data');
    const files = fs.readdirSync(dataDir);
    expect(files.some((f) => f.includes('.tmp.'))).toBe(false);

    const rawOnDisk = fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf-8');
    expect(rawOnDisk).not.toContain('sk-test-secret-123');
    expect(rawOnDisk).not.toContain('ds-secret-456');
    expect(rawOnDisk).not.toContain('sk-sp-test-secret-789');
    expect(rawOnDisk).not.toContain('mm-secret-xyz');
    expect(rawOnDisk).toContain('enc_dpapi_v1:');

    const loaded = mgr.readJson<{
      userTitle: string;
      llmApiKey: string;
      dashscopeApiKey: string;
      dashscopeTokenPlanApiKey: string;
      minimaxApiKey: string;
    }>(
      'settings',
      {
        userTitle: '',
        llmApiKey: '',
        dashscopeApiKey: '',
        dashscopeTokenPlanApiKey: '',
        minimaxApiKey: '',
      },
    );
    expect(loaded.userTitle).toBe('指挥官');
    expect(loaded.llmApiKey).toBe('sk-test-secret-123');
    expect(loaded.dashscopeApiKey).toBe('ds-secret-456');
    expect(loaded.dashscopeTokenPlanApiKey).toBe('sk-sp-test-secret-789');
    expect(loaded.minimaxApiKey).toBe('mm-secret-xyz');
  });

  it('evicts oldest audio cache entries when file count or byte budget is exceeded', () => {
    const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hackclaw-cache-'));
    tempDirs.push(baseDir);

    const mgr = new LocalStorageManager(baseDir, {
      maxAudioCacheFiles: 3,
      maxAudioCacheBytes: 1024,
    });
    const cacheDir = path.join(baseDir, 'hackclaw-data', 'tts-cache');

    mgr.setCachedAudio('k1', 'data:audio/mpeg;base64,AAAA');
    // Push k1 mtime slightly earlier so ordering is deterministic
    const k1File = fs.readdirSync(cacheDir).find((f) => f.endsWith('.b64'))!;
    const oldTime = new Date(Date.now() - 10_000);
    fs.utimesSync(path.join(cacheDir, k1File), oldTime, oldTime);

    mgr.setCachedAudio('k2', 'data:audio/mpeg;base64,BBBB');
    mgr.setCachedAudio('k3', 'data:audio/mpeg;base64,CCCC');
    mgr.setCachedAudio('k4', 'data:audio/mpeg;base64,DDDD');

    const remaining = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.b64'));
    expect(remaining.length).toBe(3);
    expect(mgr.getCachedAudio('k1')).toBeNull();
    expect(mgr.getCachedAudio('k4')).toBe('data:audio/mpeg;base64,DDDD');
  });
});
