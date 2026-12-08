import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  KeyRound,
  MessageSquare,
  PanelRightClose,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActionId, EmotionId, PetPositionState, SceneId, UserSettings } from '@shared/types';
import { SCENE_MATRIX } from '../data/scenes';
import { HackclawAvatar } from './HackclawAvatar';
import { SpeechBubble } from './SpeechBubble';

interface PetShellProps {
  sceneId: SceneId;
  emotion: EmotionId;
  actionId: ActionId;
  bubbleText: string | null;
  settings: UserSettings;
  bondLevel?: number;
  savedPosition?: PetPositionState | null;
  isGameFullscreen: boolean;
  liveWatchEnabled?: boolean;
  isCapturingScreen?: boolean;
  drawerOpen: boolean;
  onPositionChange?: (pos: PetPositionState) => void;
  onPokeSpam: () => void;
  onOpenDrawer: (tab?: 'chat' | 'intel' | 'slang' | 'settings') => void;
  onCaptureScreenReact?: () => void;
  onToggleMute: () => void;
  onReplayVoice: () => void;
  onDismissBubble: () => void;
  onFallbackToChibi: () => void;
  onLayoutChanged?: () => void;
}

export const PetShell: React.FC<PetShellProps> = ({
  sceneId,
  emotion,
  actionId,
  bubbleText,
  settings,
  bondLevel = 1,
  savedPosition,
  isGameFullscreen,
  liveWatchEnabled = false,
  isCapturingScreen = false,
  drawerOpen,
  onPositionChange,
  onPokeSpam,
  onOpenDrawer,
  onCaptureScreenReact,
  onToggleMute,
  onReplayVoice,
  onDismissBubble,
  onFallbackToChibi,
  onLayoutChanged,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x:
      savedPosition?.x ??
      (typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 280) : 720),
    y:
      savedPosition?.y ??
      (typeof window !== 'undefined' ? Math.max(96, window.innerHeight - 360) : 260),
  }));
  const [isDragging, setIsDragging] = useState(false);
  const [snappedEdge, setSnappedEdge] = useState<'left' | 'right' | null>(
    savedPosition?.snappedEdge ?? null,
  );
  const [dockVisible, setDockVisible] = useState(false);
  const hydratedPosRef = useRef(false);

  const dragOffset = useRef({ x: 0, y: 0, moved: false });
  const clickTimestamps = useRef<number[]>([]);

  useEffect(() => {
    onLayoutChanged?.();
  }, [snappedEdge, onLayoutChanged]);

  // Restore persisted desktop pet coordinates once hydrated
  useEffect(() => {
    if (!savedPosition || hydratedPosRef.current) return;
    hydratedPosRef.current = true;
    const clampedX = Math.max(12, Math.min(window.innerWidth - 236, savedPosition.x));
    const clampedY = Math.max(72, Math.min(window.innerHeight - 290, savedPosition.y));
    setPos({ x: clampedX, y: clampedY });
    setSnappedEdge(savedPosition.snappedEdge ?? null);
  }, [savedPosition]);

  // Keep pet inside viewport on resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => ({
        x: Math.max(12, Math.min(window.innerWidth - 236, prev.x)),
        y: Math.max(72, Math.min(window.innerHeight - 290, prev.y)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOffset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const nextX = e.clientX - dragOffset.current.x;
    const nextY = e.clientY - dragOffset.current.y;
    if (Math.abs(nextX - pos.x) > 4 || Math.abs(nextY - pos.y) > 4) {
      dragOffset.current.moved = true;
    }
    const clampedX = Math.max(-16, Math.min(window.innerWidth - 210, nextX));
    const clampedY = Math.max(56, Math.min(window.innerHeight - 270, nextY));
    setPos({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (dragOffset.current.moved) {
      // Snap-to-edge hide if dragged firmly against left/right screen edge (F-01)
      let edge: 'left' | 'right' | null = null;
      if (pos.x <= -4) {
        edge = 'left';
      } else if (pos.x >= window.innerWidth - 222) {
        edge = 'right';
      }
      setSnappedEdge(edge);
      onPositionChange?.({ x: pos.x, y: pos.y, snappedEdge: edge });
      return;
    }

    // Handle click vs rapid poke detection (PRD §5: multiple clicks within 1s -> poked scene!)
    const now = Date.now();
    clickTimestamps.current = clickTimestamps.current.filter((t) => now - t <= 1000);
    clickTimestamps.current.push(now);

    if (clickTimestamps.current.length >= 3) {
      clickTimestamps.current = [];
      onPokeSpam();
    } else if (clickTimestamps.current.length === 1) {
      // Toggle drawer cleanly on single click (only if not spamming pokes)
      setDockVisible(true);
    }
  };

  if (snappedEdge) {
    return (
      <button
        type="button"
        className={`edge-peek-tab ${snappedEdge}`}
        onClick={() => {
          const restoredX = snappedEdge === 'left' ? 28 : Math.max(24, window.innerWidth - 276);
          setSnappedEdge(null);
          setPos((prev) => {
            onPositionChange?.({ x: restoredX, y: prev.y, snappedEdge: null });
            return { x: restoredX, y: prev.y };
          });
        }}
        title="点击唤出贴边隐藏的骇爪小麦"
      >
        骇爪小麦 · 点击唤出
      </button>
    );
  }

  const inGameCompact = isGameFullscreen && settings.autoHideInGame;
  const effectiveScale = inGameCompact ? Math.min(0.68, settings.petScale * 0.72) : settings.petScale;
  const sceneMeta = SCENE_MATRIX[sceneId];

  return (
    <div
      className={[
        'pet-shell',
        isDragging ? 'dragging' : '',
        inGameCompact ? 'in-game-compact' : '',
        settings.clickThrough ? 'click-through-preview' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        left: inGameCompact ? window.innerWidth - 185 : pos.x,
        top: inGameCompact ? window.innerHeight - 225 : pos.y,
        transform: `scale(${effectiveScale})`,
        transformOrigin: 'bottom right',
      }}
      onMouseEnter={() => setDockVisible(true)}
      onMouseLeave={() => setDockVisible(false)}
    >
      {/* Floating Speech Bubble */}
      {bubbleText && !inGameCompact && (
        <SpeechBubble
          text={bubbleText}
          sceneId={sceneId}
          emotion={emotion}
          actionId={actionId}
          onReplayVoice={onReplayVoice}
          onClose={onDismissBubble}
        />
      )}

      {/* Draggable / Clickable Avatar Stage */}
      <div
        className="pet-avatar-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onOpenDrawer('chat')}
        title="拖拽移动 · 拖到屏幕边缘自动贴边隐藏 · 双击打开对话框 · 连续快戳触发彩蛋"
      >
        <HackclawAvatar
          emotion={emotion}
          actionId={actionId}
          avatarMode={settings.avatarMode}
          outfit={settings.outfit}
          live2dModelPath={settings.live2dModelPath}
          onFallbackToChibi={onFallbackToChibi}
        />
      </div>

      {/* Compact status pill */}
      <div className="pet-status-pill">
        <strong>骇爪小麦</strong>
        <span style={{ color: 'var(--accent-teal-text)', fontWeight: 600 }}>Lv.{bondLevel}</span>
        <span>·</span>
        <span style={liveWatchEnabled ? { color: '#6ee7b7', fontWeight: 600 } : undefined}>
          {inGameCompact
            ? '对局免打扰静音'
            : liveWatchEnabled
              ? '● 实时伴看中'
              : sceneMeta.label}
        </span>
      </div>

      {/* Quick Hover Action Dock */}
      {(dockVisible || !drawerOpen) && !inGameCompact && (
        <div
          className="pet-quick-dock"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="pet-dock-btn primary"
            onClick={() => onOpenDrawer('chat')}
            title="打开对话与战报面板"
          >
            <MessageSquare size={13} />
            对话
          </button>
          {onCaptureScreenReact && (
            <button
              type="button"
              className="pet-dock-btn"
              disabled={isCapturingScreen}
              onClick={onCaptureScreenReact}
              title="看一眼当前屏幕/视频画面并语音点评 (Alt+Shift+S)"
            >
              <Eye size={13} />
              {isCapturingScreen ? '瞄眼中' : '看画面'}
            </button>
          )}
          <button
            type="button"
            className="pet-dock-btn"
            onClick={() => onOpenDrawer('intel')}
            title="今日密码与实时情报"
          >
            <KeyRound size={13} />
            密码
          </button>
          <button
            type="button"
            className={`pet-dock-btn ${settings.ttsMuted ? 'muted' : ''}`}
            onClick={onToggleMute}
            title={settings.ttsMuted ? '取消静音' : '一键静音'}
          >
            {settings.ttsMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            type="button"
            className="pet-dock-btn"
            onClick={() => setSnappedEdge(pos.x < window.innerWidth / 2 ? 'left' : 'right')}
            title="贴边隐藏"
          >
            <PanelRightClose size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
