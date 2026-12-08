import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  MessageCircleQuestion,
  Mic2,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BattleHistoryDay,
  DailyBattleMemory,
  LongTermMemoryNote,
  SlangEntry,
  StreamerQuoteEntry,
  StructuredMatchRecord,
  UnknownSlangCandidate,
} from '@shared/types';
import { computeMapPerformanceStats } from '../data/memory';
import { renderQuoteDelivery } from '../data/streamerQuotes';

interface SlangPanelProps {
  slangDictionary: SlangEntry[];
  streamerQuotes: StreamerQuoteEntry[];
  userTitle: string;
  enableStreamerQuotes: boolean;
  battleMemory: DailyBattleMemory;
  battleHistory: BattleHistoryDay[];
  matchArchive?: StructuredMatchRecord[];
  longTermNotes: LongTermMemoryNote[];
  unknownSlangQueue: UnknownSlangCandidate[];
  onAskExplain: (term: string) => void;
  onAddCustomSlang: (entry: Omit<SlangEntry, 'id' | 'isCustom'>) => void;
  onToggleStreamerQuotes: (enabled: boolean) => void;
  onPerformStreamerQuote: (entry: StreamerQuoteEntry) => void;
  onAskExplainQuote: (entry: StreamerQuoteEntry) => void;
  onAddCustomQuote: (entry: Omit<StreamerQuoteEntry, 'id' | 'isCustom'>) => void;
  onDeleteCustomQuote: (id: string) => void;
  onDismissUnknownSlang: (term: string) => void;
  onAddLongTermNote: (content: string) => void;
  onDeleteLongTermNote: (id: string) => void;
  onResetBattleMemory: () => void;
}

