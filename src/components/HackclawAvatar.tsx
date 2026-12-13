import React, { useEffect, useRef, useState } from 'react';
import type { ActionId, AvatarMode, EmotionId, OutfitId } from '@shared/types';
import { computeRelativeCursorTilt } from '@shared/petBehavior';
import {
  INTERACTION_SPRITES,
  OUTFIT_SCENE_SPRITES,
  resolveSceneSprite,
} from '../data/spriteManifest';
import {
  ANIMATION_SEQUENCES,
  isTimedClip,
  timedClips,
  getAllAnimationFramePaths,
  type AnimationClipId,
} from '../data/animationManifest';
import { voiceEngine } from '../services/voiceEngine';

export type PetInteractionAnim =
  | 'none'
  | 'headpat'
  | 'cheek_pinch'
  | 'sleepy_doze'
  | 'feed_red'
  | 'croc_ride'
  | 'poke_bounce'
  | 'tea_heal'
  | 'wooden_fish'
  | 'dagger_trick'
  | 'harmonica' | 'heal_medkit' | 'gun_shake' | 'hug_red_loot' | 'rat_crouch' | "swipe_card" | "overweight_waddle" | "drop_bag_sprint"
  | 'jiahao_shake'
  | 'bush_peek'
  | 'safebox_stuff'
  | 'show_chess'
  | 'show_ventilator';

const preloadedOutfits = new Set<OutfitId>();
let sharedInteractionSpritesPreloaded = false;
let animFramesPreloaded = false;

function preloadOutfitSprites(outfit: OutfitId) {
  if (typeof window === 'undefined') return;
  const uniqueSrcs = new Set<string>();

  if (!sharedInteractionSpritesPreloaded) {
    sharedInteractionSpritesPreloaded = true;
    for (const src of Object.values(INTERACTION_SPRITES)) {
      uniqueSrcs.add(src);
    }
  }

  if (outfit === 'ai_unified' && !animFramesPreloaded) {
    animFramesPreloaded = true;
    for (const src of getAllAnimationFramePaths()) {
      uniqueSrcs.add(src);
    }
  }

  if (!preloadedOutfits.has(outfit)) {
    preloadedOutfits.add(outfit);
    const outfitMap = OUTFIT_SCENE_SPRITES[outfit];
    if (outfitMap) {
      for (const spec of Object.values(outfitMap)) {
        uniqueSrcs.add(spec.src);
      }
    }
  }

  for (const src of uniqueSrcs) {
    const img = new Image();
    img.src = src;
  }
}

interface HackclawAvatarProps {
  emotion: EmotionId;
  actionId: ActionId;
  avatarMode: AvatarMode;
  outfit?: OutfitId;
  live2dModelPath: string;
  interaction?: PetInteractionAnim;
  floatingTag?: { id: number; text: string } | null;
  squishPulseId?: number;
  handsFreeStatus?: 'off' | 'listening' | 'hearing' | 'transcribing';
  combatQuietActive?: boolean;
  isNightSleepy?: boolean;
  isDropTarget?: boolean;
  facingDir?: 'left' | 'right';
  dragTiltDeg?: number;
  justLanded?: boolean;
  reducedMotion?: boolean;
  onFallbackToChibi?: () => void;
}

export const LIP_SYNC_TALK_ACTIONS = new Set<ActionId>([
  'wave',
  'decode',
  'headphones',
  'stretch',
  'pass_water',
  'yawn',
]);

export function resolveSpeakingMouthFrame(mouthOpen: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(mouthOpen) || mouthOpen < 0.11) return 0;
  if (mouthOpen < 0.28) return 1;
  if (mouthOpen < 0.52) return 2;
  return 3;
}

export function resolveSpeakingMouthFrameWithHysteresis(
  mouthOpen: number,
  prevFrame: 0 | 1 | 2 | 3,
): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(mouthOpen) || mouthOpen <= 0.02) return 0;
  const H = 0.035;
  const t1 = 0.11;
  const t2 = 0.28;
  const t3 = 0.52;
  if (prevFrame === 0) {
    if (mouthOpen >= t3) return 3;
    if (mouthOpen >= t2) return 2;
    if (mouthOpen >= t1 + H) return 1;
    return 0;
  }
  if (prevFrame === 1) {
    if (mouthOpen < t1 - H) return 0;
    if (mouthOpen >= t3) return 3;
    if (mouthOpen >= t2 + H) return 2;
    return 1;
  }
  if (prevFrame === 2) {
    if (mouthOpen < t1 - H) return 0;
    if (mouthOpen < t2 - H) return 1;
    if (mouthOpen >= t3 + H) return 3;
    return 2;
  }
  if (mouthOpen < t1 - H) return 0;
  if (mouthOpen < t2 - H) return 1;
  if (mouthOpen < t3 - H) return 2;
  return 3;
}

/**
 * Scene-matched 2D comic & tactical SVG overlay rendered cleanly over the transparent
 * 2D chibi sprites for interactive hearts, sparkles, croc-trot dust, and live audio rings.
 */
