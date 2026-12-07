import type {
  BlackSiteProfit,
  DailyPasswordBundle,
  MapPasswordEntry,
  MarketItemPrice,
  VerificationStatus,
} from './types';

export interface DataSourceConfig {
  coolxiBaseUrl?: string;
  enableElevenBackup?: boolean;
  enableTminiBackup?: boolean;
  manualOverrides?: Record<string, { password: string; updatedAt: string }>;
}

export const DELTA_MAPS: Array<{ id: string; name: string; elevenCode: string; aliases: string[] }> = [
  { id: 'dam', name: '零号大坝', elevenCode: 'db', aliases: ['大坝', '零号大坝'] },
  { id: 'layali', name: '长弓溪谷', elevenCode: 'cgxg', aliases: ['长弓', '溪谷', '长弓溪谷'] },
  { id: 'brakkesh', name: '巴克什', elevenCode: 'bks', aliases: ['巴克什'] },
  { id: 'space', name: '航天基地', elevenCode: 'htjd', aliases: ['航天', '航天基地'] },
  { id: 'prison', name: '潮汐监狱', elevenCode: 'cxjy', aliases: ['监狱', '潮汐', '潮汐监狱'] },
  { id: 'az3', name: 'AZ3核电站', elevenCode: 'az3', aliases: ['AZ3', 'az3', '核电站', 'AZ3核电站'] },
];

const WORKSHOP_NAMES: Record<BlackSiteProfit['benchId'], { name: string; defaultMinutes: number }> = {
  tech: { name: '技术中心', defaultMinutes: 420 },
  workbench: { name: '工作台', defaultMinutes: 360 },
  pharmacy: { name: '制药台', defaultMinutes: 240 },
  armory: { name: '防具台', defaultMinutes: 480 },
};

function normalizeMapName(raw: string): string | null {
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  for (const map of DELTA_MAPS) {
    if (
      map.name.toLowerCase() === lower ||
      map.aliases.some((alias) => lower.includes(alias.toLowerCase()))
    ) {
      return map.name;
    }
  }
  return null;
}

