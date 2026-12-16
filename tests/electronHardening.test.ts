import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type { ChildProcess } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAllowedNavigationUrl } from '../electron/navigationGuard';
import { PersistentForegroundProbe } from '../electron/processMonitor';
import {
  FIXED_GLOBAL_SHORTCUTS,
  QuickMuteShortcutController,
  canonicalizeAccelerator,
  isReservedShortcut,
} from '../electron/shortcutManager';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Electron Hardening: Shortcut Manager, Probe Concurrency, Nav Guard & Config', () => {
  it('registers new quick-mute shortcut, unregisters previous one without leak, and guards built-ins', () => {
    const registered = new Map<string, () => void>();
    for (const fixed of FIXED_GLOBAL_SHORTCUTS) {
      registered.set(fixed, vi.fn());
    }

    const unregisterSpy = vi.fn((acc: string) => registered.delete(acc));
    const registerSpy = vi.fn((acc: string, cb: () => void) => {
      if (acc === 'Alt+Z') return false;
      registered.set(acc, cb);
      return true;
    });

    const controller = new QuickMuteShortcutController(
      {
        isRegistered: (acc) => registered.has(acc),
        register: registerSpy,
        unregister: unregisterSpy,
      },
      'Alt+M',
    );

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 1. Initial registration of Alt+M
    expect(controller.apply('Alt+M', vi.fn())).toBe('Alt+M');
    expect(registered.has('Alt+M')).toBe(true);

    // 2. Switch to Alt+Q: registers Alt+Q first and unregisters old Alt+M
    expect(controller.apply('Alt+Q', vi.fn())).toBe('Alt+Q');
    expect(registered.has('Alt+Q')).toBe(true);
    expect(registered.has('Alt+M')).toBe(false);
    expect(unregisterSpy).toHaveBeenCalledWith('Alt+M');

    // 3. Reject built-in shortcuts (including reordered modifier alias) without unregistering built-in
    expect(canonicalizeAccelerator('Shift + Alt + m')).toBe('alt+shift+m');
    expect(isReservedShortcut('shift+alt+m')).toBe(true);
    expect(controller.apply('Alt+Shift+M', vi.fn())).toBe('Alt+Q');
    expect(controller.apply('Shift+Alt+X', vi.fn())).toBe('Alt+Q');
    expect(registered.has('Alt+Shift+M')).toBe(true);
    expect(registered.has('Alt+Shift+X')).toBe(true);
    expect(registered.has('Alt+Q')).toBe(true);

    // 4. Reject externally occupied shortcut without stealing it
    registered.set('Alt+K', vi.fn());
    expect(controller.apply('Alt+K', vi.fn())).toBe('Alt+Q');
    expect(registered.has('Alt+K')).toBe(true);
    expect(registered.has('Alt+Q')).toBe(true);

    // 5. Failed OS registration preserves current working shortcut Alt+Q
    unregisterSpy.mockClear();
    expect(controller.apply('Alt+Z', vi.fn())).toBe('Alt+Q');
    expect(unregisterSpy).not.toHaveBeenCalled();
    expect(registered.has('Alt+Q')).toBe(true);

    warnSpy.mockRestore();
  });

  it('resolves concurrent PersistentForegroundProbe queries by seq, avoids stderr pipe, and cleans up on dispose', async () => {
    class MockChildProc extends EventEmitter {
      stdin = new PassThrough();
      stdout = new PassThrough();
      stderr: null = null;
      killed = false;
      kill = vi.fn(() => {
        this.killed = true;
        this.emit('exit', 0);
        return true;
      });
    }

    const child = new MockChildProc();
    const spawnOptions: Array<Record<string, unknown>> = [];
    const spawnStub = vi.fn((_cmd: string, _args: readonly string[], opts: Record<string, unknown>) => {
      spawnOptions.push(opts);
      return child as unknown as ChildProcess;
    });

    const probe = new PersistentForegroundProbe(spawnStub as any, { coldMs: 500, warmMs: 500 });
    const receivedSeqs: string[] = [];
    child.stdin.on('data', (chunk: Buffer) => {
      const lines = chunk.toString('utf-8').split(/\r?\n/).filter(Boolean);
      receivedSeqs.push(...lines);
    });

    // Fire two concurrent queries
    const p1 = probe.queryForeground();
    const p2 = probe.queryForeground();

    await new Promise((r) => setTimeout(r, 10));
    expect(spawnOptions[0]?.stdio).toEqual(['pipe', 'pipe', 'ignore']);
    expect(receivedSeqs).toEqual(['1', '2']);

    // Reply out of order (seq 2 first, then seq 1)
    child.stdout.write('2|DeltaForceClient-Win64-Shipping|1\n');
    child.stdout.write('1|explorer|0\n');

    await expect(p2).resolves.toEqual({
      processName: 'DeltaForceClient-Win64-Shipping',
      isFullscreen: true,
    });
    await expect(p1).resolves.toEqual({
      processName: 'explorer',
      isFullscreen: false,
    });

    // Third query interrupted by dispose resolves immediately without leaking timers
    const p3 = probe.queryForeground();
    probe.dispose();
    await expect(p3).resolves.toEqual({ processName: '', isFullscreen: false });
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('restricts BrowserWindow navigation to dev origin in dev mode and packaged index.html in prod mode', () => {
    const devAllowed = 'http://127.0.0.1:5173';
    expect(isAllowedNavigationUrl('http://127.0.0.1:5173/', devAllowed, true)).toBe(true);
    expect(isAllowedNavigationUrl('http://127.0.0.1:5173/index.html#pet', devAllowed, true)).toBe(true);
    expect(isAllowedNavigationUrl('https://evil.com/', devAllowed, true)).toBe(false);
    expect(isAllowedNavigationUrl('http://127.0.0.1:8080/', devAllowed, true)).toBe(false);
    expect(isAllowedNavigationUrl('javascript:alert(1)', devAllowed, true)).toBe(false);
    expect(isAllowedNavigationUrl('file:///etc/passwd', devAllowed, true)).toBe(false);

    const prodAllowed = 'file:///C:/Program%20Files/Hackclaw/dist/index.html';
    expect(
      isAllowedNavigationUrl('file:///C:/Program%20Files/Hackclaw/dist/index.html', prodAllowed, false),
    ).toBe(true);
    expect(
      isAllowedNavigationUrl(
        'file:///C:/Program%20Files/Hackclaw/dist/index.html#drawer',
        prodAllowed,
        false,
      ),
    ).toBe(true);
    expect(isAllowedNavigationUrl('https://evil.com/', prodAllowed, false)).toBe(false);
    expect(isAllowedNavigationUrl('file:///C:/Windows/System32/cmd.exe', prodAllowed, false)).toBe(false);
    expect(isAllowedNavigationUrl('data:text/html,hi', prodAllowed, false)).toBe(false);
  });

  it('includes baseline CSP in index.html, vite-node devDependency, and 127.0.0.1 dev URL', () => {
    const repoRoot = path.resolve(__dirname, '..');
    const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf-8');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).not.toContain('frame-ancestors');
    expect(html).toContain("worker-src 'self' blob:");
    expect(html).toContain("object-src 'none'");

    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf-8'));
    expect(pkg.devDependencies['vite-node']).toBeTruthy();
    expect(pkg.scripts['dev:electron']).toContain('http://127.0.0.1:5173');
    expect(pkg.scripts['dev:electron']).not.toContain('http://localhost:5173');

    const mainTs = fs.readFileSync(path.join(repoRoot, 'electron/main.ts'), 'utf-8');
    expect(mainTs).toContain('setWindowOpenHandler');
    expect(mainTs).toContain("will-navigate");
    expect(mainTs).toContain('http://127.0.0.1:5173');
    expect(mainTs).not.toContain('http://localhost:5173');
  });
});
