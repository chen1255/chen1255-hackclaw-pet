import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  callMinimaxTts,
  resetMinimaxTagCooldown,
  resolveMinimaxTtsModel,
} from '../shared/aiClient';
import {
  OFFLINE_VOICE_PACK_ENTRIES,
  OFFLINE_VOICE_PACK_VOICE_ID,
} from '../src/data/offlineVoicePack';
import { DEFAULT_SETTINGS } from '../src/services/defaults';

const OUTPUT_DIR = path.resolve(process.cwd(), 'public/audio/minimax-crisp-pack');

function shouldForceRebuild(): boolean {
  return process.argv.includes('--force');
}

function getDurationSec(filePath: string, fallbackWavBytes: number): number {
  try {
    const out = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { encoding: 'utf8' },
    ).trim();
    const parsed = Number(out);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Number(parsed.toFixed(2));
    }
  } catch {
    // Fallback to PCM WAV calculation
  }
  return Number((Math.max(0, fallbackWavBytes - 44) / 48000).toFixed(2));
}

async function synthesizeOneWithRetry(
  entry: (typeof OFFLINE_VOICE_PACK_ENTRIES)[number],
  outPath: string,
): Promise<{ bytes: number; durationSec: number; model: string }> {
  const settings = {
    ...DEFAULT_SETTINGS,
    ttsProvider: 'minimax' as const,
    minimaxModel: 'speech-2.8-hd',
    minimaxVoiceId: OFFLINE_VOICE_PACK_VOICE_ID,
    minimaxBaseUrl: 'https://api.minimaxi.com',
    minimaxApiKey: '',
    ttsPitch: 1,
    ttsSpeechRate: 1.05,
  };
  const resolvedModel = resolveMinimaxTtsModel(settings.minimaxModel, entry.noiseTier);

  let lastError = 'unknown error';
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    resetMinimaxTagCooldown();
    const res = await callMinimaxTts({
      text: entry.text,
      emotion: entry.emotion,
      noiseTier: entry.noiseTier,
      settings,
    });
    if (res.ok && res.audioDataUrl) {
      const base64 = res.audioDataUrl.split(',')[1] ?? '';
      const wavBuf = Buffer.from(base64, 'base64');
      if (wavBuf.length > 44) {
        const tmpWav = path.join(os.tmpdir(), `hackclaw_pack_${entry.id}_${process.pid}.wav`);
        try {
          fs.writeFileSync(tmpWav, wavBuf);
          execFileSync(
            'ffmpeg',
            [
              '-y',
              '-loglevel',
              'error',
              '-i',
              tmpWav,
              '-c:a',
              'libmp3lame',
              '-b:a',
              '64k',
              '-ar',
              '24000',
              '-ac',
              '1',
              outPath,
            ],
            { stdio: 'pipe' },
          );
        } finally {
          if (fs.existsSync(tmpWav)) {
            fs.unlinkSync(tmpWav);
          }
        }
        const stat = fs.statSync(outPath);
        if (stat.size <= 500) {
          throw new Error(`Encoded MP3 too small for ${entry.id}: ${stat.size} bytes`);
        }
        const durationSec = getDurationSec(outPath, wavBuf.length);
        return { bytes: stat.size, durationSec, model: resolvedModel };
      }
      lastError = 'WAV buffer too short';
    } else {
      lastError = res.error || 'empty audio response';
    }

    if (attempt < 4) {
      const isRateLimit = /1002|rate limit|429/i.test(lastError);
      const waitMs = isRateLimit ? 6000 * attempt : 1200 * attempt;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  throw new Error(`Failed synthesizing ${entry.id} (${entry.file}): ${lastError}`);
}

async function main() {
  if (!process.env.MINIMAX_API_KEY) {
    throw new Error('MINIMAX_API_KEY is not set in environment');
  }

  const force = shouldForceRebuild();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const pending: Array<(typeof OFFLINE_VOICE_PACK_ENTRIES)[number]> = [];
  let skipped = 0;

  for (const entry of OFFLINE_VOICE_PACK_ENTRIES) {
    const outPath = path.join(OUTPUT_DIR, entry.file);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 500) {
      skipped += 1;
    } else {
      pending.push(entry);
    }
  }

  let built = 0;
  const total = OFFLINE_VOICE_PACK_ENTRIES.length;
  console.log(
    `[voice:pack] target=${OUTPUT_DIR} voice=${OFFLINE_VOICE_PACK_VOICE_ID} total=${total} skipped=${skipped} pending=${pending.length}`,
  );

  for (let i = 0; i < pending.length; i += 1) {
    const entry = pending[i];
    const outPath = path.join(OUTPUT_DIR, entry.file);
    const result = await synthesizeOneWithRetry(entry, outPath);
    built += 1;
    console.log(
      `[voice:pack] (${skipped + built}/${total}) ${entry.id} [${result.model}] -> ${entry.file} (${result.bytes} B, ${result.durationSec}s)`,
    );
    if (i + 1 < pending.length) {
      await new Promise((r) => setTimeout(r, 3200));
    }
  }

  let totalBytes = 0;
  for (const entry of OFFLINE_VOICE_PACK_ENTRIES) {
    const filePath = path.join(OUTPUT_DIR, entry.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing output file: ${filePath}`);
    }
    totalBytes += fs.statSync(filePath).size;
  }

  console.log(
    `[voice:pack] DONE! built=${built} skipped=${skipped} files=${total} totalSize=${(totalBytes / 1024).toFixed(1)} KB`,
  );
}

main().catch((err) => {
  console.error('[voice:pack] ERROR:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
