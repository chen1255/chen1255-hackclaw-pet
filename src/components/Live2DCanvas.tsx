import React, { useEffect, useRef, useState } from 'react';
import type { ActionId, EmotionId } from '@shared/types';

interface Live2DCanvasProps {
  modelPath: string;
  actionId: ActionId;
  emotion: EmotionId;
  mouthOpen: number;
  gaze: { x: number; y: number };
  onFallbackToPhoto?: () => void;
}

declare global {
  interface Window {
    Live2DCubismCore?: unknown;
    PIXI?: {
      Application: new (opts: Record<string, unknown>) => {
        stage: { addChild: (child: unknown) => void };
        ticker?: { add: (fn: () => void) => void };
        destroy: (removeView?: boolean) => void;
      };
      live2d?: {
        Live2DModel: {
          from: (path: string, opts?: Record<string, unknown>) => Promise<any>;
        };
      };
    };
  }
}

const ACTION_EXPRESSION_MAP: Record<ActionId, string> = {
  wave: 'happy',
  decode: 'smug',
  headphones: 'excited',
  corner_hide: 'quiet',
  cheer_coins: 'happy',
  takeoff: 'ecstatic',
  hold_head: 'sad',
  pass_water: 'worried',
  empty_pockets: 'sad',
  stretch: 'happy',
  yawn: 'sleepy',
  spin_dagger_sleep: 'sleepy',
  dodge: 'shy',
  unbox: 'excited',
};

/**
 * Live2D Cubism 4 Web runtime bridge.
 * Dynamically mounts a user-supplied `.model3.json` when Live2DCubismCore + PIXI.live2d
 * are present in the runtime (kept decoupled so proprietary Cubism Core is never bundled
 * inside this CC BY-NC-SA 4.0 fan repository).
 * Automatically binds `ParamMouthOpenY`, `ParamEyeBallX/Y`, `ParamAngleX/Y`, and 14 scene expressions.
 */
export const Live2DCanvas: React.FC<Live2DCanvasProps> = ({
  modelPath,
  actionId,
  emotion,
  mouthOpen,
  gaze,
  onFallbackToPhoto,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelRef = useRef<any>(null);
  const stateRef = useRef({ mouthOpen, gaze, actionId });
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'missing_runtime' | 'error'>(
    'idle',
  );
  const [detail, setDetail] = useState<string>('');

  stateRef.current = { mouthOpen, gaze, actionId };

  useEffect(() => {
    const cleanPath = modelPath.trim();
    if (!cleanPath) {
      setStatus('idle');
      setDetail('');
      return;
    }

    if (!window.Live2DCubismCore || !window.PIXI?.live2d?.Live2DModel) {
      setStatus('missing_runtime');
      setDetail('未检测到 Live2DCubismCore / pixi-live2d-display 运行时');
      return;
    }

    let cancelled = false;
    let pixiApp: ReturnType<NonNullable<typeof window.PIXI>['Application']['prototype']['constructor']> | null =
      null;

    setStatus('loading');
    setDetail('正在加载 .model3.json 骨骼与贴图…');

    (async () => {
      try {
        if (!canvasRef.current || !window.PIXI?.live2d) return;
        const app = new window.PIXI.Application({
          view: canvasRef.current,
          width: 236,
          height: 246,
          backgroundAlpha: 0,
          antialias: true,
        });
        pixiApp = app;

        const model = await window.PIXI.live2d.Live2DModel.from(cleanPath, {
          autoInteract: false,
        });
        if (cancelled) {
          app.destroy(false);
          return;
        }

        const scale = Math.min(220 / Math.max(1, model.width), 232 / Math.max(1, model.height));
        model.scale?.set?.(scale);
        model.anchor?.set?.(0.5, 1);
        model.x = 118;
        model.y = 240;
        app.stage.addChild(model);
        modelRef.current = model;

        app.ticker?.add(() => {
          const core = model?.internalModel?.coreModel;
          if (!core?.setParameterValueById) return;
          const { mouthOpen: m, gaze: g } = stateRef.current;
          core.setParameterValueById('ParamMouthOpenY', Math.min(1, Math.max(0, m)));
          core.setParameterValueById('ParamEyeBallX', g.x / 2.6);
          core.setParameterValueById('ParamEyeBallY', -g.y / 1.8);
          core.setParameterValueById('ParamAngleX', g.x * 7);
          core.setParameterValueById('ParamAngleY', -g.y * 6);
        });

        setStatus('ready');
        setDetail('Live2D 模型实时渲染中');
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setDetail(err instanceof Error ? err.message : String(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      modelRef.current = null;
      try {
        (pixiApp as any)?.destroy?.(false);
      } catch {
        // ignore cleanup error
      }
    };
  }, [modelPath]);

  // Trigger Live2D expression/motion whenever scene action changes
  useEffect(() => {
    const model = modelRef.current;
    if (!model || status !== 'ready') return;
    const expr = ACTION_EXPRESSION_MAP[actionId];
    try {
      model.expression?.(expr);
      model.motion?.(actionId);
    } catch {
      // Optional expression name not present in custom model
    }
  }, [actionId, status]);

  if (status === 'ready') {
    return (
      <div className="hc-photo-stage">
        <canvas ref={canvasRef} width={236} height={246} style={{ width: 236, height: 246 }} />
      </div>
    );
  }

  return (
    <div className="live2d-slot-box">
      <strong style={{ color: 'var(--accent-teal-text)', fontSize: 13 }}>
        Live2D 实时驱动槽位（Cubism 4）
      </strong>
      {modelPath.trim() ? (
        <>
          <span style={{ wordBreak: 'break-all', fontSize: 11 }}>
            路径：<span className="mono">{modelPath}</span>
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            {detail || '等待 Cubism 运行时就绪'}。已绑定口型 `ParamMouthOpenY`（{Math.round(mouthOpen * 100)}%）、眼神追踪与 14 场景动作（<span className="mono">{actionId}/{emotion}</span>）。
            后续只需把官方 `live2dcubismcore.min.js` 与 `pixi-live2d-display` 放入运行目录即可直接接管画布。
          </span>
        </>
      ) : (
        <span style={{ fontSize: 11, lineHeight: 1.55 }}>
          尚未填写 `.model3.json` 路径。拿到二创麦晓雯 Live2D 模型后，在「设置 → 2D 渲染模式」填入路径即可自动接管眼神、口型与 14 场景动作。
        </span>
      )}
      {onFallbackToPhoto && (
        <button
          type="button"
          className="btn btn-primary"
          style={{ marginTop: 4, fontSize: 11.5 }}
          onClick={onFallbackToPhoto}
        >
          切回 2D 写真差分立绘
        </button>
      )}
    </div>
  );
};