const PhotoSceneFxOverlay: React.FC<{
  actionId: ActionId;
  emotion: EmotionId;
  isSpeaking: boolean;
  mouthOpen: number;
  outfit: OutfitId;
  interaction?: PetInteractionAnim;
  handsFreeStatus?: 'off' | 'listening' | 'hearing' | 'transcribing';
  combatQuietActive?: boolean;
  isNightSleepy?: boolean;
  isDropTarget?: boolean;
  isCursorNear?: boolean;
  forceShowProps?: boolean;
}> = ({
  actionId,
  emotion,
  isSpeaking,
  mouthOpen,
  outfit,
  interaction = 'none',
  handsFreeStatus = 'off',
  combatQuietActive = false,
  isNightSleepy = false,
  isDropTarget = false,
  isCursorNear = false,
  forceShowProps = false,
}) => {
  const accent = '#34d399';

  // The 14 bespoke AI-unified bitmaps already include hand-drawn scene props (decoder, headset,
  // Heart of Africa, medkit, tea cup, Mandelbrick, etc.), unless vector chibi mode requests props!
  const showBuiltInProps = forceShowProps || outfit !== 'ai_unified';

  return (
    <svg
      className="photo-fx-overlay"
      viewBox="0 0 240 250"
      width="240"
      height="250"
      aria-hidden="true"
      style={{ overflow: 'visible' }}
    >
      {/* Subtle hover sparkle above right mouse ear when cursor approaches */}
      {isCursorNear && !isSpeaking && !isDropTarget && interaction === 'none' && (
        <g className="hc-float-particle">
          <path
            d="M174 44 L176.5 36.5 L179 44 L186.5 46.5 L179 49 L176.5 56.5 L174 49 L166.5 46.5 Z"
            fill="#fde047"
            fillOpacity="0.92"
          />
          <circle cx="187" cy="36" r="2" fill="#fda4af" fillOpacity="0.88" />
        </g>
      )}

      {/* Audio-reactive comms voice arc + headset mic pulse when speaking */}
      {isSpeaking && (
        <>
          {mouthOpen > 0.08 && !isDropTarget && (
            <circle
              cx="168"
              cy="108"
              r={5 + mouthOpen * 9}
              fill="none"
              stroke={accent}
              strokeWidth="1.8"
              strokeOpacity={Math.min(0.85, 0.25 + mouthOpen * 0.55)}
            />
          )}
          <g transform="translate(120 226)">
            <ellipse
              cx="0"
              cy="0"
              rx={44 + mouthOpen * 18}
              ry={9 + mouthOpen * 4}
              fill="none"
              stroke={accent}
              strokeWidth="2.2"
              strokeOpacity={0.35 + mouthOpen * 0.55}
              strokeDasharray="6 4"
            />
            {[-20, -10, 0, 10, 20].map((bx, i) => {
              const barH = 4 + Math.max(0.15, mouthOpen) * (i === 2 ? 14 : i === 1 || i === 3 ? 10 : 7);
              return (
                <rect
                  key={bx}
                  x={bx - 2}
                  y={-barH / 2}
                  width="4"
                  height={barH}
                  rx="2"
                  fill={accent}
                  opacity="0.88"
                />
              );
            })}
          </g>
        </>
      )}

      {/* Interactive cartoon VFX (works cleanly even in bubble-free minimal mode) */}
      {interaction === 'headpat' && (
        <g>
          <text x="58" y="64" fill="#fb7185" fontSize="20" className="hc-float-particle">
            ♥
          </text>
          <text
            x="176"
            y="54"
            fill="#f472b6"
            fontSize="24"
            className="hc-float-particle"
            style={{ animationDelay: '0.22s' }}
          >
            ♥
          </text>
          <text
            x="118"
            y="34"
            fill="#fda4af"
            fontSize="18"
            className="hc-float-particle"
            style={{ animationDelay: '0.42s' }}
          >
            ♥
          </text>
        </g>
      )}

      {interaction === 'feed_red' && (
        <g>
          <g className="hc-float-particle" transform="translate(46 52)">
            <polygon points="0,-13 11,-2 0,13 -11,-2" fill="#ef4444" stroke="#fecaca" strokeWidth="1.8" />
          </g>
          <path
            className="hc-float-particle"
            style={{ animationDelay: '0.18s' }}
            d="M192 44 L196 34 L200 44 L210 48 L200 52 L196 62 L192 52 L182 48 Z"
            fill="#facc15"
            stroke="#78350f"
            strokeWidth="1.2"
          />
          <path
            className="hc-float-particle"
            style={{ animationDelay: '0.36s' }}
            d="M52 146 L55 138 L58 146 L66 149 L58 152 L55 160 L52 152 L44 149 Z"
            fill="#fde047"
          />
        </g>
      )}

      {interaction === 'croc_ride' && (
        <g>
          <circle cx="196" cy="208" r="6" fill="rgba(226,232,240,0.65)" className="hc-dust-puff" />
          <circle
            cx="210"
            cy="198"
            r="4.5"
            fill="rgba(134,239,172,0.72)"
            className="hc-dust-puff"
            style={{ animationDelay: '0.22s' }}
          />
          <path
            className="hc-float-particle"
            d="M44 56 L47 48 L50 56 L58 59 L50 62 L47 70 L44 62 L36 59 Z"
            fill="#4ade80"
          />
        </g>
      )}

      {interaction === 'poke_bounce' && (
        <g>
          <path
            className="hc-float-particle"
            d="M188 58 L191 49 L194 58 L203 61 L194 64 L191 73 L188 64 L179 61 Z"
            fill="#5eead4"
          />
          <path
            className="hc-float-particle"
            style={{ animationDelay: '0.12s' }}
            d="M52 72 L54 65 L56 72 L63 74 L56 76 L54 83 L52 76 L45 74 Z"
            fill="#fde047"
          />
        </g>
      )}

      {interaction === 'cheek_pinch' && (
        <g>
          <ellipse cx="94" cy="108" rx="11" ry="6" fill="#fb7185" opacity="0.45" />
          <ellipse cx="146" cy="108" rx="11" ry="6" fill="#fb7185" opacity="0.45" />
          <text
            x="87"
            y="110"
            fill="#ffe4e6"
            fontSize="8.5"
            fontWeight="700"
            opacity="0.85"
          >
            〃
          </text>
          <text
            x="140"
            y="110"
            fill="#ffe4e6"
            fontSize="8.5"
            fontWeight="700"
            opacity="0.85"
          >
            〃
          </text>
          <text x="52" y="64" fill="#fb7185" fontSize="15" fontWeight="800" className="hc-float-particle">
            ＞＜
          </text>
          <path
            className="hc-float-particle"
            style={{ animationDelay: '0.2s' }}
            d="M186 56 L189 49 L192 56 L199 59 L192 62 L189 69 L186 62 L179 59 Z"
            fill="#f472b6"
          />
        </g>
      )}

      {/* Always-visible tsundere comic anger mark when spam-poked */}
      {actionId === 'dodge' && interaction === 'none' && (
        <g>
          <g transform="translate(182 48)" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M-8 -8 L-2 -2 L-8 4" />
            <path d="M8 -8 L2 -2 L8 4" />
            <path d="M-8 10 L-2 4 L4 10" />
            <path d="M8 10 L2 4" />
          </g>
          <g transform="translate(48 64)" className="hc-float-particle">
            <rect x="-24" y="-11" width="48" height="22" rx="11" fill="#4c0519" stroke="#fb7185" strokeWidth="2" />
            <text x="0" y="3" textAnchor="middle" fill="#fecdd3" fontSize="10" fontWeight="800">
              别戳啦!
            </text>
          </g>
        </g>
      )}

      {/* Drop-target rosy catch ring */}
      {isDropTarget && (
        <g>
          <circle
            cx="120"
            cy="126"
            r="84"
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.8"
            strokeDasharray="8 6"
            opacity="0.92"
          />
          <g transform="translate(120 34)" className="hc-float-particle">
            <rect x="-46" y="-12" width="92" height="24" rx="12" fill="#4c0519" stroke="#fb7185" strokeWidth="1.8" />
            <text x="0" y="3.5" textAnchor="middle" fill="#fecdd3" fontSize="10.5" fontWeight="800">
              丢给我看! 📸
            </text>
          </g>
        </g>
      )}

      {/* Speaking rhythmic mood charm above right shoulder */}
      {isSpeaking && mouthOpen > 0.14 && !isDropTarget && (
        <g transform={`translate(186 ${48 - Math.min(8, mouthOpen * 12)})`}>
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fontSize="16"
            fontWeight="800"
            fill={
              emotion === 'ecstatic' || emotion === 'happy'
                ? '#fb7185'
                : emotion === 'sad' || emotion === 'worried'
                  ? '#60a5fa'
                  : emotion === 'annoyed'
                    ? '#f87171'
                    : '#5eead4'
            }
          >
            {emotion === 'ecstatic'
              ? '✨'
              : emotion === 'happy'
                ? '♥'
                : emotion === 'sad' || emotion === 'worried'
                  ? '💧'
                  : emotion === 'annoyed'
                    ? '💢'
                    : '♪'}
          </text>
        </g>
      )}

      {/* Hands-free voice active listening / transcribing waves */}
      {(handsFreeStatus === 'hearing' || handsFreeStatus === 'transcribing') && !isDropTarget && (
        <g>
          <path d="M36 92 Q26 108 36 124" fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" opacity="0.88" />
          <path d="M27 86 Q14 108 27 130" fill="none" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" opacity="0.58" />
          <text x="48" y="68" fill="#7dd3fc" fontSize="15" fontWeight="800" className="hc-float-particle">
            ♪
          </text>
        </g>
      )}

      {/* Combat quiet mode subtle tactical stealth indicator */}
      {combatQuietActive && !isSpeaking && !isDropTarget && (
        <g transform="translate(186 72)">
          <rect x="-18" y="-11" width="36" height="22" rx="11" fill="#1e1b18" stroke="#f59e0b" strokeWidth="1.6" />
          <text x="0" y="3.5" textAnchor="middle" fill="#fcd34d" fontSize="10" fontWeight="800">
            嘘…
          </text>
        </g>
      )}

      {/* Night sleepy / autonomous sleepy_doze floating Zzz */}
      {(isNightSleepy || emotion === 'sleepy' || interaction === 'sleepy_doze') &&
        !isSpeaking &&
        !isDropTarget &&
        (interaction === 'none' || interaction === 'sleepy_doze') && (
          <g className="hc-zzz">
            <text x="174" y="54" fill="#c7d2fe" fontSize="13" fontWeight="800">
              Z
            </text>
            <text x="186" y="42" fill="#a5b4fc" fontSize="11" fontWeight="800">
              z
            </text>
            <text x="195" y="32" fill="#818cf8" fontSize="9.5" fontWeight="800">
              ☾
            </text>
          </g>
        )}

      {showBuiltInProps && (
        <>
      {/* 1. Greeting: cheerful sparkles + HI sticker */}
      {actionId === 'wave' && (
        <g>
          <g className="hc-float-particle" transform="translate(184 44)">
            <rect x="-18" y="-12" width="36" height="22" rx="11" fill="#131c26" stroke="#2dd4bf" strokeWidth="2.2" />
            <text x="0" y="3" textAnchor="middle" fill="#5eead4" fontSize="11" fontWeight="800" fontFamily="monospace">
              HI!
            </text>
          </g>
          <path
            className="hc-float-particle"
            d="M42 54 L46 44 L50 54 L60 58 L50 62 L46 72 L42 62 L32 58 Z"
            fill="#facc15"
            stroke="#3d3835"
            strokeWidth="1.4"
          />
        </g>
      )}

      {/* 2. Password Update: Holographic 0xDF Signal Decoder + Cyan Scan Waves */}
      {actionId === 'decode' && (
        <g>
          <g transform="translate(168 128)" className="hc-float-particle">
            <rect x="-4" y="-2" width="54" height="62" rx="9" fill="#0d1722" stroke="#2dd4bf" strokeWidth="2.4" />
            <rect x="2" y="5" width="42" height="36" rx="4" fill="#062830" stroke="#5eead4" strokeWidth="1" />
            <text x="23" y="21" textAnchor="middle" fill="#5eead4" fontSize="11" fontWeight="800" fontFamily="monospace">
              0xDF
            </text>
            <line x1="7" y1="29" x2="39" y2="29" stroke="#2dd4bf" strokeWidth="2" strokeDasharray="4 2" />
            <circle cx="11" cy="50" r="3" fill="#2dd4bf" />
            <circle cx="23" cy="50" r="3" fill="#facc15" />
            <circle cx="35" cy="50" r="3" fill="#f87171" />
            <path d="M10 -10 Q23 -20 36 -10" fill="none" stroke="#2dd4bf" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M4 -17 Q23 -30 42 -17" fill="none" stroke="#5eead4" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
          </g>
          <text x="36" y="64" fill="#2dd4bf" fontSize="10" fontWeight="700" fontFamily="monospace" opacity="0.85">
            1011
          </text>
        </g>
      )}

      {/* 3. Game Start: Tactical Comms Wave + Ready Blade Slash */}
      {actionId === 'headphones' && (
        <g>
          <path d="M26 98 Q18 112 26 126" fill="none" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M18 92 Q8 112 18 132" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          <path d="M214 98 Q222 112 214 126" fill="none" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" />
          <g transform="translate(184 44)" className="hc-float-particle">
            <rect x="-24" y="-12" width="48" height="22" rx="11" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
            <text x="0" y="3" textAnchor="middle" fill="#7dd3fc" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">
              出击!
            </text>
          </g>
        </g>
      )}

      {/* 4. In-Game Stealth: Quiet Shhh Bubble + Low Radar */}
      {actionId === 'corner_hide' && (
        <g>
          <g transform="translate(182 68)">
            <rect x="-20" y="-13" width="40" height="24" rx="12" fill="#101822" stroke="#2dd4bf" strokeWidth="2" />
            <text x="0" y="3" textAnchor="middle" fill="#99f6e4" fontSize="11" fontWeight="700">
              嘘…
            </text>
          </g>
          <ellipse cx="120" cy="218" rx="68" ry="11" fill="none" stroke="#2dd4bf" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.5" />
        </g>
      )}

      {/* 5. Extraction Success: Flying Havoc Gold Coins & Sparkles */}
      {actionId === 'cheer_coins' && (
        <g>
          {[
            { x: 34, y: 66, r: 9 },
            { x: 204, y: 54, r: 10 },
            { x: 46, y: 142, r: 8 },
            { x: 202, y: 132, r: 8 },
          ].map((c, idx) => (
            <g key={idx} className="hc-float-particle" style={{ animationDelay: `${idx * 0.25}s` }}>
              <circle cx={c.x} cy={c.y} r={c.r} fill="#facc15" stroke="#92400e" strokeWidth="2" />
              <text x={c.x} y={c.y + 3.5} textAnchor="middle" fill="#78350f" fontSize="9" fontWeight="800">
                ¥
              </text>
            </g>
          ))}
        </g>
      )}

      {/* 6. Red Loot Takeoff: Legendary Crimson-Gold Diamond Starburst */}
      {actionId === 'takeoff' && (
        <g>
          <ellipse
            cx="120"
            cy="126"
            rx="94"
            ry="94"
            fill="none"
            stroke="#f87171"
            strokeWidth="2.4"
            strokeDasharray="10 7"
            opacity="0.55"
          />
          <g className="hc-float-particle" transform="translate(42 36)">
            <polygon points="0,-16 14,-2 0,16 -14,-2" fill="#ef4444" stroke="#fecaca" strokeWidth="2" />
            <polygon points="0,-16 6,-2 0,6 -6,-2" fill="#fca5a5" opacity="0.8" />
          </g>
          <g className="hc-float-particle" transform="translate(198 34)" style={{ animationDelay: '0.3s' }}>
            <path d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3 Z" fill="#facc15" stroke="#3d3835" strokeWidth="1.2" />
          </g>
          <g transform="translate(120 22)">
            <rect x="-32" y="-11" width="64" height="21" rx="10.5" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="1.8" />
            <text x="0" y="3" textAnchor="middle" fill="#fef08a" fontSize="10.5" fontWeight="800">
              出大红啦!
            </text>
          </g>
        </g>
      )}

      {/* 7. KIA: Stormcloud + Lightning + Comic Teardrops */}
      {actionId === 'hold_head' && (
        <g>
          <g transform="translate(120 24)">
            <path
              d="M-34 10 C-42 10 -44 -4 -30 -6 C-26 -18 -4 -20 4 -10 C16 -16 32 -10 32 2 C42 4 40 14 28 14 L-28 14 Z"
              fill="#475569"
              stroke="#1e293b"
              strokeWidth="2.4"
            />
            <polygon points="-2,12 -10,25 -1,25 -6,38 10,22 1,22 6,12" fill="#facc15" stroke="#713f12" strokeWidth="1.2" />
          </g>
          <path
            className="hc-float-particle"
            d="M44 106 Q36 118 44 126 Q52 118 44 106 Z"
            fill="#60a5fa"
            stroke="#1e3a8a"
            strokeWidth="1.6"
          />
          <path
            className="hc-float-particle"
            style={{ animationDelay: '0.4s' }}
            d="M196 104 Q188 116 196 124 Q204 116 196 104 Z"
            fill="#60a5fa"
            stroke="#1e3a8a"
            strokeWidth="1.6"
          />
        </g>
      )}

      {/* 8. Loss Streak Comfort: Warm Steaming Cup + Tiny Medkit */}
      {actionId === 'pass_water' && (
        <g>
          <g transform="translate(182 154)" className="hc-float-particle">
            <rect x="-14" y="-8" width="28" height="32" rx="6" fill="#fef3c7" stroke="#3d3835" strokeWidth="2.4" />
            <path d="M14 -1 C23 -1 23 15 14 15" fill="none" stroke="#3d3835" strokeWidth="2.4" />
            <rect x="-10" y="-2" width="20" height="8" rx="2" fill="#93c5fd" opacity="0.65" />
            <path d="M-5 -14 Q-9 -21 -4 -26" fill="none" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
            <path d="M5 -14 Q1 -21 6 -26" fill="none" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g transform="translate(46 164)">
            <rect x="-14" y="-12" width="28" height="22" rx="5" fill="#f8fafc" stroke="#3d3835" strokeWidth="2.2" />
            <path d="M-4 -1 H4 M0 -5 V3" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <text x="48" y="64" fill="#fbbf24" fontSize="16">
            ♥
          </text>
        </g>
      )}

      {/* 9. Heavy Loss: Turned-out Empty Pocket + Fleeing Coin + Sweatdrop */}
      {actionId === 'empty_pockets' && (
        <g>
          <path d="M188 64 Q198 78 188 88 Q178 78 188 64 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.8" />
          <g transform="translate(46 160)" className="hc-float-particle">
            <circle cx="0" cy="0" r="10" fill="#facc15" stroke="#92400e" strokeWidth="2" opacity="0.78" />
            <path d="M-10 -2 C-20 -10 -22 -2 -12 3" fill="#f8fafc" stroke="#475569" strokeWidth="1.4" />
            <path d="M10 -2 C20 -10 22 -2 12 3" fill="#f8fafc" stroke="#475569" strokeWidth="1.4" />
            <text x="0" y="3.5" textAnchor="middle" fill="#78350f" fontSize="9" fontWeight="800">
              ¥
            </text>
          </g>
          <g transform="translate(188 164)">
            <rect x="-24" y="-11" width="48" height="22" rx="11" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.8" />
            <text x="0" y="3.5" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">
              兜空了
            </text>
          </g>
        </g>
      )}

      {/* 10. Long Play Reminder: Wellness Green Tea + Stretch Sparkles */}
      {actionId === 'stretch' && (
        <g>
          <g transform="translate(186 164)">
            <rect x="-12" y="-8" width="24" height="26" rx="6" fill="#dcfce7" stroke="#3d3835" strokeWidth="2.2" />
            <path d="M12 -2 C19 -2 19 10 12 10" fill="none" stroke="#3d3835" strokeWidth="2.2" />
            <path d="M-3 -14 Q-6 -20 -2 -24 M4 -14 Q1 -20 5 -24" fill="none" stroke="#86efac" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g transform="translate(52 50)" className="hc-float-particle">
            <rect x="-28" y="-11" width="56" height="22" rx="11" fill="#064e3b" stroke="#34d399" strokeWidth="2" />
            <text x="0" y="3" textAnchor="middle" fill="#a7f3d0" fontSize="10" fontWeight="700">
              喝水休息
            </text>
          </g>
        </g>
      )}

      {/* 11. Late Night: Glowing Crescent Moon + Twinkling Stars */}
      {actionId === 'yawn' && (
        <g>
          <path
            d="M192 34 A15 15 0 1 0 206 58 A11 11 0 1 1 192 34 Z"
            fill="#fde047"
            stroke="#854d0e"
            strokeWidth="1.6"
          />
          <circle cx="46" cy="54" r="3" fill="#e0e7ff" className="hc-float-particle" />
          <circle cx="170" cy="64" r="2.2" fill="#fde047" className="hc-float-particle" />
          <text x="42" y="96" fill="#c7d2fe" fontSize="13" fontWeight="700" className="hc-zzz">
            哈欠~
          </text>
        </g>
      )}

      {/* 12. Idle Sleep: Floating Zzz + Spinning Data Dagger */}
      {actionId === 'spin_dagger_sleep' && (
        <g>
          <text x="172" y="64" fill="#94a3b8" fontSize="18" fontWeight="800" className="hc-zzz">
            Z
          </text>
          <text x="190" y="46" fill="#cbd5e1" fontSize="14" fontWeight="800" className="hc-zzz" style={{ animationDelay: '0.5s' }}>
            z
          </text>
          <text x="204" y="34" fill="#e2e8f0" fontSize="11" fontWeight="800" className="hc-zzz" style={{ animationDelay: '1s' }}>
            z
          </text>
          <g className="hc-dagger-spin" style={{ transformOrigin: '48px 156px' }}>
            <polygon points="48,136 53,156 48,162 43,156" fill="#e2e8f0" stroke="#2dd4bf" strokeWidth="1.8" />
            <rect x="45.5" y="162" width="5" height="12" rx="1.5" fill="#334155" />
          </g>
        </g>
      )}

      {/* 14. Season Event / Safebox Stuff: Delta Force 3x3 Tactical Safebox + Red Loot Sparkle */}
      {(actionId === 'unbox' || interaction === 'safebox_stuff') && (() => {
        const isSeasonalMint = outfit === 'ai_unified';
        const shellFill = isSeasonalMint ? '#f8fafc' : '#1e293b';
        const trimStroke = isSeasonalMint ? '#2dd4bf' : '#facc15';
        const innerFill = isSeasonalMint ? '#0f172a' : '#090d16';
        const beamFill = isSeasonalMint ? 'rgba(94, 234, 212, 0.28)' : 'rgba(250, 204, 21, 0.25)';
        return (
          <g>
            <g transform="translate(46 164)" className="hc-float-particle">
              {/* Opened angled lid + celebratory loot glow beam */}
              <polygon points="-17,-10 -12,-24 12,-24 17,-10" fill={beamFill} />
              <path
                d="M-19 -8 L-14 -19 L14 -19 L19 -8 Z"
                fill={shellFill}
                stroke="#3d3835"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Safebox 3x3 body + inner grid tray */}
              <rect x="-19" y="-9" width="38" height="27" rx="4.5" fill={innerFill} stroke="#3d3835" strokeWidth="2" />
              {/* Corner brackets */}
              <path
                d="M-18 -2 L-18 -8 L-11 -8 M11 -8 L18 -8 L18 -2 M-18 11 L-18 17 L-11 17 M11 17 L18 17 L18 11"
                fill="none"
                stroke={trimStroke}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* 3x3 inner grid cells */}
              {[0, 1, 2].map((row) =>
                [0, 1, 2].map((col) => {
                  const isRedGlint = row === 0 && col === 1;
                  return (
                    <rect
                      key={`${row}-${col}`}
                      x={-13.5 + col * 9.5}
                      y={-4.5 + row * 7}
                      width="7.8"
                      height="5.4"
                      rx="1.2"
                      fill={isRedGlint ? 'rgba(239, 68, 68, 0.45)' : 'rgba(255, 255, 255, 0.1)'}
                      stroke={isRedGlint ? '#f87171' : trimStroke}
                      strokeWidth="0.9"
                    />
                  );
                })
              )}
              {/* Red collectible diamond glint + status LED */}
              <polygon points="0,-17 5,-11 0,-5 -5,-11" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
              <circle cx="13" cy="-5" r="1.5" fill={isSeasonalMint ? '#facc15' : '#2dd4bf'} />
            </g>
            <path
              className="hc-float-particle"
              d="M192 42 L195 34 L198 42 L206 45 L198 48 L195 56 L192 48 L184 45 Z"
              fill="#facc15"
              stroke="#3d3835"
              strokeWidth="1.2"
            />
            <circle cx="44" cy="54" r="4" fill="#2dd4bf" className="hc-float-particle" />
          </g>
        );
      })()}

      {/* Subtle mood tag badge if ecstatic without explicit takeoff */}
      {emotion === 'ecstatic' && actionId !== 'takeoff' && (
        <path
          className="hc-float-particle"
          d="M194 52 L197 44 L200 52 L208 55 L200 58 L197 66 L194 58 L186 55 Z"
          fill="#facc15"
        />
      )}
        </>
      )}
    </svg>
  );
};