export const SlangPanel: React.FC<SlangPanelProps> = ({
  slangDictionary,
  streamerQuotes,
  userTitle,
  enableStreamerQuotes,
  battleMemory,
  battleHistory,
  matchArchive = [],
  longTermNotes,
  unknownSlangQueue,
  onAskExplain,
  onAddCustomSlang,
  onToggleStreamerQuotes,
  onPerformStreamerQuote,
  onAskExplainQuote,
  onAddCustomQuote,
  onDeleteCustomQuote,
  onDismissUnknownSlang,
  onAddLongTermNote,
  onDeleteLongTermNote,
  onResetBattleMemory,
}) => {
  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<string>('全部');
  const [showAdd, setShowAdd] = useState(false);

  // Streamer quotes state
  const [quoteQuery, setQuoteQuery] = useState('');
  const [streamerFilter, setStreamerFilter] = useState<string>('全部');
  const [showAddQuote, setShowAddQuote] = useState(false);
  const [newQuoteStreamer, setNewQuoteStreamer] = useState('');
  const [newQuoteLine, setNewQuoteLine] = useState('');
  const [newQuoteSituation, setNewQuoteSituation] = useState('');
  const [newQuoteKeywords, setNewQuoteKeywords] = useState('');
  const [newQuoteDelivery, setNewQuoteDelivery] = useState('');
  const [newQuoteOrigin, setNewQuoteOrigin] = useState('');

  const [newTerm, setNewTerm] = useState('');
  const [newSynonyms, setNewSynonyms] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newMemoryNote, setNewMemoryNote] = useState('');

  const tones = ['全部', '自嘲', '调侃', '鼓励', '庆祝', '吐槽', '安慰', '中性'];

  const streamerTabs = useMemo(() => {
    const names = Array.from(new Set(streamerQuotes.map((q) => q.streamer)));
    const hasCustom = streamerQuotes.some((q) => q.isCustom);
    return ['全部', ...names, ...(hasCustom ? ['自定义'] : [])];
  }, [streamerQuotes]);

  const filteredQuotes = streamerQuotes.filter((entry) => {
    const matchesStreamer =
      streamerFilter === '全部' ||
      (streamerFilter === '自定义' ? Boolean(entry.isCustom) : entry.streamer === streamerFilter);
    const q = quoteQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      entry.streamer.toLowerCase().includes(q) ||
      (entry.streamerAliases || []).some((a) => a.toLowerCase().includes(q)) ||
      entry.quote.toLowerCase().includes(q) ||
      entry.triggerSituation.toLowerCase().includes(q) ||
      entry.origin.toLowerCase().includes(q) ||
      entry.triggerKeywords.some((k) => k.toLowerCase().includes(q));
    return matchesStreamer && matchesQ;
  });

  const handleAddQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuoteStreamer.trim() || !newQuoteLine.trim()) return;
    const quoteText = newQuoteLine.trim();
    const streamerName = newQuoteStreamer.trim();
    const keywords = newQuoteKeywords
      .split(/[,，、\s]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    onAddCustomQuote({
      streamer: streamerName,
      quote: quoteText,
      triggerSituation: newQuoteSituation.trim() || '日常开黑整活时',
      triggerKeywords: keywords.length > 0 ? keywords : [quoteText.slice(0, 6)],
      hackclawDelivery:
        newQuoteDelivery.trim() ||
        `{title}，${streamerName}经典台词走起——「${quoteText}」！这波节目效果直接拉满！`,
      origin: newQuoteOrigin.trim() || `由玩家补充收录的「${streamerName}」三角洲名台词。`,
      sceneTags: ['extract_success', 'red_loot'],
      emotion: 'excited',
      actionId: 'cheer_coins',
    });
    setNewQuoteStreamer('');
    setNewQuoteLine('');
    setNewQuoteSituation('');
    setNewQuoteKeywords('');
    setNewQuoteDelivery('');
    setNewQuoteOrigin('');
    setShowAddQuote(false);
  };

  const handleRandomQuote = () => {
    const pool = filteredQuotes.length > 0 ? filteredQuotes : streamerQuotes;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    onPerformStreamerQuote(picked);
  };

  const filtered = slangDictionary.filter((s) => {
    const matchesTone = toneFilter === '全部' || s.tone === toneFilter;
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      s.term.toLowerCase().includes(q) ||
      s.meaning.toLowerCase().includes(q) ||
      s.synonyms.some((syn) => syn.toLowerCase().includes(q));
    return matchesTone && matchesQ;
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim() || !newMeaning.trim()) return;
    onAddCustomSlang({
      term: newTerm.trim(),
      synonyms: newSynonyms
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      meaning: newMeaning.trim(),
      usage: '用户自定义补充词条',
      tone: '调侃',
      sceneTags: ['greeting'],
      example: newExample.trim() || `今天遇到 ${newTerm.trim()} 啦！`,
      sensitivity: 'safe',
    });
    onDismissUnknownSlang(newTerm.trim());
    setNewTerm('');
    setNewSynonyms('');
    setNewMeaning('');
    setNewExample('');
    setShowAdd(false);
  };

  const handleReviewCandidate = (term: string) => {
    setNewTerm(term);
    setNewMeaning('');
    setNewExample(`今天刷到「${term}」这个黑话！`);
    setShowAdd(true);
  };

  const maxDayTotal = Math.max(
    1,
    ...battleHistory.map((d) => d.extractions + d.deaths),
  );

  return (
    <div className="panel-scroll">
      {/* F-15 Today's Battle Memory + F-16 7-Day Trend */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Trophy size={14} color="var(--accent-teal)" />
            <span>战况记忆与近 7 天趋势 ({battleMemory.date})</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={onResetBattleMemory}
          >
            <RotateCcw size={11} />
            清空今日
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 8,
            textAlign: 'center',
          }}
        >
          <div className="list-item" style={{ padding: '8px 6px' }}>
            <span className="mono" style={{ fontSize: 17, fontWeight: 700, color: '#86efac' }}>
              {battleMemory.extractions}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>撤离成功</span>
          </div>
          <div className="list-item" style={{ padding: '8px 6px' }}>
            <span className="mono" style={{ fontSize: 17, fontWeight: 700, color: '#fca5a5' }}>
              {battleMemory.redLoots}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>出大红</span>
          </div>
          <div className="list-item" style={{ padding: '8px 6px' }}>
            <span className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
              {battleMemory.deaths}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>阵亡</span>
          </div>
          <div className="list-item" style={{ padding: '8px 6px' }}>
            <span
              className="mono"
              style={{
                fontSize: 17,
                fontWeight: 700,
                color: battleMemory.consecutiveDeaths >= 3 ? '#fde047' : 'var(--text-secondary)',
              }}
            >
              {battleMemory.consecutiveDeaths}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>当前连倒</span>
          </div>
        </div>

        {battleHistory.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
              近 {battleHistory.length} 天出战走势（绿=撤离 · 红=出大红 · 灰=阵亡）
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {battleHistory.map((day) => {
                const extPct = Math.round((day.extractions / maxDayTotal) * 100);
                const kiaPct = Math.round((day.deaths / maxDayTotal) * 100);
                return (
                  <div
                    key={day.date}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '64px 1fr 78px',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11,
                    }}
                  >
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>
                      {day.date.slice(5)}
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        height: 8,
                        borderRadius: 4,
                        overflow: 'hidden',
                        background: 'rgba(148, 163, 184, 0.12)',
                      }}
                    >
                      <div style={{ width: `${extPct}%`, background: '#4ade80' }} />
                      <div style={{ width: `${kiaPct}%`, background: '#64748b' }} />
                    </div>
                    <span className="mono" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                      撤{day.extractions} 死{day.deaths}
                      {day.redLoots > 0 ? ` 红${day.redLoots}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Per-map Performance & Structured Match Archive */}
      {matchArchive.length > 0 && (() => {
        const mapStats = computeMapPerformanceStats(matchArchive).filter(
          (s) => s.mapName !== '未标注地图',
        );
        const recentRaids = matchArchive.slice(0, 4);
        return (
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <span>各图胜率 & 结构化战报档案（最近 {matchArchive.length} 局）</span>
              </div>
            </div>

            {mapStats.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {mapStats.slice(0, 4).map((stat) => (
                  <div
                    key={stat.mapName}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.07)',
                      fontSize: 11,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 3,
                      }}
                    >
                      <strong style={{ color: 'var(--text-main)' }}>{stat.mapName}</strong>
                      <span style={{ color: 'var(--accent-teal)', fontWeight: 600 }}>
                        撤离率 {stat.winRatePct}%（{stat.extractions}/{stat.total}局）
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 10, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {stat.avgLootValue !== null && stat.avgLootValue > 0 && (
                        <span>局均带出 {(stat.avgLootValue / 10000).toFixed(1)}万</span>
                      )}
                      {stat.topCauses.length > 0 && (
                        <span>主因：{stat.topCauses.join(' / ')}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {recentRaids.map((raid) => {
                const outcomeLabel =
                  raid.outcome === 'red_loot'
                    ? '摸大红'
                    : raid.outcome === 'extract_success'
                      ? '撤离'
                      : raid.outcome === 'kia'
                        ? '丢包'
                        : '战损';
                const outcomeColor =
                  raid.outcome === 'red_loot'
                    ? '#f59e0b'
                    : raid.outcome === 'extract_success'
                      ? 'var(--accent-teal)'
                      : '#ef4444';
                return (
                  <div
                    key={raid.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11,
                      padding: '4px 6px',
                      borderRadius: 5,
                      background: 'rgba(0,0,0,0.18)',
                    }}
                  >
                    <span style={{ color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <span style={{ color: outcomeColor, fontWeight: 600, marginRight: 6 }}>
                        [{outcomeLabel}]
                      </span>
                      {raid.mapName || '未标注地图'}
                      {raid.redLootItem ? ` · ${raid.redLootItem}` : ''}
                      {raid.causeOfDeath ? ` · ${raid.causeOfDeath}` : ''}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 10, flexShrink: 0 }}>
                      {typeof raid.lootValue === 'number' && raid.lootValue > 0
                        ? `${Math.round(raid.lootValue / 10000)}万`
                        : ''}
                      {typeof raid.kills === 'number' && raid.kills > 0
                        ? `${raid.lootValue ? ' · ' : ''}${raid.kills}杀`
                        : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* F-16 Long-Term Learned Memory */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Brain size={14} color="var(--accent-teal)" />
            <span>长期记忆档案（F-16 · 仅存本机）</span>
          </div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          在聊天里说“以后叫我XX”、“我主玩航天基地”、“最近爱用K416”时会立刻记住；对局结算或连续互动后 AI 也会自动沉淀你的打法与战绩习惯。
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newMemoryNote.trim()) return;
            onAddLongTermNote(newMemoryNote.trim());
            setNewMemoryNote('');
          }}
          style={{ display: 'flex', gap: 6, marginBottom: 8 }}
        >
          <input
            className="input"
            placeholder="补充一条习惯（如：周末晚上常双排打机密巴克什）"
            value={newMemoryNote}
            onChange={(e) => setNewMemoryNote(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>
            记住
          </button>
        </form>

        {longTermNotes.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            暂无自动提炼的长期记忆笔记。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {longTermNotes.map((note) => (
              <div
                key={note.id}
                className="list-item"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 9px',
                }}
              >
                <span style={{ fontSize: 12 }}>{note.content}</span>
                <button
                  type="button"
                  className="icon-mini-btn"
                  onClick={() => onDeleteLongTermNote(note.id)}
                  title="删除该条记忆"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* F-34 Unknown Slang Review Queue */}
      {unknownSlangQueue.length > 0 && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Sparkles size={14} color="#fde047" />
              <span>待审核新黑话队列 (F-34 · {unknownSlangQueue.length})</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {unknownSlangQueue.map((item) => (
              <div key={item.term} className="list-item" style={{ padding: '7px 9px' }}>
                <div className="list-item-row">
                  <strong style={{ color: '#fde047', fontSize: 12.5 }}>{item.term}</strong>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                      onClick={() => handleReviewCandidate(item.term)}
                    >
                      <Check size={11} />
                      审核入库
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                      onClick={() => onDismissUnknownSlang(item.term)}
                    >
                      <X size={11} />
                    </button>
                  </div>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  触发原句：“{item.sampleQuery}” · 出现 {item.count} 次
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delta Force Streamer Catchphrases & Viral Meme Quotes */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Mic2 size={14} color="#facc15" />
            <span>主播名台词 &amp; 整活语录 ({streamerQuotes.length} 条)</span>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={handleRandomQuote}
              title="随机让小麦喊一句三角洲主播名台词"
            >
              <Shuffle size={11} />
              随机整一句
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => setShowAddQuote((v) => !v)}
            >
              <Plus size={12} />
              补充台词
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 8,
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <span>聊天提到触发词（如“摸出金图纸”“花来”“大沙匕”）时小麦会自动接梗</span>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              cursor: 'pointer',
              color: enableStreamerQuotes ? 'var(--accent-teal-text)' : 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            <input
              type="checkbox"
              checked={enableStreamerQuotes}
              onChange={(e) => onToggleStreamerQuotes(e.target.checked)}
            />
            自动接梗
          </label>
        </div>

        {showAddQuote && (
          <form
            onSubmit={handleAddQuoteSubmit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              marginBottom: 10,
              padding: 10,
              borderRadius: 9,
              background: 'rgba(13, 18, 24, 0.72)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="field-inline">
              <input
                className="input"
                placeholder="主播/出处（如：杨齐家）"
                value={newQuoteStreamer}
                onChange={(e) => setNewQuoteStreamer(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="标志性台词（如：金图纸一个宝贝～）"
                value={newQuoteLine}
                onChange={(e) => setNewQuoteLine(e.target.value)}
                required
              />
            </div>
            <div className="field-inline">
              <input
                className="input"
                placeholder="触发情境（如：摸出金图纸时）"
                value={newQuoteSituation}
                onChange={(e) => setNewQuoteSituation(e.target.value)}
              />
              <input
                className="input"
                placeholder="触发关键词（逗号分隔，如：金图纸,出金）"
                value={newQuoteKeywords}
                onChange={(e) => setNewQuoteKeywords(e.target.value)}
              />
            </div>
            <input
              className="input"
              placeholder="小麦演绎台词（可选，支持 {title} 称呼占位符）"
              value={newQuoteDelivery}
              onChange={(e) => setNewQuoteDelivery(e.target.value)}
            />
            <input
              className="input"
              placeholder="梗出处/背景说明（可选）"
              value={newQuoteOrigin}
              onChange={(e) => setNewQuoteOrigin(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddQuote(false)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary">
                收录台词
              </button>
            </div>
          </form>
        )}

        <div style={{ position: 'relative', marginBottom: 8 }}>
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
            placeholder="搜索主播、名台词或触发情境，如：杨齐家、金图纸、花来、大沙匕、堵桥…"
            value={quoteQuery}
            onChange={(e) => setQuoteQuery(e.target.value)}
          />
        </div>

        <div className="subtab-pills" style={{ marginBottom: 10 }}>
          {streamerTabs.map((st) => (
            <button
              key={st}
              type="button"
              className={`subtab-pill ${streamerFilter === st ? 'active' : ''}`}
              onClick={() => setStreamerFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredQuotes.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              没有搜到匹配的主播名台词，点右上角「补充台词」就能自己加一条～
            </div>
          ) : (
            filteredQuotes.map((entry) => (
              <div key={entry.id} className="list-item">
                <div className="list-item-row" style={{ alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 13, color: '#fde047' }}>「{entry.quote}」</strong>
                    <span className="status-badge verified">{entry.streamer}</span>
                    {entry.isCustom && <span className="status-badge manual">自定义</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => onPerformStreamerQuote(entry)}
                      title="让小麦立刻配合表情动作喊出这句台词"
                    >
                      <Volume2 size={11} />
                      让小麦喊
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                      onClick={() => onAskExplainQuote(entry)}
                      title="在聊天里让小麦科普这句台词的出处"
                    >
                      <MessageCircleQuestion size={12} />
                    </button>
                    {entry.isCustom && (
                      <button
                        type="button"
                        className="icon-mini-btn"
                        onClick={() => onDeleteCustomQuote(entry.id)}
                        title="删除该条自定义台词"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--accent-teal-text)' }}>
                  触发情境：{entry.triggerSituation}
                </div>
                <div style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  {entry.origin}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  小麦演绎：“{renderQuoteDelivery(entry, userTitle)}”
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* F-30 ~ F-34 Structured Slang Dictionary */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <BookOpen size={14} color="var(--accent-teal)" />
            <span>三角洲黑话词典 ({slangDictionary.length} 词条)</span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() => setShowAdd((v) => !v)}
          >
            <Plus size={12} />
            补充新梗
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddSubmit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              marginBottom: 10,
              padding: 10,
              borderRadius: 9,
              background: 'rgba(13, 18, 24, 0.72)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="field-inline">
              <input
                className="input"
                placeholder="黑话词条（如：总裁室）"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="同义词（逗号分隔）"
                value={newSynonyms}
                onChange={(e) => setNewSynonyms(e.target.value)}
              />
            </div>
            <input
              className="input"
              placeholder="通俗释义"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              required
            />
            <input
              className="input"
              placeholder="示例台词（可选）"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary">
                入库保存
              </button>
            </div>
          </form>
        )}

        <div style={{ position: 'relative', marginBottom: 8 }}>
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
            placeholder="搜索黑话或释义，例如：卡战备、鼠鼠、老六、丢包撤…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="subtab-pills" style={{ marginBottom: 10 }}>
          {tones.map((t) => (
            <button
              key={t}
              type="button"
              className={`subtab-pill ${toneFilter === t ? 'active' : ''}`}
              onClick={() => setToneFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((entry) => (
            <div key={entry.id} className="list-item">
              <div className="list-item-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13.5, color: 'var(--accent-teal-text)' }}>
                    {entry.term}
                  </strong>
                  <span className="status-badge unavailable">{entry.tone}</span>
                  {entry.isCustom && <span className="status-badge manual">自定义</span>}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => onAskExplain(entry.term.split('/')[0].trim())}
                >
                  <MessageCircleQuestion size={12} />
                  让小麦科普
                </button>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                {entry.meaning}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                例句：“{entry.example}”
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
