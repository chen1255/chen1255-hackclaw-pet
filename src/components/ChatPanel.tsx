import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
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
      {/* F-41 One-click Manual Battle Report Bar */}
      <div className="battle-report-bar">
        <button
          type="button"
          className="battle-btn extract"
          onClick={() => onBattleReport('extract_success')}
        >
          <ShieldCheck size={15} color="var(--accent-emerald)" />
          <span>撤离成功</span>
          <span className="sub">今日 {battleMemory.extractions} 把</span>
        </button>

        <button
          type="button"
          className="battle-btn red"
          onClick={() => onBattleReport('red_loot')}
        >
          <Gem size={15} color="var(--accent-red)" />
          <span>出大红！</span>
          <span className="sub">今日 {battleMemory.redLoots} 次</span>
        </button>

        <button
          type="button"
          className="battle-btn kia"
          onClick={() => onBattleReport('kia')}
        >
          <Skull size={15} color="var(--text-secondary)" />
          <span>阵亡了</span>
          <span className="sub">
            {battleMemory.consecutiveDeaths >= 2
              ? `连倒 ${battleMemory.consecutiveDeaths} 把`
              : `今日 ${battleMemory.deaths} 次`}
          </span>
        </button>

        <button
          type="button"
          className="battle-btn loss"
          onClick={() => onBattleReport('heavy_loss')}
        >
          <TrendingDown size={15} color="var(--accent-amber)" />
          <span>亏麻了</span>
          <span className="sub">鼠鼠抱团</span>
        </button>
      </div>

      {/* Live Screen Reaction & Video Companion Watch Bar */}
      {(onCaptureScreenReact || onToggleLiveWatch || onToggleHandsFreeVoice) && (
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '0 12px 6px',
          }}
        >
          {onCaptureScreenReact && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={isSending || isCapturingScreen}
              onClick={onCaptureScreenReact}
              style={{ flex: 1, fontSize: 11.5, padding: '6px 9px' }}
              title="一键截取当前视频/游戏画面让小麦立刻语音点评（全局快捷键 Alt+Shift+S）"
            >
              <Eye size={13} />
              {isCapturingScreen ? '正在瞄一眼画面…' : '看当前画面 (Alt+Shift+S)'}
            </button>
          )}
          {onToggleLiveWatch && (
            <button
              type="button"
              className={`btn ${liveWatchEnabled ? 'btn-primary' : 'btn-ghost'}`}
              onClick={onToggleLiveWatch}
              style={{
                fontSize: 11.5,
                padding: '6px 9px',
                borderColor: combatQuietActive
                  ? '#f59e0b'
                  : liveWatchEnabled
                    ? '#34d399'
                    : undefined,
                background: combatQuietActive
                  ? 'rgba(245, 158, 11, 0.22)'
                  : liveWatchEnabled
                    ? 'rgba(52, 211, 153, 0.2)'
                    : undefined,
                color: combatQuietActive
                  ? '#fcd34d'
                  : liveWatchEnabled
                    ? '#6ee7b7'
                    : undefined,
              }}
              title="开启后每 12 秒自动看画面变化并实时语音点评，交火期自动静默护听脚步（Alt+Shift+W）"
            >
              <Radio size={13} />
              {liveWatchEnabled ? (combatQuietActive ? '● 交火静默' : '● 伴看中') : '实时伴看'}
            </button>
          )}
          {onToggleHandsFreeVoice && (
            <button
              type="button"
              className={`btn ${handsFreeEnabled ? 'btn-primary' : 'btn-ghost'}`}
              onClick={onToggleHandsFreeVoice}
              style={{
                fontSize: 11.5,
                padding: '6px 9px',
                borderColor:
                  handsFreeStatus === 'hearing' || handsFreeStatus === 'transcribing'
                    ? '#fb7185'
                    : handsFreeEnabled
                      ? '#38bdf8'
                      : undefined,
                background:
                  handsFreeStatus === 'hearing' || handsFreeStatus === 'transcribing'
                    ? 'rgba(251, 113, 133, 0.22)'
                    : handsFreeEnabled
                      ? 'rgba(56, 189, 248, 0.2)'
                      : undefined,
                color:
                  handsFreeStatus === 'hearing' || handsFreeStatus === 'transcribing'
                    ? '#fda4af'
                    : handsFreeEnabled
                      ? '#7dd3fc'
                      : undefined,
              }}
              title="开启后免按键自动人声检测并打断播报对话，自动过滤机械键盘敲击声（Alt+Shift+L）"
            >
              <Mic size={13} />
              {handsFreeStatus === 'hearing'
                ? '● 听你说…'
                : handsFreeStatus === 'transcribing'
                  ? '● 识别中'
                  : handsFreeEnabled
                    ? '● 连麦中'
                    : '免按键连麦'}
            </button>
          )}
        </div>
      )}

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
              <div>{msg.text}</div>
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
              {streamingText || '破译器接入信号中……'}
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="quick-prompts">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="prompt-chip"
            onClick={() => onSendMessage(q)}
          >
            {q}
          </button>
        ))}
      </div>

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

          <button
            type="button"
            className="ptt-btn"
            title="上传/拖入截图，或直接按 Ctrl+V 粘贴剪贴板截图"
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera size={16} />
          </button>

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
