import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Coffee,
  CornerUpRight,
  Crown,
  Dices,
  Eye,
  Gem,
  Ghost,
  Heart,
  HeartPulse,
  KeyRound,
  Lock,
  MessageSquare,
  Mic,
  MoreHorizontal,
  PanelRightClose,
  Sparkles,
  Swords,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActionId, EmotionId, PetPositionState, SceneId, UserSettings } from '@shared/types';
import {
  isLateNightHour,
  pickAutonomousMiniShow,
  pickDailyLootFortune,
  type DailyLootFortune,
} from '@shared/petBehavior';
import { SCENE_MATRIX } from '../data/scenes';
import { compressImageFileToDataUrl } from '../services/imageUtils';
import { voiceEngine } from '../services/voiceEngine';
import type { HandsFreeStatus } from '../hooks/useHandsFreeVoice';
import { HackclawAvatar, type PetInteractionAnim } from './HackclawAvatar';
import { SpeechBubble } from './SpeechBubble';

const WOODEN_FISH_BLESSINGS = [
  '欧气 +1',
  '出红率 +1%',
  '远离老六',
  '金图纸 +1',
  '非洲之心 +1',
  '满载撤离!',
];

interface PetShellProps {
  sceneId: SceneId;
  emotion: EmotionId;
  actionId: ActionId;
  bubbleText: string | null;
  settings: UserSettings;
  savedPosition?: PetPositionState | null;
  isGameFullscreen: boolean;
  liveWatchEnabled?: boolean;
  combatQuietActive?: boolean;
  handsFreeStatus?: HandsFreeStatus;
  externalTag?: { id: number; text: string } | null;
  externalInteraction?: { id: number; interaction: PetInteractionAnim; durationMs?: number } | null;
  isCapturingScreen?: boolean;
  drawerOpen: boolean;
  onPositionChange?: (pos: PetPositionState) => void;
  onPokeSpam: () => void;
  onPetHeadpat?: () => void;
  onCheekPinch?: () => void;
  onDropImageFile?: (dataUrl: string, fileName: string) => void;
  onDrawFortune?: (fortune: DailyLootFortune) => void;
  onFeedRedLoot?: () => void;
  onTeaHeal?: () => void;
  onToggleHandsFreeVoice?: () => void;
  onToggleClickThrough?: () => void;
  onOpenDrawer: (tab?: 'chat' | 'intel' | 'slang' | 'settings') => void;
  onCaptureScreenReact?: () => void;
  onToggleMute: () => void;
  onReplayVoice: () => void;
  onDismissBubble: () => void;
  onFallbackToChibi: () => void;
  onLayoutChanged?: () => void;
}

function getTopRightAnchor(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 1080, y: 18 };
  return {
    x: Math.max(16, window.innerWidth - 166),
    y: 18,
  };
}

