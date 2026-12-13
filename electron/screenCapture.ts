import { desktopCapturer, type BrowserWindow } from 'electron';
import type { ScreenCaptureOptions, ScreenCaptureResult } from '../shared/types';
import {
  computeFrameDiffScore,
  extractGrayscaleLumaFromBgra,
  isFrameSignificantlyChanged,
} from '../shared/frameDiff';
import { analyzeDeltaForceFrameBgra } from '../shared/visualTrigger';

export { computeFrameDiffScore, extractGrayscaleLumaFromBgra, isFrameSignificantlyChanged };

/**
 * Capture active display using Electron's built-in desktopCapturer.
 * - Full mode: temporarily drops pet opacity to 0 so the overlay never occludes the 1280x720 frame.
 * - Light mode (`lightOnly: true`): runs at 320x180 without flickering pet opacity or encoding JPEG,
 *   providing instant edge visual ROI detection (<1ms) at near-zero CPU.
 */
export async function captureScreenFrame(
  mainWindow: BrowserWindow | null,
  targetDisplayId: number | null,
  options?: ScreenCaptureOptions,
  skipOpacityFade = false,
): Promise<ScreenCaptureResult> {
  const lightOnly = Boolean(options?.lightOnly);
  const highResRoi = !lightOnly && (options?.cropRegion === "inventory" || options?.cropRegion === "settlement");
  let prevOpacity = 1;
  const canFadeWindow =
    !lightOnly && !skipOpacityFade && Boolean(mainWindow && !mainWindow.isDestroyed());

  if (canFadeWindow && mainWindow) {
    try {
      prevOpacity = mainWindow.getOpacity();
      mainWindow.setOpacity(0);
      await new Promise((r) => setTimeout(r, 60));
    } catch {
      // ignore on platforms without opacity support
    }
  }

  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: lightOnly ? { width: 320, height: 180 }
        : highResRoi ? { width: 1920, height: 1080 } : { width: 1280, height: 720 },
    });

    if (!sources || sources.length === 0) {
      return { ok: false, error: '未获取到可截取的屏幕画面（请检查系统录屏权限）' };
    }

    const matched =
      (targetDisplayId !== null
        ? sources.find((s) => String(s.display_id) === String(targetDisplayId))
        : null) || sources[0];

    const thumb = matched.thumbnail;
    if (!thumb || thumb.isEmpty()) {
      return { ok: false, error: '截屏返回空白画面，请重试' };
    }

    const size = thumb.getSize();
    const lumaBmp = thumb.resize({ width: 16, height: 9 }).toBitmap();
    const lumaSamples = extractGrayscaleLumaFromBgra(lumaBmp, 16 * 9);
    const motionScore = options?.prevLuma
      ? computeFrameDiffScore(options.prevLuma, lumaSamples)
      : 0;

    const roiBmp = thumb.resize({ width: 160, height: 90 }).toBitmap();
    const visualSignal = analyzeDeltaForceFrameBgra(roiBmp, 160, 90, motionScore);

    if (lightOnly) {
      return {
        ok: true,
        width: size.width,
        height: size.height,
        lumaSamples,
        visualSignal,
      };
    }

    let outputThumb = thumb;
    if (
      (options?.cropRegion === 'inventory' || options?.cropRegion === 'settlement') &&
      size.width >= 320 &&
      size.height >= 180
    ) {
      try {
        const hudW = Math.min(size.width, Math.round((size.height * 16) / 9));
        const hudX = Math.floor((size.width - hudW) / 2);
        const rawRect =
          options.cropRegion === 'inventory'
            ? {
                x: hudX + Math.floor(hudW * 0.34),
                y: Math.floor(size.height * 0.08),
                width: Math.floor(hudW * 0.56),
                height: Math.floor(size.height * 0.88),
              }
            : {
                x: hudX + Math.floor(hudW * 0.08),
                y: Math.floor(size.height * 0.06),
                width: Math.floor(hudW * 0.84),
                height: Math.floor(size.height * 0.88),
              };
        const cropX = Math.max(0, Math.min(size.width - 16, rawRect.x));
        const cropY = Math.max(0, Math.min(size.height - 16, rawRect.y));
        const cropW = Math.max(16, Math.min(size.width - cropX, rawRect.width));
        const cropH = Math.max(16, Math.min(size.height - cropY, rawRect.height));
        const cropped = thumb.crop({ x: cropX, y: cropY, width: cropW, height: cropH });
        if (cropped && !cropped.isEmpty()) {
          outputThumb = cropped.getSize().width > 1120 ? cropped.resize({ width: 1120 }) : cropped;
        }
      } catch {
        outputThumb = thumb;
      }
    }

    const outSize = outputThumb.getSize();
    const jpegBuf = outputThumb.toJPEG(highResRoi ? 85 : 84);
    return {
      ok: true,
      dataUrl: `data:image/jpeg;base64,${jpegBuf.toString('base64')}`,
      width: outSize.width,
      height: outSize.height,
      lumaSamples,
      visualSignal,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `画面截取失败: ${reason}` };
  } finally {
    if (canFadeWindow && mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.setOpacity(prevOpacity);
      } catch {
        // ignore
      }
    }
  }
}
