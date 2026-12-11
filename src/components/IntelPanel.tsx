import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Copy,
  Crosshair,
  Edit3,
  Hammer,
  KeyRound,
  Map as MapIcon,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  BlackSiteProfit,
  CraftTimer,
  DailyPasswordBundle,
  GameAnnouncement,
  GunBuildCode,
  MarketItemPrice,
} from '@shared/types';
import { DELTA_MAPS } from '@shared/dataAggregator';
import { GAME_ANNOUNCEMENTS } from '../data/gameKnowledge';
import { MAP_INTEL_GUIDES } from '../data/mapKnowledge';

type IntelSubTab = 'passwords' | 'maps' | 'market' | 'blacksite' | 'guns' | 'timers' | 'events';

interface IntelPanelProps {
  passwordBundle: DailyPasswordBundle | null;
  isFetchingPasswords: boolean;
  marketPrices: MarketItemPrice[];
  blackSiteProfits: BlackSiteProfit[];
  gunBuilds: GunBuildCode[];
  craftTimers: CraftTimer[];
  onRefreshPasswords: () => void;
  onSaveManualPassword: (mapName: string, password: string) => void;
  onClearManualPasswords: () => void;
  onAddCraftTimer: (benchName: string, itemName: string, durationMinutes: number) => void;
  onDeleteCraftTimer: (id: string) => void;
  onTriggerSeasonEvent: (ann: GameAnnouncement) => void;
  onNotify: (msg: string) => void;
}

function formatHafni(n: number): string {
  if (n >= 10000) {
    return `${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)}万`;
  }
  return n.toLocaleString('zh-CN');
}

