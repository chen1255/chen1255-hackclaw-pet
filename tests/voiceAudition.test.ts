import { expect, it } from 'vitest';
import { auditionWav, candidates, lines } from '../scripts/auditionVoices';
import { normalizeTtsVoiceForModel } from '../shared/qwenProfile';
import { DEFAULT_SETTINGS } from '../src/services/defaults';
import { voiceEngine, ePhrases, pace } from '../src/services/voiceEngine';
import { buildQwenWsRunTaskPayload } from '../shared/aiClient';
import { E_VOICE } from '../shared/qwenProfile';

it('sends separate E rates without multiplying excitement twice', () => {
  expect(DEFAULT_SETTINGS.ttsVoiceId).toBe(E_VOICE);
  const parts = ePhrases(lines[2].text);
  expect(parts.join('')).toBe(lines[2].text);
  expect(parts.map(text => buildQwenWsRunTaskPayload({
    taskId: 'test', model: DEFAULT_SETTINGS.ttsModel, voice: E_VOICE, emotion: 'excited',
    speechRateMultiplier: pace(DEFAULT_SETTINGS, text, 'excited').ttsSpeechRate,
  }).payload.parameters.rate)).toEqual([1, 1.15, .94]);
});
it('bounds E speed and leaves other voices alone', () => {
  expect(pace({...DEFAULT_SETTINGS, ttsSpeechRate: 1.18}, '快跑！').ttsSpeechRate).toBe(1.18);
  const other = {...DEFAULT_SETTINGS, ttsVoiceId: 'other'};
  expect(pace(other, '晚安')).toBe(other);
});

it('keeps the same three emotions for A/B/C', () => {
  expect(Object.keys(candidates)).toEqual(['A', 'B', 'C']);
  expect(lines.map(l => l.emotion)).toEqual(['smug', 'quiet', 'excited']);
  expect(lines[1].noiseTier).toBe('S1_combat_brief');
});
it('writes a single PCM header and two 400ms pauses', () => {
  const wav = auditionWav([1, 2, 3].map(x => Buffer.from([x, 0])));
  expect(wav.readUInt32LE(24)).toBe(24000);
  expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
  expect(wav.readUInt32LE(40)).toBe(38406);
  expect([wav[44], wav[19246], wav[38448]]).toEqual([1, 2, 3]);
  expect(() => auditionWav([wav, wav, wav])).toThrow();
});
it('does not send a Plus voice to Flash or vice versa', () => {
  const plus = 'qwen-audio-3.1-tts-plus';
  const flash = 'qwen-audio-3.1-tts-flash';
  for (const [model, other] of [[plus, flash], [flash, plus]]) {
    expect(normalizeTtsVoiceForModel(other + '-test', model)).toBe(normalizeTtsVoiceForModel('', model));
    expect(normalizeTtsVoiceForModel(model + '-test', model)).toBe(model + '-test');
  }
});
it('respects muted, disabled and fullscreen playback', async () => {
  expect(DEFAULT_SETTINGS.ttsSpeechRate).toBe(1.05);
  for (const patch of [{ ttsMuted: true }, { actionSfxEnabled: false }, { muteInGame: true }]) {
    await expect(voiceEngine.playActionCue('harmonica', { ...DEFAULT_SETTINGS, ttsEnabled: true, ttsMuted: false, muteInGame: false, ...patch }, true)).resolves.toBeUndefined();
  }
});
