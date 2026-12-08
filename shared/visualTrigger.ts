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
  slateUiRatio?: number;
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
      slateUiRatio: 0,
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

  // Left character stance panel & right container search title exclusion bounds
  const leftX0 = Math.floor(safeW * 0.02);
  const leftX1 = Math.floor(safeW * 0.34);
  const topBarY = Math.floor(safeH * 0.08);
  const containerHeaderX0 = Math.floor(safeW * 0.58);
  const containerHeaderY1 = Math.floor(safeH * 0.165);

  // Outer border edge vignette danger ROI
  const edgeLeft = Math.floor(safeW * 0.0625);
  const edgeRight = Math.ceil(safeW * 0.9375);
  const edgeTop = Math.floor(safeH * 0.0889);
  const edgeBottom = Math.ceil(safeH * 0.9111);

  let invTotal = 0;
  let darkUiCount = 0;
  let slateUiCount = 0;
  let flatSlateCount = 0;
  let leftTotal = 0;
  let leftSlateCount = 0;
  let topBarTotal = 0;
  let topBarDarkCount = 0;
  let crimsonLootCount = 0;

  let edgeTotal = 0;
  let edgeDangerCount = 0;
  let edgeTopTotal = 0;
  let edgeTopDanger = 0;
  let edgeBottomTotal = 0;
  let edgeBottomDanger = 0;
  let edgeLeftTotal = 0;
  let edgeLeftDanger = 0;
  let edgeRightTotal = 0;
  let edgeRightDanger = 0;

  for (let y = 0; y < safeH; y += 1) {
    const inInvY = y >= invY0 && y < invY1;
    const isTop = y < edgeTop;
    const isBottom = y >= edgeBottom;
    const inEdgeY = isTop || isBottom;

    for (let x = 0; x < safeW; x += 1) {
      const off = (y * safeW + x) * 4;
      const b = bgra[off];
      const g = bgra[off + 1];
      const r = bgra[off + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);

      if (inInvY && x >= invX0 && x < invX1) {
        invTotal += 1;
        if (mx <= 72 && mx - mn <= 18) {
          darkUiCount += 1;
        }
        if (mx >= 16 && mx <= 64 && mx - mn <= 14) {
          slateUiCount += 1;
          if (x + 1 < safeW) {
            const offNext = off + 4;
            const diff =
              Math.abs(r - bgra[offNext + 2]) +
              Math.abs(g - bgra[offNext + 1]) +
              Math.abs(b - bgra[offNext]);
            if (diff <= 5) {
              flatSlateCount += 1;
            }
          }
        }
        const inContainerHeaderStrip = x >= containerHeaderX0 && y < containerHeaderY1;
        const maxGb = Math.max(g, b);
        if (
          !inContainerHeaderStrip &&
          r >= 58 &&
          r <= 220 &&
          r - maxGb >= 20 &&
          Math.abs(g - b) <= 16 &&
          r >= Math.max(1, maxGb) * 1.42
        ) {
          crimsonLootCount += 1;
        }
      }

      if (inInvY && x >= leftX0 && x < leftX1) {
        leftTotal += 1;
        if (mx >= 16 && mx <= 78 && mx - mn <= 18) {
          leftSlateCount += 1;
        }
      }

      if (y < topBarY) {
        topBarTotal += 1;
        if (mx <= 68 && mx - mn <= 16) {
          topBarDarkCount += 1;
        }
      }

      const isLeft = x < edgeLeft;
      const isRight = x >= edgeRight;
      if (inEdgeY || isLeft || isRight) {
        edgeTotal += 1;
        const maxGb = Math.max(g, b);
        const dangerHit =
          r >= 105 && r - maxGb >= 48 && Math.abs(g - b) <= 18 && g <= 65 && b <= 65;
        if (dangerHit) {
          edgeDangerCount += 1;
        }
        if (isTop) {
          edgeTopTotal += 1;
          if (dangerHit) edgeTopDanger += 1;
        }
        if (isBottom) {
          edgeBottomTotal += 1;
          if (dangerHit) edgeBottomDanger += 1;
        }
        if (isLeft) {
          edgeLeftTotal += 1;
          if (dangerHit) edgeLeftDanger += 1;
        }
        if (isRight) {
          edgeRightTotal += 1;
          if (dangerHit) edgeRightDanger += 1;
        }
      }
    }
  }

  const darkUiRatio = invTotal > 0 ? darkUiCount / invTotal : 0;
  const slateUiRatio = invTotal > 0 ? slateUiCount / invTotal : 0;
  const flatUiRatio = invTotal > 0 ? flatSlateCount / invTotal : 0;
  const leftSlateRatio = leftTotal > 0 ? leftSlateCount / leftTotal : 0;
  const topBarDarkRatio = topBarTotal > 0 ? topBarDarkCount / topBarTotal : 0;

  const crimsonLootRatio = invTotal > 0 ? crimsonLootCount / invTotal : 0;
  const edgeDangerRatio = edgeTotal > 0 ? edgeDangerCount / edgeTotal : 0;

  const isInventoryOpen =
    slateUiRatio >= 0.56 &&
    flatUiRatio >= 0.39 &&
    leftSlateRatio >= 0.58 &&
    topBarDarkRatio >= 0.60;

  if (isInventoryOpen && crimsonLootRatio >= 0.0095 && crimsonLootRatio <= 0.065) {
    return {
      event: 'red_loot_flash',
      confidence: Math.min(1, crimsonLootRatio / 0.025),
      isInventoryOpen,
      darkUiRatio,
      slateUiRatio,
      crimsonLootRatio,
      edgeDangerRatio,
      motionScore,
    };
  }

  const topRatio = edgeTopTotal > 0 ? edgeTopDanger / edgeTopTotal : 0;
  const botRatio = edgeBottomTotal > 0 ? edgeBottomDanger / edgeBottomTotal : 0;
  const leftRatio = edgeLeftTotal > 0 ? edgeLeftDanger / edgeLeftTotal : 0;
  const rightRatio = edgeRightTotal > 0 ? edgeRightDanger / edgeRightTotal : 0;

  if (
    !isInventoryOpen &&
    edgeDangerRatio >= 0.075 &&
    topRatio >= 0.03 &&
    botRatio >= 0.03 &&
    leftRatio >= 0.03 &&
    rightRatio >= 0.03
  ) {
    return {
      event: 'low_hp_danger',
      confidence: Math.min(1, edgeDangerRatio / 0.14),
      isInventoryOpen,
      darkUiRatio,
      slateUiRatio,
      crimsonLootRatio,
      edgeDangerRatio,
      motionScore,
    };
  }

  if (!isInventoryOpen && motionScore >= 36) {
    return {
      event: 'high_action_combat',
      confidence: Math.min(1, motionScore / 60),
      isInventoryOpen,
      darkUiRatio,
      slateUiRatio,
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
    slateUiRatio,
    crimsonLootRatio,
    edgeDangerRatio,
    motionScore,
  };
}
