/**
 * Pure frame-difference helpers shared between Electron main capture and renderer live-watch mode.
 */

export function extractGrayscaleLumaFromBgra(bitmap: Uint8Array, maxSamples = 144): number[] {
  const pixelCount = Math.min(maxSamples, Math.floor(bitmap.length / 4));
  const out: number[] = new Array(pixelCount);
  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4;
    const b = bitmap[off];
    const g = bitmap[off + 1];
    const r = bitmap[off + 2];
    out[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return out;
}

/**
 * Mean absolute luminance difference (0..255) between two 16x9 frame fingerprints.
 * Returns 255 when either sample array is absent or mismatched so first frames always trigger.
 */
export function computeFrameDiffScore(
  prev: number[] | null | undefined,
  next: number[] | null | undefined,
): number {
  if (!prev || !next || prev.length === 0 || prev.length !== next.length) {
    return 255;
  }
  let sum = 0;
  for (let i = 0; i < prev.length; i += 1) {
    sum += Math.abs(prev[i] - next[i]);
  }
  return sum / prev.length;
}

export function isFrameSignificantlyChanged(
  prev: number[] | null | undefined,
  next: number[] | null | undefined,
  threshold = 7,
): boolean {
  return computeFrameDiffScore(prev, next) >= threshold;
}
