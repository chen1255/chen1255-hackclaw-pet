import React, { useEffect, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import type { ActionId, EmotionId, SceneId } from '@shared/types';
import { voiceEngine } from '../services/voiceEngine';

const EMOTION_LABELS: Record<EmotionId, string> = {
  energetic: '元气',
  smug: '得意',
  excited: '兴奋',
  quiet: '安静',
  happy: '开心',
  ecstatic: '狂喜',
  sad: '心疼',
  worried: '担忧',
  empathetic: '共情',
  caring: '关心',
  sleepy: '犯困',
  bored: '打盹',
  annoyed: '嗔怒',
  expectant: '期待',
};

const ACTION_LABELS: Record<ActionId, string> = {
  wave: '挥手',
  decode: '掏破译器破解',
  headphones: '戴耳机',
  corner_hide: '缩到角落',
  cheer_coins: '欢呼撒币',
  takeoff: '原地起飞',
  hold_head: '抱头',
  pass_water: '递水',
  empty_pockets: '翻空口袋',
  stretch: '伸懒腰',
  yawn: '打哈欠',
  spin_dagger_sleep: '转飞刀/睡觉',
  dodge: '躲闪',
  unbox: '拆箱',
};

interface SpeechBubbleProps {
  text: string;
  sceneId: SceneId;
  emotion: EmotionId;
  actionId: ActionId;
  verticalPlace?: 'above' | 'below';
  horizontalAlign?: 'center' | 'left' | 'right';
  onReplayVoice: () => void;
  onClose: () => void;
}

export const SpeechBubble: React.FC<SpeechBubbleProps> = ({
  text,
  emotion,
  actionId,
  verticalPlace = 'above',
  horizontalAlign = 'center',
  onReplayVoice,
  onClose,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return voiceEngine.subscribeLipSync((_amp, speaking) => {
      setIsSpeaking((prev) => (prev === speaking ? prev : speaking));
    });
  }, []);
  const chipClass =
    emotion === 'ecstatic' || emotion === 'annoyed'
      ? 'emotion-chip red'
      : emotion === 'worried' || emotion === 'empathetic' || emotion === 'sleepy'
        ? 'emotion-chip amber'
        : 'emotion-chip';

  return (
    <div
      className={`speech-bubble place-${verticalPlace} align-${horizontalAlign}`}
      onPointerDown={(e) => e.stopPropagation()}
      role="status"
      aria-live="polite"
    >
      <div className="speech-bubble-header">
        <div className="speech-bubble-meta">
          <span className={chipClass}>{EMOTION_LABELS[emotion] || '元气'}</span>
          <span>{ACTION_LABELS[actionId] || '待机'}</span>
          {isSpeaking && <span style={{ color: 'var(--accent-teal-text)' }}>● 播报中</span>}
        </div>
        <div className="speech-bubble-actions">
          <button
            type="button"
            className="icon-mini-btn"
            title="重播语音"
            aria-label="重播语音"
            onClick={onReplayVoice}
          >
            <Volume2 size={13} />
          </button>
          <button
            type="button"
            className="icon-mini-btn"
            title="收起气泡"
            aria-label="收起气泡"
            onClick={onClose}
          >
            <X size={13} />
          </button>
        </div>
      </div>
      <div className="speech-bubble-text">{text}</div>
    </div>
  );
};