function isValidPassword(val: unknown): val is string {
  if (typeof val !== 'string' && typeof val !== 'number') return false;
  const s = String(val).trim();
  return /^\d{4,6}$/.test(s);
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'HackclawPetAssistant/0.2 (Non-profit Fan Project)',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Primary Source: Self-hosted coolxi-tech/deltaforce (CC BY-NC-SA 4.0)
 * GET {coolxiBaseUrl}/game/password -> { code: 0, data: { "零号大坝": "1234", ... } }
 */
export async function fetchCoolxiPasswords(baseUrl: string): Promise<Record<string, string> | null> {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const resp = await fetchWithTimeout(`${trimmed}/game/password`, 7000);
    if (!resp.ok) return null;
    const json = (await resp.json()) as { code?: number; data?: Record<string, unknown> };
    const payload = json?.data && typeof json.data === 'object' ? json.data : null;
    if (!payload) return null;
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(payload)) {
      const normalized = normalizeMapName(key);
      if (normalized && isValidPassword(val)) {
        out[normalized] = String(val).trim();
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

/**
 * Backup Source 1: ThelevenFD/zhenxun_plugin_DFMInfo (dfapi1.eleven.icu / dfapi.eleven.icu)
 * Returns both map passwords and Black Site crafting profits (no login required).
 */
export async function fetchElevenOverview(): Promise<{
  passwords: Record<string, string>;
  profits: BlackSiteProfit[];
} | null> {
  const hosts = ['https://dfapi1.eleven.icu', 'https://dfapi.eleven.icu'];
  for (const host of hosts) {
    try {
      const resp = await fetchWithTimeout(`${host}/getOVData`, 7000);
      if (!resp.ok) continue;
      const json = (await resp.json()) as { data?: Record<string, any> };
      const data = json?.data;
      if (!data || typeof data !== 'object') continue;

      const passwords: Record<string, string> = {};
      const bd = data.bdData ?? data.bd ?? data.passwords ?? data;
      for (const map of DELTA_MAPS) {
        const candidate = bd?.[map.elevenCode]?.password ?? bd?.[map.name]?.password ?? bd?.[map.name];
        if (isValidPassword(candidate)) {
          passwords[map.name] = String(candidate).trim();
        }
      }

      const profits: BlackSiteProfit[] = [];
      const sp = data.spData ?? data.sp ?? data.profits ?? {};
      const nowIso = new Date().toISOString();
      for (const [benchId, meta] of Object.entries(WORKSHOP_NAMES) as Array<
        [BlackSiteProfit['benchId'], { name: string; defaultMinutes: number }]
      >) {
        const info = sp?.[benchId];
        if (info && info.itemName) {
          const totalProfit = Math.round(Number(info.profit ?? 0));
          const craftMinutes = Math.max(30, Number(info.time ?? meta.defaultMinutes));
          profits.push({
            benchId,
            benchName: meta.name,
            itemName: String(info.itemName),
            totalProfit,
            profitPerHour: Math.round((totalProfit / craftMinutes) * 60),
            craftMinutes,
            updatedAt: nowIso,
            source: 'eleven API (dfapi.eleven.icu)',
          });
        }
      }

      if (Object.keys(passwords).length > 0 || profits.length > 0) {
        return { passwords, profits };
      }
    } catch {
      // Try next host
    }
  }
  return null;
}

/**
 * Backup Source 2: tooplick/nekro_delta_password (tmini.net)
 * Uses `?type=json` endpoint (returns structured passwords + door location descriptions),
 * with legacy plaintext regex parser fallback.
 */
export async function fetchTminiPasswords(): Promise<{
  date?: string;
  passwords: Record<string, string>;
  locationHints: Record<string, string>;
} | null> {
  try {
    const resp = await fetchWithTimeout('https://www.tmini.net/api/sjzmm?ckey=&type=json', 7000);
    if (!resp.ok) return null;
    const raw = await resp.text();
    const passwords: Record<string, string> = {};
    const locationHints: Record<string, string> = {};
    let updateDate: string | undefined;

    try {
      const json = JSON.parse(raw) as {
        status?: string;
        data?: {
          update_date?: string;
          passwords?: Array<{
            map_name?: string;
            password?: string;
            location_info?: { description?: string };
          }>;
        };
      };
      if (json?.data?.update_date) {
        updateDate = String(json.data.update_date).trim();
      }
      if (Array.isArray(json?.data?.passwords)) {
        for (const item of json.data.passwords) {
          const normalized = item?.map_name ? normalizeMapName(item.map_name) : null;
          if (normalized && isValidPassword(item.password)) {
            passwords[normalized] = String(item.password).trim();
            if (item.location_info?.description) {
              locationHints[normalized] = String(item.location_info.description)
                .replace(/地图地图/g, '地图')
                .replace(/\s+/g, ' ')
                .trim();
            }
          }
        }
      }
    } catch {
      // Fallback to legacy plaintext pattern
      const dateMatch = raw.match(/更新日期[:：]\s*([^\n\r]+)/);
      updateDate = dateMatch?.[1]?.trim();
      const matches = [...raw.matchAll(/地图名称[:：]\s*([^\n\r]+?)\s+密码[:：]\s*(\d{4,6})/g)];
      for (const m of matches) {
        const normalized = normalizeMapName(m[1]);
        if (normalized && isValidPassword(m[2])) {
          passwords[normalized] = m[2].trim();
        }
      }
    }

    if (Object.keys(passwords).length === 0) return null;
    return {
      date: updateDate,
      passwords,
      locationHints,
    };
  } catch {
    return null;
  }
}

/**
 * Pure cross-validation combiner per PRD §8.2:
 * - Manual override always wins if present (marked 'manual')
 * - If >= 2 automated sources agree -> 'verified'
 * - If sources disagree -> prefer primary (coolxi > eleven > tmini) and mark 'unverified' with conflictNote
 * - If only 1 automated source -> mark 'unverified'
 * - If 0 sources have data -> password = null, status = 'unavailable' (NEVER fabricate!)
 */
export function crossValidatePasswords(params: {
  coolxi: Record<string, string> | null;
  eleven: Record<string, string> | null;
  tmini: Record<string, string> | null;
  locationHints?: Record<string, string>;
  manualOverrides?: Record<string, { password: string; updatedAt: string }>;
  fetchedAt?: string;
}): MapPasswordEntry[] {
  const now = params.fetchedAt ?? new Date().toISOString();
  const orderedSources: Array<{ label: string; data: Record<string, string> | null }> = [
    { label: 'coolxi 自部署', data: params.coolxi },
    { label: 'eleven API', data: params.eleven },
    { label: 'tmini API', data: params.tmini },
  ];

  return DELTA_MAPS.map((map) => {
    const locationHint = params.locationHints?.[map.name];
    const manual = params.manualOverrides?.[map.name];
    if (manual && isValidPassword(manual.password)) {
      return {
        mapId: map.id,
        mapName: map.name,
        password: manual.password.trim(),
        status: 'manual' as VerificationStatus,
        sources: ['人工录入兜底'],
        locationHint,
        updatedAt: manual.updatedAt || now,
      };
    }

    const hits: Array<{ label: string; value: string }> = [];
    for (const src of orderedSources) {
      const v = src.data?.[map.name];
      if (v && isValidPassword(v)) {
        hits.push({ label: src.label, value: v });
      }
    }

    if (hits.length === 0) {
      return {
        mapId: map.id,
        mapName: map.name,
        password: null,
        status: 'unavailable' as VerificationStatus,
        sources: [],
        locationHint,
        updatedAt: now,
      };
    }

    const valueCounts = new Map<string, string[]>();
    for (const hit of hits) {
      const list = valueCounts.get(hit.value) ?? [];
      list.push(hit.label);
      valueCounts.set(hit.value, list);
    }

    for (const [val, agreeingSources] of valueCounts.entries()) {
      if (agreeingSources.length >= 2) {
        const hasConflict = valueCounts.size > 1;
        return {
          mapId: map.id,
          mapName: map.name,
          password: val,
          status: 'verified' as VerificationStatus,
          sources: agreeingSources,
          locationHint,
          conflictNote: hasConflict ? '其他备源存在差异，已采用多源一致值' : undefined,
          updatedAt: now,
        };
      }
    }

    const primary = hits[0];
    const hasConflict = valueCounts.size > 1;
    return {
      mapId: map.id,
      mapName: map.name,
      password: primary.value,
      status: 'unverified' as VerificationStatus,
      sources: [primary.label],
      locationHint,
      conflictNote: hasConflict
        ? `多源结果不一致（${hits.map((h) => `${h.label}:${h.value}`).join(' / ')}），已暂取主源并标待核实`
        : '单源返回，待交叉核实',
      updatedAt: now,
    };
  });
}

export async function aggregateDailyPasswords(config: DataSourceConfig): Promise<{
  bundle: DailyPasswordBundle;
  liveProfits: BlackSiteProfit[];
}> {
  const fetchedAt = new Date().toISOString();
  const today = fetchedAt.slice(0, 10);

  const coolxiConfigured = Boolean(config.coolxiBaseUrl?.trim());
  const [coolxiRes, elevenRes, tminiRes] = await Promise.all([
    coolxiConfigured ? fetchCoolxiPasswords(config.coolxiBaseUrl!) : Promise.resolve(null),
    config.enableElevenBackup !== false ? fetchElevenOverview() : Promise.resolve(null),
    config.enableTminiBackup !== false ? fetchTminiPasswords() : Promise.resolve(null),
  ]);

  const entries = crossValidatePasswords({
    coolxi: coolxiRes,
    eleven: elevenRes?.passwords ?? null,
    tmini: tminiRes?.passwords ?? null,
    locationHints: tminiRes?.locationHints,
    manualOverrides: config.manualOverrides,
    fetchedAt,
  });

  const allUnavailable = entries.every((e) => e.status === 'unavailable');

  return {
    bundle: {
      date: tminiRes?.date || today,
      fetchedAt,
      entries,
      sourceHealth: {
        coolxi: !coolxiConfigured ? 'unconfigured' : coolxiRes ? 'ok' : 'error',
        eleven: elevenRes ? 'ok' : 'error',
        tmini: tminiRes ? 'ok' : 'error',
      },
      notice: allUnavailable
        ? '当前所有外部数据源暂未返回今日密码（网络受限或上游维护中）。绝不编造密码，长官可稍后重试或点击「人工录入兜底」。'
        : undefined,
    },
    liveProfits: elevenRes?.profits ?? [],
  };
}

/**
 * Optional coolxi market price fetch (when user configures self-hosted coolxi API)
 */
export async function fetchCoolxiMarketPrices(baseUrl: string): Promise<MarketItemPrice[] | null> {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const resp = await fetchWithTimeout(`${trimmed}/game/price`, 7000);
    if (!resp.ok) return null;
    const json = (await resp.json()) as { data?: Array<Record<string, any>> };
    if (!Array.isArray(json?.data) || json.data.length === 0) return null;
    const now = new Date().toISOString();
    return json.data.slice(0, 24).map((item, idx) => ({
      id: String(item.objectID ?? item.id ?? `coolxi-${idx}`),
      name: String(item.objectName ?? item.name ?? '未知物资'),
      category: '高价值物资',
      tier: Number(item.grade ?? 5) >= 6 ? 'red' : Number(item.grade ?? 5) >= 5 ? 'gold' : 'purple',
      price: Math.round(Number(item.avgPrice ?? item.price ?? 0)),
      changePct: Number(item.changePct ?? 0),
      updatedAt: now,
      source: 'coolxi 自部署',
    }));
  } catch {
    return null;
  }
}
