import type {
  BattleHistoryDay,
  DailyBattleMemory,
  LongTermMemoryNote,
  MatchReportDetail,
  SlangEntry,
  StructuredMatchRecord,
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

export function normalizeDeltaMapName(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const lower = raw.trim().toLowerCase();
  const matched = DELTA_MAPS.find(
    (m) =>
      lower.includes(m.name.toLowerCase()) ||
      m.aliases.some((a) => lower.includes(a.toLowerCase())),
  );
  return matched?.name;
}

/**
 * Combines explicit LLM `match_detail` with clean fallback extraction from the reply text
 * without fabricating fields that were not observed.
 */
export function extractMatchDetailFallback(
  replyText: string,
  explicit?: MatchReportDetail,
): MatchReportDetail {
  const detail: MatchReportDetail = {};

  const normMap = normalizeDeltaMapName(explicit?.mapName) ?? normalizeDeltaMapName(replyText);
  if (normMap) detail.mapName = normMap;

  if (typeof explicit?.lootValue === 'number' && Number.isFinite(explicit.lootValue) && explicit.lootValue > 0) {
    detail.lootValue = Math.round(explicit.lootValue);
  } else {
    const wanMatch = replyText.match(/(\d+(?:\.\d+)?)\s*万/);
    if (wanMatch) {
      const val = Math.round(parseFloat(wanMatch[1]) * 10000);
      if (Number.isFinite(val) && val > 0 && val <= 500_000_000) {
        detail.lootValue = val;
      }
    } else {
      const commaMatch = replyText.match(/(\d{1,3}(?:,\d{3})+)/);
      if (commaMatch) {
        const val = parseInt(commaMatch[1].replace(/,/g, ''), 10);
        if (Number.isFinite(val) && val >= 10000 && val <= 500_000_000) {
          detail.lootValue = val;
        }
      }
    }
  }

  if (typeof explicit?.kills === 'number' && Number.isFinite(explicit.kills) && explicit.kills >= 0) {
    detail.kills = Math.min(99, Math.round(explicit.kills));
  } else {
    const killMatch = replyText.match(/(\d{1,2})\s*(?:杀|个击倒|击倒|淘汰)/);
    if (killMatch) {
      detail.kills = Math.min(99, parseInt(killMatch[1], 10));
    }
  }

  if (explicit?.causeOfDeath?.trim()) {
    detail.causeOfDeath = explicit.causeOfDeath.trim().slice(0, 24);
  }
  if (explicit?.redLootItem?.trim()) {
    detail.redLootItem = explicit.redLootItem.trim().slice(0, 24);
  }

  return detail;
}

export interface MapPerformanceStat {
  mapName: string;
  total: number;
  extractions: number;
  deaths: number;
  redLoots: number;
  winRatePct: number;
  avgLootValue: number | null;
  topCauses: string[];
}

export function computeMapPerformanceStats(archive: StructuredMatchRecord[]): MapPerformanceStat[] {
  const groups = new Map<
    string,
    {
      total: number;
      extractions: number;
      deaths: number;
      redLoots: number;
      lootSum: number;
      lootCount: number;
      causes: Map<string, number>;
    }
  >();

  for (const rec of archive) {
    const mapName = rec.mapName || '未标注地图';
    const cur = groups.get(mapName) ?? {
      total: 0,
      extractions: 0,
      deaths: 0,
      redLoots: 0,
      lootSum: 0,
      lootCount: 0,
      causes: new Map<string, number>(),
    };
    cur.total += 1;
    if (rec.outcome === 'extract_success' || rec.outcome === 'red_loot') {
      cur.extractions += 1;
    } else {
      cur.deaths += 1;
    }
    if (rec.outcome === 'red_loot') {
      cur.redLoots += 1;
    }
    if (typeof rec.lootValue === 'number' && rec.lootValue > 0) {
      cur.lootSum += rec.lootValue;
      cur.lootCount += 1;
    }
    if (rec.causeOfDeath?.trim()) {
      const c = rec.causeOfDeath.trim();
      cur.causes.set(c, (cur.causes.get(c) ?? 0) + 1);
    }
    groups.set(mapName, cur);
  }

  return [...groups.entries()]
    .map(([mapName, g]) => {
      const topCauses = [...g.causes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([c]) => c);
      return {
        mapName,
        total: g.total,
        extractions: g.extractions,
        deaths: g.deaths,
        redLoots: g.redLoots,
        winRatePct: Math.round((g.extractions / Math.max(1, g.total)) * 100),
        avgLootValue: g.lootCount > 0 ? Math.round(g.lootSum / g.lootCount) : null,
        topCauses,
      };
    })
    .sort((a, b) => b.total - a.total || b.winRatePct - a.winRatePct);
}

export function buildMatchArchiveInsightPrompt(archive: StructuredMatchRecord[]): string {
  if (!archive || archive.length < 2) return '';
  const recent = archive.slice(0, 30);
  const stats = computeMapPerformanceStats(recent).filter((s) => s.mapName !== '未标注地图');
  const mapLines = stats.slice(0, 3).map((s) => {
    const lootNote =
      s.avgLootValue !== null ? `，均带出 ${(s.avgLootValue / 10000).toFixed(1)}万` : '';
    const causeNote = s.topCauses.length > 0 ? `，常翻车原因：${s.topCauses.join('/')}` : '';
    return `  - ${s.mapName}（${s.total}局）：撤离率 ${s.winRatePct}%（出红${s.redLoots}）${lootNote}${causeNote}`;
  });
  const redItems = [
    ...new Set(
      recent
        .map((r) => r.redLootItem?.trim())
        .filter((x): x is string => Boolean(x)),
    ),
  ].slice(0, 4);

  if (mapLines.length === 0 && redItems.length === 0) return '';
  const parts = [
    `【历史结构化战报规律（本机近 ${recent.length} 局真实记录，可自然拿来关心/调侃或给选图建议）】`,
    ...mapLines,
  ];
  if (redItems.length > 0) {
    parts.push(`  - 近期摸出大红记录：${redItems.join('、')}`);
  }
  return parts.join('\n');
}

function normalizeMemoryKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s，。！？、：；,.!?:;"'“”‘’（）()\-]+/g, '');
}

export function mergeLongTermMemoryNotes(
  existing: LongTermMemoryNote[],
  incoming: Array<{ category: LongTermMemoryNote['category']; content: string }>,
  maxNotes = 20,
): { merged: LongTermMemoryNote[]; added: LongTermMemoryNote[] } {
  const existingKeys = existing.map((e) => normalizeMemoryKey(e.content)).filter(Boolean);
  const added: LongTermMemoryNote[] = [];

  for (const item of incoming) {
    const clean = item.content.trim();
    if (!clean) continue;
    const norm = normalizeMemoryKey(clean);
    if (!norm) continue;

    const duplicated = [...existingKeys, ...added.map((a) => normalizeMemoryKey(a.content))].some(
      (k) => k === norm || (k.length >= 6 && norm.length >= 6 && (k.includes(norm) || norm.includes(k))),
    );
    if (duplicated) continue;

    added.push({
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: item.category,
      content: clean,
      createdAt: Date.now(),
    });
  }

  return {
    merged: [...added, ...existing].slice(0, maxNotes),
    added,
  };
}
