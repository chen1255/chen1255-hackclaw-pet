import React from 'react';
import { Gamepad2, Layers, Monitor, MousePointerClick, PanelLeftOpen, Shirt, Sparkles } from 'lucide-react';
import type { AvatarMode, GameProcessStatus, OutfitId, SceneId, UserSettings } from '@shared/types';
import { SCENE_LIST } from '../data/scenes';
import { OUTFIT_LIST } from '../data/spriteManifest';

interface PreviewToolbarProps {
  activeScene: SceneId;
  gameStatus: GameProcessStatus;
  settings: UserSettings;
  drawerOpen: boolean;
  onTriggerScene: (sceneId: SceneId) => void;
  onChangeOutfit: (outfit: OutfitId) => void;
  onChangeAvatarMode: (mode: AvatarMode) => void;
  onToggleSimGame: () => void;
  onToggleSimFullscreen: () => void;
  onToggleClickThrough: () => void;
  onToggleDrawer: () => void;
}

/**
 * Shown only in Web Browser preview mode so reviewers can test Windows-specific
 * behaviors (game launch detection, fullscreen quiet mode, all 14 scenes, outfits, click-through).
 * Automatically hidden in packaged Electron transparent desktop mode.
 */
export const PreviewToolbar: React.FC<PreviewToolbarProps> = ({
  activeScene,
  gameStatus,
  settings,
  drawerOpen,
  onTriggerScene,
  onChangeOutfit,
  onChangeAvatarMode,
  onToggleSimGame,
  onToggleSimFullscreen,
  onToggleClickThrough,
  onToggleDrawer,
}) => {
  const nextAvatarMode: AvatarMode =
    settings.avatarMode === 'photo_scene' ? 'chibi_svg' : 'photo_scene';

  return (
    <header className="preview-toolbar">
      <div className="preview-toolbar-left">
        <div className="preview-badge">
          <span className="preview-dot" />
          <span>骇爪小麦 · 桌面预览舞台</span>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
          <Sparkles size={13} color="var(--accent-teal)" />
          <span>场景</span>
          <select
            className="toolbar-select"
            aria-label="选择测试场景"
            value={activeScene}
            onChange={(e) => onTriggerScene(e.target.value as SceneId)}
          >
            {SCENE_LIST.map((s) => (
              <option key={s.id} value={s.id}>
                {s.isCoreP0 ? '[P0] ' : '[P1] '}
                {s.label} · {s.actionLabel}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-secondary)' }}>
          <Shirt size={13} color="var(--accent-amber)" />
          <select
            className="toolbar-select"
            aria-label="切换二创造型皮肤"
            value={settings.outfit}
            onChange={(e) => onChangeOutfit(e.target.value as OutfitId)}
          >
            {OUTFIT_LIST.map((o) => (
              <option key={o.id} value={o.id}>
                {o.shortLabel}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={`toolbar-btn ${settings.avatarMode === 'photo_scene' ? 'active' : ''}`}
          onClick={() => onChangeAvatarMode(nextAvatarMode)}
          title="在「2D 写真差分立绘」与「2D 手绘矢量骨骼」间一键切换"
        >
          <Layers size={13} />
          {settings.avatarMode === 'photo_scene' ? '2D写真立绘' : '2D手绘骨骼'}
        </button>
      </div>

      <div className="preview-toolbar-right">
        <button
          type="button"
          className={`toolbar-btn ${gameStatus.isRunning ? 'active' : ''}`}
          onClick={onToggleSimGame}
          title="模拟 F-40 进程检测（检测到三角洲行动启动）"
        >
          <Gamepad2 size={13} />
          {gameStatus.isRunning ? '游戏运行中' : '模拟启动游戏'}
        </button>

        <button
          type="button"
          className={`toolbar-btn ${gameStatus.isForegroundFullscreen ? 'warn' : ''}`}
          onClick={onToggleSimFullscreen}
          title="模拟 F-04 游戏前台全屏自动缩边静音"
        >
          <Monitor size={13} />
          {gameStatus.isForegroundFullscreen ? '全屏免打扰' : '模拟全屏'}
        </button>

        <button
          type="button"
          className={`toolbar-btn ${settings.clickThrough ? 'warn' : ''}`}
          onClick={onToggleClickThrough}
          title="模拟 F-01 点击穿透开关"
        >
          <MousePointerClick size={13} />
          {settings.clickThrough ? '穿透: 开' : '穿透: 关'}
        </button>

        <button
          type="button"
          className={`toolbar-btn ${drawerOpen ? 'active' : ''}`}
          onClick={onToggleDrawer}
        >
          <PanelLeftOpen size={13} />
          {drawerOpen ? '收起面板' : '展开面板'}
        </button>
      </div>
    </header>
  );
};