export const PetShell: React.FC<PetShellProps> = ({
  sceneId,
  emotion,
  actionId,
  bubbleText,
  settings,
  savedPosition,
  isGameFullscreen,
  liveWatchEnabled = false,
  combatQuietActive = false,
  handsFreeStatus = 'off',
  externalTag = null,
  externalInteraction = null,
  isCapturingScreen = false,
  drawerOpen,
  onPositionChange,
  onPokeSpam,
  onPetHeadpat,
  onCheekPinch,
  onDropImageFile,
  onDrawFortune,
  onFeedRedLoot,
  onTeaHeal,
  onToggleHandsFreeVoice,
  onToggleClickThrough,
  onOpenDrawer,
  onCaptureScreenReact,
  onToggleMute,
  onReplayVoice,
  onDismissBubble,
  onFallbackToChibi,
  onLayoutChanged,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (savedPosition) return { x: savedPosition.x, y: savedPosition.y };
    return getTopRightAnchor();
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragTiltDeg, setDragTiltDeg] = useState(0);
  const [justLanded, setJustLanded] = useState(false);
  const [snappedEdge, setSnappedEdge] = useState<'left' | 'right' | null>(
    savedPosition?.snappedEdge ?? null,
  );
  const [dockVisible, setDockVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Frame-by-frame interactive animation, jelly squish, drop feed, & night sleepy state
  const [interaction, setInteraction] = useState<PetInteractionAnim>('none');
  const [facingDir, setFacingDir] = useState<'left' | 'right'>('left');
  const [floatingTag, setFloatingTag] = useState<{ id: number; text: string } | null>(null);
  const [squishPulseId, setSquishPulseId] = useState(0);
  const [isDropTarget, setIsDropTarget] = useState(false);
  const [isNightSleepy, setIsNightSleepy] = useState(() => isLateNightHour(new Date().getHours()));
  const luckCountRef = useRef(0);
  const floatingTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);
  const lastAutoShowRef = useRef<string | null>(null);

  const hydratedPosRef = useRef(false);
  const posRef = useRef(pos);
  posRef.current = pos;
  const facingDirRef = useRef(facingDir);
  facingDirRef.current = facingDir;
  const interactionTimerRef = useRef<number | null>(null);
  const landTimerRef = useRef<number | null>(null);
  const lastDragXRef = useRef<number>(0);

  // Multi-zone touch & head-rubbing gesture tracking refs
  const isTsundereMadRef = useRef(false);
  const headRubLastXRef = useRef<number | null>(null);
  const headRubDirRef = useRef<number>(0);
  const headRubCountRef = useRef(0);
  const headRubWindowStartRef = useRef(0);
  const headRubLastTriggerRef = useRef(0);
  const patIndexRef = useRef(0);
  const cheekIndexRef = useRef(0);
  const gearToggleRef = useRef(false);

  const dragOffset = useRef({ x: 0, y: 0, moved: false, canDrag: true });
  const clickTimestamps = useRef<number[]>([]);

  const triggerSquishPulse = useCallback(() => {
    setSquishPulseId((n) => n + 1);
  }, []);

  const showFloatingTag = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setFloatingTag({ id, text });
    if (floatingTimerRef.current) window.clearTimeout(floatingTimerRef.current);
    floatingTimerRef.current = window.setTimeout(() => {
      setFloatingTag((curr) => (curr?.id === id ? null : curr));
    }, 1200);
  }, []);

  useEffect(() => {
    if (!externalTag) return;
    showFloatingTag(externalTag.text);
  }, [externalTag, showFloatingTag]);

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
    if (!externalInteraction) return;
    triggerTimedInteraction(externalInteraction.interaction, externalInteraction.durationMs ?? 4000);
  }, [externalInteraction, triggerTimedInteraction]);

  const triggerWoodenFishKnock = useCallback(() => {
    luckCountRef.current += 1;
    const blessing =
      WOODEN_FISH_BLESSINGS[(luckCountRef.current - 1) % WOODEN_FISH_BLESSINGS.length];
    if (!settings.ttsMuted) {
      voiceEngine.playWoodenFishKnock(settings.ttsVolume);
    }
    showFloatingTag(`${blessing} (×${luckCountRef.current})`);
    triggerTimedInteraction('wooden_fish', 3400);
  }, [settings.ttsMuted, settings.ttsVolume, showFloatingTag, triggerTimedInteraction]);

  useEffect(() => {
    return () => {
      if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
      if (landTimerRef.current) window.clearTimeout(landTimerRef.current);
      if (floatingTimerRef.current) window.clearTimeout(floatingTimerRef.current);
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

  // Restore persisted coordinates once hydrated (defaults neatly to top-right when null)
  useEffect(() => {
    if (hydratedPosRef.current) return;
    if (!savedPosition) return;
    hydratedPosRef.current = true;
    const clampedX = Math.max(12, Math.min(window.innerWidth - 158, savedPosition.x));
    const clampedY = Math.max(12, Math.min(window.innerHeight - 170, savedPosition.y));
    setPos({ x: clampedX, y: clampedY });
    setSnappedEdge(savedPosition.snappedEdge ?? null);
  }, [savedPosition]);

  // Keep pet pinned cleanly inside viewport on resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => {
        if (settings.lockPetDrag) {
          return getTopRightAnchor();
        }
        return {
          x: Math.max(12, Math.min(window.innerWidth - 158, prev.x)),
          y: Math.max(12, Math.min(window.innerHeight - 170, prev.y)),
        };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [settings.lockPetDrag]);

  // Crocodile-ride horizontal patrol ONLY when drag is unlocked (when locked at top-right, plays in place to protect game FOV!)
  useEffect(() => {
    if (
      interaction !== 'croc_ride' ||
      settings.lockPetDrag ||
      isDragging ||
      snappedEdge ||
      isGameFullscreen
    ) {
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    const speedPxPerSec = 82;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const minX = 24;
      const maxX = Math.max(48, window.innerWidth - 176);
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
  }, [interaction, settings.lockPetDrag, isDragging, snappedEdge, isGameFullscreen]);

  // Update night sleepy mood every 60s
  useEffect(() => {
    const checker = window.setInterval(() => {
      setIsNightSleepy(isLateNightHour(new Date().getHours()));
    }, 60000);
    return () => window.clearInterval(checker);
  }, []);

  // Silent 45s autonomous in-place top-right mini-theater (completely muted so footsteps stay clean!)
  useEffect(() => {
    if (isGameFullscreen || snappedEdge || isDragging || combatQuietActive || isDropTarget) return;
    const timer = window.setInterval(() => {
      setInteraction((curr) => {
        if (curr !== 'none') return curr;
        const show = pickAutonomousMiniShow({
          hour: new Date().getHours(),
          lastInteraction: lastAutoShowRef.current,
        });
        lastAutoShowRef.current = show.interaction;
        showFloatingTag(show.tag);
        if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = window.setTimeout(() => {
          setInteraction((c) => (c === show.interaction ? 'none' : c));
          interactionTimerRef.current = null;
        }, show.durationMs);
        return show.interaction;
      });
    }, 45000);
    return () => window.clearInterval(timer);
  }, [isGameFullscreen, snappedEdge, isDragging, combatQuietActive, isDropTarget, showFloatingTag]);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDropTarget(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isDropTarget && dragDepthRef.current === 0) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDropTarget(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDropTarget(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;

    const res = await compressImageFileToDataUrl(file);
    if (!res.ok) {
      showFloatingTag(res.error);
      return;
    }

    triggerSquishPulse();
    if (!settings.ttsMuted) {
      voiceEngine.playRedLootChime(settings.ttsVolume);
    }
    triggerTimedInteraction('feed_red', 3200);
    showFloatingTag('收到图片! 瞄一眼~');
    onDropImageFile?.(res.dataUrl, file.name);
  };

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
    if (!isDragging || !dragOffset.current.canDrag) {
      // Detect gentle horizontal rubbing across the head crown even without holding mouse button
      if (!isDragging && !settings.clickThrough) {
        const rect = e.currentTarget.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        if (relY <= 0.38) {
          const now = Date.now();
          const prevX = headRubLastXRef.current;
          headRubLastXRef.current = e.clientX;
          if (prevX !== null) {
            const dx = e.clientX - prevX;
            if (Math.abs(dx) >= 9) {
              const dir = dx > 0 ? 1 : -1;
              if (now - headRubWindowStartRef.current > 1100) {
                headRubWindowStartRef.current = now;
                headRubCountRef.current = 0;
                headRubDirRef.current = dir;
              } else if (headRubDirRef.current !== 0 && dir !== headRubDirRef.current) {
                headRubDirRef.current = dir;
                headRubCountRef.current += 1;
                if (
                  headRubCountRef.current >= 3 &&
                  now - headRubLastTriggerRef.current >= 2400
                ) {
                  headRubLastTriggerRef.current = now;
                  headRubCountRef.current = 0;
                  triggerSquishPulse();
                  if (!settings.ttsMuted) {
                    voiceEngine.playHeadpatPurr(settings.ttsVolume);
                  }
                  if (isTsundereMadRef.current) {
                    isTsundereMadRef.current = false;
                    showFloatingTag('好吧…原谅你了 ♥');
                  } else {
                    const rubTags = ['呼噜呼噜 ♥', '好舒服呀～', '再多摸两下嘛 ♥', '耳尖红啦!'];
                    patIndexRef.current += 1;
                    showFloatingTag(rubTags[patIndexRef.current % rubTags.length]);
                  }
                  triggerTimedInteraction('headpat', 2800);
                  onPetHeadpat?.();
                }
              } else if (headRubDirRef.current === 0) {
                headRubDirRef.current = dir;
              }
            }
          }
        } else {
          headRubLastXRef.current = null;
          headRubDirRef.current = 0;
          headRubCountRef.current = 0;
        }
      }
      return;
    }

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
    const clampedX = Math.max(-10, Math.min(window.innerWidth - 150, nextX));
    const clampedY = Math.max(8, Math.min(window.innerHeight - 165, nextY));
    setPos({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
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
      let edge: 'left' | 'right' | null = null;
      if (pos.x <= -4) {
        edge = 'left';
      } else if (pos.x >= window.innerWidth - 156) {
        edge = 'right';
      }
      setSnappedEdge(edge);
      onPositionChange?.({ x: pos.x, y: pos.y, snappedEdge: edge });

      if (!edge) {
        setJustLanded(true);
        if (landTimerRef.current) window.clearTimeout(landTimerRef.current);
        landTimerRef.current = window.setTimeout(() => setJustLanded(false), 380);
      }
      return;
    }

    // Rapid-tap wooden fish while knocking to keep stacking luck!
    if (interaction === 'wooden_fish') {
      triggerSquishPulse();
      triggerWoodenFishKnock();
      return;
    }

    // Clicking while hiding in bush scares her out into a cute dodge!
    if (interaction === 'bush_peek') {
      triggerSquishPulse();
      if (!settings.ttsMuted) voiceEngine.playCheekSquish(settings.ttsVolume);
      showFloatingTag('被发现了!');
      triggerTimedInteraction('poke_bounce', 1050);
      return;
    }

    // Clicking stops ongoing crocodile ride cleanly
    if (interaction === 'croc_ride') {
      triggerSquishPulse();
      if (interactionTimerRef.current) {
        window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = null;
      }
      setInteraction('none');
      return;
    }

    // Rapid 4-click poke easter egg -> tsundere anger (forgiven on next headpat!)
    const now = Date.now();
    clickTimestamps.current = clickTimestamps.current.filter((t) => now - t <= 1200);
    clickTimestamps.current.push(now);

    if (clickTimestamps.current.length >= 4) {
      clickTimestamps.current = [];
      isTsundereMadRef.current = true;
      triggerSquishPulse();
      if (!settings.ttsMuted) {
        voiceEngine.playTsundereBoop(settings.ttsVolume);
      }
      showFloatingTag('哼! 别老戳我 💢');
      setInteraction('none');
      onPokeSpam();
      return;
    }

    // 4-zone vertical touch map: Head crown / Cheeks / Hands & gear / Lower feet
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    triggerSquishPulse();

    if (relY <= 0.34) {
      if (!settings.ttsMuted) voiceEngine.playHeadpatPurr(settings.ttsVolume);
      if (isTsundereMadRef.current) {
        isTsundereMadRef.current = false;
        showFloatingTag('好吧…原谅你了 ♥');
      } else {
        const patTags = ['摸摸头 ♥', '嘿嘿～', '欧气充电 ♥'];
        patIndexRef.current += 1;
        showFloatingTag(patTags[patIndexRef.current % patTags.length]);
      }
      triggerTimedInteraction('headpat', 2600);
      onPetHeadpat?.();
    } else if (relY <= 0.56) {
      if (!settings.ttsMuted) voiceEngine.playCheekSquish(settings.ttsVolume);
      const cheekTags = ['脸要圆啦! >_<', '呀、别捏脸！', '软乎乎的吧～', '干嘛偷捏我!'];
      cheekIndexRef.current += 1;
      showFloatingTag(cheekTags[cheekIndexRef.current % cheekTags.length]);
      triggerTimedInteraction('cheek_pinch', 2200);
      onCheekPinch?.();
    } else if (relY <= 0.8) {
      if (!settings.ttsMuted) voiceEngine.playSafeboxLatch(settings.ttsVolume);
      gearToggleRef.current = !gearToggleRef.current;
      if (gearToggleRef.current) {
        showFloatingTag('数据飞刀·转!');
        triggerTimedInteraction('dagger_trick', 3000);
      } else {
        showFloatingTag('藏进 3×3!');
        triggerTimedInteraction('safebox_stuff', 3200);
      }
    } else {
      if (!settings.ttsMuted) voiceEngine.playCheekSquish(settings.ttsVolume);
      showFloatingTag('痒痒的别戳脚!');
      triggerTimedInteraction('poke_bounce', 1100);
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
        style={{ top: 44 }}
        onClick={() => {
          const restored = snappedEdge === 'left' ? { x: 24, y: 18 } : getTopRightAnchor();
          setSnappedEdge(null);
          setPos(restored);
          onPositionChange?.({ x: restored.x, y: restored.y, snappedEdge: null });
        }}
        title="点击唤出贴边隐藏的骇爪小麦"
      >
        骇爪小麦
      </button>
    );
  }

  const inGameCompact = isGameFullscreen && settings.autoHideInGame;
  const effectiveScale = inGameCompact ? Math.min(0.68, settings.petScale * 0.78) : settings.petScale;
  const baseOpacity = Math.max(0.3, Math.min(1, settings.petOpacity ?? 0.9));
  const effectiveOpacity = settings.clickThrough
    ? Math.min(0.46, baseOpacity * 0.54)
    : inGameCompact
      ? 0.48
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
        left: inGameCompact ? window.innerWidth - 156 : pos.x,
        top: inGameCompact ? 12 : pos.y,
        transform: `scale(${effectiveScale})`,
        transformOrigin: 'top right',
        opacity: effectiveOpacity,
      }}
      onMouseEnter={() => setDockVisible(true)}
      onMouseLeave={() => {
        setDockVisible(false);
        headRubLastXRef.current = null;
        headRubDirRef.current = 0;
        headRubCountRef.current = 0;
      }}
    >
      {/* Draggable / Interactive Compact Animated 2D Avatar Stage (Pinned Top-Right) */}
      <div
        className={`pet-avatar-stage ${isDropTarget ? 'pet-drop-target' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => void handleDrop(e)}
        onDoubleClick={() => onOpenDrawer('chat')}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen((v) => !v);
        }}
        title={
          settings.lockPetDrag
            ? '头顶蹭一蹭摸摸头 · 捏脸颊会害羞 · 拖图片到身上直接锐评 · 右键抽今日出红签/更多小互动 · 按住 Alt 可拖动'
            : '点头顶/摩擦摸头 · 捏脸颊害羞 · 拖图片到身上直接锐评 · 右键更多互动 · 拖拽移动 · 双击打开终端'
        }
      >
        <HackclawAvatar
          emotion={emotion}
          actionId={actionId}
          avatarMode={settings.avatarMode}
          outfit={settings.outfit}
          live2dModelPath={settings.live2dModelPath}
          interaction={interaction}
          floatingTag={floatingTag}
          squishPulseId={squishPulseId}
          handsFreeStatus={handsFreeStatus}
          combatQuietActive={combatQuietActive}
          isNightSleepy={isNightSleepy}
          isDropTarget={isDropTarget}
          facingDir={facingDir}
          dragTiltDeg={dragTiltDeg}
          justLanded={justLanded}
          reducedMotion={Boolean(settings.reducedMotion)}
          onFallbackToChibi={onFallbackToChibi}
        />

        {/* Ultra-minimal live-watch & hands-free voice indicator pills */}
        {minimalMode &&
          !inGameCompact &&
          (liveWatchEnabled || (handsFreeStatus && handsFreeStatus !== 'off')) && (
            <div className="pet-live-badges-row">
              {liveWatchEnabled && (
                <div
                  className={`pet-live-dot-badge ${combatQuietActive ? 'quiet' : ''}`}
                  title={
                    combatQuietActive
                      ? '交火保护静默中，暂不打扰听脚步声（按 Alt+Shift+W 关闭）'
                      : '实时伴看中（按 Alt+Shift+W 关闭）'
                  }
                >
                  <span className="live-dot-pulse" />
                  {combatQuietActive ? '交火静默' : '伴看'}
                </div>
              )}
              {handsFreeStatus && handsFreeStatus !== 'off' && (
                <div
                  className={`pet-live-dot-badge voice ${
                    handsFreeStatus === 'hearing' || handsFreeStatus === 'transcribing'
                      ? 'hearing'
                      : ''
                  }`}
                  title="免按键自适应语音连麦已开启（按 Alt+Shift+L 开关）"
                >
                  <span className="live-dot-pulse" />
                  {handsFreeStatus === 'hearing'
                    ? '听你说…'
                    : handsFreeStatus === 'transcribing'
                      ? '识别中'
                      : '连麦'}
                </div>
              )}
            </div>
          )}

        {/* Tiny unobtrusive hover trigger in minimal mode */}
        {minimalMode && dockVisible && !settings.clickThrough && !inGameCompact && (
          <button
            type="button"
            className="pet-mini-trigger"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            title="互动菜单（也可右键点击小麦）"
          >
            <MoreHorizontal size={13} />
          </button>
        )}
      </div>

      {/* Optional Floating Speech Bubble (Hidden by default; placed cleanly below pet when pinned top-right) */}
      {showBubble && (() => {
        const bubbleBelow = pos.y < 210;
        const bubbleAlign: 'left' | 'right' | 'center' =
          typeof window !== 'undefined' && pos.x > window.innerWidth - 260
            ? 'right'
            : pos.x < 120
              ? 'left'
              : 'center';
        return (
          <SpeechBubble
            text={bubbleText!}
            sceneId={sceneId}
            emotion={emotion}
            actionId={actionId}
            verticalPlace={bubbleBelow ? 'below' : 'above'}
            horizontalAlign={bubbleAlign}
            onReplayVoice={onReplayVoice}
            onClose={onDismissBubble}
          />
        );
      })()}

      {/* Right-click / Mini Trigger Glass Interaction Menu (Opens below-left cleanly inside screen) */}
      {menuOpen && !inGameCompact && (
        <div
          className={`pet-context-menu ${pos.x < 120 ? 'align-left' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playHeadpatPurr(settings.ttsVolume);
              showFloatingTag('摸摸头 ♥');
              triggerTimedInteraction('headpat', 2600);
              onPetHeadpat?.();
            }}
          >
            <Heart size={12} color="#fb7185" />
            <span>摸摸头</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'wooden_fish' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              triggerWoodenFishKnock();
            }}
          >
            <Bell size={12} color="#facc15" />
            <span>敲木鱼攒欧</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              const fortune = pickDailyLootFortune();
              triggerSquishPulse();
              if (!settings.ttsMuted) {
                voiceEngine.playRedLootChime(settings.ttsVolume);
              }
              showFloatingTag(fortune.tag);
              triggerTimedInteraction(fortune.animation, 3600);
              onDrawFortune?.(fortune);
            }}
          >
            <Dices size={12} color="#f472b6" />
            <span>抽今日出红签</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playSafeboxLatch(settings.ttsVolume);
              showFloatingTag('数据飞刀·转!');
              triggerTimedInteraction('dagger_trick', 3400);
            }}
          >
            <Swords size={12} color="#67e8f9" />
            <span>甩飞刀耍帅</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'bush_peek' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              showFloatingTag('暗中观察…');
              triggerTimedInteraction('bush_peek', 4800);
            }}
          >
            <Trees size={12} color="#4ade80" />
            <span>蹲草丛观察</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playSafeboxLatch(settings.ttsVolume);
              showFloatingTag('3×3 锁死!');
              triggerTimedInteraction('safebox_stuff', 3800);
            }}
          >
            <Lock size={12} color="#34d399" />
            <span>塞安全箱</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'show_chess' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playRedLootChime(settings.ttsVolume);
              showFloatingTag('出纵横棋盘啦! ♟️');
              triggerTimedInteraction('show_chess', 4000);
            }}
          >
            <Crown size={12} color="#facc15" />
            <span>举纵横棋盘</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'show_ventilator' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playRedLootChime(settings.ttsVolume);
              showFloatingTag('出复苏呼吸机啦! 🏥');
              triggerTimedInteraction('show_ventilator', 4000);
            }}
          >
            <HeartPulse size={12} color="#38bdf8" />
            <span>举呼吸机</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playRedLootChime(settings.ttsVolume);
              triggerTimedInteraction('feed_red', 4200);
              onFeedRedLoot?.();
            }}
          >
            <Gem size={12} color="#f87171" />
            <span>投喂大红</span>
          </button>
          <button
            type="button"
            className={`pet-ctx-item ${interaction === 'croc_ride' ? 'active' : ''}`}
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (interaction === 'croc_ride') {
                if (interactionTimerRef.current) window.clearTimeout(interactionTimerRef.current);
                setInteraction('none');
              } else {
                triggerTimedInteraction('croc_ride', settings.lockPetDrag ? 4800 : 0);
              }
            }}
          >
            <Sparkles size={12} color="#86efac" />
            <span>{interaction === 'croc_ride' ? '停下小马' : '骑小马巡逻'}</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              triggerSquishPulse();
              if (!settings.ttsMuted) voiceEngine.playTeaSip(settings.ttsVolume);
              triggerTimedInteraction('tea_heal', 3800);
              onTeaHeal?.();
            }}
          >
            <Coffee size={12} color="#fcd34d" />
            <span>递茶回血</span>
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
              <Eye size={12} color="#5eead4" />
              <span>看当前画面</span>
            </button>
          )}
          {onToggleHandsFreeVoice && (
            <button
              type="button"
              className="pet-ctx-item"
              onClick={() => {
                setMenuOpen(false);
                onToggleHandsFreeVoice();
              }}
            >
              <Mic size={12} color={handsFreeStatus && handsFreeStatus !== 'off' ? '#fb7185' : '#38bdf8'} />
              <span>{handsFreeStatus && handsFreeStatus !== 'off' ? '关闭连麦' : '免按键连麦'}</span>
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
              <Ghost size={12} color="#94a3b8" />
              <span>透明防误触</span>
            </button>
          )}
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              const anchor = getTopRightAnchor();
              setPos(anchor);
              onPositionChange?.({ x: anchor.x, y: anchor.y, snappedEdge: null });
            }}
          >
            <CornerUpRight size={12} color="#cbd5e1" />
            <span>复位右上</span>
          </button>
          <button
            type="button"
            className="pet-ctx-item"
            onClick={() => {
              setMenuOpen(false);
              onOpenDrawer('chat');
            }}
          >
            <MessageSquare size={12} color="#38bdf8" />
            <span>打开终端</span>
          </button>
        </div>
      )}

      {/* Classic status pill & hover dock (only shown if user turns OFF minimalPetUi in Settings) */}
      {!minimalMode && (
        <>
          <div className="pet-status-pill">
            <strong>骇爪小麦</strong>
            <span>·</span>
            <span style={liveWatchEnabled ? { color: '#6ee7b7', fontWeight: 600 } : undefined}>
              {inGameCompact
                ? '对局免打扰'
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
