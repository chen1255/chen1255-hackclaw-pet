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
 * Pure parser for sequenced foreground probe output: `<seq>|<ProcessName>|<isFullscreen(0|1)>`
 */
export function parseForegroundProbeOutput(
  line: string,
  expectedSeq: number,
): { matchedSeq: boolean; processName: string; isFullscreen: boolean } {
  const parts = line.trim().split('|');
  if (parts.length < 3) {
    return { matchedSeq: false, processName: '', isFullscreen: false };
  }
  const seq = Number(parts[0]);
  if (!Number.isFinite(seq) || seq !== expectedSeq) {
    return { matchedSeq: false, processName: '', isFullscreen: false };
  }
  const processName = parts[1].trim();
  const isFullscreen = parts[2].trim() === '1';
  return { matchedSeq: true, processName, isFullscreen };
}

export function isDeltaForceProcessName(procName: string): boolean {
  const normalized = procName.trim().toLowerCase();
  if (!normalized) return false;
  const withExe = normalized.endsWith('.exe') ? normalized : `${normalized}.exe`;
  return DELTA_FORCE_PROCESSES.includes(withExe);
}

/**
 * Single persistent PowerShell foreground-window checker (spawned ONLY while the game
 * is actually running) to eliminate cold-start CPU spikes every 5 seconds.
 * Uses read-only Win32 MonitorFromWindow + GetMonitorInfo to distinguish true
 * fullscreen / borderless fullscreen from regular windowed mode, and tags every
 * request/response with a sequence ID so late cold-start lines never desync state.
 */
class PersistentForegroundProbe {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private pending: { seq: number; resolve: (res: { processName: string; isFullscreen: boolean }) => void } | null =
    null;
  private buffer = '';
  private seqCounter = 0;
  private warmedUp = false;

  private ensureStarted() {
    if (this.proc && !this.proc.killed) return;
    this.warmedUp = false;
    this.buffer = '';

    const initScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential)]
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
[StructLayout(LayoutKind.Sequential)]
public struct MONITORINFO {
  public int cbSize;
  public RECT rcMonitor;
  public RECT rcWork;
  public uint dwFlags;
}
public class WinFocus {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
}
"@
while (($line = [Console]::In.ReadLine()) -ne $null) {
  $seq = $line.Trim()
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
      $mon = [WinFocus]::MonitorFromWindow($hwnd, 2)
      $mi = New-Object MONITORINFO
      $mi.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf([type][MONITORINFO])
      $isFs = 0
      if ($mon -ne [IntPtr]::Zero -and [WinFocus]::GetMonitorInfo($mon, [ref]$mi)) {
        $monW = $mi.rcMonitor.Right - $mi.rcMonitor.Left
        $monH = $mi.rcMonitor.Bottom - $mi.rcMonitor.Top
        if ($w -ge ($monW - 4) -and $h -ge ($monH - 4)) {
          $isFs = 1
        }
      }
      [Console]::Out.WriteLine("$seq|$($proc.ProcessName)|$isFs")
    } else {
      [Console]::Out.WriteLine("$seq||0")
    }
  } catch {
    [Console]::Out.WriteLine("$seq||0")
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
      let nl = this.buffer.indexOf('\n');
      while (nl !== -1) {
        const line = this.buffer.slice(0, nl).trim();
        this.buffer = this.buffer.slice(nl + 1);
        this.warmedUp = true;
        if (this.pending) {
          const parsed = parseForegroundProbeOutput(line, this.pending.seq);
          if (parsed.matchedSeq) {
            const { resolve } = this.pending;
            this.pending = null;
            resolve({ processName: parsed.processName, isFullscreen: parsed.isFullscreen });
          }
        }
        nl = this.buffer.indexOf('\n');
      }
    });

    this.proc.on('exit', () => {
      this.proc = null;
      this.warmedUp = false;
      this.buffer = '';
      if (this.pending) {
        const { resolve } = this.pending;
        this.pending = null;
        resolve({ processName: '', isFullscreen: false });
      }
    });
  }

  async queryForeground(): Promise<{ processName: string; isFullscreen: boolean }> {
    this.ensureStarted();
    if (!this.proc || this.proc.killed) {
      return { processName: '', isFullscreen: false };
    }
    this.seqCounter += 1;
    const seq = this.seqCounter;
    // Allow extra time on first cold-start while PowerShell compiles Add-Type
    const timeoutMs = this.warmedUp ? 1800 : 6000;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        if (this.pending?.seq === seq) {
          this.pending = null;
        }
        resolve({ processName: '', isFullscreen: false });
      }, timeoutMs);

      this.pending = {
        seq,
        resolve: (res) => {
          clearTimeout(timeout);
          resolve(res);
        },
      };

      try {
        this.proc?.stdin.write(`${seq}\n`);
      } catch {
        clearTimeout(timeout);
        if (this.pending?.seq === seq) {
          this.pending = null;
        }
        resolve({ processName: '', isFullscreen: false });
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
    this.pending = null;
    this.warmedUp = false;
    this.buffer = '';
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
      isForeground: false,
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
      if (isDeltaForceProcessName(match[1])) {
        matchedName = match[1];
        break;
      }
    }

    if (!matchedName) {
      // Shut down persistent worker cleanly whenever game is not running (0% idle CPU)
      foregroundProbe.dispose();
      return {
        isRunning: false,
        isForeground: false,
        isForegroundFullscreen: false,
        processName: null,
        checkedAt,
        mode: 'electron-windows',
      };
    }

    let isForeground = false;
    let isForegroundFullscreen = false;
    try {
      const fg = await foregroundProbe.queryForeground();
      isForeground = isDeltaForceProcessName(fg.processName);
      if (fg.isFullscreen && isForeground) {
        isForegroundFullscreen = true;
      }
    } catch {
      // Foreground check is best-effort
    }

    return {
      isRunning: true,
      isForeground,
      isForegroundFullscreen,
      processName: matchedName,
      checkedAt,
      mode: 'electron-windows',
    };
  } catch {
    return {
      isRunning: false,
      isForeground: false,
      isForegroundFullscreen: false,
      processName: null,
      checkedAt,
      mode: 'electron-windows',
    };
  }
}
