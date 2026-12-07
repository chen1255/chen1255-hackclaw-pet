import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { promisify } from 'node:util';
import type { GameProcessStatus } from '../shared/types';

const execFileAsync = promisify(execFile);

/**
 * Target Delta Force executable names (read-only process name matching ONLY).
 * Strictly ACE anti-cheat compliant:
 * - NO memory reading (ReadProcessMemory)
 * - NO DLL injection or hooking
 * - NO background screen capture
 */
const DELTA_FORCE_PROCESSES = [
  'deltaforceclient-win64-shipping.exe',
  'deltaforce.exe',
  'deltaforcegame.exe',
];

/**
 * Single persistent PowerShell foreground-window checker (spawned ONLY while the game
 * is actually running) to eliminate cold-start CPU spikes every 5 seconds.
 */
class PersistentForegroundProbe {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private pendingResolve: ((line: string) => void) | null = null;
  private buffer = '';

  private ensureStarted() {
    if (this.proc && !this.proc.killed) return;
    const initScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
public class WinFocus {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
}
"@
while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    $hwnd = [WinFocus]::GetForegroundWindow()
    $pidOut = 0
    [WinFocus]::GetWindowThreadProcessId($hwnd, [ref]$pidOut) | Out-Null
    $proc = Get-Process -Id $pidOut -ErrorAction SilentlyContinue
    if ($proc) {
      $rect = New-Object RECT
      [WinFocus]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
      $w = $rect.Right - $rect.Left
      $h = $rect.Bottom - $rect.Top
      [Console]::Out.WriteLine("$($proc.ProcessName)|$w|$h")
    } else {
      [Console]::Out.WriteLine("|0|0")
    }
  } catch {
    [Console]::Out.WriteLine("|0|0")
  }
}
`.trim();

    this.proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', initScript],
      { windowsHide: true },
    );

    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf-8');
      const nl = this.buffer.indexOf('\n');
      if (nl !== -1) {
        const line = this.buffer.slice(0, nl).trim();
        this.buffer = this.buffer.slice(nl + 1);
        if (this.pendingResolve) {
          const fn = this.pendingResolve;
          this.pendingResolve = null;
          fn(line);
        }
      }
    });

    this.proc.on('exit', () => {
      this.proc = null;
      if (this.pendingResolve) {
        const fn = this.pendingResolve;
        this.pendingResolve = null;
        fn('|0|0');
      }
    });
  }

  async queryForeground(): Promise<string> {
    this.ensureStarted();
    if (!this.proc || this.proc.killed) return '|0|0';
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.pendingResolve = null;
        resolve('|0|0');
      }, 1800);
      this.pendingResolve = (line) => {
        clearTimeout(timeout);
        resolve(line);
      };
      try {
        this.proc?.stdin.write('poll\n');
      } catch {
        clearTimeout(timeout);
        this.pendingResolve = null;
        resolve('|0|0');
      }
    });
  }

  dispose() {
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
    }
    this.proc = null;
    this.pendingResolve = null;
  }
}

const foregroundProbe = new PersistentForegroundProbe();

export function disposeProcessMonitor() {
  foregroundProbe.dispose();
}

export async function checkDeltaForceProcess(): Promise<GameProcessStatus> {
  const checkedAt = Date.now();

  if (process.platform !== 'win32') {
    return {
      isRunning: false,
      isForegroundFullscreen: false,
      processName: null,
      checkedAt,
      mode: 'electron-windows',
    };
  }

  try {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
      timeout: 3000,
      windowsHide: true,
    });

    const lines = stdout.split(/\r?\n/);
    let matchedName: string | null = null;
    for (const line of lines) {
      const match = line.match(/^"([^"]+)"/);
      if (!match) continue;
      const procLower = match[1].toLowerCase();
      if (DELTA_FORCE_PROCESSES.includes(procLower)) {
        matchedName = match[1];
        break;
      }
    }

    if (!matchedName) {
      // Shut down persistent worker cleanly whenever game is not running (0% idle CPU)
      foregroundProbe.dispose();
      return {
        isRunning: false,
        isForegroundFullscreen: false,
        processName: null,
        checkedAt,
        mode: 'electron-windows',
      };
    }

    let isForegroundFullscreen = false;
    try {
      const fgOut = await foregroundProbe.queryForeground();
      const [fgProcName, wStr, hStr] = fgOut.trim().split('|');
      if (fgProcName) {
        const fgLower = `${fgProcName.toLowerCase()}.exe`;
        const w = Number(wStr || 0);
        const h = Number(hStr || 0);
        if (DELTA_FORCE_PROCESSES.includes(fgLower) && w >= 1024 && h >= 600) {
          isForegroundFullscreen = true;
        }
      }
    } catch {
      // Foreground check is best-effort
    }

    return {
      isRunning: true,
      isForegroundFullscreen,
      processName: matchedName,
      checkedAt,
      mode: 'electron-windows',
    };
  } catch {
    return {
      isRunning: false,
      isForegroundFullscreen: false,
      processName: null,
      checkedAt,
      mode: 'electron-windows',
    };
  }
}
