import React, { useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  Heart,
  MessageCircleQuestion,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  BattleHistoryDay,
  BondProgress,
  DailyBattleMemory,
  LongTermMemoryNote,
  SlangEntry,
  UnknownSlangCandidate,
} from '@shared/types';
import { getBondTier } from '../data/bond';

interface SlangPanelProps {
  slangDictionary: SlangEntry[];
  battleMemory: DailyBattleMemory;
  battleHistory: BattleHistoryDay[];
  bondProgress: BondProgress;
  longTermNotes: LongTermMemoryNote[];
  unknownSlangQueue: UnknownSlangCandidate[];
  onPetHeadpat: () => void;
  onAskExplain: (term: string) => void;
  onAddCustomSlang: (entry: Omit<SlangEntry, 'id' | 'isCustom'>) => void;
  onDismissUnknownSlang: (term: string) => void;
  onAddLongTermNote: (content: string) => void;
  onDeleteLongTermNote: (id: string) => void;
  onResetBattleMemory: () => void;
}

export const SlangPanel: React.FC<SlangPanelProps> = ({
  slangDictionary,
  battleMemory,
  battleHistory,
  bondProgress,
  longTermNotes,
  unknownSlangQueue,
  onPetHeadpat,
  onAskExplain,
  onAddCustomSlang,
  onDismissUnknownSlang,
  onAddLongTermNote,
  onDeleteLongTermNote,
  onResetBattleMemory,
}) => {
  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<string>('全部');
  const [showAdd, setShowAdd] = useState(false);

  const [newTerm, setNewTerm] = useState('');
  const [newSynonyms, setNewSynonyms] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newMemoryNote, setNewMemoryNote] = useState('');

  const { tier, progressPct, xpToNext } = getBondTier(bondProgress.xp);
  const tones = ['全部', '自嘲', '调侃', '鼓励', '庆祝', '吐槽', '安慰', '中性'];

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
      {/* F-06 Free Companion Bond System */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Heart size={14} color="#fb7185" />
            <span>亲密度羁绊（F-06 · 纯免费）</span>
            <span className="status-badge manual">
              Lv.{tier.level} {tier.title}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '4px 9px', fontSize: 11 }}
            onClick={onPetHeadpat}
          >
            <Sparkles size={11} />
            摸摸头 +3
          </button>
        </div>

        <div
          style={{
            height: 7,
            borderRadius: 999,
            background: 'rgba(148, 163, 184, 0.16)',
            overflow: 'hidden',
            marginBottom: 7,
          }}
        >
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #2dd4bf, #fb7185)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11,
            color: 'var(--text-secondary)',
            marginBottom: 4,
          }}
        >
          <span>
            当前经验 <strong className="mono">{bondProgress.xp}</strong> XP
            {xpToNext > 0 ? `（距下一级还差 ${xpToNext} XP）` : '（已满级！）'}
          </span>
          <span>
            互动 {bondProgress.totalInteractions} 次 · 陪伴 {bondProgress.companionMinutes} 分钟
          </span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          当前特权：{tier.perk}
        </div>
      </div>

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

      {/* F-16 Long-Term Learned Memory */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Brain size={14} color="var(--accent-teal)" />
            <span>长期记忆档案（F-16 · 仅存本机）</span>
          </div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          在聊天里说“以后叫我XX”、“我主玩航天基地”、“最近爱用K416”时会自动记住，也可手动补充。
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
