import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeStorage } from 'electron';

const SECRET_SETTINGS_FIELDS = ['llmApiKey', 'dashscopeApiKey'] as const;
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

function decryptSecret(val: string): string {
  if (!val || !val.startsWith(ENC_PREFIX)) return val;
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buf = Buffer.from(val.slice(ENC_PREFIX.length), 'base64');
      return safeStorage.decryptString(buf);
    }
  } catch {
    return '';
  }
  return '';
}

export class LocalStorageManager {
  private readonly dataDir: string;
  private readonly audioCacheDir: string;

  constructor(baseDir: string) {
    this.dataDir = path.join(baseDir, 'hackclaw-data');
    this.audioCacheDir = path.join(this.dataDir, 'tts-cache');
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
            parsed[field] = decryptSecret(parsed[field]);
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
        for (const field of SECRET_SETTINGS_FIELDS) {
          if (typeof toPersist[field] === 'string' && toPersist[field]) {
            toPersist[field] = encryptSecret(toPersist[field]);
          }
        }
      }
      fs.writeFileSync(filePath, JSON.stringify(toPersist, null, 2), 'utf-8');
      return true;
    } catch {
      return false;
    }
  }

  clearKeys(keys: string[]): boolean {
    try {
      for (const key of keys) {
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

  getCachedAudio(cacheKey: string): string | null {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  setCachedAudio(cacheKey: string, dataUrl: string): boolean {
    const filePath = path.join(this.audioCacheDir, `${this.hashCacheKey(cacheKey)}.b64`);
    try {
      fs.writeFileSync(filePath, dataUrl, 'utf-8');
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
}
