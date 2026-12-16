import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeStorage } from 'electron';

const SECRET_SETTINGS_FIELDS = ['llmApiKey', 'dashscopeApiKey', 'dashscopeTokenPlanApiKey', 'minimaxApiKey'] as const;
const ENC_PREFIX = 'enc_dpapi_v1:';

function encryptSecret(val: string): string {
  if (!val || val.startsWith(ENC_PREFIX)) return val;
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(val);
      return `${ENC_PREFIX}${buf.toString('base64')}`;
    }
  } catch {
    // Fallback to plain storage on unsupported Linux desktop environments
  }
  return val;
}

function decryptSecret(val: string): { value: string; failed: boolean } {
  if (!val || !val.startsWith(ENC_PREFIX)) {
    return { value: val, failed: false };
  }
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buf = Buffer.from(val.slice(ENC_PREFIX.length), 'base64');
      return { value: safeStorage.decryptString(buf), failed: false };
    }
  } catch {
    return { value: '', failed: true };
  }
  return { value: '', failed: true };
}

const DEFAULT_MAX_AUDIO_CACHE_FILES = 80;
const DEFAULT_MAX_AUDIO_CACHE_BYTES = 40 * 1024 * 1024; // 40 MB

function writeFileAtomic(filePath: string, content: string): void {
  const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

async function writeFileAtomicAsync(filePath: string, content: string): Promise<void> {
  const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    await fs.promises.writeFile(tmpPath, content, 'utf-8');
    await fs.promises.rename(tmpPath, filePath);
  } catch (err) {
    try {
      await fs.promises.unlink(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

export interface StorageLimits {
  maxAudioCacheFiles?: number;
  maxAudioCacheBytes?: number;
}

export class LocalStorageManager {
  private readonly dataDir: string;
  private readonly audioCacheDir: string;
  private readonly maxAudioCacheFiles: number;
  private readonly maxAudioCacheBytes: number;
  private readonly preservedEncryptedSecrets = new Map<string, string>();
  private pruneInFlight: Promise<void> | null = null;
  private pruneQueued = false;

  constructor(baseDir: string, limits?: StorageLimits) {
    this.dataDir = path.join(baseDir, 'hackclaw-data');
    this.audioCacheDir = path.join(this.dataDir, 'tts-cache');
    this.maxAudioCacheFiles = limits?.maxAudioCacheFiles ?? DEFAULT_MAX_AUDIO_CACHE_FILES;
    this.maxAudioCacheBytes = limits?.maxAudioCacheBytes ?? DEFAULT_MAX_AUDIO_CACHE_BYTES;
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.audioCacheDir, { recursive: true });
  }

  private resolveKeyPath(key: string): string {
    const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.dataDir, `${safe}.json`);
  }

  readJson<T>(key: string, fallback: T): T {
    const filePath = this.resolveKeyPath(key);
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as any;
      if (key === 'settings' && parsed && typeof parsed === 'object') {
        for (const field of SECRET_SETTINGS_FIELDS) {
          if (typeof parsed[field] === 'string') {
            const rawVal = parsed[field];
            const { value, failed } = decryptSecret(rawVal);
            if (failed) {
              this.preservedEncryptedSecrets.set(field, rawVal);
              parsed[field] = '';
              console.warn(`[Hackclaw] DPAPI 解密 ${field} 失败，已暂存原密文防止覆盖清空`);
            } else {
              this.preservedEncryptedSecrets.delete(field);
              parsed[field] = value;
            }
          }
        }
      }
      return parsed as T;
    } catch {
      return fallback;
    }
  }

  writeJson<T>(key: string, value: T): boolean {
    const filePath = this.resolveKeyPath(key);
    try {
      let toPersist: any = value;
      if (key === 'settings' && value && typeof value === 'object') {
        toPersist = { ...(value as Record<string, unknown>) };
        let diskSettings: Record<string, unknown> | null | undefined;
        const readDiskSettingsOnce = () => {
          if (diskSettings !== undefined) return diskSettings;
          diskSettings = null;
          try {
            if (fs.existsSync(filePath)) {
              const rawDisk = fs.readFileSync(filePath, 'utf-8');
              const parsedDisk = JSON.parse(rawDisk);
              if (parsedDisk && typeof parsedDisk === 'object') {
                diskSettings = parsedDisk as Record<string, unknown>;
              }
            }
          } catch {
            // ignore corrupt disk settings
          }
          return diskSettings;
        };

        for (const field of SECRET_SETTINGS_FIELDS) {
          const incoming = toPersist[field];
          if (typeof incoming === 'string' && incoming) {
            toPersist[field] = encryptSecret(incoming);
            this.preservedEncryptedSecrets.delete(field);
          } else if (!incoming) {
            const preserved = this.preservedEncryptedSecrets.get(field);
            if (preserved) {
              toPersist[field] = preserved;
            } else {
              const existing = readDiskSettingsOnce();
              const diskVal = existing?.[field];
              if (typeof diskVal === 'string' && diskVal.startsWith(ENC_PREFIX)) {
                if (decryptSecret(diskVal).failed) {
                  this.preservedEncryptedSecrets.set(field, diskVal);
                  toPersist[field] = diskVal;
                }
              }
            }
          }
        }
      }
      writeFileAtomic(filePath, JSON.stringify(toPersist, null, 2));
      return true;
    } catch {
      return false;
    }
  }

  clearKeys(keys: string[]): boolean {
    try {
      for (const key of keys) {
        if (key === 'settings') {
          this.preservedEncryptedSecrets.clear();
        }
        const filePath = this.resolveKeyPath(key);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  private hashCacheKey(cacheKey: string): string {
    return crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 32);
  }

  private pruneAudioCache(): void {
    try {
      const files = fs
        .readdirSync(this.audioCacheDir)
        .filter((f) => f.endsWith('.b64'))
        .map((name) => {
          const fullPath = path.join(this.audioCacheDir, name);
          const stat = fs.statSync(fullPath);
          return { fullPath, size: stat.size, mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => a.mtimeMs - b.mtimeMs); // oldest first

      let totalBytes = files.reduce((sum, f) => sum + f.size, 0);
      let remainingCount = files.length;

      for (const file of files) {
        if (remainingCount <= this.maxAudioCacheFiles && totalBytes <= this.maxAudioCacheBytes) {
          break;
        }
        try {
          fs.unlinkSync(file.fullPath);
          totalBytes -= file.size;
          remainingCount -= 1;
        } catch {
          // ignore per-file deletion errors
        }
      }
    } catch {
      // ignore pruning errors
    }
  }

  private async runPruneAudioCacheAsync(): Promise<void> {
    try {
      const names = await fs.promises.readdir(this.audioCacheDir);
      const b64Names = names.filter((f) => f.endsWith('.b64'));
      const statResults = await Promise.all(
        b64Names.map(async (name) => {
          const fullPath = path.join(this.audioCacheDir, name);
          try {
            const stat = await fs.promises.stat(fullPath);
            return { fullPath, size: stat.size, mtimeMs: stat.mtimeMs };
          } catch {
            return null;
          }
        }),
      );
      const files = statResults
        .filter((x): x is { fullPath: string; size: number; mtimeMs: number } => x !== null)
        .sort((a, b) => a.mtimeMs - b.mtimeMs);

      let totalBytes = files.reduce((sum, f) => sum + f.size, 0);
      let remainingCount = files.length;

      for (const file of files) {
        if (remainingCount <= this.maxAudioCacheFiles && totalBytes <= this.maxAudioCacheBytes) {
          break;
        }
        try {
          await fs.promises.unlink(file.fullPath);
          totalBytes -= file.size;
          remainingCount -= 1;
        } catch {
          // ignore per-file deletion errors
        }
      }
    } catch {
      // ignore pruning errors
    }
  }

  pruneAudioCacheAsync(): Promise<void> {
    if (this.pruneInFlight) {
      this.pruneQueued = true;
      return this.pruneInFlight;
    }
    const run = (async () => {
      try {
        do {
          this.pruneQueued = false;
          await this.runPruneAudioCacheAsync();
        } while (this.pruneQueued);
      } finally {
        this.pruneInFlight = null;
      }
    })();
    this.pruneInFlight = run;
    return run;
  }

  getCachedAudio(cacheKey: string): string | null {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      if (!fs.existsSync(filePath)) return null;
      // Touch mtime for LRU ordering
      const now = new Date();
      try {
        fs.utimesSync(filePath, now, now);
      } catch {
        // ignore touch errors
      }
      return fs.readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  async getCachedAudioAsync(cacheKey: string): Promise<string | null> {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      const now = new Date();
      void fs.promises.utimes(filePath, now, now).catch(() => {});
      return content;
    } catch {
      return null;
    }
  }

  setCachedAudio(cacheKey: string, dataUrl: string): boolean {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      writeFileAtomic(filePath, dataUrl);
      this.pruneAudioCache();
      return true;
    } catch {
      return false;
    }
  }

  async setCachedAudioAsync(cacheKey: string, dataUrl: string): Promise<boolean> {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      await writeFileAtomicAsync(filePath, dataUrl);
      void this.pruneAudioCacheAsync();
      return true;
    } catch {
      return false;
    }
  }

  clearAudioCache(): number {
    let removed = 0;
    try {
      for (const file of fs.readdirSync(this.audioCacheDir)) {
        fs.unlinkSync(path.join(this.audioCacheDir, file));
        removed += 1;
      }
    } catch {
      // ignore
    }
    return removed;
  }

  async clearAudioCacheAsync(): Promise<number> {
    let removed = 0;
    try {
      const files = await fs.promises.readdir(this.audioCacheDir);
      await Promise.all(
        files.map(async (file) => {
          try {
            await fs.promises.unlink(path.join(this.audioCacheDir, file));
            removed += 1;
          } catch {
            // ignore
          }
        }),
      );
    } catch {
      // ignore
    }
    return removed;
  }
}
