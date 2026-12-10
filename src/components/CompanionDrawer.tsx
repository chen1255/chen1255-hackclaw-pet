import React from 'react';
import { BookOpen, KeyRound, MessageSquare, Settings, X } from 'lucide-react';
import { QWEN_VOICE_PROFILES, buildQwenProfileSwitchPatch, hasActiveQwenEnvKey } from '@shared/qwenProfile';
import type {
  BattleHistoryDay,
  BlackSiteProfit,
  ChatMessage,
  CraftTimer,
  DailyBattleMemory,
  DailyPasswordBundle,
  EnvKeyStatus,
  GameAnnouncement,
  GunBuildCode,
  LongTermMemoryNote,
  MarketItemPrice,
  QwenVoiceProfileId,
  SlangEntry,
  StreamerQuoteEntry,
  StructuredMatchRecord,
  UnknownSlangCandidate,
  UserSettings,
} from '@shared/types';
import { ChatPanel } from './ChatPanel';
import { IntelPanel } from './IntelPanel';
import { SlangPanel } from './SlangPanel';
import { SettingsPanel } from './SettingsPanel';

export type DrawerTab = 'chat' | 'intel' | 'slang' | 'settings';

interface CompanionDrawerProps {
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  onClose: () => void;

  // Data props
  messages: ChatMessage[];
  battleMemory: DailyBattleMemory;
  battleHistory: BattleHistoryDay[];
  matchArchive?: StructuredMatchRecord[];
  longTermNotes: LongTermMemoryNote[];
  unknownSlangQueue: UnknownSlangCandidate[];
  settings: UserSettings;
  envKeyStatus: EnvKeyStatus;
  isSending: boolean;
  isCapturingScreen?: boolean;
  liveWatchEnabled?: boolean;
  combatQuietActive?: boolean;
  handsFreeEnabled?: boolean;
  handsFreeStatus?: 'off' | 'listening' | 'hearing' | 'transcribing';
  streamingText: string | null;
  prewarmState?: { running: boolean; done: number; total: number; summary?: string };
  dailyMessageCount: number;
  passwordBundle: DailyPasswordBundle | null;
  isFetchingPasswords: boolean;
  marketPrices: MarketItemPrice[];
  blackSiteProfits: BlackSiteProfit[];
  gunBuilds: GunBuildCode[];
  craftTimers: CraftTimer[];
  slangDictionary: SlangEntry[];
  streamerQuotes: StreamerQuoteEntry[];

  // Handlers
  onSendMessage: (text: string, imageDataUrl?: string) => void;
  onBattleReport: (type: 'extract_success' | 'red_loot' | 'kia' | 'heavy_loss') => void;
  onCaptureScreenReact: () => void;
  onToggleLiveWatch: () => void;
  onToggleHandsFreeVoice?: () => void;
  onReplayMessageVoice: (msg: ChatMessage) => void;
  onRefreshPasswords: () => void;
  onSaveManualPassword: (mapName: string, password: string) => void;
  onClearManualPasswords: () => void;
  onAddCraftTimer: (benchName: string, itemName: string, durationMinutes: number) => void;
  onDeleteCraftTimer: (id: string) => void;
  onTriggerSeasonEvent: (ann: GameAnnouncement) => void;
  onAskExplainSlang: (term: string) => void;
  onAddCustomSlang: (entry: Omit<SlangEntry, 'id' | 'isCustom'>) => void;
  onPerformStreamerQuote: (entry: StreamerQuoteEntry) => void;
  onAskExplainQuote: (entry: StreamerQuoteEntry) => void;
  onAddCustomQuote: (entry: Omit<StreamerQuoteEntry, 'id' | 'isCustom'>) => void;
  onDeleteCustomQuote: (id: string) => void;
  onDismissUnknownSlang: (term: string) => void;
  onAddLongTermNote: (content: string) => void;
  onDeleteLongTermNote: (id: string) => void;
  onResetBattleMemory: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onTestVoice: (override?: Partial<UserSettings>) => void;
  onPrewarmVoices: () => void;
  onClearAudioCache: () => void;
  onClearAllLocalData: () => void;
  onNotify: (msg: string) => void;
}