/**
 * High-fidelity 2D Hackclaw (Mai Xiaowen / 骇爪小麦) Avatar Stage supporting:
 * 1. `photo_scene` (Default): Uses the 13 transparent 2D sprites extracted from the user's
 *    9 uploaded Mai Xiaowen photos across 3 outfits (`tactical`, `ink_cloud`, `crimson_horn`),
 *    paired with 14 scene-specific 2D comic/tactical prop overlays, mouse-tilt parallax,
 *    breathing animation, and real-time audio-amplitude voice response.
 * 2. `chibi_svg`: Photo-faithful hand-drawn 2D skeletal vector chibi matching the exact design
 *    of all 9 reference photos (silver-white hair with left braid / high ponytail / crimson horns,
 *    lilac or starry eyes, dark tactical respirator mask, striped scarf, olive dual-knife vest),
 *    with full 14 skeletal animations, cursor eye tracking, blinking, and lip-sync.
 * 3. `live2d_custom`: Reserved `.model3.json` slot.
 */
export const HackclawAvatar: React.FC<HackclawAvatarProps> = ({
  emotion,
  actionId,
  avatarMode,
  outfit = 'ai_unified',
  live2dModelPath,
  interaction = 'none',
  floatingTag = null,
  squishPulseId = 0,
  handsFreeStatus = 'off',
  combatQuietActive = false,
  isNightSleepy = false,
  isDropTarget = false,
  facingDir = 'left',
  dragTiltDeg = 0,
  justLanded = false,
  reducedMotion = false,
  onFallbackToChibi,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const isAnimeMode = avatarMode !== 'chibi_svg';
  const [mouthOpen, setMouthOpen] = useState(0);
  const [mouthFrame, setMouthFrame] = useState<0 | 1 | 2 | 3>(0);
  const mouthFrameRef = useRef<0 | 1 | 2 | 3>(0);
  const lastMouthSwitchAtRef = useRef(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isSquishing, setIsSquishing] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [isCursorNear, setIsCursorNear] = useState(false);

  useEffect(() => {
    if (!squishPulseId) return;
    setIsSquishing(false);
    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      setIsSquishing(true);
      timer = window.setTimeout(() => setIsSquishing(false), 340);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [squishPulseId]);

  // Subscribe to real-time 60fps lip-sync directly via CSS vars in anime mode with hysteresis + 55ms dwell
  useEffect(() => {
    return voiceEngine.subscribeLipSync((amp, speaking) => {
      setIsSpeaking((prev) => (prev === speaking ? prev : speaking));
      const el = stageRef.current;
      if (el) {
        const lift = speaking ? -Math.min(4, amp * 6) : 0;
        const nod = speaking ? (amp - 0.22) * 4.8 : 0;
        const sx = speaking ? 1 + amp * 0.022 : 1;
        const sy = speaking ? 1 - amp * 0.012 + amp * 0.038 : 1;
        const auraScale = speaking ? 1 + amp * 0.18 : 1;
        const auraOpacity = speaking ? Math.min(1, 0.68 + amp * 0.32) : 0.72;
        el.style.setProperty('--hc-speak-lift', `${lift.toFixed(2)}px`);
        el.style.setProperty('--hc-speak-nod', `${nod.toFixed(2)}deg`);
        el.style.setProperty('--hc-speak-sx', sx.toFixed(4));
        el.style.setProperty('--hc-speak-sy', sy.toFixed(4));
        el.style.setProperty('--hc-aura-scale', auraScale.toFixed(3));
        el.style.setProperty('--hc-aura-opacity', auraOpacity.toFixed(3));
      }
      if (isAnimeMode) {
        if (!speaking) {
          if (mouthFrameRef.current !== 0) {
            mouthFrameRef.current = 0;
            setMouthFrame(0);
          }
          return;
        }
        const candidate = resolveSpeakingMouthFrameWithHysteresis(amp, mouthFrameRef.current);
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (candidate !== mouthFrameRef.current && now - lastMouthSwitchAtRef.current >= 55) {
          mouthFrameRef.current = candidate;
          lastMouthSwitchAtRef.current = now;
          setMouthFrame(candidate);
        }
      } else {
        setMouthOpen(amp);
      }
    });
  }, [isAnimeMode]);

  // Natural blinking loop (for vector mode)
  useEffect(() => {
    setIsBlinking(false);
    if (isAnimeMode) return;
    let cancelled = false;
    let timeoutId: number;
    const scheduleBlink = () => {
      const wait = 2400 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        timeoutId = window.setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [isAnimeMode]);

  // Subtle eye gaze + 3D look-at tilt throttled by rAF and written directly to CSS vars in anime mode
  useEffect(() => {
    if (reducedMotion) {
      const el = stageRef.current;
      if (el) {
        el.style.setProperty('--hc-tilt-rx', '0deg');
        el.style.setProperty('--hc-tilt-ry', '0deg');
        el.style.setProperty('--hc-lean-deg', '0deg');
      }
      return;
    }

    let pendingEvent: { x: number; y: number } | null = null;
    let rafId: number | null = null;

    const flushMove = () => {
      rafId = null;
      const ev = pendingEvent;
      pendingEvent = null;
      if (!ev) return;
      const rect = stageRef.current?.getBoundingClientRect() ?? {
        left: window.innerWidth * 0.5 - 74,
        top: window.innerHeight * 0.5 - 76,
        width: 148,
        height: 152,
      };
      const res = computeRelativeCursorTilt(ev.x, ev.y, rect);
      setIsCursorNear((prev) => (prev === res.isNear ? prev : res.isNear));
      const el = stageRef.current;
      if (el) {
        el.style.setProperty('--hc-tilt-rx', `${res.rx.toFixed(1)}deg`);
        el.style.setProperty('--hc-tilt-ry', `${res.ry.toFixed(1)}deg`);
        el.style.setProperty('--hc-lean-deg', `${res.leanDeg.toFixed(1)}deg`);
      }
      if (!isAnimeMode) {
        setGaze({ x: res.gazeX, y: res.gazeY });
      }
    };

    const handleMove = (e: MouseEvent) => {
      pendingEvent = { x: e.clientX, y: e.clientY };
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushMove);
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isAnimeMode, reducedMotion]);

  // Subtle autonomous idle head glance every 9–15s when resting
  useEffect(() => {
    const el = stageRef.current;
    if (!isAnimeMode || reducedMotion || isSpeaking || combatQuietActive || interaction !== 'none') {
      if (el) el.style.setProperty('--hc-idle-glance', '0deg');
      return;
    }

    let cancelled = false;
    let waitTimer = 0;
    let resetTimer = 0;
    let dir = 1;

    const scheduleGlance = () => {
      const waitMs = 9000 + Math.random() * 6000;
      waitTimer = window.setTimeout(() => {
        if (cancelled) return;
        const target = stageRef.current;
        if (target) {
          target.style.setProperty('--hc-idle-glance', `${(dir * 2.4).toFixed(1)}deg`);
        }
        dir *= -1;
        resetTimer = window.setTimeout(() => {
          if (cancelled) return;
          stageRef.current?.style.setProperty('--hc-idle-glance', '0deg');
          scheduleGlance();
        }, 1500);
      }, waitMs);
    };

    scheduleGlance();
    return () => {
      cancelled = true;
      window.clearTimeout(waitTimer);
      window.clearTimeout(resetTimer);
      stageRef.current?.style.setProperty('--hc-idle-glance', '0deg');
    };
  }, [isAnimeMode, reducedMotion, isSpeaking, combatQuietActive, interaction]);

  useEffect(() => {
    if (isAnimeMode) {
      preloadOutfitSprites(outfit);
    }
  }, [isAnimeMode, outfit]);

  // Resolve multi-frame 2D animation clip for current interaction / scene while preserving alternate outfits
  const [completedAction, setCompletedAction] = useState<ActionId | null>(null);
  useEffect(() => {
    setCompletedAction(null);
    if (!isTimedClip(actionId)) return;
    const timer = window.setTimeout(() => setCompletedAction(actionId), timedClips[actionId]);
    return () => window.clearTimeout(timer);
  }, [actionId]);

  const activeClipId: AnimationClipId | null = (() => {
    if (!isAnimeMode) return null;
    if (outfit !== 'ai_unified') {
      const standaloneMeme =
        interaction === 'croc_ride' ||
        interaction === 'wooden_fish' ||
        interaction === 'dagger_trick' ||
        interaction === "hug_red_loot" || interaction === "rat_crouch" ||
        interaction === "swipe_card" || interaction === "overweight_waddle" || interaction === "drop_bag_sprint" ||
        interaction === 'gun_shake' ||
        interaction === 'jiahao_shake' ||
        interaction === 'bush_peek' ||
        interaction === 'safebox_stuff' ||
        interaction === 'show_chess' ||
        interaction === 'show_ventilator';
      return standaloneMeme ? interaction : null;
    }
    if (interaction === 'sleepy_doze') return 'sleepy_doze';
    if (interaction !== 'none') return interaction;
    if (isSpeaking && LIP_SYNC_TALK_ACTIONS.has(actionId)) return 'talk';
    if (isNightSleepy && actionId === 'wave') return 'sleepy_doze';
    if (actionId === 'wave') return 'idle';
    if (actionId === 'takeoff') return 'feed_red';
    if (actionId === 'decode') return 'decode_scan';
    if (actionId === 'cheer_coins') return 'cheer_coins';
    if (actionId === 'hold_head') return 'hold_head';
    if (actionId === 'pass_water') return 'pass_water';
    if (isTimedClip(actionId)) return completedAction === actionId ? 'idle' : actionId;
    if (actionId === 'unbox') return 'unbox';
    if (actionId === 'empty_pockets') return 'empty_pockets';
    if (actionId === 'spin_dagger_sleep') return 'sleepy_doze';
    return null;
  })();

  const [frameState, setFrameState] = useState<{ clipId: AnimationClipId | null; idx: number }>({
    clipId: null,
    idx: 0,
  });
  // A newly selected clip must render its first frame before effects run.
  const frameIdx = frameState.clipId === activeClipId ? frameState.idx : 0;

  useEffect(() => {
    if (frameState.clipId !== activeClipId) {
      setFrameState({ clipId: activeClipId, idx: 0 });
    }
    if (!activeClipId || activeClipId === 'talk') return;
    const clip = ANIMATION_SEQUENCES[activeClipId];
    if (!clip || clip.steps.length <= 1) return;
    const safeIdx = frameIdx % clip.steps.length;
    if (!clip.loop && safeIdx === clip.steps.length - 1) return;
    const timer = window.setTimeout(() => {
      setFrameState({
        clipId: activeClipId,
        idx: clip.loop ? (safeIdx + 1) % clip.steps.length : safeIdx + 1,
      });
    }, clip.steps[safeIdx].durationMs);
    return () => window.clearTimeout(timer);
  }, [activeClipId, frameIdx]);

  const baseSpec = resolveSceneSprite(outfit, actionId);
  const activeClip = activeClipId ? ANIMATION_SEQUENCES[activeClipId] : null;
  const clipStep = activeClip
    ? activeClipId === 'talk'
      ? activeClip.steps[mouthFrame] ?? activeClip.steps[0]
      : activeClip.steps[frameIdx % activeClip.steps.length]
    : null;
  const activeSrc =
    clipStep?.src ??
    (interaction === 'croc_ride'
      ? INTERACTION_SPRITES.croc_ride
      : interaction === 'feed_red' && outfit === 'ai_unified'
        ? INTERACTION_SPRITES.red_loot_hug
        : baseSpec.src);

  const clipGroupKey = `${outfit}-${activeClipId ?? baseSpec.fileName}`;
  const shouldFlipX = interaction === 'croc_ride' ? facingDir === 'right' : Boolean(baseSpec.flipX);
  const baseScale = activeClipId ? 1.06 : (baseSpec.scale ?? 1);
  const baseY = activeClipId ? 0 : (baseSpec.offsetY ?? 0);
  type SpriteSnapshot = { src: string; filter?: string; flipX: boolean; baseScale: number; baseY: number };
  const snapshot: SpriteSnapshot = { src: activeSrc, filter: baseSpec.filter, flipX: shouldFlipX, baseScale, baseY };
  const lastClipGroupRef = useRef(clipGroupKey);
  const lastSnapshotRef = useRef(snapshot);
  const [ghostLayer, setGhostLayer] = useState<(SpriteSnapshot & { id: number }) | null>(null);

  useEffect(() => {
    if (isAnimeMode && !reducedMotion && clipGroupKey !== lastClipGroupRef.current && lastSnapshotRef.current.src !== activeSrc) {
      setGhostLayer({ ...lastSnapshotRef.current, id: Date.now() + Math.random() });
    } else if (!isAnimeMode || reducedMotion) {
      setGhostLayer(null);
    }
    lastClipGroupRef.current = clipGroupKey;
    lastSnapshotRef.current = { src: activeSrc, filter: baseSpec.filter, flipX: shouldFlipX, baseScale, baseY };
  }, [isAnimeMode, reducedMotion, clipGroupKey, activeSrc, baseSpec.filter, shouldFlipX, baseScale, baseY]);

  useEffect(() => {
    if (!ghostLayer) return;
    const timer = window.setTimeout(() => setGhostLayer(null), 195);
    return () => window.clearTimeout(timer);
  }, [ghostLayer]);

  // ==================== MODE 1: Multi-Frame Animated 2D Chibi Sprite Engine (Default) ====================
  if (isAnimeMode) {
    const activeAura = interaction === 'jiahao_shake'
      ? 'rgba(248, 113, 113, 0.48)'
      : interaction === 'gun_shake'
      ? 'rgba(56, 189, 248, 0.42)'
      : isDropTarget
      ? 'rgba(251, 113, 133, 0.48)'
      : interaction === 'sleepy_doze' || (isNightSleepy && interaction === 'none')
        ? 'rgba(129, 140, 248, 0.34)'
        : interaction === 'headpat'
          ? 'rgba(244, 114, 182, 0.36)'
          : interaction === 'cheek_pinch'
            ? 'rgba(251, 113, 133, 0.42)'
            : interaction === 'croc_ride'
              ? 'rgba(74, 222, 128, 0.32)'
              : interaction === 'feed_red'
                ? 'rgba(250, 204, 21, 0.44)'
                : interaction === 'tea_heal'
                  ? 'rgba(52, 211, 153, 0.36)'
                  : interaction === 'wooden_fish'
                    ? 'rgba(250, 204, 21, 0.38)'
                    : interaction === 'dagger_trick'
                      ? 'rgba(45, 212, 191, 0.4)'
                      : interaction === 'bush_peek'
                        ? 'rgba(74, 222, 128, 0.3)'
                        : interaction === 'safebox_stuff'
                          ? 'rgba(52, 211, 153, 0.4)'
                          : interaction === 'show_chess'
                            ? 'rgba(250, 204, 21, 0.44)'
                            : interaction === 'show_ventilator'
                              ? 'rgba(56, 189, 248, 0.42)'
                              : baseSpec.auraColor;

    const proximityScale = isDropTarget ? 1.05 : isCursorNear ? 1.02 : 1;

    const speakGlowColor =
      emotion === 'ecstatic'
        ? 'rgba(250, 204, 21, 0.42)'
        : emotion === 'happy'
          ? 'rgba(251, 113, 133, 0.38)'
          : emotion === 'sad' || emotion === 'worried'
            ? 'rgba(96, 165, 250, 0.36)'
            : emotion === 'annoyed'
              ? 'rgba(248, 113, 113, 0.36)'
              : 'rgba(45, 212, 191, 0.36)';

    const stickerShadow = isDropTarget
      ? 'drop-shadow(0 0 10px rgba(251, 113, 133, 0.85)) drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45))'
      : isSpeaking
        ? `drop-shadow(0 0 1.6px rgba(255, 255, 255, 0.9)) drop-shadow(0 0 9px ${speakGlowColor}) drop-shadow(0 7px 14px rgba(0, 0, 0, 0.42))`
        : isCursorNear
          ? 'drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.85)) drop-shadow(0 0 8px rgba(45, 212, 191, 0.35)) drop-shadow(0 7px 14px rgba(0, 0, 0, 0.42))'
          : 'drop-shadow(0 0 1.2px rgba(255, 255, 255, 0.62)) drop-shadow(0 7px 13px rgba(0, 0, 0, 0.4))';
    const effectiveFilter = baseSpec.filter ? `${baseSpec.filter} ${stickerShadow}` : stickerShadow;

    const isUnifiedClipActive = Boolean(activeClipId);
    const stageCssVars = {
      '--hc-drag-tilt': `${dragTiltDeg.toFixed(1)}deg`,
      '--hc-base-y': `${isUnifiedClipActive ? 0 : (baseSpec.offsetY ?? 0)}px`,
      '--hc-base-scale': String(isUnifiedClipActive ? 1.06 : (baseSpec.scale ?? 1)),
      '--hc-prox-scale': String(proximityScale),
      '--hc-flip-x': shouldFlipX ? '-1' : '1',
    } as React.CSSProperties;

    const stageClasses = [
      'hc-photo-stage',
      `hc-action-${actionId}`,
      interaction !== 'none' ? `hc-interact-${interaction}` : '',
      activeClipId === 'sleepy_doze' ? 'hc-clip-sleepy_doze' : '',
      justLanded ? 'hc-just-landed' : '',
      isSpeaking ? 'hc-speaking' : '',
      reducedMotion ? 'hc-reduced-motion' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        ref={stageRef}
        className={stageClasses}
        style={stageCssVars}
        role="img"
        aria-label={`骇爪麦晓雯 2D 帧动画桌宠（${activeClip?.label ?? actionId}）`}
      >
        <div className="hc-photo-aura" aria-hidden="true" style={{ background: `radial-gradient(ellipse, ${activeAura}, transparent 70%)` }} />
        <div className="hc-body-rig hc-photo-rig">
          <div className={`hc-sprite-stack ${isSquishing ? 'hc-jelly-tap' : ''}`}>
            <img
              src={activeSrc}
              alt="骇爪小麦 2D 动画立绘"
              className="hc-photo-sprite"
              draggable={false}
              onLoad={(e) => {
                delete e.currentTarget.dataset.retried;
              }}
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.retried) {
                  img.dataset.retried = '1';
                  img.src = `${activeSrc}?r=${Date.now()}`;
                } else if (img.dataset.retried === '1') {
                  img.dataset.retried = '2';
                  img.src = './sprites/anim/idle_0.webp';
                }
              }}
              style={{
                filter: effectiveFilter,
              }}
            />
            {ghostLayer && (
              <img
                key={ghostLayer.id}
                src={ghostLayer.src}
                alt=""
                aria-hidden="true"
                className="hc-photo-sprite hc-photo-sprite-ghost"
                style={{
                  filter: ghostLayer.filter,
                  '--hc-flip-x': ghostLayer.flipX ? '-1' : '1',
                  '--hc-base-scale': String(ghostLayer.baseScale),
                  '--hc-base-y': `${ghostLayer.baseY}px`,
                } as React.CSSProperties}
                draggable={false}
              />
            )}
          </div>
        </div>
        <PhotoSceneFxOverlay
          actionId={actionId}
          emotion={emotion}
          isSpeaking={isSpeaking}
          mouthOpen={[0, 0.22, 0.48, 0.82][mouthFrame] ?? 0}
          outfit={outfit}
          interaction={interaction}
          handsFreeStatus={handsFreeStatus}
          combatQuietActive={combatQuietActive}
          isNightSleepy={isNightSleepy}
          isDropTarget={isDropTarget}
          isCursorNear={isCursorNear}
        />
        {floatingTag && (
          <div key={floatingTag.id} className="hc-floating-luck-tag">
            {floatingTag.text}
          </div>
        )}
      </div>
    );
  }

  // ==================== MODE 2: Maskless Mai Xiaoshu 2D Vector Chibi Rig ====================
  const isInkCloud = false;
  const isCrimson = false;
  const isAiUnified = outfit === 'ai_unified';

  const outlineColor = '#3c3633';
  const accentPrimary = isCrimson ? '#ef4444' : isInkCloud ? '#f59e0b' : '#2dd4bf';
  const eyeIris = isCrimson ? '#9e6b78' : isInkCloud ? '#8d7cb2' : '#a47ec4';
  const topMain = isAiUnified ? '#f3f6f4' : isCrimson ? '#c94c42' : isInkCloud ? '#23242b' : '#6d745a';
  const topSecondary = isAiUnified ? '#99f6e4' : isCrimson ? '#2d282b' : isInkCloud ? '#ebe6dc' : '#586772';

  const isStarryEyes = actionId === 'takeoff' || emotion === 'ecstatic';
  const isHappyCrescent =
    actionId === 'cheer_coins' ||
    actionId === 'unbox' ||
    emotion === 'happy';
  const isSleepy =
    emotion === 'sleepy' ||
    emotion === 'bored' ||
    actionId === 'yawn' ||
    actionId === 'spin_dagger_sleep';
  const isSad =
    emotion === 'sad' ||
    emotion === 'worried' ||
    emotion === 'empathetic' ||
    actionId === 'hold_head' ||
    actionId === 'empty_pockets';
  const isBlush =
    actionId === 'dodge' ||
    actionId === 'takeoff' ||
    actionId === 'cheer_coins' ||
    emotion === 'happy';

  const mouthRadiusY = isSpeaking ? Math.max(2.5, mouthOpen * 9.5) : 0;

  return (
    <svg
      viewBox="0 0 240 250"
      width="224"
      height="234"
      className={`hc-action-${actionId}`}
      style={{ overflow: 'visible' }}
      role="img"
      aria-label={`骇爪麦晓雯手绘 2D 桌宠（${outfit} · 动作：${actionId}）`}
    >
      <defs>
        <linearGradient id="hc-hair-silver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3f4f8" />
          <stop offset="72%" stopColor="#e2e4ec" />
          <stop offset="100%" stopColor="#cacad6" />
        </linearGradient>
        <linearGradient id="hc-mask-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#454347" />
          <stop offset="100%" stopColor="#2c2a2e" />
        </linearGradient>
        <radialGradient id="hc-aura-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accentPrimary} stopOpacity="0.34" />
          <stop offset="100%" stopColor={accentPrimary} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ground shadow & mood aura */}
      <ellipse cx="120" cy="233" rx="54" ry="10" fill="rgba(5, 9, 14, 0.52)" />
      <ellipse
        cx="120"
        cy="132"
        rx="82"
        ry="86"
        fill="url(#hc-aura-glow)"
        opacity={isSpeaking ? 0.55 + mouthOpen * 0.4 : 0.28}
      />

      {/* Animated Chibi Body Rig */}
      <g className="hc-body-rig">
        {/* Ink-Cloud high ponytail behind head (matching Photo 5 & 8) */}
        {isInkCloud && (
          <g>
            <path
              d="M126 30 C166 10 186 48 176 96 C168 112 150 112 146 94 C150 72 146 48 124 44 Z"
              fill="url(#hc-hair-silver)"
              stroke={outlineColor}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <ellipse cx="120" cy="36" rx="22" ry="9" fill="#c24141" stroke={outlineColor} strokeWidth="3.2" />
          </g>
        )}

        {/* Crimson-Horn twin horns behind hair (matching Photo 1, 3, 9) */}
        {isCrimson && (
          <g>
            <path
              d="M66 64 C44 62 34 86 48 106 C58 96 64 84 70 74 Z"
              fill="#b83b39"
              stroke={outlineColor}
              strokeWidth="3.6"
              strokeLinejoin="round"
            />
            <path
              d="M174 64 C196 62 206 86 192 106 C182 96 176 84 170 74 Z"
              fill="#b83b39"
              stroke={outlineColor}
              strokeWidth="3.6"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Cute Mai Xiaoshu fluffy mouse ears & curving silver tail behind hair/legs */}
        {!isCrimson && (
          <g>
            <path
              d="M152 198 C178 196 190 182 182 168"
              fill="none"
              stroke={outlineColor}
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M152 198 C178 196 190 182 182 168"
              fill="none"
              stroke="#d4d4dd"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <g transform={`translate(0 ${isSpeaking ? (-mouthOpen * 3.5).toFixed(1) : '0'})`}>
              <circle cx="74" cy="48" r="15.5" fill="url(#hc-hair-silver)" stroke={outlineColor} strokeWidth="3.4" />
              <ellipse cx="75.5" cy="49.5" rx="8.8" ry="8.2" fill="#fbcfe8" />
              <circle cx="166" cy="48" r="15.5" fill="url(#hc-hair-silver)" stroke={outlineColor} strokeWidth="3.4" />
              <ellipse cx="164.5" cy="49.5" rx="8.8" ry="8.2" fill="#fbcfe8" />
            </g>
          </g>
        )}

        {/* Back Silver-White Bob Hair */}
        <path
          d="M52 108 C48 148 58 172 82 170 L158 170 C182 172 192 148 188 108 Z"
          fill="#d2d1dc"
          stroke={outlineColor}
          strokeWidth="4"
          strokeLinejoin="round"
        />

        {/* Legs & Boots */}
        <g>
          <path d="M95 198 L94 222 C94 226 111 226 111 222 L112 198 Z" fill={isAiUnified ? '#f8fafc' : '#2e2d32'} stroke={outlineColor} strokeWidth="3.5" />
          <path d="M128 198 L129 222 C129 226 146 226 146 222 L145 198 Z" fill={isAiUnified ? '#f8fafc' : '#2e2d32'} stroke={outlineColor} strokeWidth="3.5" />
          <rect x="92" y="216" width="21" height="10" rx="4" fill={isAiUnified ? '#5eead4' : '#3f3b3a'} stroke={outlineColor} strokeWidth="3" />
          <rect x="127" y="216" width="21" height="10" rx="4" fill={isAiUnified ? '#5eead4' : '#3f3b3a'} stroke={outlineColor} strokeWidth="3" />
        </g>

        {/* Torso & Outfit */}
        <g>
          {/* Base shirt/sleeves */}
          <path
            d="M84 156 C84 148 156 148 156 156 L160 202 C160 206 80 206 80 202 Z"
            fill={topSecondary}
            stroke={outlineColor}
            strokeWidth="3.8"
          />

          {/* Cute V2 Ai-Unified: Cream Cropped Hoodie + Mint Bow + Dark Pleated Mini Skirt */}
          {isAiUnified && (
            <g>
              <path
                d="M84 154 C84 148 156 148 156 154 L158 186 Q120 191 82 186 Z"
                fill="#f8fafc"
                stroke={outlineColor}
                strokeWidth="3.4"
                strokeLinejoin="round"
              />
              <path
                d="M83 180 Q120 185 157 180 L158 187 Q120 192 82 187 Z"
                fill="#5eead4"
                stroke={outlineColor}
                strokeWidth="2.2"
              />
              {/* Collar mint ribbon bow + twin drawstrings + tiny gold star charm */}
              <path d="M104 154 Q120 163 136 154 L130 168 L110 168 Z" fill="#2dd4bf" stroke={outlineColor} strokeWidth="2.4" strokeLinejoin="round" />
              <line x1="115" y1="167" x2="112" y2="180" stroke="#5eead4" strokeWidth="2.8" strokeLinecap="round" />
              <line x1="125" y1="167" x2="128" y2="180" stroke="#5eead4" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="120" cy="160" r="3.4" fill="#fde047" stroke={outlineColor} strokeWidth="1.5" />
              {/* Pleated mini skirt */}
              <path
                d="M82 186 L158 186 L166 206 L74 206 Z"
                fill="#334155"
                stroke={outlineColor}
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path d="M96 187 L92 205 M112 187 L110 206 M128 187 L130 206 M144 187 L148 205" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
              {/* Mini glowing cyan data-dagger charm pinned to right skirt waistband */}
              <path d="M150 189 L157 201 L146 202 Z" fill="#2dd4bf" stroke={outlineColor} strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="150" cy="188" r="2.6" fill="#fde047" stroke={outlineColor} strokeWidth="1.2" />
            </g>
          )}

          {/* Tactical: Striped Gray Scarf + Olive Chest Rig with 2 Tucked Knives */}
          {false && (
            <g>
              {/* Olive Tactical Rig */}
              <rect x="88" y="162" width="64" height="34" rx="7" fill={topMain} stroke={outlineColor} strokeWidth="3.4" />
              <rect x="94" y="172" width="20" height="17" rx="3" fill="#5e644d" stroke={outlineColor} strokeWidth="2.2" />
              {/* Dual tucked throwing knives on right chest (Photo 2 & 4!) */}
              <g transform="translate(128 168) rotate(18)">
                <rect x="0" y="0" width="7" height="20" rx="2" fill="#464548" stroke={outlineColor} strokeWidth="2" />
              </g>
              <g transform="translate(139 170) rotate(22)">
                <rect x="0" y="0" width="7" height="19" rx="2" fill="#464548" stroke={outlineColor} strokeWidth="2" />
              </g>
              {/* Gray-White Striped Scarf */}
              <path
                d="M84 150 Q120 168 156 150 Q158 164 146 169 Q120 176 94 169 Q82 164 84 150 Z"
                fill="#d8dce3"
                stroke={outlineColor}
                strokeWidth="3.2"
              />
              <path d="M96 156 L101 168 M112 159 L115 171 M128 159 L126 171 M143 156 L139 168" stroke="#525a66" strokeWidth="3.2" strokeLinecap="round" />
            </g>
          )}

          {/* Ink-Cloud: Asymmetrical Ivory + Black-Gold Ink Cloak + Silver Tiger Shoulder Pauldron */}
          {isInkCloud && (
            <g>
              <path d="M84 156 L124 156 L114 202 L80 202 Z" fill="#f1ece3" stroke={outlineColor} strokeWidth="3.2" />
              <path d="M120 154 L156 156 L160 202 L112 202 Z" fill="#232227" stroke={outlineColor} strokeWidth="3.2" />
              {/* Gold ink swirl */}
              <path d="M124 168 Q142 174 134 190" fill="none" stroke="#eab308" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M96 156 L146 186" stroke="#3c3633" strokeWidth="4.2" strokeLinecap="round" />
              {/* Silver tiger shoulder pauldron on right side */}
              <ellipse cx="152" cy="162" rx="13" ry="10" fill="#cbd5e1" stroke={outlineColor} strokeWidth="3" />
              <circle cx="149" cy="161" r="1.8" fill="#475569" />
              <circle cx="156" cy="161" r="1.8" fill="#475569" />
            </g>
          )}

          {/* Crimson-Horn: Off-shoulder Crimson & White Jagged Capelet (Photo 1 & 3) */}
          {isCrimson && (
            <g>
              <path
                d="M78 160 Q120 182 162 160 L156 190 L142 180 L130 192 L120 180 L110 192 L98 180 L84 190 Z"
                fill="#cc3d39"
                stroke={outlineColor}
                strokeWidth="3.4"
                strokeLinejoin="round"
              />
              <path
                d="M84 162 Q120 180 156 162"
                fill="none"
                stroke="#f8fafc"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>

        {/* Left & Right Arms + Scene Props */}
        {actionId === 'hold_head' ? (
          <g>
            <path d="M84 166 C66 146 66 112 84 96" fill="none" stroke={isAiUnified ? '#f8fafc' : '#f9e3da'} strokeWidth="13" strokeLinecap="round" />
            <path d="M156 166 C174 146 174 112 156 96" fill="none" stroke={isAiUnified ? '#f8fafc' : '#f9e3da'} strokeWidth="13" strokeLinecap="round" />
            <circle cx="84" cy="96" r="8" fill={isAiUnified ? '#fde4da' : '#454347'} stroke={outlineColor} strokeWidth="2.6" />
            <circle cx="156" cy="96" r="8" fill={isAiUnified ? '#fde4da' : '#454347'} stroke={outlineColor} strokeWidth="2.6" />
          </g>
        ) : actionId === 'stretch' ? (
          <g>
            <path d="M84 164 C66 132 64 98 80 76" fill="none" stroke={isAiUnified ? '#f8fafc' : '#f9e3da'} strokeWidth="12" strokeLinecap="round" />
            <path d="M156 164 C174 132 176 98 160 76" fill="none" stroke={isAiUnified ? '#f8fafc' : '#f9e3da'} strokeWidth="12" strokeLinecap="round" />
            <circle cx="80" cy="76" r="7.5" fill={isAiUnified ? '#fde4da' : '#454347'} stroke={outlineColor} strokeWidth="2.4" />
            <circle cx="160" cy="76" r="7.5" fill={isAiUnified ? '#fde4da' : '#454347'} stroke={outlineColor} strokeWidth="2.4" />
          </g>
        ) : (
          <g>
            {/* Left arm */}
            <path
              d="M84 166 C70 176 68 188 76 194"
              fill="none"
              stroke={isAiUnified ? '#f8fafc' : topSecondary}
              strokeWidth="12"
              strokeLinecap="round"
            />
            <circle cx="76" cy="194" r="8" fill={isAiUnified ? '#fde4da' : '#454347'} stroke={outlineColor} strokeWidth="2.6" />

            {/* Right arm (raised for wave/cheer/takeoff/decode/pass_water) */}
            <g className="hc-arm-right">
              <path
                d={
                  actionId === 'wave' || actionId === 'cheer_coins' || actionId === 'takeoff' || actionId === 'decode'
                    ? 'M156 164 C176 154 188 134 184 114'
                    : 'M156 166 C170 176 172 188 164 194'
                }
                fill="none"
                stroke={isAiUnified ? '#f8fafc' : '#f9e3da'}
                strokeWidth="12"
                strokeLinecap="round"
              />
              <circle
                cx={
                  actionId === 'wave' || actionId === 'cheer_coins' || actionId === 'takeoff' || actionId === 'decode'
                    ? 184
                    : 164
                }
                cy={
                  actionId === 'wave' || actionId === 'cheer_coins' || actionId === 'takeoff' || actionId === 'decode'
                    ? 114
                    : 194
                }
                r="8"
                fill={isAiUnified ? '#fde4da' : '#454347'}
                stroke={outlineColor}
                strokeWidth="2.6"
              />
            </g>
          </g>
        )}

        {/* ==================== Big Cute Chibi Head (Photo-Faithful!) ==================== */}
        <g>
          {/* Ears */}
          <circle cx="62" cy="116" r="10" fill="#fce8df" stroke={outlineColor} strokeWidth="3.4" />
          <circle cx="178" cy="116" r="10" fill="#fce8df" stroke={outlineColor} strokeWidth="3.4" />

          {/* Face oval */}
          <ellipse cx="120" cy="108" rx="58" ry="52" fill="#fff0e8" stroke={outlineColor} strokeWidth="3.8" />

          {/* Rosy Blush */}
          {isBlush && (
            <g opacity="0.62">
              <ellipse cx="80" cy="124" rx="10" ry="6" fill="#fda4af" />
              <ellipse cx="160" cy="124" rx="10" ry="6" fill="#fda4af" />
            </g>
          )}

          {/* Expressive Eyes (Matching Photo 2 lilac, Photo 4 > <, Photo 7 starry!) */}
          <g transform={`translate(${gaze.x.toFixed(1)} ${gaze.y.toFixed(1)})`}>
            {isStarryEyes ? (
              <g>
                {/* Photo 7 huge starry golden-blue eyes! */}
                <circle cx="94" cy="113" r="14" fill="#3a6091" stroke={outlineColor} strokeWidth="3.2" />
                <circle cx="146" cy="113" r="14" fill="#3a6091" stroke={outlineColor} strokeWidth="3.2" />
                <path d="M94 100 L97.5 109.5 L107 113 L97.5 116.5 L94 126 L90.5 116.5 L81 113 L90.5 109.5 Z" fill="#fde047" />
                <path d="M146 100 L149.5 109.5 L159 113 L149.5 116.5 L146 126 L142.5 116.5 L133 113 L142.5 109.5 Z" fill="#fde047" />
              </g>
            ) : isHappyCrescent ? (
              <g stroke={outlineColor} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
                {/* Photo 1/3/4/5/6 iconic > < happy eyes! */}
                <path d="M80 106 L102 114 L80 122" />
                <path d="M160 106 L138 114 L160 122" />
              </g>
            ) : isBlinking || isSleepy ? (
              <g stroke={outlineColor} strokeWidth="3.8" strokeLinecap="round" fill="none">
                <path d="M82 115 Q94 121 106 115" />
                <path d="M134 115 Q146 121 158 115" />
              </g>
            ) : (
              <g>
                {/* Photo 2 signature lilac-purple chibi eyes! */}
                <ellipse cx="94" cy="114" rx="12.5" ry="12" fill={eyeIris} stroke={outlineColor} strokeWidth="3.4" />
                <ellipse cx="146" cy="114" rx="12.5" ry="12" fill={eyeIris} stroke={outlineColor} strokeWidth="3.4" />
                <circle cx="94" cy="115" r="4.5" fill="#ffffff" />
                <circle cx="146" cy="115" r="4.5" fill="#ffffff" />
                {/* Thick expressive top lashes */}
                <path d="M79 104 Q94 99 109 105" fill="none" stroke={outlineColor} strokeWidth="4.6" strokeLinecap="round" />
                <path d="M131 105 Q146 99 161 104" fill="none" stroke={outlineColor} strokeWidth="4.6" strokeLinecap="round" />
                {isSad && (
                  <g fill="#60a5fa">
                    <circle cx="84" cy="126" r="3.4" />
                    <circle cx="156" cy="126" r="3.4" />
                  </g>
                )}
              </g>
            )}
          </g>

          {/* Soft rosy blush (clean face, no under-eye spot) */}
          <ellipse cx="83" cy="126" rx="9" ry="5" fill="#fb7185" opacity={isBlush ? 0.55 : 0.34} />
          <ellipse cx="157" cy="126" rx="9" ry="5" fill="#fb7185" opacity={isBlush ? 0.55 : 0.34} />

          {/* Completely Maskless Cute Expressive Anime Mouse Mouth (real-time audio lip-sync) */}
          {isSpeaking ? (
            <g>
              <ellipse
                cx="120"
                cy={134 + mouthRadiusY * 0.25}
                rx={5.5 + mouthOpen * 4.5}
                ry={Math.max(2.6, mouthRadiusY * 0.85)}
                fill="#be123c"
                stroke={outlineColor}
                strokeWidth="2.4"
              />
              <ellipse
                cx="120"
                cy={136 + mouthRadiusY * 0.4}
                rx={3.6 + mouthOpen * 2.8}
                ry={Math.max(1.2, mouthRadiusY * 0.42)}
                fill="#fda4af"
              />
            </g>
          ) : isSad || actionId === 'dodge' ? (
            <path
              d="M113 137 Q117 132 120 136 Q123 132 127 137"
              fill="none"
              stroke={outlineColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : isSleepy ? (
            <ellipse
              cx="120"
              cy="135"
              rx="3.8"
              ry="4.2"
              fill="#fda4af"
              stroke={outlineColor}
              strokeWidth="2.4"
            />
          ) : (
            <path
              d="M111 133 Q115.5 139 120 133 Q124.5 139 129 133"
              fill="none"
              stroke={outlineColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Silver-White Chibi Hair Dome + Bangs + Glossy White Highlights (All 9 Photos!) */}
          <path
            d="M48 110 C44 48 82 28 120 30 C158 28 196 48 192 110 C190 132 182 146 168 152 C174 128 172 102 162 84 L144 104 L132 78 L112 106 L96 82 L80 108 C70 116 68 132 72 152 C58 146 50 132 48 110 Z"
            fill="url(#hc-hair-silver)"
            stroke={outlineColor}
            strokeWidth="4"
            strokeLinejoin="round"
          />

          {/* Signature Glossy White Circular Hair Highlights */}
          <ellipse cx="82" cy="60" rx="12" ry="9" fill="#ffffff" opacity="0.92" />
          <circle cx="99" cy="68" r="4.5" fill="#ffffff" opacity="0.9" />
          <ellipse cx="152" cy="58" rx="9" ry="6.5" fill="#ffffff" opacity="0.88" />

          {/* Left-Side Small Braid */}
          {isAiUnified && (
            <path
              d="M72 58 C64 68 68 78 60 88 C66 96 60 106 64 116"
              fill="none"
              stroke="#78757a"
              strokeWidth="3.2"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          )}

          {/* Crimson-Horn Twin Curved Red Antennae Ribbons (Photos 1, 3, 9!) */}
          {isCrimson && (
            <g>
              <path
                d="M118 36 C100 12 72 22 68 74 C76 50 96 34 114 42 Z"
                fill="#d63f3a"
                stroke={outlineColor}
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path
                d="M122 36 C140 12 168 22 172 74 C164 50 144 34 126 42 Z"
                fill="#d63f3a"
                stroke={outlineColor}
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
            </g>
          )}
        </g>

        {/* Vector Mode Scene Props Overlay (reusing the crisp 14-scene prop layer!) */}
        <PhotoSceneFxOverlay
          actionId={actionId}
          emotion={emotion}
          isSpeaking={isSpeaking}
          mouthOpen={mouthOpen}
          outfit={outfit}
          interaction={interaction}
          forceShowProps
        />
      </g>
    </svg>
  );
};
