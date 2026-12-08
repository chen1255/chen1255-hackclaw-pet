import { useCallback, useEffect, useState } from 'react';
import type { BattleHistoryDay, DailyBattleMemory, SceneId } from '@shared/types';
import { upsertBattleHistory } from '../data/memory';
import { runtimeBridge } from '../services/bridge';
import { STORAGE_KEYS, createEmptyDailyMemory, getTodayDateStr } from '../services/defaults';

function makeBattleRecordId(): string {
  return `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useBattleMemory(hydrated: boolean) {
  const [battleMemory, setBattleMemory] = useState<DailyBattleMemory>(() => createEmptyDailyMemory());
  const [battleHistory, setBattleHistory] = useState<BattleHistoryDay[]>([]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.MEMORY, battleMemory);
    setBattleHistory((prev) => upsertBattleHistory(prev, battleMemory));
  }, [battleMemory, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    runtimeBridge.storageWrite(STORAGE_KEYS.BATTLE_HISTORY, battleHistory);
  }, [battleHistory, hydrated]);

  const hydrateBattleMemory = useCallback(
    (
      savedMemory: DailyBattleMemory | null,
      savedHistory: BattleHistoryDay[],
      today = getTodayDateStr(),
    ) => {
      const validMemory =
        savedMemory && savedMemory.date === today ? savedMemory : createEmptyDailyMemory(today);
      setBattleMemory(validMemory);

      let initialHistory = Array.isArray(savedHistory) ? savedHistory : [];
      if (savedMemory && savedMemory.date !== today) {
        initialHistory = upsertBattleHistory(initialHistory, savedMemory);
      }
      initialHistory = upsertBattleHistory(initialHistory, validMemory);
      setBattleHistory(initialHistory);
    },
    [],
  );

  const recordBattleOutcome = useCallback(
    (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss'): SceneId => {
      const today = getTodayDateStr();
      const predictedLossStreak =
        type === 'kia' &&
        (battleMemory.date === today ? battleMemory.consecutiveDeaths : 0) + 1 >= 3;

      setBattleMemory((prev) => {
        const base = prev.date === today ? prev : createEmptyDailyMemory(today);
        const next: DailyBattleMemory = {
          ...base,
          records: [
            { id: makeBattleRecordId(), type, timestamp: Date.now() },
            ...base.records.slice(0, 29),
          ],
        };

        if (type === 'extract_success') {
          next.extractions += 1;
          next.consecutiveDeaths = 0;
        } else if (type === 'red_loot') {
          next.redLoots += 1;
          next.extractions += 1;
          next.consecutiveDeaths = 0;
        } else if (type === 'kia') {
          next.deaths += 1;
          next.consecutiveDeaths += 1;
        } else if (type === 'heavy_loss') {
          next.heavyLosses += 1;
        }
        return next;
      });

      return predictedLossStreak ? 'loss_streak' : type;
    },
    [battleMemory.date, battleMemory.consecutiveDeaths],
  );

  const resetBattleMemory = useCallback(() => {
    setBattleMemory(createEmptyDailyMemory());
  }, []);

  const clearAllBattleMemory = useCallback(() => {
    setBattleMemory(createEmptyDailyMemory());
    setBattleHistory([]);
  }, []);

  return {
    battleMemory,
    battleHistory,
    hydrateBattleMemory,
    recordBattleOutcome,
    resetBattleMemory,
    clearAllBattleMemory,
  };
}
