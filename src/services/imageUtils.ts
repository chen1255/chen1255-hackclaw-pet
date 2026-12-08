/**
 * Shared client-side image compression helper so both ChatPanel uploads and direct
 * drag-and-drop onto the 2D pet stage resize screenshots cleanly before sending to Vision LLM.
 */

export async function compressImageFileToDataUrl(
  file: File,
  maxSide = 1280,
): Promise<{ ok: true; dataUrl: string; width: number; height: number } | { ok: false; error: string }> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: '请拖图片给我呀~' };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { ok: false, error: '图片超过10MB啦' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, error: '图片读取失败啦' });
    };
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        resolve({ ok: false, error: '图片读取失败啦' });
        return;
      }
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const w = Math.max(1, img.width || 1);
        const h = Math.max(1, img.height || 1);
        const scale = Math.min(1, maxSide / Math.max(w, h));
        if (scale >= 1 && rawDataUrl.length < 420_000) {
          resolve({ ok: true, dataUrl: rawDataUrl, width: w, height: h });
          return;
        }
        try {
          const targetW = Math.max(1, Math.round(w * scale));
          const targetH = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: true, dataUrl: rawDataUrl, width: w, height: h });
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ ok: true, dataUrl: compressed, width: targetW, height: targetH });
        } catch {
          resolve({ ok: true, dataUrl: rawDataUrl, width: w, height: h });
        }
      };
      img.onerror = () => {
        resolve({ ok: true, dataUrl: rawDataUrl, width: 0, height: 0 });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