function formatRemaining(endsAt: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((endsAt - now) / 1000));
  if (diffSec === 0) return '已完工！可以收菜';
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const IntelPanel: React.FC<IntelPanelProps> = ({
  passwordBundle,
  isFetchingPasswords,
  marketPrices,
  blackSiteProfits,
  gunBuilds,
  craftTimers,
  onRefreshPasswords,
  onSaveManualPassword,
  onClearManualPasswords,
  onAddCraftTimer,
  onDeleteCraftTimer,
  onTriggerSeasonEvent,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<IntelSubTab>('passwords');
  const [selectedMapId, setSelectedMapId] = useState<string>(MAP_INTEL_GUIDES[0].mapId);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Manual password fallback form
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualMap, setManualMap] = useState(DELTA_MAPS[0].name);
  const [manualCode, setManualCode] = useState('');

  // Market filter
  const [marketQuery, setMarketQuery] = useState('');

  // Gun build filter
  const [gunFilter, setGunFilter] = useState<'全部' | GunBuildCode['playstyle']>('全部');

  // Craft timer form
  const [timerBench, setTimerBench] = useState('工作台');
  const [timerItem, setTimerItem] = useState('5.56 M995 金弹');
  const [timerMinutes, setTimerMinutes] = useState(360);
  const [nowTs, setNowTs] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const copyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`已复制：${label}`);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onNotify('复制失败，请手动选中复制');
    }
  };

  const handleCopyAllPasswords = () => {
    if (!passwordBundle) return;
    const valid = passwordBundle.entries.filter((e) => e.password);
    if (valid.length === 0) {
      onNotify('当前没有可复制的有效密码');
      return;
    }
    const text = [
      `《三角洲行动》每日密码 (${passwordBundle.date})`,
      ...valid.map((e) => `${e.mapName}：${e.password}`),
    ].join('\n');
    copyText(text, 'all-pwd', '全图今日密码');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      onNotify('请输入 4~6 位数字密码');
      return;
    }
    onSaveManualPassword(manualMap, cleaned);
    setManualCode('');
    setShowManualForm(false);
  };

  const filteredMarket = marketPrices.filter(
    (item) =>
      !marketQuery.trim() ||
      item.name.toLowerCase().includes(marketQuery.trim().toLowerCase()) ||
      item.category.includes(marketQuery.trim()),
  );

  const filteredGuns = gunBuilds.filter(
    (g) => gunFilter === '全部' || g.playstyle === gunFilter,
  );

  return (
    <div className="panel-scroll">
      <div className="subtab-pills">
        <button
          type="button"
          className={`subtab-pill ${subTab === 'passwords' ? 'active' : ''}`}
          onClick={() => setSubTab('passwords')}
        >
          每日密码
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'maps' ? 'active' : ''}`}
          onClick={() => setSubTab('maps')}
        >
          地图钥匙房
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'market' ? 'active' : ''}`}
          onClick={() => setSubTab('market')}
        >
          物价行情
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'blacksite' ? 'active' : ''}`}
          onClick={() => setSubTab('blacksite')}
        >
          特勤处利润
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'guns' ? 'active' : ''}`}
          onClick={() => setSubTab('guns')}
        >
          改枪码
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'timers' ? 'active' : ''}`}
          onClick={() => setSubTab('timers')}
        >
          收菜提醒 ({craftTimers.length})
        </button>
        <button
          type="button"
          className={`subtab-pill ${subTab === 'events' ? 'active' : ''}`}
          onClick={() => setSubTab('events')}
        >
          公告
        </button>
      </div>

      {/* ==================== F-20 Daily Passwords ==================== */}
      {subTab === 'passwords' && (
        <>
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <KeyRound size={14} color="var(--accent-teal)" />
                <span>今日各地图密码门</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowManualForm((v) => !v)}
                  title="多源失效时可人工录入兜底"
                >
                  <Edit3 size={12} />
                  人工录入
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleCopyAllPasswords}
                >
                  {copiedKey === 'all-pwd' ? <Check size={12} /> : <Copy size={12} />}
                  全部复制
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isFetchingPasswords}
                  onClick={onRefreshPasswords}
                >
                  <RefreshCw size={12} />
                  {isFetchingPasswords ? '破译中' : '刷新'}
                </button>
              </div>
            </div>

            {showManualForm && (
              <form
                onSubmit={handleManualSubmit}
                style={{
                  display: 'flex',
                  gap: 6,
                  marginBottom: 10,
                  padding: 9,
                  borderRadius: 9,
                  background: 'rgba(13, 18, 24, 0.7)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <select
                  className="select"
                  style={{ width: 130 }}
                  value={manualMap}
                  onChange={(e) => setManualMap(e.target.value)}
                >
                  {DELTA_MAPS.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input
                  className="input mono"
                  placeholder="4位数字密码"
                  maxLength={6}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.replace(/\D/g, ''))}
                />
                <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>
                  保存
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ flexShrink: 0 }}
                  onClick={onClearManualPasswords}
                  title="清空人工录入恢复自动拉取"
                >
                  重置
                </button>
              </form>
            )}

            {passwordBundle?.notice && (
              <div
                style={{
                  marginBottom: 10,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'var(--accent-amber-dim)',
                  color: '#fef08a',
                  fontSize: 11.5,
                  lineHeight: 1.55,
                }}
              >
                {passwordBundle.notice}
              </div>
            )}

            <div className="password-grid">
              {(passwordBundle?.entries || []).map((entry) => {
                const badgeText =
                  entry.status === 'verified'
                    ? '多源已核实'
                    : entry.status === 'manual'
                      ? '人工兜底'
                      : entry.status === 'unverified'
                        ? '待核实'
                        : '暂未更新';

                return (
                  <div key={entry.mapId} className="password-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <strong style={{ fontSize: 13.5 }}>{entry.mapName}</strong>
                        <span className={`status-badge ${entry.status}`}>{badgeText}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        {entry.sources.length > 0
                          ? `来源：${entry.sources.join(' + ')}`
                          : '暂无上游返回（严禁编造）'}
                        {entry.conflictNote ? ` · ${entry.conflictNote}` : ''}
                      </div>
                      {entry.locationHint && (
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-secondary)',
                            marginTop: 4,
                            lineHeight: 1.45,
                          }}
                        >
                          门位：{entry.locationHint}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`password-code ${entry.password ? '' : 'empty'}`}>
                        {entry.password ?? '暂未更新'}
                      </span>
                      {entry.password && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '5px 8px' }}
                          onClick={() =>
                            copyText(
                              entry.password!,
                              entry.mapId,
                              `${entry.mapName} 密码 ${entry.password}`,
                            )
                          }
                        >
                          {copiedKey === entry.mapId ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {passwordBundle && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-hairline)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 6,
                  fontSize: 11,
                  color: 'var(--text-muted)',
                }}
              >
                <span>
                  同步时间：{new Date(passwordBundle.fetchedAt).toLocaleTimeString('zh-CN')} ({passwordBundle.date})
                </span>
                <span>
                  源状态：coolxi({passwordBundle.sourceHealth.coolxi}) · eleven(
                  {passwordBundle.sourceHealth.eleven}) · tmini({passwordBundle.sourceHealth.tmini})
                </span>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== F-21 Market Prices ==================== */}
      {subTab === 'market' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <TrendingUp size={14} color="var(--accent-teal)" />
              <span>交易行热门物价与大红藏品</span>
            </div>
            <span className="section-meta">单位：哈夫币</span>
          </div>

          <div style={{ position: 'relative', marginBottom: 10 }}>
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 30 }}
              placeholder="搜物品名，例如：非洲之心、显卡、M995、房卡…"
              value={marketQuery}
              onChange={(e) => setMarketQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredMarket.map((item) => (
              <div key={item.id} className="list-item">
                <div className="list-item-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className={`status-badge ${
                        item.tier === 'red' ? 'red' : item.tier === 'gold' ? 'unverified' : 'manual'
                      }`}
                    >
                      {item.category}
                    </span>
                    <strong style={{ fontSize: 13 }}>{item.name}</strong>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {typeof item.price === 'number' ? (
                      <>
                        <div className="price-value">{formatHafni(item.price)}</div>
                        <div
                          style={{
                            fontSize: 10.5,
                            color:
                              typeof item.changePct !== 'number'
                                ? 'var(--text-muted)'
                                : item.changePct >= 0
                                  ? '#86efac'
                                  : '#fca5a5',
                          }}
                        >
                          {typeof item.changePct !== 'number'
                            ? '暂无涨跌数据'
                            : item.changePct >= 0
                              ? `+${item.changePct}%`
                              : `${item.changePct}%`}
                        </div>
                      </>
                    ) : (
                      <div className="price-value" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        实时查询
                      </div>
                    )}
                  </div>
                </div>
                {item.note && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.note}</div>
                )}
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  来源：{item.source} · {item.updatedAt}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== F-22 Black Site Crafting Profits ==================== */}
      {subTab === 'blacksite' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Hammer size={14} color="var(--accent-teal)" />
              <span>特勤处制造台利润排行</span>
            </div>
            <span className="section-meta">无需登录游戏账号</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...blackSiteProfits]
              .sort((a, b) => b.profitPerHour - a.profitPerHour)
              .map((bench) => (
                <div key={bench.benchId} className="list-item">
                  <div className="list-item-row">
                    <div>
                      <span className="status-badge manual" style={{ marginRight: 6 }}>
                        {bench.benchName}
                      </span>
                      <strong style={{ fontSize: 13 }}>{bench.itemName}</strong>
                    </div>
                    <span className="price-value" style={{ color: '#86efac' }}>
                      +{formatHafni(bench.totalProfit)}
                    </span>
                  </div>
                  <div className="list-item-row" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>
                      时薪约 {formatHafni(bench.profitPerHour)}/时 · 约 {Math.round(bench.craftMinutes / 60)} 小时 · 来源：{bench.source}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => {
                        onAddCraftTimer(bench.benchName, bench.itemName, bench.craftMinutes);
                        setSubTab('timers');
                      }}
                    >
                      <Bell size={11} />
                      记收菜
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ==================== F-23 Gun Build Codes ==================== */}
      {subTab === 'guns' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Crosshair size={14} color="var(--accent-teal)" />
              <span>热门改枪方案与一键复制码</span>
            </div>
          </div>

          <div className="subtab-pills" style={{ marginBottom: 10 }}>
            {(['全部', '猛攻', '跑刀性价比', '架点狙击'] as const).map((tag) => (
              <button
                key={tag}
                type="button"
                className={`subtab-pill ${gunFilter === tag ? 'active' : ''}`}
                onClick={() => setGunFilter(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {filteredGuns.map((build) => (
              <div key={build.id} className="list-item">
                <div className="list-item-row">
                  <div>
                    <strong style={{ fontSize: 13 }}>{build.weapon}</strong>
                    <span className="status-badge manual" style={{ marginLeft: 7 }}>
                      {build.playstyle}
                    </span>
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{build.budget}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>{build.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{build.notes}</div>
                <div className="gun-code-box">
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {build.code}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '3px 9px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => copyText(build.code, build.id, `${build.weapon} 配装提示`)}
                  >
                    {copiedKey === build.id ? <Check size={11} /> : <Copy size={11} />}
                    复制
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== F-25 Craft Timers (收菜提醒) ==================== */}
      {subTab === 'timers' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Clock size={14} color="var(--accent-teal)" />
              <span>特勤处收菜倒计时提醒</span>
            </div>
            <span className="section-meta">纯本地计时，不登录账号</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!timerItem.trim()) return;
              onAddCraftTimer(timerBench, timerItem.trim(), Math.max(1, Number(timerMinutes) || 60));
              setTimerItem('');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}
          >
            <div className="field-inline">
              <select
                className="select"
                value={timerBench}
                onChange={(e) => setTimerBench(e.target.value)}
              >
                <option value="工作台">工作台</option>
                <option value="技术中心">技术中心</option>
                <option value="制药台">制药台</option>
                <option value="防具台">防具台</option>
              </select>
              <input
                type="number"
                min={1}
                max={2880}
                className="input mono"
                value={timerMinutes}
                onChange={(e) => setTimerMinutes(Number(e.target.value))}
                placeholder="时长（分钟）"
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                value={timerItem}
                onChange={(e) => setTimerItem(e.target.value)}
                placeholder="输入正在制造的产物名称，例如：5.56 M995 金弹"
              />
              <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>
                <Plus size={13} />
                添加提醒
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 11, padding: '3px 8px' }}
                onClick={() => onAddCraftTimer('工作台', '快速演示收菜（10秒测试）', 10 / 60)}
              >
                ⚡ 添加 10 秒演示提醒（立刻看小麦播报）
              </button>
            </div>
          </form>

          {craftTimers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '18px 8px', fontSize: 12, color: 'var(--text-muted)' }}>
              还没有登记特勤处制造倒计时，下单后记一笔，到点小麦自动喊你收菜！
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {craftTimers.map((t) => {
                const done = nowTs >= t.endsAt;
                return (
                  <div key={t.id} className="list-item">
                    <div className="list-item-row">
                      <div>
                        <span className={`status-badge ${done ? 'verified' : 'manual'}`} style={{ marginRight: 6 }}>
                          {t.benchName}
                        </span>
                        <strong style={{ fontSize: 13 }}>{t.itemName}</strong>
                      </div>
                      <button
                        type="button"
                        className="icon-mini-btn"
                        title="删除提醒"
                        onClick={() => onDeleteCraftTimer(t.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="list-item-row" style={{ fontSize: 12 }}>
                      <span
                        className="mono"
                        style={{ color: done ? '#86efac' : 'var(--accent-teal-text)', fontWeight: 700 }}
                      >
                        {formatRemaining(t.endsAt, nowTs)}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        预计完成：{new Date(t.endsAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== F-26 Maps & Key Rooms Knowledge Base ==================== */}
      {subTab === 'maps' && (() => {
        const activeMap =
          MAP_INTEL_GUIDES.find((m) => m.mapId === selectedMapId) ?? MAP_INTEL_GUIDES[0];
        return (
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <MapIcon size={14} color="var(--accent-teal)" />
                <span>全 6 图钥匙房与撤离点速查 (F-26)</span>
              </div>
            </div>

            <div className="subtab-pills" style={{ marginBottom: 10 }}>
              {MAP_INTEL_GUIDES.map((m) => (
                <button
                  key={m.mapId}
                  type="button"
                  className={`subtab-pill ${selectedMapId === m.mapId ? 'active' : ''}`}
                  onClick={() => setSelectedMapId(m.mapId)}
                >
                  {m.mapName}
                </button>
              ))}
            </div>

            <div
              className="list-item"
              style={{ marginBottom: 10, borderColor: 'rgba(45, 212, 191, 0.28)' }}
            >
              <div className="list-item-row">
                <strong style={{ fontSize: 13.5, color: 'var(--accent-teal-text)' }}>
                  {activeMap.mapName}
                </strong>
                <span className="status-badge manual">{activeMap.difficulty}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                战备门槛：{activeMap.gearThresholds}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: '#99f6e4',
                  background: 'rgba(45, 212, 191, 0.08)',
                  padding: '6px 8px',
                  borderRadius: 7,
                  lineHeight: 1.5,
                }}
              >
                小麦专属干员贴士：{activeMap.hackclawTip}
              </div>
            </div>

            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>
              高价值钥匙房推荐
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
              {activeMap.keyRooms.map((room) => (
                <div key={room.name} className="list-item">
                  <div className="list-item-row">
                    <strong style={{ fontSize: 12.5 }}>{room.name}</strong>
                    <span
                      className={`status-badge ${
                        room.tier === 'S' ? 'red' : room.tier === 'A' ? 'unverified' : 'unavailable'
                      }`}
                    >
                      {room.tier} 级推荐
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                    产出：{room.lootHighlight}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{room.tip}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>
              撤离点条件与风险
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {activeMap.extractions.map((ext) => (
                <div key={ext.name} className="list-item">
                  <div className="list-item-row">
                    <strong style={{ fontSize: 12.5 }}>{ext.name}</strong>
                    <span
                      className={`status-badge ${
                        ext.risk === '高' ? 'red' : ext.risk === '中' ? 'unverified' : 'verified'
                      }`}
                    >
                      风险：{ext.risk}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {ext.condition}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ==================== F-24 Announcements ==================== */}
      {subTab === 'events' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Megaphone size={14} color="var(--accent-teal)" />
              <span>版本活动与安全公告</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {GAME_ANNOUNCEMENTS.map((ann) => (
              <div key={ann.id} className="list-item">
                <div className="list-item-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`status-badge ${ann.tag === '新赛季' ? 'verified' : 'manual'}`}>
                      {ann.tag}
                    </span>
                    <strong style={{ fontSize: 13 }}>{ann.title}</strong>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ann.date}</span>
                </div>
                <p style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                  {ann.summary}
                </p>
                <div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: '4px 9px' }}
                    onClick={() => onTriggerSeasonEvent(ann)}
                  >
                    让小麦播报此情报（拆箱动作）
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
