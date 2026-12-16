import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const safeStorageState = vi.hoisted(() => ({
  available: true,
  decryptShouldThrow: false,
}));

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => safeStorageState.available,
    encryptString: (val: string) => Buffer.from(`mock_enc:${val}`, 'utf-8'),
    decryptString: (buf: Buffer) => {
      if (safeStorageState.decryptShouldThrow) {
        throw new Error('DPAPI decrypt failure');
      }
      const s = buf.toString('utf-8');
      return s.startsWith('mock_enc:') ? s.slice('mock_enc:'.length) : s;
    },
  },
}));

import { LocalStorageManager } from '../electron/storage';

const tempDirs: string[] = [];

afterEach(() => {
  safeStorageState.available = true;
  safeStorageState.decryptShouldThrow = false;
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

  it('preserves encrypted API keys on disk when DPAPI decryption temporarily fails', () => {
    const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hackclaw-dpapi-guard-'));
    tempDirs.push(baseDir);

    const mgr = new LocalStorageManager(baseDir);
    mgr.writeJson('settings', {
      userTitle: '长官',
      llmApiKey: 'sk-keep-llm',
      dashscopeApiKey: 'ds-keep',
      dashscopeTokenPlanApiKey: '',
      minimaxApiKey: 'mm-keep-secret',
    });

    // Simulate temporary DPAPI decryption outage followed by saving unrelated settings
    safeStorageState.decryptShouldThrow = true;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const degraded = mgr.readJson('settings', {
      userTitle: '',
      llmApiKey: '',
      dashscopeApiKey: '',
      dashscopeTokenPlanApiKey: '',
      minimaxApiKey: '',
    });
    expect(degraded.llmApiKey).toBe('');
    expect(degraded.minimaxApiKey).toBe('');
    warnSpy.mockRestore();

    // Renderer saves userTitle with empty keys returned during failure: ciphertext must survive
    expect(
      mgr.writeJson('settings', {
        ...degraded,
        userTitle: '突击手',
      }),
    ).toBe(true);

    // Even a brand-new manager without prior readJson must preserve un-decryptable ciphertext on disk
    safeStorageState.decryptShouldThrow = false;
    safeStorageState.available = false;
    const mgr2 = new LocalStorageManager(baseDir);
    expect(
      mgr2.writeJson('settings', {
        userTitle: '侦察兵',
        llmApiKey: '',
        dashscopeApiKey: '',
        dashscopeTokenPlanApiKey: '',
        minimaxApiKey: '',
      }),
    ).toBe(true);

    // Once DPAPI recovers, original secrets decrypt intact
    safeStorageState.available = true;
    const recovered = mgr2.readJson('settings', {
      userTitle: '',
      llmApiKey: '',
      dashscopeApiKey: '',
      dashscopeTokenPlanApiKey: '',
      minimaxApiKey: '',
    });
    expect(recovered.userTitle).toBe('侦察兵');
    expect(recovered.llmApiKey).toBe('sk-keep-llm');
    expect(recovered.dashscopeApiKey).toBe('ds-keep');
    expect(recovered.minimaxApiKey).toBe('mm-keep-secret');

    // When DPAPI is healthy, intentionally clearing minimaxApiKey removes it
    expect(
      mgr2.writeJson('settings', {
        ...recovered,
        minimaxApiKey: '',
      }),
    ).toBe(true);
    const afterClear = mgr2.readJson('settings', {
      userTitle: '',
      llmApiKey: '',
      dashscopeApiKey: '',
      dashscopeTokenPlanApiKey: '',
      minimaxApiKey: '',
    });
    expect(afterClear.minimaxApiKey).toBe('');
    expect(afterClear.llmApiKey).toBe('sk-keep-llm');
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

  it('supports non-blocking async audio cache write, LRU pruning, read, and clear', async () => {
    const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hackclaw-cache-async-'));
    tempDirs.push(baseDir);

    const mgr = new LocalStorageManager(baseDir, {
      maxAudioCacheFiles: 2,
      maxAudioCacheBytes: 2048,
    });
    const cacheDir = path.join(baseDir, 'hackclaw-data', 'tts-cache');

    expect(await mgr.setCachedAudioAsync('a1', 'data:audio/wav;base64,1111')).toBe(true);
    await mgr.pruneAudioCacheAsync();
    const files1 = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.b64'));
    const oldTime = new Date(Date.now() - 15_000);
    await fs.promises.utimes(path.join(cacheDir, files1[0]), oldTime, oldTime);

    expect(await mgr.setCachedAudioAsync('a2', 'data:audio/wav;base64,2222')).toBe(true);
    expect(await mgr.setCachedAudioAsync('a3', 'data:audio/wav;base64,3333')).toBe(true);
    await mgr.pruneAudioCacheAsync();

    const remaining = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.b64'));
    expect(remaining.length).toBe(2);
    expect(await mgr.getCachedAudioAsync('a1')).toBeNull();
    expect(await mgr.getCachedAudioAsync('a3')).toBe('data:audio/wav;base64,3333');

    const cleared = await mgr.clearAudioCacheAsync();
    expect(cleared).toBe(2);
    expect(await mgr.getCachedAudioAsync('a3')).toBeNull();
  });
});
