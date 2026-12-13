import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { callQwenVoiceCustomization } from '../shared/aiClient';
import { isQianwenPaygApiKey, normalizeTtsModelForKey } from '../shared/qwenProfile';

const key = parseEnv(readFileSync('.env.local', 'utf8')).DASHSCOPE_API_KEY?.trim() || '';
const model = 'qwen-audio-3.1-tts-flash';
console.log('keyType:', isQianwenPaygApiKey(key) ? 'payg' : 'other', 'len:', key.length, 'normalizedModel:', normalizeTtsModelForKey(model, key));
const r = await callQwenVoiceCustomization({
  action: 'list_voice',
  settings: { dashscopeApiKey: key, dashscopeRegion: 'beijing', dashscopeCustomUrl: '' },
  targetModel: model,
  pageIndex: 1,
  pageSize: 5,
});
console.log('ok:', r.ok, 'error:', r.error ?? '', 'count:', r.voices?.length ?? 0, 'requestId:', r.requestId ?? '');
