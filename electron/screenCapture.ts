import { desktopCapturer, type BrowserWindow } from 'electron';
import type { ScreenCaptureResult } from '../shared/types';
import {
  computeFrameDiffScore,
  extractGrayscaleLumaFromBgra,
  isFrameSignificantlyChanged,
} from '../shared/frameDiff';

export { computeFrameDiffScore, extractGrayscaleLumaFromBgra, isFrameSignificantlyChanged };

/**
 * User-triggered capture of the active display using Electron's built-in desktopCapturer.
 * Temporarily drops pet window opacity to 0 so the pet overlay never occludes the captured frame
 * and window focus is never stolen from the video player or game.
 */
export async function captureScreenFrame(
  mainWindow: BrowserWindow | null,
  targetDisplayId: number | null,
): Promise<ScreenCaptureResult> {
  let prevOpacity = 1;
  const canFadeWindow = Boolean(mainWindow && !mainWindow.isDestroyed());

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
      thumbnailSize: { width: 1280, height: 720 },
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
    const jpegBuf = thumb.toJPEG(84);
    const smallBmp = thumb.resize({ width: 16, height: 9 }).toBitmap();
    const lumaSamples = extractGrayscaleLumaFromBgra(smallBmp, 16 * 9);

    return {
      ok: true,
      dataUrl: `data:image/jpeg;base64,${jpegBuf.toString('base64')}`,
      width: size.width,
      height: size.height,
      lumaSamples,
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
