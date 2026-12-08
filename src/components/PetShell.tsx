import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  Gem,
  Ghost,
  Heart,
  KeyRound,
  MessageSquare,
  MoreHorizontal,
  PanelRightClose,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActionId, EmotionId, PetPositionState, SceneId, UserSettings } from '@shared/types';
import { SCENE_MATRIX } from '../data/scenes';
import { HackclawAvatar, type PetInteractionAnim } from './HackclawAvatar';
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
  onPetHeadpat?: () => void;
  onFeedRedLoot?: () => void;
  onToggleClickThrough?: () => void;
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
  onPetHeadpat,
  onFeedRedLoot,
  onToggleClickThrough,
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
      (typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 260) : 720),
    y:
      savedPosition?.y ??
      (typeof window !== 'undefined' ? Math.max(96, window.innerHeight - 310) : 260),
  }));
  const [isDragging, setIsDragging] = useState(false);
  const [dragTiltDeg, setDragTiltDeg] = useState(0);
  const [justLanded, setJustLanded] = useState(false);
  const [snappedEdge, setSnappedEdge] = useState<'left' | 'right' | null>(
    savedPosition?.snappedEdge ?? null,
  );
  const [dockVisible, setDockVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Animated interaction state machine (headpat / feed_red / croc_ride / poke_bounce)
  const [interaction, setInteraction] = useState<PetInteractionAnim>('none');
  const [facingDir, setFacingDir] = useState<'left' | 'right'>('left');

  const hydratedPosRef = useRef(false);
  const posRef = useRef(pos);
  posRef.current = pos;
  const facingDirRef = useRef(facingDir);
  facingDirRef.current = facingDir;
  const interactionTimerRef = useRef<number | null>(null);
  const landTimerRef = useRef<number | null>(null);
  const lastDragXRef = useRef<number>(0);

  const dragOffset = useRef({ x: 0, y: 0, moved: false, canDrag: true });
  const clickTimestamps = useRef<number[]>([]);

  const triggerTimedInteraction = useCallback((kind: PetInteractionAnim, durationMs: number) => {
    if (interactionTimerRef.current) {
      window.clearTimeout(interactionTimerRef.current);
      interactionTimerRef.current = null;
    }
    setInteraction(kind);
    if (durationMs > 0) {
      interactionTimerRef.current = window.setTimeout(() => {
        setInteraction((curr) => (curr === kind ? 'none' : curr));
        interactionTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
      if (landTimerRef.current) window.clearTimeout(landTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onLayoutChanged?.();
  }, [snappedEdge, menuOpen, onLayoutChanged]);

  // Close context menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onGlobalDown = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest?.('.pet-context-menu, .pet-mini-trigger')) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onGlobalDown);
    return () => window.removeEventListener('mousedown', onGlobalDown);
  }, [menuOpen]);

  // Restore persisted desktop pet coordinates once hydrated
  useEffect(() => {
    if (!savedPosition || hydratedPosRef.current) return;
    hydratedPosRef.current = true;
    const clampedX = Math.max(12, Math.min(window.innerWidth - 236, savedPosition.x));
    const clampedY = Math.max(72, Math.min(window.innerHeight - 280, savedPosition.y));
    setPos({ x: clampedX, y: clampedY });
    setSnappedEdge(savedPosition.snappedEdge ?? null);
  }, [savedPosition]);

  // Keep pet inside viewport on resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => ({
        x: Math.max(12, Math.min(window.innerWidth - 236, prev.x)),
        y: Math.max(72, Math.min(window.innerHeight - 280, prev.y)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Autonomous crocodile-ride patrol animation (smooth 60fps horizontal roam with edge flip)
  useEffect(() => {
    if (interaction !== 'croc_ride' || isDragging || snappedEdge || isGameFullscreen) return;
    let rafId = 0;
    let lastTs = performance.now();
    const speedPxPerSec = 88;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const minX = 24;
      const maxX = Math.max(48, window.innerWidth - 252);
      const dir = facingDirRef.current === 'left' ? -1 : 1;
      let nextX = posRef.current.x + dir * speedPxPerSec * dt;

      if (nextX <= minX) {
        nextX = minX;
        facingDirRef.current = 'right';
        setFacingDir('right');
      } else if (nextX >= maxX) {
        nextX = maxX;
        facingDirRef.current = 'left';
        setFacingDir('left');
      }

      posRef.current = { x: nextX, y: posRef.current.y };
      setPos(posRef.current);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [interaction, isDragging, snappedEdge, isGameFullscreen]);

  // Gentle periodic autonomous patrol when enableAutoRoam is active (like DeepSeek pet!)
  useEffect(() => {
    if (!settings.enableAutoRoam || isGameFullscreen || snappedEdge || settings.lockPetDrag) return;
    const timer = window.setInterval(() => {
      setInteraction((curr) => {
        if (curr !== 'none') return curr;
        // Start a cute 6.5s crocodile stroll across the desktop
        if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = window.setTimeout(() => {
          setInteraction((c) => (c === 'croc_ride' ? 'none' : c));
          interactionTimerRef.current = null;
        }, 6500);
        return 'croc_ride';
      });
    }, 55000);
    return () => window.clearInterval(timer);
  }, [settings.enableAutoRoam, settings.lockPetDrag, isGameFullscreen, snappedEdge]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setMenuOpen(false);
    const canDrag = !settings.lockPetDrag || e.altKey;
    if (canDrag) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
    }
    lastDragXRef.current = e.clientX;
    dragOffset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
      moved: false,
      canDrag,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOffset.current.canDrag) return;
    const dx = e.clientX - lastDragXRef.current;
    lastDragXRef.current = e.clientX;
    const tiltTarget = Math.max(-14, Math.min(14, dx * 0.9));
    setDragTiltDeg(tiltTarget);

    const nextX = e.clientX - dragOffset.current.x;
    const nextY = e.clientY - dragOffset.current.y;
    if (Math.abs(nextX - pos.x) > 4 || Math.abs(nextY - pos.y) > 4) {
      dragOffset.current.moved = true;
      if (interaction === 'croc_ride') {
        setInteraction('none');
      }
    }
    const clampedX = Math.max(-16, Math.min(window.innerWidth - 210, nextX));
    const clampedY = Math.max(48, Math.min(window.innerHeight - 260, nextY));
    setPos({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      setDragTiltDeg(0);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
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

      // Spring landing squash bounce
      if (!edge) {
        setJustLanded(true);
        if (landTimerRef.current) window.clearTimeout(landTimerRef.current);
        landTimerRef.current = window.setTimeout(() => setJustLanded(false), 380);
      }
      return;
    }

    // Clicking while croc-riding stops the stroll cleanly
    if (interaction === 'croc_ride') {
      if (interactionTimerRef.current) {
        window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = null;
      }
      setInteraction('none');
      return;
    }

    // Handle click vs rapid poke detection (PRD §5: 3 clicks within 1s -> poked scene!)
    const now = Date.now();
    clickTimestamps.current = clickTimestamps.current.filter((t) => now - t <= 1000);
    clickTimestamps.current.push(now);

    if (clickTimestamps.current.length >= 3) {
      clickTimestamps.current = [];
      setInteraction('none');
      onPokeSpam();
      return;
    }

    // Upper 42% of sprite = cute headpat; lower body = jelly bounce poke!
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (relY <= 0.42) {
      triggerTimedInteraction('headpat', 2200);
      onPetHeadpat?.();
    } else {
      triggerTimedInteraction('poke_bounce', 780);
    }
    if (!settings.minimalPetUi) {
      setDockVisible(true);
    }
  };

  if (snappedEdge) {
    return (
      <button
        type="button"
        className={`edge-peek-tab ${snappedEdge}`}
        onClick={() => {
          const restoredX = snappedEdge === 'left' ? 28 : Math.max(24, window.innerWidth - 260);
          setSnappedEdge(null);
          setPos((prev) => {
            onPositionChange?.({ x: restoredX, y: prev.y, snappedEdge: null });
            return { x: restoredX, y: prev.y };
          });
        }}
        title="点击唤出贴边隐藏的骇爪小麦"
      >
        骇爪小麦
      </button>
    );
  }

  const inGameCompact = isGameFullscreen && settings.autoHideInGame;
  const effectiveScale = inGameCompact ? Math.min(0.68, settings.petScale * 0.72) : settings.petScale;
  const baseOpacity = Math.max(0.3, Math.min(1, settings.petOpacity ?? 0.9));
  const effectiveOpacity = settings.clickThrough
    ? Math.min(0.48, baseOpacity * 0.56)
    : inGameCompact
      ? 0.5
      : baseOpacity;
  const sceneMeta = SCENE_MATRIX[sceneId];
  const minimalMode = settings.minimalPetUi !== false;
  const showBubble = Boolean(settings.showSpeechBubble && bubbleText && !inGameCompact);

  return (
    <div
      className={[
        'pet-shell',
        isDragging ? 'dragging' : '',
        inGameCompact ? 'in-game-compact' : '',
        settings.clickThrough ? 'click-through-preview' : '',
        minimalMode ? 'minimal-pet-shell' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        left: inGameCompact ? window.innerWidth - 185 : pos.x,
        top: inGameCompact ? window.innerHeight - 225 : pos.y,
        transform: `scale(${effectiveScale})`,
        transformOrigin: 'bottom right',
        opacity: effectiveOpacity,
      }}
      onMouseEnter={() => setDockVisible(true)}
      onMouseLeave={() => setDockVisible(false)}
    >
      {/* Floating Speech Bubble (Hidden by default in clean mode; toggleable in Settings) */}
      {showBubble && (
        <SpeechBubble
          text={bubbleText!}
          sceneId={sceneId}
          emotion={emotion}
          actionId={actionId}
          onReplayVoice={onReplayVoice}
          onClose={onDismissBubble}
        />
      )}

      {/* Draggable / Interactive Animated 2D Avatar Stage */}
      <div
        className="pet-avatar-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onOpenDrawer('chat')}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen((v) => !v);
        }}
        title={
          settings.lockPetDrag
            ? '点头部摸摸头 · 点身体Q弹互动 · 右键打开快捷菜单 · 按住 Alt 拖动位置'
            : '点头部摸摸头 · 拖拽可自由移动 · 右键打开互动菜单（骑鳄鱼/喂大红/防误触） · 双击打开终端'
        }
      >
        <HackclawAvatar
          emotion={emotion}
          actionId={actionId}
          avatarMode={settings.avatarMode}
          outfit={settings.outfit}
          live2dModelPath={settings.live2dModelPath}
          interaction={interaction}
          facingDir={facingDir}
          dragTiltDeg={dragTiltDeg}
          justLanded={justLanded}
          onFallbackToChibi={onFallbackToChibi}
        />

        {/* Ultra-minimal corner live-watch dot (only visible when live watch is ON) */}
        {minimalMode && liveWatchEnabled && !inGameCompact && (
          <div className="pet-live-dot-badge" title="实时伴看中（按 Alt+Shift+W 关闭）">
            <span className="live-dot-pulse" />
            伴看
          </div>
        )}

        {/* Tiny unobtrusive hover menu trigger in minimal mode */}
        {minimalMode && dockVisible && !settings.clickThrough && !inGameCompact && (
          <button
            type="button"
            className="pet-mini-trigger"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            title="互动与快捷菜单（也可直接右键点击小麦）"
          >
            <MoreHorizontal size={14} />
          </button>
        )}
      </div>

      {/* Right-click / Mini Trigger Glass Interaction Menu */}
      {menuOpen && !inGameCompact && (
        <div
          className="pet-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerTimedInteraction('headpat', 2400);
              onPetHeadpat?.();
            }}
          >
            <Heart size={13} color="#fb7185" />
            <span>摸摸头</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerTimedInteraction('feed_red', 4200);
              onFeedRedLoot?.();
            }}
          >
            <Gem size={13} color="#facc15" />
            <span>投喂大红</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'croc_ride' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              if (interaction === 'croc_ride') {
                if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
                setInteraction('none');
              } else {
                triggerTimedInteraction('croc_ride', 0);
              }
            }}
          >
            <Sparkles size={13} color="#4ade80" />
            <span>{interaction === 'croc_ride' ? '停下鳄鱼' : '骑鳄鱼溜达'}</span>
          </button>
          {onCaptureScreenReact && (
            <button
              type="button"
              className="pet-ctx-item"
              disabled={isCapturingScreen}
              onClick={() => {
                setMenuOpen(false);
                onCaptureScreenReact();
              }}
            >
              <Eye size={13} color="#5eead4" />
              <span>看当前画面</span>
            </button>
          )}
          {onToggleClickThrough && (
            <button
              type="button"
              className="pet-ctx-item"
              onClick={() => {
                setMenuOpen(false);
                onToggleClickThrough();
              }}
            >
              <Ghost size={13} color="#94a3b8" />
              <span>透明防误触</span>
            </button>
          )}
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              onOpenDrawer('chat');
            }}
          >
            <MessageSquare size={13} color="#38bdf8" />
            <span>打开终端</span>
          </button>
        </div>
      )}

      {/* Classic status pill & hover dock (only shown if user turns OFF minimalPetUi in Settings) */}
      {!minimalMode && (
        <>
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
        </>
      )}
    </div>
  );
};
