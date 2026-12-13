import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { inferTargetModelFromCustomVoiceId, normalizeTtsModelForKey } from '../shared/qwenProfile';

export const candidates = {
  A: '清冷微拽，18到20岁中国女生，标准普通话，中高音区，清亮略冷，机敏近讲，句尾轻收，调侃时微微挑音，不拖腔。',
  B: '古灵精怪，17到19岁中国女生，普通话轻快俏皮，吐字灵动，有损友间憋不住的笑意，节奏有跳跃感，不甜腻，不刻意夹声。',
  C: '干脆损友，20岁左右中国女生，普通话自然松弛，中音偏亮，像真实耳机连麦时随口吐槽，停顿短促，关心藏在玩笑里，没有播音腔。',
};
export const lines = [
  { text: '哟，又穿五套去普坝给人精准扶贫呢？', emotion: 'smug', voiceStyle: '嘴角带笑，轻轻调侃' },
  { text: '别动，贴掩体，我先绕一圈来捞你。', emotion: 'quiet', noiseTier: 'S1_combat_brief', voiceStyle: '压低声音，短促清晰' },
  { text: '嚯，非洲之心？快塞保险，手别抖！', emotion: 'excited', voiceStyle: '惊喜兴奋，不尖叫' },
] as const;

export function auditionWav(parts: Buffer[]) {
  if (parts.length !== lines.length || parts.some(p => !p.length || p.length % 2 || p.toString('ascii', 0, 4) === 'RIFF')) throw Error('需要三段 PCM16');
  const gap = Buffer.alloc(24000 * 2 * 0.4);
  const pcm = Buffer.concat([parts[0], gap, parts[1], gap, parts[2]]);
  const h = Buffer.alloc(44);
  h.write('RIFF'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function run() {
  const selected = process.argv.includes('--milky') ? {
    E: '原创中文动画里的迷你搭档，普通话女声，童趣十足，奶声奶气，声线细小轻盈，音区偏高，明亮清透，发声位置靠前，元音圆润软糯。开口像笑着蹦出一个小音符，短句节奏轻快，尾音俏皮地上挑后马上收住。调侃时有点小得意，认真时轻声咬清每个字，惊喜时轻快跳音。避免低沉厚重的胸腔共鸣、成熟气声和播音腔，不尖叫，不拖长音。',
  } : process.argv.includes('--soft') ? {
    D: '年轻成年中国女生，标准普通话，音色软糯清透，中高音，圆润温暖。像戴着耳机和熟悉的朋友轻声聊天，唇齿间带着笑意。调侃时有一点撒娇，尾音轻轻上扬再收住；认真时声音放轻，吐字清晰；惊喜时轻快明亮。甜而自然，不捏嗓，不刻意模仿童声。',
  } : candidates;
  const targetModel = process.argv.includes('--flash') ? 'qwen-audio-3.1-tts-flash' : 'qwen-audio-3.1-tts-plus';
  if (!process.argv.includes('--live')) {
    auditionWav(lines.map(() => Buffer.alloc(2)));
    console.log('离线检查：', targetModel, Object.keys(selected), lines.map(l => l.emotion), 'PCM16 WAV 24kHz；未调用服务');
    return;
  }
  const key = process.env.DASHSCOPE_API_KEY?.trim() || (existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')).DASHSCOPE_API_KEY?.trim() : '');
  if (!key || normalizeTtsModelForKey(targetModel, key) !== targetModel) {
    console.error('需要支持目标模型的按量 DASHSCOPE_API_KEY'); process.exitCode = 1; return;
  }
  const { callQwenVoiceCustomization, callQwenAudioWsTtsStream } = await import('../shared/aiClient');
  const settings = { dashscopeApiKey: key, dashscopeRegion: 'beijing', dashscopeCustomUrl: '', qwenVoiceProfile: 'prod_31_flash' } as const;
  const dir = resolve('artifacts/voice_audition');
  mkdirSync(dir, { recursive: true });
  for (const [id, voicePrompt] of Object.entries(selected)) {
    const base = resolve(dir, `candidate_${id}`);
    console.log(id, targetModel);
    let voiceId: string;
    if (existsSync(base + '.json')) {
      const saved = JSON.parse(readFileSync(base + '.json', 'utf8'));
      if (saved.target_model !== targetModel || saved.voicePrompt !== voicePrompt || !saved.voice_id) throw Error('配置冲突');
      voiceId = saved.voice_id;
      if (existsSync(base + '.wav')) continue;
    } else {
      if (existsSync(base + '.wav')) throw Error('已有录音');
      const result = await callQwenVoiceCustomization({ action: 'design_voice', settings, targetModel, prefix: `mai${id.toLowerCase()}`, voicePrompt, previewText: lines[0].text, languageHints: ['zh'] });
      if (!result.ok || !result.voiceId) throw Error('设计失败');
      voiceId = result.voiceId;
      writeFileSync(base + '.json', JSON.stringify({ voice_id: voiceId, target_model: result.targetModel || targetModel, voicePrompt, lines }, null, 2), { flag: 'wx' });
      if (result.targetModel && result.targetModel !== targetModel) throw Error('返回模型不匹配');
    }
    const inferred = inferTargetModelFromCustomVoiceId(voiceId);
    if (inferred && inferred !== targetModel) throw Error('音色不匹配');
    const parts: Buffer[] = [];
    for (const line of lines) {
      const chunks: Buffer[] = [];
      let ok = false, valid = true;
      await callQwenAudioWsTtsStream({ ...line, settings: { ...settings, ttsVoiceId: voiceId, ttsModel: targetModel, ttsWsUrl: '', ttsSpeechRate: 1.05, ttsEnableEmotionInstruction: true } }, ev => {
        if (ev.type === 'done') ok = ev.ok;
        if (ev.type === 'chunk') {
          valid &&= ev.sampleRate === 24000;
          chunks.push(Buffer.from(ev.pcmBase64, 'base64'));
        }
      });
      if (!ok || !valid || !chunks.length) throw Error('合成失败');
      parts.push(Buffer.concat(chunks));
    }
    writeFileSync(base + '.wav.tmp', auditionWav(parts));
    renameSync(base + '.wav.tmp', base + '.wav');
  }
}
if (!process.env.VITEST) void run().catch(() => {
  console.error('试听中止，请核对目标模型、音色部署状态、已有文件与账号权限。已记录的 ID 会复用。');
  process.exitCode = 1;
});
