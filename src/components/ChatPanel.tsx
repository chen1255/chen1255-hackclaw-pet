import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Plus,
  Gem,
  Mic,
  Radio,
  Send,
  ShieldCheck,
  Skull,
  TrendingDown,
  Volume2,
  X,
} from 'lucide-react';
import { resolveActiveQwenApiKey } from '@shared/qwenProfile';
import { stripSpeechPerformanceTagsForDisplay } from '@shared/speechTags';
import type {
  ChatMessage,
  DailyBattleMemory,
  QwenVoiceProfileId,
  UserSettings,
} from '@shared/types';
import { voiceEngine } from '../services/voiceEngine';

interface ChatPanelProps {
  messages: ChatMessage[];
  battleMemory: DailyBattleMemory;
  settings: UserSettings;
  hasEnvLlmKey?: boolean;
  hasEnvDashscopeKey?: boolean;
  isSending: boolean;
  isCapturingScreen?: boolean;
  liveWatchEnabled?: boolean;
  combatQuietActive?: boolean;
  handsFreeEnabled?: boolean;
  handsFreeStatus?: 'off' | 'listening' | 'hearing' | 'transcribing';
  streamingText?: string | null;
  dailyMessageCount: number;
  onSendMessage: (text: string, imageDataUrl?: string) => void;
  onBattleReport: (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss') => void;
  onCaptureScreenReact?: () => void;
  onToggleLiveWatch?: () => void;
  onToggleHandsFreeVoice?: () => void;
  onReplayMessageVoice: (msg: ChatMessage) => void;
  onSwitchVoiceProfile?: (profile: QwenVoiceProfileId) => void;
  onNotify: (msg: string) => void;
}

const QUICK_PROMPTS = [
  '今天大坝密码多少？',
  '摸出金图纸了！',
  '什么是卡战备？',
  '非洲之心现在多少？',
  '特勤处做什么赚钱？',
  '推荐一套猛攻改枪码',
  '今天跑刀大坝出了个大红！',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  battleMemory,
  settings,
  hasEnvLlmKey,
  hasEnvDashscopeKey,
  isSending,
  isCapturingScreen = false,
  liveWatchEnabled = false,
  combatQuietActive = false,
  handsFreeEnabled = false,
  handsFreeStatus = 'off',
  streamingText,
  dailyMessageCount,
  onSendMessage,
  onBattleReport,
  onCaptureScreenReact,
  onToggleLiveWatch,
  onToggleHandsFreeVoice,
  onReplayMessageVoice,
  onSwitchVoiceProfile,
  onNotify,
}) => {
  const [input, setInput] = useState('');
  const [stagedImage, setStagedImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);

  const listEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, streamingText]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed && !stagedImage) return;
    if (isSending) return;
    onSendMessage(trimmed || '长官拖入了一张结算截图，快帮我点评一下！', stagedImage?.dataUrl);
    setInput('');
    setStagedImage(null);
  };

  const readImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify('请拖入图片格式的结算截图（PNG / JPG / WebP）');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onNotify('图片大小超过 10MB，请压缩后再拖入');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        if (scale >= 1 && rawDataUrl.length < 420_000) {
          setStagedImage({ dataUrl: rawDataUrl, name: file.name });
          onNotify('结算截图已就绪，点击发送交由 Hy4 flash 分析');
          return;
        }
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setStagedImage({ dataUrl: rawDataUrl, name: file.name });
            onNotify('结算截图已就绪，点击发送交由 Hy4 flash 分析');
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.86);
          setStagedImage({ dataUrl: compressed, name: file.name });
          onNotify(`结算截图已智能压缩（${canvas.width}×${canvas.height}），点击发送分析`);
        } catch {
          setStagedImage({ dataUrl: rawDataUrl, name: file.name });
          onNotify('结算截图已就绪，点击发送交由 Hy4 flash 分析');
        }
      };
      img.onerror = () => {
        setStagedImage({ dataUrl: rawDataUrl, name: file.name });
        onNotify('结算截图已就绪，点击发送交由 Hy4 flash 分析');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handlePttStart = async () => {
    if (isRecording) return;
    const res = await voiceEngine.startPttRecording(settings.preferredMicDeviceId);
    if (!res.ok) {
      onNotify(res.error || '麦克风启动失败');
      return;
    }
    setIsRecording(true);
  };

  const handlePttStop = async () => {
    if (!isRecording) return;
    setIsRecording(false);
    onNotify('正在通过千问 ASR 识别语音（已加载三角洲热词表）...');
    const res = await voiceEngine.stopPttAndTranscribe(settings);
    if (res.ok && res.text) {
      setInput((prev) => (prev ? `${prev} ${res.text}` : res.text!));
      onNotify(`识别完成：${res.text}`);
    } else if (res.error) {
      onNotify(res.error);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          readImageFile(file);
          return;
        }
      }
    }
  };

  return (
    <div className="chat-panel" onPaste={handlePaste}>
      {/* Compact status strip and battle report counters */}
      <div className="battle-report-bar">
        {onToggleHandsFreeVoice && <button type="button" className={`status-toggle ${handsFreeEnabled ? 'active' : ''}`} onClick={onToggleHandsFreeVoice}><Mic size={12} />{handsFreeEnabled ? '连麦中' : '连麦'}</button>}
        {onToggleLiveWatch && <button type="button" className={`status-toggle ${liveWatchEnabled ? 'active' : ''}`} onClick={onToggleLiveWatch}><Radio size={12} />{liveWatchEnabled ? (combatQuietActive ? '交火静默' : '伴看中') : '伴看'}</button>}
        <span className="battle-summary">撤 {battleMemory.extractions} · 红 {battleMemory.redLoots} · 倒 {battleMemory.deaths}</span>
      </div>
      {/* Chat Transcript */}
      <div className="chat-messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-row ${msg.role}`}>
            <div className="chat-bubble">
              {msg.imagePreview && (
                <img
                  src={msg.imagePreview}
                  alt="用户主动传入或截取的画面"
                  className="chat-img-preview"
                />
              )}
              <div>{stripSpeechPerformanceTagsForDisplay(msg.text)}</div>
            </div>
            <div className="chat-meta-line">
              <span>
                {new Date(msg.timestamp).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {msg.toolUsed && msg.toolUsed.length > 0 && (
                <span className="status-badge manual">工具: {msg.toolUsed.join(', ')}</span>
              )}
              {msg.isDemo && <span className="status-badge unavailable">离线演示</span>}
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  className="icon-mini-btn"
                  title="重播本条语音"
                  onClick={() => onReplayMessageVoice(msg)}
                >
                  <Volume2 size={12} />
                </button>
              )}
            </div>
          </div>
        ))}

        {isSending && (
          <div className="chat-row assistant">
            <div
              className="chat-bubble"
              style={{ color: streamingText ? 'var(--text-primary)' : 'var(--text-secondary)' }}
            >
              {streamingText
                ? stripSpeechPerformanceTagsForDisplay(streamingText, true)
                : '破译器接入信号中……'}
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Quick Prompts */}
      {messages.length <= 2 && <div className="quick-prompts">
        {QUICK_PROMPTS.slice(0, 4).map((q) => (
          <button
            key={q}
            type="button"
            className="prompt-chip"
            onClick={() => onSendMessage(q)}
          >
            {q}
          </button>
        ))}
      </div>}

      {/* Composer + Drag-and-drop / Ctrl+V Screenshot Zone (F-43) + Push-to-Talk (F-12) */}
      <form
        className={`chat-composer ${isDragOver ? 'drag-over' : ''}`}
        onSubmit={handleSubmit}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) readImageFile(file);
        }}
      >
        {stagedImage && (
          <div className="staged-image-bar">
            <span>已附带截图：{stagedImage.name}（点击发送或按回车交给小麦分析）</span>
            <button
              type="button"
              className="icon-mini-btn"
              onClick={() => setStagedImage(null)}
              aria-label="移除截图"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div className="composer-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) readImageFile(file);
              e.target.value = '';
            }}
          />

          <div className="composer-menu-wrap">
            <button type="button" className="ptt-btn" title="更多操作" aria-expanded={composerMenuOpen} onClick={() => setComposerMenuOpen((open) => !open)}>
              <Plus size={16} />
            </button>
            {composerMenuOpen && <div className="composer-menu">
              <button type="button" onClick={() => { setComposerMenuOpen(false); fileInputRef.current?.click(); }}><Camera size={13} />上传图片</button>
              {onBattleReport && <div className="composer-menu-reports">
                <button type="button" onClick={() => { setComposerMenuOpen(false); onBattleReport('extract_success'); }}>撤离成功</button>
                <button type="button" onClick={() => { setComposerMenuOpen(false); onBattleReport('red_loot'); }}>出大红</button>
                <button type="button" onClick={() => { setComposerMenuOpen(false); onBattleReport('kia'); }}>阵亡</button>
                <button type="button" onClick={() => { setComposerMenuOpen(false); onBattleReport('heavy_loss'); }}>亏麻了</button>
              </div>}
              {onCaptureScreenReact && <button type="button" disabled={isCapturingScreen} onClick={() => { setComposerMenuOpen(false); onCaptureScreenReact(); }}><Eye size={13} />看当前画面</button>}
            </div>}
          </div>

          <button
            type="button"
            className={`ptt-btn ${isRecording ? 'recording' : ''}`}
            title="按住说话（Push-to-Talk，千问 ASR + 三角洲热词）"
            onPointerDown={handlePttStart}
            onPointerUp={handlePttStop}
            onPointerLeave={() => {
              if (isRecording) handlePttStop();
            }}
          >
            <Mic size={16} />
          </button>

          <input
            type="text"
            className="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isRecording
                ? '正在听长官说话，松开自动识别…'
                : '问密码、聊黑话、Ctrl+V 粘贴截图，或 Alt+Shift+S 看画面…'
            }
          />

          <button type="submit" className="btn btn-primary" disabled={isSending} style={{ height: 36 }}>
            <Send size={14} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            fontSize: 10.5,
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span>
              模型：
              {settings.llmApiKey
                ? `${settings.llmModel}（已接入）`
                : hasEnvLlmKey
                  ? `${settings.llmModel}（实时已就绪）`
                  : resolveActiveQwenApiKey(settings) || hasEnvDashscopeKey
                    ? (settings.qwenVoiceProfile || 'train_30_plan') === 'train_30_plan'
                      ? '千问 3.0 套餐（qwen3.8-flash · 3.0-tts-plus）'
                      : '千问 3.1 实测（qwen-plus · 3.1-tts-flash）'
                    : '离线演示（设置填任意 Key 启用对话与看图）'}
            </span>
            {onSwitchVoiceProfile && (
              <button
                type="button"
                className="profile-quick-chip"
                title={
                  (settings.qwenVoiceProfile || 'train_30_plan') === 'train_30_plan'
                    ? '当前：3.0 套餐训练，点击切到 3.1 极速实测'
                    : '当前：3.1 极速实测，点击切回 3.0 套餐训练'
                }
                onClick={() =>
                  onSwitchVoiceProfile(
                    (settings.qwenVoiceProfile || 'train_30_plan') === 'train_30_plan'
                      ? 'prod_31_flash'
                      : 'train_30_plan',
                  )
                }
              >
                {(settings.qwenVoiceProfile || 'train_30_plan') === 'train_30_plan'
                  ? '切 3.1 实测'
                  : '切 3.0 训练'}
              </button>
            )}
          </div>
          <span style={{ whiteSpace: 'nowrap' }}>
            今日对话 {dailyMessageCount}/{settings.dailyMessageLimit}
          </span>
        </div>
      </form>
    </div>
  );
};
