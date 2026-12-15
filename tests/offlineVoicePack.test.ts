import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OFFLINE_VOICE_PACK_BASE_URL,
  OFFLINE_VOICE_PACK_ENTRIES,
  OFFLINE_VOICE_PACK_VOICE_ID,
  isSettingsEligibleForOfflinePack,
  matchOfflineVoicePack,
  normalizeOfflinePhraseKey,
} from '../src/data/offlineVoicePack';
import { SCENE_MATRIX } from '../src/data/scenes';
import { DEFAULT_SETTINGS } from '../src/services/defaults';

describe('Offline MiniMax Crisp_Girl Voice Pack', () => {
  it('contains 40 unique entries with synthesized MP3 files present on disk', () => {
    expect(OFFLINE_VOICE_PACK_ENTRIES).toHaveLength(40);
    expect(OFFLINE_VOICE_PACK_VOICE_ID).toBe('Chinese (Mandarin)_Crisp_Girl');

    const ids = new Set<string>();
    const files = new Set<string>();
    const packDir = path.resolve(process.cwd(), 'public/audio/minimax-crisp-pack');

    for (const entry of OFFLINE_VOICE_PACK_ENTRIES) {
      expect(ids.has(entry.id)).toBe(false);
      expect(files.has(entry.file)).toBe(false);
      ids.add(entry.id);
      files.add(entry.file);

      const mp3Path = path.join(packDir, entry.file);
      expect(fs.existsSync(mp3Path)).toBe(true);
      expect(fs.statSync(mp3Path).size).toBeGreaterThan(1000);
    }
  });

  it('matches exact SCENE_MATRIX preset lines and normalized reaction aliases', () => {
    const greetingHit = matchOfflineVoicePack(SCENE_MATRIX.greeting.lines.normal[0], DEFAULT_SETTINGS);
    expect(greetingHit).not.toBeNull();
    expect(greetingHit!.entry.id).toBe('p01');
    expect(greetingHit!.assetUrl).toBe(`${OFFLINE_VOICE_PACK_BASE_URL}/${greetingHit!.entry.file}`);

    const pokedSpicyHit = matchOfflineVoicePack(SCENE_MATRIX.poked.lines.spicy[0], DEFAULT_SETTINGS);
    expect(pokedSpicyHit?.entry.id).toBe('p15');

    const aliasHit1 = matchOfflineVoicePack('卧槽，真出了？！', DEFAULT_SETTINGS);
    expect(aliasHit1?.entry.id).toBe('q01');

    const aliasHit2 = matchOfflineVoicePack('先封烟别贪枪', DEFAULT_SETTINGS);
    expect(aliasHit2?.entry.id).toBe('q08');

    const taggedHit = matchOfflineVoicePack('<#0.35#>快塞安全箱！', DEFAULT_SETTINGS);
    expect(taggedHit?.entry.id).toBe('q03');

    expect(normalizeOfflinePhraseKey('(chuckle)可以啊，漂亮啊！')).toBe('可以啊漂亮啊');
  });

  it('returns null when provider, voice, pitch, or speed differs from Crisp_Girl P1 defaults', () => {
    const phrase = '卧槽真出了？';
    expect(isSettingsEligibleForOfflinePack(DEFAULT_SETTINGS)).toBe(true);

    expect(matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, ttsProvider: 'qwen' })).toBeNull();
    expect(
      matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, minimaxVoiceId: 'danya_xuejie' }),
    ).toBeNull();
    expect(
      matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, minimaxVoiceId: 'custom_clone_01' }),
    ).toBeNull();
    expect(matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, ttsPitch: 1.15 })).toBeNull();
    expect(matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, ttsSpeechRate: 1.2 })).toBeNull();

    // Empty minimaxVoiceId falls back to default Crisp_Girl and stays eligible
    expect(matchOfflineVoicePack(phrase, { ...DEFAULT_SETTINGS, minimaxVoiceId: '' })?.entry.id).toBe(
      'q01',
    );
  });
});
