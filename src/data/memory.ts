import type {
  BattleHistoryDay,
  DailyBattleMemory,
  LongTermMemoryNote,
  SlangEntry,
  UserSettings,
} from '@shared/types';
import { DELTA_MAPS } from '@shared/dataAggregator';

/**
 * F-16: Sync today's DailyBattleMemory into a rolling 7-day history array.
 */
export function upsertBattleHistory(
  history: BattleHistoryDay[],
  memory: DailyBattleMemory,
): BattleHistoryDay[] {
  const hasAny =
    memory.extractions > 0 || memory.redLoots > 0 || memory.deaths > 0 || memory.heavyLosses > 0;
  const filtered = history.filter((d) => d.date !== memory.date);
  if (!hasAny) {
    return filtered.slice(-7);
  }
  const entry: BattleHistoryDay = {
    date: memory.date,
    extractions: memory.extractions,
    redLoots: memory.redLoots,
    deaths: memory.deaths,
    heavyLosses: memory.heavyLosses,
  };
  return [...filtered, entry]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);
}

const KNOWN_WEAPONS = [
  'M4A1',
  'MP5',
  'MP7',
  'M7',
  'AS Val',
  'AKM',
  'AK-74M',
  'SCAR-H',
  'AUG',
  'M700',
  'AWM',
  'SR-25',
  'Vector',
  'P90',
  'K416',
  'QBZ95',
  'G3',
  'MK14',
];

/**
 * F-16: Automatically extract long-term preferences from natural player messages
 * (e.g., "以后叫我阿哲", "我主玩航天基地", "最近最爱用K416").
 */
export function extractLongTermMemoryFromText(text: string): {
  settingsPatch: Partial<UserSettings>;
  notes: Array<Omit<LongTermMemoryNote, 'id' | 'createdAt'>>;
} {
  const settingsPatch: Partial<UserSettings> = {};
  const notes: Array<Omit<LongTermMemoryNote, 'id' | 'createdAt'>> = [];
  const trimmed = text.trim();

  // 1. Preferred nickname
  const titleMatch = trimmed.match(/(?:以后|以后就|可以)?(?:叫我|喊我|称呼我)(?:做|为)?[「“"']?([\u4e00-\u9fa5A-Za-z0-9_]{1,8})[」”"']?/);
  if (titleMatch?.[1] && !/^(?:什么|啥|怎么|一下|一声)$/.test(titleMatch[1])) {
    settingsPatch.userTitle = titleMatch[1];
    notes.push({ category: 'note', content: `偏好称呼：${titleMatch[1]}` });
  }

  // 2. Favorite map
  if (/(?:主玩|常跑|最爱玩|最常打|天天跑|专跑|最喜欢跑|喜欢跑|最爱跑)/.test(trimmed)) {
    const matchedMap = DELTA_MAPS.find(
      (m) => trimmed.includes(m.name) || m.aliases.some((a) => trimmed.includes(a)),
    );
    if (matchedMap) {
      settingsPatch.favoriteMap = matchedMap.name;
      notes.push({ category: 'map', content: `常跑地图：${matchedMap.name}` });
    }
  }

  // 3. Favorite weapon
  if (/(?:爱用|常用|本命枪|最喜欢用|主玩|顺手)/.test(trimmed)) {
    const lower = trimmed.toLowerCase();
    const matchedWeapon = KNOWN_WEAPONS.find((w) => lower.includes(w.toLowerCase()));
    if (matchedWeapon) {
      settingsPatch.favoriteWeapon = matchedWeapon;
      notes.push({ category: 'weapon', content: `本命常用枪：${matchedWeapon}` });
    }
  }

  // 4. Playstyle habit
  if (/(?:我是|我属于|平时都是|基本只)(?:纯)?(?:跑刀|鼠鼠|摸金)/.test(trimmed)) {
    notes.push({ category: 'style', content: '偏好流派：低调跑刀摸金鼠鼠' });
  } else if (/(?:我是|我属于|平时都是|基本只)(?:猛攻|清图|打架)/.test(trimmed)) {
    notes.push({ category: 'style', content: '偏好流派：高配主动猛攻型' });
  }

  return { settingsPatch, notes };
}

/**
 * F-34: Detect potentially unknown Delta Force slang terms when user asks "什么是XXX"
 * and the term is not yet present in the slang dictionary (only stored when user opts in).
 */
export function detectUnknownSlangCandidate(
  text: string,
  dictionary: SlangEntry[],
): string | null {
  const m = text
    .trim()
    .match(/(?:什么是|啥是|啥叫|什么叫|解释一下|科普一下)[「“"']?([\u4e00-\u9fa5A-Za-z0-9]{2,8})[」”"']?[？?吗呢啊]?$/);
  if (!m?.[1]) return null;
  const candidate = m[1].trim();
  if (/^(?:密码|物价|利润|改枪码|地图|钥匙房|三角洲)$/.test(candidate)) return null;

  const lower = candidate.toLowerCase();
  const exists = dictionary.some(
    (entry) =>
      entry.term.toLowerCase().includes(lower) ||
      lower.includes(entry.term.toLowerCase()) ||
      entry.synonyms.some((s) => s.toLowerCase() === lower),
  );
  return exists ? null : candidate;
}