export const CompanionDrawer: React.FC<CompanionDrawerProps> = (props) => {
  const { activeTab, onChangeTab, onClose } = props;

  const handleQuickSwitchProfile = (profile: QwenVoiceProfileId) => {
    const patch = buildQwenProfileSwitchPatch(props.settings, profile);
    props.onUpdateSettings(patch);
    const cfg = QWEN_VOICE_PROFILES[profile];
    props.onNotify(`已切至「${cfg.label}」（${patch.ttsModel || cfg.ttsModel} · ${patch.ttsVoiceId}）`);
  };

  return (
    <aside
      className="companion-drawer"
      aria-label="骇爪小麦战术助手面板"
    >
      <div className="drawer-header">
        <div className="drawer-brand">
          <div className="drawer-brand-mark">麦</div>
          <div>
            <div className="drawer-brand-title">
              <span>骇爪小麦 · 战术终端</span>
              <span className="status-badge manual">非盈利粉丝二创</span>
            </div>
            <div className="drawer-brand-sub">
              Hy4 flash 驱动 · 千问专属音色 · ACE 安全无注入
            </div>
          </div>
        </div>
        <button
          type="button"
          className="icon-mini-btn"
          style={{ width: 28, height: 28 }}
          onClick={onClose}
          title="收起助手面板"
          aria-label="收起助手面板"
        >
          <X size={16} />
        </button>
      </div>

      <nav className="drawer-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          className={`drawer-tab ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => onChangeTab('chat')}
        >
          <MessageSquare size={14} />
          <span>对话战报</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'intel'}
          className={`drawer-tab ${activeTab === 'intel' ? 'active' : ''}`}
          onClick={() => onChangeTab('intel')}
        >
          <KeyRound size={14} />
          <span>实时情报</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'slang'}
          className={`drawer-tab ${activeTab === 'slang' ? 'active' : ''}`}
          onClick={() => onChangeTab('slang')}
        >
          <BookOpen size={14} />
          <span>黑话名梗</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          className={`drawer-tab ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onChangeTab('settings')}
        >
          <Settings size={14} />
          <span>设置合规</span>
        </button>
      </nav>

      <div className="drawer-body">
        {activeTab === 'chat' && (
          <ChatPanel
            messages={props.messages}
            battleMemory={props.battleMemory}
            settings={props.settings}
            hasEnvLlmKey={props.envKeyStatus.hasEnvLlmKey}
            hasEnvDashscopeKey={hasActiveQwenEnvKey(
              props.settings.qwenVoiceProfile,
              props.envKeyStatus,
            )}
            isSending={props.isSending}
            isCapturingScreen={props.isCapturingScreen}
            liveWatchEnabled={props.liveWatchEnabled}
            combatQuietActive={props.combatQuietActive}
            handsFreeEnabled={props.handsFreeEnabled}
            handsFreeStatus={props.handsFreeStatus}
            streamingText={props.streamingText}
            dailyMessageCount={props.dailyMessageCount}
            onSendMessage={props.onSendMessage}
            onBattleReport={props.onBattleReport}
            onCaptureScreenReact={props.onCaptureScreenReact}
            onToggleLiveWatch={props.onToggleLiveWatch}
            onToggleHandsFreeVoice={props.onToggleHandsFreeVoice}
            onReplayMessageVoice={props.onReplayMessageVoice}
            onSwitchVoiceProfile={handleQuickSwitchProfile}
            onNotify={props.onNotify}
          />
        )}

        {activeTab === 'intel' && (
          <IntelPanel
            passwordBundle={props.passwordBundle}
            isFetchingPasswords={props.isFetchingPasswords}
            marketPrices={props.marketPrices}
            blackSiteProfits={props.blackSiteProfits}
            gunBuilds={props.gunBuilds}
            craftTimers={props.craftTimers}
            onRefreshPasswords={props.onRefreshPasswords}
            onSaveManualPassword={props.onSaveManualPassword}
            onClearManualPasswords={props.onClearManualPasswords}
            onAddCraftTimer={props.onAddCraftTimer}
            onDeleteCraftTimer={props.onDeleteCraftTimer}
            onTriggerSeasonEvent={props.onTriggerSeasonEvent}
            onNotify={props.onNotify}
          />
        )}

        {activeTab === 'slang' && (
          <SlangPanel
            slangDictionary={props.slangDictionary}
            streamerQuotes={props.streamerQuotes}
            userTitle={props.settings.userTitle}
            enableStreamerQuotes={props.settings.enableStreamerQuotes !== false}
            battleMemory={props.battleMemory}
            battleHistory={props.battleHistory}
            matchArchive={props.matchArchive}
            longTermNotes={props.longTermNotes}
            unknownSlangQueue={props.unknownSlangQueue}
            onAskExplain={props.onAskExplainSlang}
            onAddCustomSlang={props.onAddCustomSlang}
            onToggleStreamerQuotes={(enabled) =>
              props.onUpdateSettings({ enableStreamerQuotes: enabled })
            }
            onPerformStreamerQuote={props.onPerformStreamerQuote}
            onAskExplainQuote={props.onAskExplainQuote}
            onAddCustomQuote={props.onAddCustomQuote}
            onDeleteCustomQuote={props.onDeleteCustomQuote}
            onDismissUnknownSlang={props.onDismissUnknownSlang}
            onAddLongTermNote={props.onAddLongTermNote}
            onDeleteLongTermNote={props.onDeleteLongTermNote}
            onResetBattleMemory={props.onResetBattleMemory}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPanel
            settings={props.settings}
            envKeyStatus={props.envKeyStatus}
            prewarmState={props.prewarmState}
            onUpdateSettings={props.onUpdateSettings}
            onTestVoice={props.onTestVoice}
            onPrewarmVoices={props.onPrewarmVoices}
            onClearAudioCache={props.onClearAudioCache}
            onClearAllLocalData={props.onClearAllLocalData}
          />
        )}
      </div>
    </aside>
  );
};
