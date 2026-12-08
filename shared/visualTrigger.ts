/**
 * Pure local zero-cost edge visual ROI detector calibrated on Delta Force screenshots.
 * Runs synchronously on a tiny 160x90 BGRA frame in <1ms without any LLM call or memory reading.
 */

export type LocalVisualEventKind =
  | 'none'
  | 'red_loot_flash'
  | 'low_hp_danger'
  | 'high_action_combat';

export interface VisualTriggerSignal {
  event: LocalVisualEventKind;
  confidence: number;
  isInventoryOpen: boolean;
  darkUiRatio: number;
  crimsonLootRatio: number;
  edgeDangerRatio: number;
  motionScore: number;
}

export function analyzeDeltaForceFrameBgra(
  bgra: Uint8Array,
  width = 160,
  height = 90,
  motionScore = 0,
): VisualTriggerSignal {
  const safeW = Math.max(16, Math.floor(width));
  const safeH = Math.max(9, Math.floor(height));
  const expectedBytes = safeW * safeH * 4;

  if (!bgra || bgra.length < expectedBytes) {
    return {
      event: 'none',
      confidence: 0,
      isInventoryOpen: false,
      darkUiRatio: 0,
      crimsonLootRatio: 0,
      edgeDangerRatio: 0,
      motionScore,
    };
  }

  // Inventory grid ROI: x in [36.25%, 81.875%), y in [12.22%, 92.22%) — avoids top-right pet slot
  const invX0 = Math.floor(safeW * 0.3625);
  const invX1 = Math.floor(safeW * 0.81875);
  const invY0 = Math.floor(safeH * 0.1222);
  const invY1 = Math.floor(safeH * 0.9222);

  // Outer border edge vignette danger ROI
  const edgeLeft = Math.floor(safeW * 0.0625);
  const edgeRight = Math.ceil(safeW * 0.9375);
  const edgeTop = Math.floor(safeH * 0.0889);
  const edgeBottom = Math.ceil(safeH * 0.9111);

  let invTotal = 0;
  let darkUiCount = 0;
  let crimsonLootCount = 0;
  let edgeTotal = 0;
  let edgeDangerCount = 0;

  for (let y = 0; y < safeH; y += 1) {
    const inInvY = y >= invY0 && y < invY1;
    const inEdgeY = y < edgeTop || y >= edgeBottom;

    for (let x = 0; x < safeW; x += 1) {
      const off = (y * safeW + x) * 4;
      const b = bgra[off];
      const g = bgra[off + 1];
      const r = bgra[off + 2];

      if (inInvY && x >= invX0 && x < invX1) {
        invTotal += 1;
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        if (mx <= 72 && mx - mn <= 18) {
          darkUiCount += 1;
        }
        const maxGb = Math.max(g, b);
        if (
          r >= 58 &&
          r <= 235 &&
          r - maxGb >= 20 &&
          Math.abs(g - b) <= 16 &&
          r >= Math.max(1, maxGb) * 1.42
        ) {
          crimsonLootCount += 1;
        }
      }

      if (inEdgeY || x < edgeLeft || x >= edgeRight) {
        edgeTotal += 1;
        const maxGb = Math.max(g, b);
        if (r >= 95 && r - maxGb >= 38 && Math.abs(g - b) <= 22) {
          edgeDangerCount += 1;
        }
      }
    }
  }

  const darkUiRatio = invTotal > 0 ? darkUiCount / invTotal : 0;
  const crimsonLootRatio = invTotal > 0 ? crimsonLootCount / invTotal : 0;
  const edgeDangerRatio = edgeTotal > 0 ? edgeDangerCount / edgeTotal : 0;
  const isInventoryOpen = darkUiRatio >= 0.55;

  if (isInventoryOpen && crimsonLootRatio >= 0.0095) {
    return {
      event: 'red_loot_flash',
      confidence: Math.min(1, crimsonLootRatio / 0.025),
      isInventoryOpen,
      darkUiRatio,
      crimsonLootRatio,
      edgeDangerRatio,
      motionScore,
    };
  }

  if (!isInventoryOpen && edgeDangerRatio >= 0.065) {
    return {
      event: 'low_hp_danger',
      confidence: Math.min(1, edgeDangerRatio / 0.14),
      isInventoryOpen,
      darkUiRatio,
      crimsonLootRatio,
      edgeDangerRatio,
      motionScore,
    };
  }

  if (!isInventoryOpen && motionScore >= 34) {
    return {
      event: 'high_action_combat',
      confidence: Math.min(1, motionScore / 60),
      isInventoryOpen,
      darkUiRatio,
      crimsonLootRatio,
      edgeDangerRatio,
      motionScore,
    };
  }

  return {
    event: 'none',
    confidence: 0,
    isInventoryOpen,
    darkUiRatio,
    crimsonLootRatio,
    edgeDangerRatio,
    motionScore,
  };
}
