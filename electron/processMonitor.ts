import { execFile, spawn, type ChildProcess } from 'node:child_process';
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

export interface ForegroundProbeResult {
  processName: string;
  isFullscreen: boolean;
}

/**
 * Pure parser for sequenced foreground probe output: `<seq>|<ProcessName>|<isFullscreen(0|1)>`
 */
export function parseSequencedForegroundLine(
  line: string,
): { seq: number; processName: string; isFullscreen: boolean } | null {
  const parts = line.trim().split('|');
  if (parts.length < 3) {
    return null;
  }
  const seq = Number(parts[0]);
  if (!Number.isFinite(seq)) {
    return null;
  }
  const processName = parts[1].trim();
  const isFullscreen = parts[2].trim() === '1';
  return { seq, processName, isFullscreen };
}

/**
 * Pure parser for sequenced foreground probe output: `<seq>|<ProcessName>|<isFullscreen(0|1)>`
 */
export function parseForegroundProbeOutput(
  line: string,
  expectedSeq: number,
): { matchedSeq: boolean; processName: string; isFullscreen: boolean } {
  const parsed = parseSequencedForegroundLine(line);
  if (!parsed || parsed.seq !== expectedSeq) {
    return { matchedSeq: false, processName: '', isFullscreen: false };
  }
  return { matchedSeq: true, processName: parsed.processName, isFullscreen: parsed.isFullscreen };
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
 * request/response with a sequence ID so concurrent or late cold-start lines never desync state.
 */
export class PersistentForegroundProbe {
  private proc: ChildProcess | null = null;
  private pending = new Map<
    number,
    {
      resolve: (res: ForegroundProbeResult) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private buffer = '';
  private seqCounter = 0;
  private warmedUp = false;

  constructor(
    private readonly spawnImpl: typeof spawn = spawn,
    private readonly timeoutConfig?: { coldMs?: number; warmMs?: number },
  ) {}

  private flushPending() {
    for (const [seq, entry] of this.pending.entries()) {
      this.pending.delete(seq);
      clearTimeout(entry.timer);
      entry.resolve({ processName: '', isFullscreen: false });
    }
  }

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

    const spawnedProc = this.spawnImpl(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', initScript],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
    ) as ChildProcess;
    this.proc = spawnedProc;

    spawnedProc.stderr?.resume();
    spawnedProc.stdin?.on('error', () => {
      // Handled via exit/error/timeout paths
    });

    spawnedProc.stdout?.on('data', (chunk: Buffer | string) => {
      if (this.proc !== spawnedProc) return;
      this.buffer += Buffer.isBuffer(chunk) ? chunk.toString('utf-8') : String(chunk);
      let nl = this.buffer.indexOf('\n');
      while (nl !== -1) {
        const line = this.buffer.slice(0, nl).trim();
        this.buffer = this.buffer.slice(nl + 1);
        this.warmedUp = true;
        const parsed = parseSequencedForegroundLine(line);
        if (parsed) {
          const entry = this.pending.get(parsed.seq);
          if (entry) {
            this.pending.delete(parsed.seq);
            clearTimeout(entry.timer);
            entry.resolve({
              processName: parsed.processName,
              isFullscreen: parsed.isFullscreen,
            });
          }
        }
        nl = this.buffer.indexOf('\n');
      }
    });

    const onTerminate = () => {
      if (this.proc !== spawnedProc) return;
      this.proc = null;
      this.warmedUp = false;
      this.buffer = '';
      this.flushPending();
    };
    spawnedProc.on('exit', onTerminate);
    spawnedProc.on('error', onTerminate);
  }

  async queryForeground(): Promise<ForegroundProbeResult> {
    this.ensureStarted();
    const proc = this.proc;
    if (!proc || proc.killed || !proc.stdin) {
      return { processName: '', isFullscreen: false };
    }
    this.seqCounter += 1;
    const seq = this.seqCounter;
    // Allow extra time on first cold-start while PowerShell compiles Add-Type
    const timeoutMs = this.warmedUp
      ? (this.timeoutConfig?.warmMs ?? 1800)
      : (this.timeoutConfig?.coldMs ?? 6000);

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(seq)) {
          resolve({ processName: '', isFullscreen: false });
        }
      }, timeoutMs);

      this.pending.set(seq, { resolve, timer });

      try {
        proc.stdin!.write(`${seq}\n`);
      } catch {
        if (this.pending.delete(seq)) {
          clearTimeout(timer);
          resolve({ processName: '', isFullscreen: false });
        }
      }
    });
  }

  dispose() {
    const proc = this.proc;
    this.proc = null;
    this.warmedUp = false;
    this.buffer = '';
    this.flushPending();
    if (proc && !proc.killed) {
      try {
        proc.kill();
      } catch {
        // ignore
      }
    }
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
