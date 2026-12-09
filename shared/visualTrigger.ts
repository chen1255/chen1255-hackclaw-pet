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

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const mx = Math.max(rn, gn, bn);
  const mn = Math.min(rn, gn, bn);
  const delta = mx - mn;

  let h = 0;
  if (delta > 1e-6) {
    if (mx === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (mx === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
    if (h < 0) h += 360;
  }

  const s = mx > 1e-6 ? delta / mx : 0;
  return { h, s, v: mx };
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

  // Ultrawide-adaptive centered 16:9 HUD virtual box (identical to [0..safeW) for standard 16:9)
  const targetHudW = Math.round((safeH * 16) / 9);
  const hudW = safeW > targetHudW + 4 ? targetHudW : safeW;
  const hudX0 = Math.floor((safeW - hudW) / 2);

  // Inventory grid ROI inside centered HUD: x in [36.25%, 81.875%), y in [12.22%, 92.22%)
  const invX0 = hudX0 + Math.floor(hudW * 0.3625);
  const invX1 = hudX0 + Math.floor(hudW * 0.81875);
  const invY0 = Math.floor(safeH * 0.1222);
  const invY1 = Math.floor(safeH * 0.9222);

  // Left character stance panel & right container search title exclusion bounds
  const leftX0 = hudX0 + Math.floor(hudW * 0.02);
  const leftX1 = hudX0 + Math.floor(hudW * 0.34);
  const topBarY = Math.floor(safeH * 0.08);
  const containerHeaderX0 = hudX0 + Math.floor(hudW * 0.58);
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
  const crimsonCells = new Uint16Array(16 * 9);
  let maxCrimsonCell = 0;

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
    const cellY = Math.min(8, Math.floor((y * 9) / safeH));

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
        if (!inContainerHeaderStrip && r >= 56 && r - maxGb >= 20) {
          const { h, s, v } = rgbToHsv(r, g, b);
          if ((h <= 16 || h >= 344) && s >= 0.32 && v >= 0.22 && v <= 0.9) {
            crimsonLootCount += 1;
            const cellX = Math.max(
              0,
              Math.min(15, Math.floor(((x - hudX0) * 16) / Math.max(1, hudW))),
            );
            const cellIdx = cellY * 16 + cellX;
            const nextVal = crimsonCells[cellIdx] + 1;
            crimsonCells[cellIdx] = nextVal;
            if (nextVal > maxCrimsonCell) {
              maxCrimsonCell = nextVal;
            }
          }
        }
      }

      if (inInvY && x >= leftX0 && x < leftX1) {
        leftTotal += 1;
        if (mx >= 16 && mx <= 78 && mx - mn <= 18) {
          leftSlateCount += 1;
        }
      }

      if (y < topBarY && x >= hudX0 && x < hudX0 + hudW) {
        topBarTotal += 1;
        if (mx <= 68 && mx - mn <= 16) {
          topBarDarkCount += 1;
        }
      }

      const isLeft = x < edgeLeft;
      const isRight = x >= edgeRight;
      if (inEdgeY || isLeft || isRight) {
        edgeTotal += 1;
        let dangerHit = false;
        if (r >= 102 && g <= 75 && b <= 75 && r - Math.max(g, b) >= 40) {
          const { h, s, v } = rgbToHsv(r, g, b);
          dangerHit = (h <= 14 || h >= 346) && s >= 0.52 && v >= 0.4;
        }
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
    topBarDarkRatio >= 0.6;

  if (
    isInventoryOpen &&
    crimsonLootRatio >= 0.0095 &&
    crimsonLootRatio <= 0.065 &&
    maxCrimsonCell >= 10
  ) {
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
