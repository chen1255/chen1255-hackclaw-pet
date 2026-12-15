import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Database,
  Mic,
  Monitor,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  QWEN_VOICE_PROFILES,
  VOICE_CUSTOM_TARGET_MODELS,
  buildQwenProfileSwitchPatch,
  hasActiveQwenEnvKey,
  inferTargetModelFromCustomVoiceId,
  isQianwenPaygApiKey,
  isTokenPlanApiKey,
  normalizeTtsVoiceForModel,
  sanitizeVoicePrefix,
} from '@shared/qwenProfile';
import type {
  DisplayInfo,
  EnvKeyStatus,
  QwenVoiceProfileId,
  ToxicLevel,
  UserSettings,
  VadTelemetry,
  VoiceCustomItem,
} from '@shared/types';
import { AdaptiveVoiceDetector } from '@shared/vadDetector';
import { isElectronEnv, runtimeBridge } from '../services/bridge';
import { voiceEngine } from '../services/voiceEngine';

interface SettingsPanelProps {
  settings: UserSettings;
  envKeyStatus?: EnvKeyStatus;
  prewarmState?: { running: boolean; done: number; total: number; summary?: string };
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onTestVoice: (override?: Partial<UserSettings>) => void;
  onPrewarmVoices: () => void;
  onClearAudioCache: () => void;
  onClearAllLocalData: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  envKeyStatus,
  prewarmState,
  onUpdateSettings,
  onTestVoice,
  onPrewarmVoices,
  onClearAudioCache,
  onClearAllLocalData,
}) => {
  const activeProvider = settings.ttsProvider || 'minimax';
  const hasMinimaxKey = Boolean(
    settings.minimaxApiKey?.trim() || envKeyStatus?.hasEnvMinimaxKey,
  );
  const activeProfile: QwenVoiceProfileId = settings.qwenVoiceProfile || 'train_30_plan';
  const activeProfileCfg = QWEN_VOICE_PROFILES[activeProfile];
  const has30PlanKey = Boolean(
    settings.dashscopeTokenPlanApiKey?.trim() || envKeyStatus?.hasEnvTokenPlanKey,
  );
  const has31PaygKey = Boolean(
    settings.dashscopeApiKey?.trim() || envKeyStatus?.hasEnvPaygKey,
  );
  const activeProfileEnvReady = hasActiveQwenEnvKey(activeProfile, envKeyStatus);

  const inElectron = isElectronEnv();
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [micDevices, setMicDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [vadTelemetry, setVadTelemetry] = useState<VadTelemetry | null>(null);
  const [micTesting, setMicTesting] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationMsg, setCalibrationMsg] = useState<string | null>(null);

  const [studioMode, setStudioMode] = useState<'clone' | 'design'>('clone');
  const [customTargetModel, setCustomTargetModel] = useState<string>('cosyvoice-v3.5-plus');
  const [customPrefix, setCustomPrefix] = useState<string>('hackclaw');
  const [cloneFileName, setCloneFileName] = useState<string>('');
  const [cloneAudioDataUrl, setCloneAudioDataUrl] = useState<string>('');
  const [cloneAudioUrlInput, setCloneAudioUrlInput] = useState<string>('');
  const [clonePreprocess, setClonePreprocess] = useState<boolean>(false);
  const [designPrompt, setDesignPrompt] = useState<string>(
    '二十岁左右的活泼灵动年轻女声，声线清亮有辨识度，说话自然松弛带点俏皮笑意，像爱玩射击游戏的女生开黑搭子，完全没有播音腔',
  );
  const [designPreviewText, setDesignPreviewText] = useState<string>(
    '卧槽这波直接出了个大红，快塞进保险箱里，这把咱们稳稳撤离赚麻了！',
  );
  const [designPreviewAudio, setDesignPreviewAudio] = useState<string>('');
  const [lastDesignedVoice, setLastDesignedVoice] = useState<{
    voiceId: string;
    targetModel: string;
    status: string;
  } | null>(null);
  const [customVoices, setCustomVoices] = useState<VoiceCustomItem[]>([]);
  const [studioBusy, setStudioBusy] = useState<boolean>(false);
  const [studioStatus, setStudioStatus] = useState<string>('');
  const [studioError, setStudioError] = useState<string>('');

  const micTestCleanupRef = useRef<(() => void) | null>(null);
  const micTestDetectorRef = useRef<AdaptiveVoiceDetector | null>(null);
  const studioMountedRef = useRef(true);
  const clonePollCancelRef = useRef(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshDisplays = async () => {
    if (!inElectron) return;
    try {
      const list = await runtimeBridge.listDisplays();
      setDisplays(list);
    } catch {
      // ignore
    }
  };

  const refreshMics = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label?.trim() || `麦克风设备 ${idx + 1}`,
        }));
      setMicDevices(inputs);
    } catch {
      // ignore
    }
  };

  const buildCustomSettingsPayload = () => ({
    dashscopeApiKey: settings.dashscopeApiKey,
    dashscopeTokenPlanApiKey: settings.dashscopeTokenPlanApiKey,
    dashscopeRegion: settings.dashscopeRegion,
    dashscopeCustomUrl: settings.dashscopeCustomUrl,
    qwenVoiceProfile: settings.qwenVoiceProfile,
  });

  const playPreviewDataUrl = (dataUrl?: string) => {
    if (!dataUrl) return;
    try {
      previewAudioRef.current?.pause();
      const audio = new Audio(dataUrl);
      audio.volume = Math.max(0.1, Math.min(1, settings.ttsVolume ?? 0.85));
      previewAudioRef.current = audio;
      void audio.play().catch(() => {});
    } catch {
      // ignore playback restrictions
    }
  };

  const refreshCustomVoices = async (quiet = false) => {
    setStudioError('');
    try {
      const res = await runtimeBridge.manageQwenCustomVoice({
        action: 'list_voice',
        pageIndex: 0,
        pageSize: 20,
        settings: buildCustomSettingsPayload(),
      });
      if (!studioMountedRef.current) return;
      if (res.ok) {
        setCustomVoices(res.voices || []);
        if (!quiet) {
          setStudioStatus(`已同步云端专属音色，共 ${(res.voices || []).length} 个`);
        }
      } else if (!quiet) {
        setStudioError(res.error || '查询云端音色列表失败');
      }
    } catch (err) {
      if (!quiet && studioMountedRef.current) {
        setStudioError(err instanceof Error ? err.message : String(err));
      }
    }
  };

  const applyCustomVoiceAndTest = (voiceId: string, modelHint?: string) => {
    const targetModel =
      modelHint?.trim() || inferTargetModelFromCustomVoiceId(voiceId) || customTargetModel;
    const patch: Partial<UserSettings> = {
      qwenVoiceProfile: 'prod_31_flash',
      ttsModel: targetModel,
      ttsModel31: targetModel,
      ttsVoiceId: voiceId,
      ttsVoiceId31: voiceId,
      ttsWsUrl: QWEN_VOICE_PROFILES.prod_31_flash.ttsWsUrl,
      asrModel: QWEN_VOICE_PROFILES.prod_31_flash.asrModel,
    };
    onUpdateSettings(patch);
    onTestVoice(patch);
  };

  const handlePickCloneFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setStudioError('音频文件超过 10MB，请裁切到 10～20 秒干净人声后再试');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (!studioMountedRef.current) return;
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:audio/')) {
        setStudioError('未能读取音频内容，请选择 WAV / MP3 / M4A / OGG 格式文件');
        return;
      }
      setStudioError('');
      setCloneAudioDataUrl(result);
      setCloneFileName(`${file.name} (${(file.size / 1024).toFixed(0)} KB)`);
    };
    reader.onerror = () => {
      if (studioMountedRef.current) {
        setStudioError('读取本地音频失败，请检查文件权限');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCloneVoice = async () => {
    const audioInput = cloneAudioDataUrl || cloneAudioUrlInput.trim();
    if (!audioInput) {
      setStudioError('请先上传 10～20 秒本地干声，或填写公网可访问的音频直链');
      return;
    }
    setStudioBusy(true);
    setStudioError('');
    clonePollCancelRef.current = false;
    const cleanPrefix = sanitizeVoicePrefix(customPrefix);
    setStudioStatus(`正在提交声音复刻（目标模型 ${customTargetModel}，前缀 ${cleanPrefix}）…`);

    try {
      const createRes = await runtimeBridge.manageQwenCustomVoice({
        action: 'create_voice',
        targetModel: customTargetModel,
        prefix: cleanPrefix,
        audio: audioInput,
        languageHints: ['zh'],
        enablePreprocess: clonePreprocess,
        settings: buildCustomSettingsPayload(),
      });
      if (!studioMountedRef.current) return;
      if (!createRes.ok || !createRes.voiceId) {
        setStudioError(createRes.error || '提交声音复刻失败');
        setStudioStatus('');
        return;
      }

      const newVoiceId = createRes.voiceId;
      setStudioStatus(`已提交复刻：${newVoiceId}，正在等待云端训练与审核完成…`);

      let finalStatus = createRes.status || 'DEPLOYING';
      for (let attempt = 1; attempt <= 30; attempt += 1) {
        if (clonePollCancelRef.current || !studioMountedRef.current) return;
        const queryRes = await runtimeBridge.manageQwenCustomVoice({
          action: 'query_voice',
          voiceId: newVoiceId,
          settings: buildCustomSettingsPayload(),
        });
        if (!studioMountedRef.current) return;
        if (queryRes.ok && queryRes.status) {
          finalStatus = queryRes.status;
          setStudioStatus(`复刻训练中（第 ${attempt}/30 次查询）：${newVoiceId} -> ${finalStatus}`);
          if (finalStatus === 'OK') {
            break;
          }
          if (finalStatus === 'UNDEPLOYED') {
            setStudioError(`音色未通过审核（UNDEPLOYED）：${newVoiceId}，请更换干净无背景音乐的 10～20 秒干声重试`);
            void refreshCustomVoices(true);
            return;
          }
        }
        await new Promise((r) => setTimeout(r, 4000));
      }

      await refreshCustomVoices(true);
      if (!studioMountedRef.current) return;
      if (finalStatus === 'OK') {
        setStudioStatus(`复刻成功！已自动启用 ${newVoiceId} 并播放试听`);
        applyCustomVoiceAndTest(newVoiceId, customTargetModel);
      } else {
        setStudioStatus(`音色仍在云端处理中（${finalStatus}），稍后点右上角「刷新云端音色」即可应用：${newVoiceId}`);
      }
    } catch (err) {
      if (studioMountedRef.current) {
        setStudioError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (studioMountedRef.current) {
        setStudioBusy(false);
      }
    }
  };

  const handleDesignVoice = async () => {
    setStudioBusy(true);
    setStudioError('');
    clonePollCancelRef.current = false;
    const cleanPrefix = sanitizeVoicePrefix(customPrefix);
    setStudioStatus(`正在按描述捏制专属音色（${customTargetModel}）并生成试听…`);

    try {
      const res = await runtimeBridge.manageQwenCustomVoice({
        action: 'design_voice',
        targetModel: customTargetModel,
        prefix: cleanPrefix,
        voicePrompt: designPrompt,
        previewText: designPreviewText,
        languageHints: ['zh'],
        settings: buildCustomSettingsPayload(),
      });
      if (!studioMountedRef.current) return;
      if (!res.ok || !res.voiceId) {
        setStudioError(res.error || '文字捏音色失败');
        setStudioStatus('');
        return;
      }

      if (res.previewAudioDataUrl) {
        setDesignPreviewAudio(res.previewAudioDataUrl);
        playPreviewDataUrl(res.previewAudioDataUrl);
      }

      let finalStatus = res.status || 'DEPLOYING';
      if (finalStatus !== 'OK') {
        for (let attempt = 1; attempt <= 10; attempt += 1) {
          if (clonePollCancelRef.current || !studioMountedRef.current) return;
          const queryRes = await runtimeBridge.manageQwenCustomVoice({
            action: 'query_voice',
            voiceId: res.voiceId,
            settings: buildCustomSettingsPayload(),
          });
          if (queryRes.ok && queryRes.status) {
            finalStatus = queryRes.status;
            if (finalStatus === 'OK' || finalStatus === 'UNDEPLOYED') break;
          }
          await new Promise((r) => setTimeout(r, 2500));
        }
      }

      if (!studioMountedRef.current) return;
      setLastDesignedVoice({
        voiceId: res.voiceId,
        targetModel: res.targetModel || customTargetModel,
        status: finalStatus,
      });
      await refreshCustomVoices(true);
      if (finalStatus === 'OK') {
        setStudioStatus(`音色已捏好并自动试听！满意可点下方「应用此设计音色」：${res.voiceId}`);
      } else {
        setStudioStatus(`预览音色已生成（当前状态 ${finalStatus}），稍后点刷新即可应用：${res.voiceId}`);
      }
    } catch (err) {
      if (studioMountedRef.current) {
        setStudioError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (studioMountedRef.current) {
        setStudioBusy(false);
      }
    }
  };

  const handleDeleteCustomVoice = async (voiceId: string) => {
    setStudioBusy(true);
    setStudioError('');
    try {
      const res = await runtimeBridge.manageQwenCustomVoice({
        action: 'delete_voice',
        voiceId,
        settings: buildCustomSettingsPayload(),
      });
      if (!studioMountedRef.current) return;
      if (res.ok) {
        setStudioStatus(`已从云端删除音色：${voiceId}`);
        await refreshCustomVoices(true);
      } else {
        setStudioError(res.error || '删除音色失败');
      }
    } catch (err) {
      if (studioMountedRef.current) {
        setStudioError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (studioMountedRef.current) {
        setStudioBusy(false);
      }
    }
  };

  useEffect(() => {
    studioMountedRef.current = true;
    void refreshDisplays();
    void refreshMics();
    const unsub = voiceEngine.subscribeVadTelemetry((t) => {
      setVadTelemetry(t);
    });
    return () => {
      studioMountedRef.current = false;
      clonePollCancelRef.current = true;
      previewAudioRef.current?.pause();
      unsub();
      micTestCleanupRef.current?.();
      micTestCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (has31PaygKey) {
      void refreshCustomVoices(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has31PaygKey]);

  useEffect(() => {
    micTestDetectorRef.current?.setSensitivity(settings.handsFreeSensitivity ?? 'normal');
    micTestDetectorRef.current?.setThresholdScale(settings.handsFreeThresholdScale ?? 1.0);
  }, [settings.handsFreeSensitivity, settings.handsFreeThresholdScale]);

  const stopMicTest = () => {
    micTestCleanupRef.current?.();
    micTestCleanupRef.current = null;
    micTestDetectorRef.current = null;
    setMicTesting(false);
    setCalibrating(false);
    setVadTelemetry((cur) => (cur?.source === 'mic_test' ? null : cur));
  };

  const startMicProbe = async (calibrateAmbient = false) => {
    stopMicTest();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCalibrationMsg('当前环境不支持读取麦克风电平');
      return;
    }

    try {
      const preferredMic = settings.preferredMicDeviceId?.trim();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(preferredMic ? { deviceId: { ideal: preferredMic } } : {}),
        },
      });
      void refreshMics();

      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new AudioContextCtor({ sampleRate: 16000 });
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const sr = ctx.sampleRate || 16000;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const detector = new AdaptiveVoiceDetector(
        sr,
        settings.handsFreeSensitivity ?? 'normal',
        settings.handsFreeAllowBargeIn !== false,
        settings.handsFreeThresholdScale ?? 1.0,
      );
      micTestDetectorRef.current = detector;

      const sampleBuf = new Float32Array(analyser.fftSize);
      const collectedRms: number[] = [];
      let stopped = false;

      if (calibrateAmbient) {
        setCalibrating(true);
        setCalibrationMsg('请保持环境安静 1.5 秒，正在采样底噪…');
      } else {
        setMicTesting(true);
        setCalibrationMsg(null);
      }

      const timer = window.setInterval(() => {
        if (stopped) return;
        analyser.getFloatTimeDomainData(sampleBuf);
        detector.push(sampleBuf.slice(0, Math.round(sr * 0.03)), false);
        const telemetry = detector.getTelemetry('mic_test');
        if (calibrateAmbient) {
          collectedRms.push(telemetry.rms);
        }
        setVadTelemetry(telemetry);
      }, 60);

      let calTimer = 0;
      const cleanup = () => {
        if (stopped) return;
        stopped = true;
        window.clearInterval(timer);
        if (calTimer) window.clearTimeout(calTimer);
        try {
          source.disconnect();
          analyser.disconnect();
        } catch {
          // ignore
        }
        void ctx.close().catch(() => {});
        for (const track of stream.getTracks()) track.stop();
      };

      micTestCleanupRef.current = cleanup;

      if (calibrateAmbient) {
        calTimer = window.setTimeout(() => {
          const sorted = [...collectedRms].sort((a, b) => a - b);
          const midIdx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.65));
          const ambient = sorted.length > 0 ? sorted[midIdx] : 0.008;
          detector.calibrateNoiseFloor(ambient);
          const recommendedScale =
            ambient < 0.008 ? 0.9 : ambient < 0.015 ? 1.0 : ambient < 0.024 ? 1.25 : 1.45;
          onUpdateSettings({ handsFreeThresholdScale: recommendedScale });
          setCalibrating(false);
          setMicTesting(true);
          setCalibrationMsg(
            `底噪采样 ${ambient.toFixed(4)}，阈值倍率已自动校准为 ${recommendedScale.toFixed(2)}×`,
          );
        }, 1500);
      }
    } catch (err) {
      stopMicTest();
      const reason = err instanceof Error ? err.message : String(err);
      setCalibrationMsg(`麦克风测试启动失败：${reason}`);
    }
  };

  const handleSelectProfile = (target: QwenVoiceProfileId) => {
    onUpdateSettings(buildQwenProfileSwitchPatch(settings, target));
  };

  return (
    <div className="panel-scroll">
      <details className="settings-group" open>
        <summary>常用设置</summary>
        <div className="settings-group-content">
      {/* Persona & Interaction */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Sliders size={14} color="var(--accent-teal)" />
            <span>麦晓雯人设与桌宠交互</span>
          </div>
        </div>

        <div className="field-grid">
          <div className="field-inline">
            <div className="field-row">
              <label className="field-label">小麦对你的称呼</label>
              <input
                className="input"
                value={settings.userTitle}
                onChange={(e) => onUpdateSettings({ userTitle: e.target.value })}
                placeholder="默认：长官"
              />
            </div>

            <div className="field-row">
              <label className="field-label">毒舌程度 (F-17)</label>
              <select
                className="select"
                value={settings.toxicLevel}
                onChange={(e) => onUpdateSettings({ toxicLevel: e.target.value as ToxicLevel })}
              >
                <option value="gentle">温柔（多安慰鼓励）</option>
                <option value="normal">正常（护短轻调侃）</option>
                <option value="spicy">嘴臭（损友犀利，绝不辱骂）</option>
              </select>
            </div>
          </div>

          <div className="field-inline">
            <div className="field-row">
              <label className="field-label">常跑地图偏好</label>
              <select
                className="select"
                value={settings.favoriteMap}
                onChange={(e) => onUpdateSettings({ favoriteMap: e.target.value })}
              >
                <option value="零号大坝">零号大坝</option>
                <option value="长弓溪谷">长弓溪谷</option>
                <option value="巴克什">巴克什</option>
                <option value="航天基地">航天基地</option>
                <option value="潮汐监狱">潮汐监狱</option>
              </select>
            </div>

            <div className="field-row">
              <label className="field-label">常用主力武器</label>
              <input
                className="input"
                value={settings.favoriteWeapon}
                onChange={(e) => onUpdateSettings({ favoriteWeapon: e.target.value })}
              />
            </div>
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>桌宠缩放比例</span>
              <span className="mono">{Math.round(settings.petScale * 100)}%</span>
            </label>
            <input
              type="range"
              min={0.7}
              max={1.3}
              step={0.05}
              value={settings.petScale}
              onChange={(e) => onUpdateSettings({ petScale: Number(e.target.value) })}
            />
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>久坐护眼提醒时长（分钟）</span>
              <span className="mono">{settings.longPlayReminderMinutes} 分钟</span>
            </label>
            <input
              type="range"
              min={30}
              max={240}
              step={15}
              value={settings.longPlayReminderMinutes}
              onChange={(e) =>
                onUpdateSettings({ longPlayReminderMinutes: Number(e.target.value) })
              }
            />
          </div>

          <label className="toggle-row">
            <span>游戏中全屏自动缩小免打扰 (F-04)</span>
            <input
              type="checkbox"
              checked={settings.autoHideInGame}
              onChange={(e) => onUpdateSettings({ autoHideInGame: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <span>桌宠外观（麦小鼠萌化版）</span>
            <select className="select" style={{ width: 190 }} value="ai_unified" disabled>
              <option value="ai_unified">麦小鼠萌化版</option>
            </select>
          </label>

          <label className="toggle-row">
            <span>桌宠 2D 渲染模式（立绘 / 骨骼）</span>
            <select
              className="select"
              style={{ width: 190 }}
              value={settings.avatarMode === 'chibi_svg' ? 'chibi_svg' : 'photo_scene'}
              onChange={(e) =>
                onUpdateSettings({
                  avatarMode: e.target.value as 'photo_scene' | 'chibi_svg',
                })
              }
            >
              <option value="photo_scene">2D 写真差分立绘（推荐）</option>
              <option value="chibi_svg">2D 手绘骨骼（按照片重绘）</option>
            </select>
          </label>
        </div>
      </div>


        </div>
      </details>
      <details className="settings-group">
        <summary>语音与模型</summary>
        <div className="settings-group-content">
      {/* Tencent Cloud TokenHub Hy4 flash */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Cpu size={14} color="var(--accent-teal)" />
            <span>对话模型：腾讯混元 Hy4 flash (TokenHub)</span>
          </div>
          {envKeyStatus?.hasEnvLlmKey && (
            <span className="status-badge verified">环境变量已就绪</span>
          )}
        </div>

        <div className="field-grid">
          <div className="field-row">
            <label className="field-label">TokenHub Base URL (OpenAI 兼容)</label>
            <input
              className="input mono"
              value={settings.llmBaseUrl}
              onChange={(e) => onUpdateSettings({ llmBaseUrl: e.target.value })}
              placeholder="https://tokenhub.tencentmaas.com/v1"
            />
          </div>

          <div className="field-row">
            <label className="field-label">TokenHub API Key（仅存本机，留空可读环境变量 TOKENHUB_API_KEY）</label>
            <input
              type="password"
              className="input mono"
              value={settings.llmApiKey}
              onChange={(e) => onUpdateSettings({ llmApiKey: e.target.value })}
              placeholder={
                envKeyStatus?.hasEnvLlmKey
                  ? '已通过环境变量 TOKENHUB_API_KEY 接入（可留空或填写覆盖）'
                  : '留空则使用内置离线演示模式'
              }
            />
          </div>

          <div className="field-inline">
            <div className="field-row">
              <label className="field-label">Model ID</label>
              <input
                className="input mono"
                value={settings.llmModel}
                onChange={(e) => onUpdateSettings({ llmModel: e.target.value })}
              />
            </div>
            <div className="field-row">
              <label className="field-label">单日对话上限（控费）</label>
              <input
                type="number"
                min={10}
                max={1000}
                className="input mono"
                value={settings.dailyMessageLimit}
                onChange={(e) =>
                  onUpdateSettings({ dailyMessageLimit: Math.max(10, Number(e.target.value)) })
                }
              />
            </div>
          </div>

          <label className="toggle-row">
            <span>闲聊关闭深度思考 (thinking: disabled，降低首字延迟)</span>
            <input
              type="checkbox"
              checked={settings.disableThinking}
              onChange={(e) => onUpdateSettings({ disableThinking: e.target.checked })}
            />
          </label>

          <div
            style={{
              fontSize: 11,
              color: '#6ee7b7',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(52, 211, 153, 0.25)',
              borderRadius: 8,
              padding: '6px 9px',
              lineHeight: 1.5,
            }}
          >
            支持单 Key 通吃：不填混元 Key 时，只要下方切到对应模式并填入 Key 即可全能驱动对话 + 看画面 + 语音：
            <br />• <strong>3.0 套餐训练</strong>（<span className="mono">sk-sp-...</span>）：自动走{' '}
            <span className="mono">token-plan.maas.qianwenaiapi.com</span>，调用{' '}
            <span className="mono">qwen3.8-flash</span> 扣套餐 Credits。
            <br />• <strong>3.1 极速实测</strong>（<span className="mono">sk-ws-...</span>）：自动走{' '}
            <span className="mono">cn-beijing.maas.qianwenaiapi.com</span>，调用{' '}
            <span className="mono">qwen-plus</span> / <span className="mono">qwen3-vl-plus</span>。
          </div>
        </div>
      </div>

      {/* Voice TTS Provider: MiniMax Speech 2.8 (Default) & Qwen TTS/ASR (Fallback) */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Volume2 size={14} color="var(--accent-teal)" />
            <span>语音合成（默认 MiniMax Speech 2.8 · 千问可切换备选）</span>
            {((activeProvider === 'minimax' && envKeyStatus?.hasEnvMinimaxKey) ||
              (activeProvider === 'qwen' && activeProfileEnvReady)) && (
              <span className="status-badge verified">环境变量已就绪</span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() => onTestVoice()}
          >
            试听一句麦晓雯
          </button>
          <label className="field-label"><input type="checkbox" checked={settings.actionSfxEnabled !== false}
            onChange={e => onUpdateSettings({ actionSfxEnabled: e.target.checked })} /> 动作前置音效</label>
        </div>

        <div className="field-grid">
          <div className="field-row">
            <label className="field-label">TTS 语音引擎（默认 MiniMax Speech 2.8-HD，支持一键切回千问）</label>
            <div className="voice-profile-grid">
              <button
                type="button"
                className={`voice-profile-card ${activeProvider === 'minimax' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ ttsProvider: 'minimax' })}
              >
                <div className="voice-profile-card-head">
                  <span className="voice-profile-title">
                    🎙️ MiniMax Speech 2.8 {activeProvider === 'minimax' ? '✓' : ''}
                  </span>
                  <span className="voice-profile-badge">
                    {hasMinimaxKey ? '已配 Key · 默认' : '待填 Key · 默认'}
                  </span>
                </div>
                <span className="voice-profile-meta">
                  speech-2.8-hd · 交火自动 turbo · 原生情绪与停顿演出
                </span>
              </button>

              <button
                type="button"
                className={`voice-profile-card ${activeProvider === 'qwen' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ ttsProvider: 'qwen' })}
              >
                <div className="voice-profile-card-head">
                  <span className="voice-profile-title">
                    🎵 千问语音（备选） {activeProvider === 'qwen' ? '✓' : ''}
                  </span>
                  <span className="voice-profile-badge">
                    {has30PlanKey || has31PaygKey ? '已配 Key' : '待填 Key'}
                  </span>
                </div>
                <span className="voice-profile-meta">
                  3.0 套餐 / 3.1 极速 / CosyVoice 专属音色（保留 Qwen ASR）
                </span>
              </button>
            </div>
          </div>

          {activeProvider === 'minimax' ? (
            <>
              <div className="field-row">
                <label className="field-label">
                  <span>MiniMax API Key</span>
                  <span className="status-badge verified">默认主引擎</span>
                </label>
                <input
                  type="password"
                  className="input mono"
                  value={settings.minimaxApiKey ?? ''}
                  onChange={(e) => onUpdateSettings({ minimaxApiKey: e.target.value })}
                  placeholder="填写 MiniMax API Key（仅存本机 DPAPI 加密，也可写进 .env.local 的 MINIMAX_API_KEY）"
                />
              </div>

              <div className="field-row">
                <label className="field-label">MiniMax Base URL（国内默认 https://api.minimaxi.com）</label>
                <input
                  className="input mono"
                  value={settings.minimaxBaseUrl ?? 'https://api.minimaxi.com'}
                  onChange={(e) => onUpdateSettings({ minimaxBaseUrl: e.target.value })}
                  placeholder="https://api.minimaxi.com"
                />
              </div>

              <div className="field-inline">
                <div className="field-row">
                  <label className="field-label">MiniMax 模型（HD 交火快报自动切 turbo）</label>
                  <select
                    className="select"
                    value={settings.minimaxModel || 'speech-2.8-hd'}
                    onChange={(e) => onUpdateSettings({ minimaxModel: e.target.value })}
                  >
                    <option value="speech-2.8-hd">speech-2.8-hd（默认高保真 · 交火切 turbo）</option>
                    <option value="speech-2.8-turbo">speech-2.8-turbo（全场景极速）</option>
                    {settings.minimaxModel &&
                      settings.minimaxModel !== 'speech-2.8-hd' &&
                      settings.minimaxModel !== 'speech-2.8-turbo' && (
                        <option value={settings.minimaxModel}>{settings.minimaxModel}</option>
                      )}
                  </select>
                </div>
                <div className="field-row">
                  <label className="field-label">MiniMax 音色 ID（支持自由修改/克隆音色）</label>
                  <input
                    className="input mono"
                    value={settings.minimaxVoiceId ?? 'Chinese (Mandarin)_Crisp_Girl'}
                    onChange={(e) => onUpdateSettings({ minimaxVoiceId: e.target.value })}
                    placeholder="Chinese (Mandarin)_Crisp_Girl"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
          <div className="field-row">
            <label className="field-label">当前启用模式（训练用 3.0 套餐不花钱外账，最终实测一键切 3.1）</label>
            <div className="voice-profile-grid">
              <button
                type="button"
                className={`voice-profile-card ${activeProfile === 'train_30_plan' ? 'active' : ''}`}
                onClick={() => handleSelectProfile('train_30_plan')}
              >
                <div className="voice-profile-card-head">
                  <span className="voice-profile-title">
                    🧪 日常训练 · 3.0 套餐 {activeProfile === 'train_30_plan' ? '✓' : ''}
                  </span>
                  <span className="voice-profile-badge">
                    {has30PlanKey ? '已配 Key' : '待填 sk-sp-...'}
                  </span>
                </div>
                <span className="voice-profile-meta">
                  qwen-audio-3.0-tts-plus · 3.0 ASR · qwen3.8-flash（扣套餐 Credits）
                </span>
              </button>

              <button
                type="button"
                className={`voice-profile-card ${activeProfile === 'prod_31_flash' ? 'active' : ''}`}
                onClick={() => handleSelectProfile('prod_31_flash')}
              >
                <div className="voice-profile-card-head">
                  <span className="voice-profile-title">
                    🚀 最终实测 · 3.1 极速 {activeProfile === 'prod_31_flash' ? '✓' : ''}
                  </span>
                  <span className="voice-profile-badge">
                    {has31PaygKey ? '已配 Key' : '待填 sk-ws-...'}
                  </span>
                </div>
                <span className="voice-profile-meta">
                  cosyvoice-v3.5-plus 专属童声 / 3.1 极速 · WS 实时流式
                </span>
              </button>
            </div>
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>
                3.0 套餐 API Key（<span className="mono">sk-sp-...</span> · 日常训练用，扣 Token Plan Credits）
              </span>
              {activeProfile === 'train_30_plan' && (
                <span className="status-badge verified">当前使用中</span>
              )}
            </label>
            <input
              type="password"
              className="input mono"
              value={settings.dashscopeTokenPlanApiKey ?? ''}
              onChange={(e) => onUpdateSettings({ dashscopeTokenPlanApiKey: e.target.value })}
              placeholder="sk-sp-...（仅存本机 DPAPI 加密，也可写进 .env.local 的 TOKEN_PLAN_API_KEY）"
            />
            {isQianwenPaygApiKey(settings.dashscopeTokenPlanApiKey) && (
              <div className="voice-key-warn">
                检测到你输入的是按量 Key（<span className="mono">sk-ws-</span>），它应填在下方的「3.1 按量 API Key」框中；套餐框需填{' '}
                <span className="mono">sk-sp-...</span>。
              </div>
            )}
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>
                3.1 按量 API Key（<span className="mono">sk-ws-... / sk-...</span> · 最终实测用）
              </span>
              {activeProfile === 'prod_31_flash' && (
                <span className="status-badge verified">当前使用中</span>
              )}
            </label>
            <input
              type="password"
              className="input mono"
              value={settings.dashscopeApiKey}
              onChange={(e) => onUpdateSettings({ dashscopeApiKey: e.target.value })}
              placeholder="sk-ws-... 或 sk-...（也可写进 .env.local 的 DASHSCOPE_API_KEY）"
            />
            {isTokenPlanApiKey(settings.dashscopeApiKey) && (
              <div className="voice-key-warn">
                检测到你输入的是 Token Plan 套餐 Key（<span className="mono">sk-sp-</span>），建议填到上方「3.0 套餐 API Key」框并切换到「3.0 套餐」模式；按量实测框应填{' '}
                <span className="mono">sk-ws-...</span>。
              </div>
            )}
          </div>

          <div className="field-inline">
            <div className="field-row">
              <label className="field-label">服务地域</label>
              <select
                className="select"
                value={settings.dashscopeRegion}
                onChange={(e) =>
                  onUpdateSettings({
                    dashscopeRegion: e.target.value as 'beijing' | 'singapore' | 'custom',
                  })
                }
              >
                <option value="beijing">华北2（北京）</option>
                <option value="singapore">新加坡（国际站）</option>
                <option value="custom">自定义域名</option>
              </select>
            </div>
            <div className="field-row">
              <label className="field-label">TTS 模型（自动匹配套餐 HTTP SSE / 按量 WS）</label>
              <select
                className="select"
                value={settings.ttsModel}
                onChange={(e) => {
                  const nextModel = e.target.value;
                  const normalizedVoice = normalizeTtsVoiceForModel(
                    nextModel.startsWith("qwen-audio-3.1-") ? (inferTargetModelFromCustomVoiceId(settings.customVoiceId) === nextModel ? settings.customVoiceId! : "") : settings.ttsVoiceId, nextModel);
                  const patch: Partial<UserSettings> = {
                    ttsModel: nextModel,
                    ttsVoiceId: normalizedVoice,
                  };
                  if (nextModel.startsWith('qwen-audio-3.0-')) {
                    patch.ttsVoiceId30 = normalizedVoice;
                  } else {
                    patch.ttsModel31 = nextModel;
                    patch.ttsVoiceId31 = normalizedVoice;
                  }
                  onUpdateSettings(patch);
                }}
              >
                <option value="qwen-audio-3.0-tts-plus">qwen-audio-3.0-tts-plus（3.0 套餐训练推荐）</option>
                <option value="qwen-audio-3.1-tts-flash">qwen-audio-3.1-tts-flash（低延迟）</option>
                <option value="qwen-audio-3.1-tts-plus">qwen-audio-3.1-tts-plus（高音质）</option>
                <option value="cosyvoice-v3.5-plus">cosyvoice-v3.5-plus（声音复刻 / 角色音色旗舰推荐）</option>
                <option value="cosyvoice-v3.5-flash">cosyvoice-v3.5-flash（声音复刻 / 低延迟极速）</option>
                <option value="cosyvoice-v3-plus">cosyvoice-v3-plus（WS 复刻兼容）</option>
                <option value="qwen3-tts-flash">qwen3-tts-flash（HTTP）</option>
                <option value="qwen3-tts-vc-flash">qwen3-tts-vc-flash（HTTP 复刻）</option>
                <option value="qwen3-tts-vd-flash">qwen3-tts-vd-flash（HTTP 设计）</option>
                <option value="qwen3-tts-instruct-flash">qwen3-tts-instruct-flash（HTTP 指令）</option>
              </select>
            </div>
          </div>

          <div className="field-row">
            <label className="field-label">WebSocket 推理地址（3.1 按量模式使用；3.0 套餐自动走 Token Plan HTTPS SSE）</label>
            <input
              className="input mono"
              value={settings.ttsWsUrl}
              onChange={(e) => onUpdateSettings({ ttsWsUrl: e.target.value })}
              placeholder="wss://cn-beijing.maas.qianwenaiapi.com/api-ws/v1/inference"
            />
          </div>

          {settings.dashscopeRegion === 'custom' && (
            <div className="field-row">
              <label className="field-label">自定义 HTTP Host（用于 ASR / HTTP TTS）</label>
              <input
                className="input mono"
                value={settings.dashscopeCustomUrl}
                onChange={(e) => onUpdateSettings({ dashscopeCustomUrl: e.target.value })}
                placeholder="https://dashscope.aliyuncs.com"
              />
            </div>
          )}

          <div className="field-row">
            <label className="field-label">
              {activeProfile === 'train_30_plan'
                ? '3.0 套餐（qwen-audio-3.0-tts-plus）官方系统音色（点击即切并试听）'
                : '精选 3.1 极速可用女声音色（点击即切并试听）'}
            </label>
            <div className="voice-preset-grid">
              {activeProfileCfg.voicePresets.map((preset) => {
                const isActive = settings.ttsVoiceId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`voice-preset-pill ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      const patch: Partial<UserSettings> = {
                        ttsModel: activeProfileCfg.ttsModel,
                        ttsVoiceId: preset.id,
                        ...(activeProfile === 'train_30_plan'
                          ? { ttsVoiceId30: preset.id }
                          : { ttsVoiceId31: preset.id, ttsModel31: activeProfileCfg.ttsModel }),
                      };
                      onUpdateSettings(patch);
                      onTestVoice(patch);
                    }}
                  >
                    <span className="voice-preset-name">
                      {preset.name} {isActive ? '✓' : ''}
                    </span>
                    <span className="voice-preset-tag">{preset.tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-inline">
            <div className="field-row">
              <label className="field-label">自定义音色 ID（留空使用系统音色）</label>
              <input
                className="input mono"
                value={settings.ttsVoiceId}
                onChange={(e) => {
                  const val = e.target.value;
                  const inferredModel = inferTargetModelFromCustomVoiceId(val);
                  const patch: Partial<UserSettings> = {
                    customVoiceId: val,
                    ttsVoiceId: val,
                    ...(activeProfile === 'train_30_plan'
                      ? { ttsVoiceId30: val }
                      : { ttsVoiceId31: val }),
                  };
                  if (inferredModel) {
                    patch.ttsModel = inferredModel;
                    if (!inferredModel.startsWith('qwen-audio-3.0-')) {
                      patch.ttsModel31 = inferredModel;
                    }
                  }
                  onUpdateSettings(patch);
                }}
                placeholder={activeProfileCfg.defaultVoiceId}
              />
            </div>
            <div className="field-row">
              <label className="field-label">ASR 语音识别模型</label>
              <input
                className="input mono"
                value={settings.asrModel}
                onChange={(e) => onUpdateSettings({ asrModel: e.target.value })}
              />
            </div>
          </div>

          <div className="voice-studio-box">
            <div className="voice-studio-head">
              <div className="voice-studio-title">
                <Sparkles size={13} color="var(--accent-teal)" />
                <span>专属角色音色工坊（声音复刻 · 文字捏音色）</span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="voice-profile-badge">按量 Key · 约 ¥0.01/次</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  disabled={studioBusy}
                  onClick={() => void refreshCustomVoices(false)}
                >
                  <RefreshCw size={11} />
                  <span>刷新云端音色</span>
                </button>
              </div>
            </div>

            <div className="field-inline">
              <div className="field-row">
                <label className="field-label">复刻 / 设计驱动模型</label>
                <select
                  className="select"
                  value={customTargetModel}
                  onChange={(e) => setCustomTargetModel(e.target.value)}
                >
                  {VOICE_CUSTOM_TARGET_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-row">
                <label className="field-label">音色名称前缀（限小写字母/数字，≤10 位）</label>
                <input
                  className="input mono"
                  maxLength={10}
                  value={customPrefix}
                  onChange={(e) => setCustomPrefix(e.target.value)}
                  onBlur={() => setCustomPrefix(sanitizeVoicePrefix(customPrefix))}
                  placeholder="hackclaw"
                />
              </div>
            </div>

            <div className="voice-studio-tabs" role="tablist" aria-label="专属音色制作方式">
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'clone'}
                className={`voice-studio-tab ${studioMode === 'clone' ? 'active' : ''}`}
                onClick={() => setStudioMode('clone')}
              >
                <Upload size={12} />
                <span>上传干声复刻（10–20s）</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'design'}
                className={`voice-studio-tab ${studioMode === 'design' ? 'active' : ''}`}
                onClick={() => setStudioMode('design')}
              >
                <Wand2 size={12} />
                <span>文字描述捏音色</span>
              </button>
            </div>

            {studioMode === 'clone' ? (
              <div className="field-grid">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac"
                  style={{ display: 'none' }}
                  onChange={handlePickCloneFile}
                />
                <div className="voice-upload-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    disabled={studioBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={12} />
                    <span>选择本地干声音频</span>
                  </button>
                  {cloneFileName ? (
                    <>
                      <span className="mono" style={{ fontSize: 11, color: '#6ee7b7' }}>
                        已选：{cloneFileName}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        onClick={() => {
                          setCloneFileName('');
                          setCloneAudioDataUrl('');
                        }}
                      >
                        清除
                      </button>
                    </>
                  ) : (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      推荐 10～20 秒干净单人干声（WAV / MP3 / M4A，≤ 10MB）
                    </span>
                  )}
                </div>

                {!cloneAudioDataUrl && (
                  <div className="field-row">
                    <label className="field-label">或填写公网可访问的音频直链 URL（选填）</label>
                    <input
                      className="input mono"
                      value={cloneAudioUrlInput}
                      onChange={(e) => setCloneAudioUrlInput(e.target.value)}
                      placeholder="https://.../sample.wav"
                    />
                  </div>
                )}

                <label className="toggle-row">
                  <span>参考音频含轻微底噪/环境声时，开启云端降噪增强预处理</span>
                  <input
                    type="checkbox"
                    checked={clonePreprocess}
                    onChange={(e) => setClonePreprocess(e.target.checked)}
                  />
                </label>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={studioBusy || (!cloneAudioDataUrl && !cloneAudioUrlInput.trim())}
                  onClick={() => void handleCreateCloneVoice()}
                >
                  <Sparkles size={13} />
                  <span>{studioBusy ? '正在复刻训练中…' : '一键复刻并等待生效试听'}</span>
                </button>
              </div>
            ) : (
              <div className="field-grid">
                <div className="field-row">
                  <label className="field-label">声音人设描述（中文/英文，≤ 500 字）</label>
                  <textarea
                    className="input"
                    rows={2}
                    maxLength={500}
                    style={{ resize: 'vertical', minHeight: 54 }}
                    value={designPrompt}
                    onChange={(e) => setDesignPrompt(e.target.value)}
                  />
                </div>
                <div className="field-row">
                  <label className="field-label">试听预览文本（15～200 字）</label>
                  <input
                    className="input"
                    maxLength={200}
                    value={designPreviewText}
                    onChange={(e) => setDesignPreviewText(e.target.value)}
                  />
                </div>
                <div className="voice-upload-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={studioBusy}
                    onClick={() => void handleDesignVoice()}
                  >
                    <Wand2 size={13} />
                    <span>{studioBusy ? '正在捏制音色…' : '文字捏音色并试听'}</span>
                  </button>
                  {designPreviewAudio && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => playPreviewDataUrl(designPreviewAudio)}
                    >
                      重播预览
                    </button>
                  )}
                  {lastDesignedVoice && lastDesignedVoice.status === 'OK' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        applyCustomVoiceAndTest(
                          lastDesignedVoice.voiceId,
                          lastDesignedVoice.targetModel,
                        )
                      }
                    >
                      应用此设计音色
                    </button>
                  )}
                </div>
              </div>
            )}

            {studioStatus && <div className="voice-studio-status">{studioStatus}</div>}
            {studioError && <div className="voice-studio-error">{studioError}</div>}

            {customVoices.length > 0 && (
              <div className="field-row">
                <label className="field-label">
                  云端已保存的专属音色（{customVoices.length} 个 · 自动匹配对应模型）
                </label>
                <div className="voice-custom-list">
                  {customVoices.map((v) => {
                    const isSelected = settings.ttsVoiceId === v.voiceId;
                    const resolvedModel =
                      v.targetModel || inferTargetModelFromCustomVoiceId(v.voiceId) || 'cosyvoice-v3.5-plus';
                    const isReady = v.status === 'OK';
                    const isFailed = v.status === 'UNDEPLOYED';
                    return (
                      <div
                        key={v.voiceId}
                        className={`voice-custom-item ${isSelected ? 'active' : ''}`}
                      >
                        <div className="voice-custom-meta">
                          <div className="voice-custom-id mono" title={v.voiceId}>
                            {v.voiceId} {isSelected ? '✓' : ''}
                          </div>
                          <div className="voice-custom-sub">
                            <span>{resolvedModel}</span>
                            <span
                              className={`status-badge ${
                                isReady ? 'verified' : isFailed ? 'danger' : 'manual'
                              }`}
                            >
                              {v.status}
                            </span>
                            {v.gmtCreate && <span>{v.gmtCreate}</span>}
                          </div>
                        </div>
                        <div className="voice-custom-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '3px 8px', fontSize: 10.5 }}
                            disabled={studioBusy || !isReady}
                            onClick={() => applyCustomVoiceAndTest(v.voiceId, resolvedModel)}
                          >
                            应用并试听
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: '3px 7px', fontSize: 10.5 }}
                            disabled={studioBusy}
                            onClick={() => void handleDeleteCustomVoice(v.voiceId)}
                            title="删除该云端音色"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
            </>
          )}

          <label className="toggle-row">
            <span>随场景启用情绪控制与拟声标签（MiniMax 2.8 原生标签 / 千问情绪指令）</span>
            <input
              type="checkbox"
              checked={settings.ttsEnableEmotionInstruction}
              onChange={(e) =>
                onUpdateSettings({ ttsEnableEmotionInstruction: e.target.checked })
              }
            />
          </label>

          <div className="field-row">
            <label className="field-label">
              <span>播报音量</span>
              <span className="mono">{Math.round(settings.ttsVolume * 100)}%</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ttsVolume}
              onChange={(e) => onUpdateSettings({ ttsVolume: Number(e.target.value) })}
            />
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>语音语速微调（默认 1.00x 自然语速）</span>
              <span className="mono">{(settings.ttsSpeechRate ?? 1.05).toFixed(2)}x</span>
            </label>
            <input
              type="range"
              min={0.85}
              max={1.18}
              step={0.01}
              value={settings.ttsSpeechRate ?? 1.05}
              onChange={(e) => onUpdateSettings({ ttsSpeechRate: Number(e.target.value) })}
            />
          </div>

          <div className="field-row">
            <label className="field-label">
              <span>声音音调微调（偏低御姐 / 偏高元气少女）</span>
              <span className="mono">{(settings.ttsPitch ?? 1.0).toFixed(2)}x</span>
            </label>
            <input
              type="range"
              min={0.85}
              max={1.15}
              step={0.02}
              value={settings.ttsPitch ?? 1.0}
              onChange={(e) => onUpdateSettings({ ttsPitch: Number(e.target.value) })}
            />
          </div>

          <div className="field-row">
            <label className="field-label">声线与说话风格预设（千问指令 + 本地语音双生效）</label>
            <select
              className="select"
              value={settings.ttsStylePreset ?? 'lively'}
              onChange={(e) =>
                onUpdateSettings({
                  ttsStylePreset: e.target.value as UserSettings['ttsStylePreset'],
                })
              }
            >
              <option value="lively">元气活泼搭子（轻快自然爱接梗 · 推荐）</option>
              <option value="natural">自然连麦少女（松弛像真人聊天）</option>
              <option value="sweet">软萌粘人小麦（温柔略带笑意）</option>
              <option value="cool">冷静黑客干员（偏稳重微酷御姐）</option>
            </select>
          </div>

          <label className="toggle-row">
            <span>对局全屏时默认静音（不干扰听脚步）</span>
            <input
              type="checkbox"
              checked={settings.muteInGame}
              onChange={(e) => onUpdateSettings({ muteInGame: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <span>云端语音未配置或额度耗尽时自动切至本地免费语音（Windows 晓晓/系统女声）</span>
            <input
              type="checkbox"
              checked={settings.useBrowserSpeechFallback}
              onChange={(e) =>
                onUpdateSettings({ useBrowserSpeechFallback: e.target.checked })
              }
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={prewarmState?.running}
              onClick={onPrewarmVoices}
            >
              {prewarmState?.running
                ? `预热中 (${prewarmState.done}/${prewarmState.total})…`
                : '预热高频语音（零延迟）'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClearAudioCache}>
              清空语音缓存
            </button>
          </div>

          {prewarmState?.summary && (
            <div style={{ fontSize: 11.5, color: 'var(--accent-teal)' }}>
              {prewarmState.summary}
            </div>
          )}
        </div>
      </div>


        </div>
      </details>
      <details className="settings-group">
        <summary>伴看与高级</summary>
        <div className="settings-group-content">
      {/* Minimalist Anti-Misclick, 2D Interactive Animations & Live Watch */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <span>极简无气泡、透明防误触、动画互动与实时伴看</span>
          </div>
        </div>
        <div className="field-grid" style={{ marginBottom: 8 }}>
          <label className="toggle-row">
            <span>极简纯净桌宠（隐藏常驻底栏与按钮，右键小麦互动）</span>
            <input
              type="checkbox"
              checked={settings.minimalPetUi !== false}
              onChange={(e) => onUpdateSettings({ minimalPetUi: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>透明防误触穿透（半透明且鼠标完全穿透，快捷键 Alt+Shift+X）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.clickThrough)}
              onChange={(e) => onUpdateSettings({ clickThrough: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>锁定位置防误拖（按住 Alt 键才拖动，左键直接摸头/互动）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.lockPetDrag)}
              onChange={(e) => onUpdateSettings({ lockPetDrag: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>允许小麦偶尔自主骑鳄鱼巡逻溜达</span>
            <input
              type="checkbox"
              checked={settings.enableAutoRoam !== false}
              onChange={(e) => onUpdateSettings({ enableAutoRoam: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>低功耗精简动效模式（关闭呼吸缩放、残影叠帧与鼠标 3D 视差，省 GPU 降帧耗）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.reducedMotion)}
              onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
            />
          </label>
          <div className="field-row">
            <label className="field-label">
              <span>桌宠平时透明度（越低越不挡视线）</span>
              <span className="mono">{Math.round((settings.petOpacity ?? 0.9) * 100)}%</span>
            </label>
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.05}
              value={settings.petOpacity ?? 0.9}
              onChange={(e) => onUpdateSettings({ petOpacity: Number(e.target.value) })}
            />
          </div>
          <div className="field-row">
            <label className="field-label">实时伴看抓帧间隔（静止/暂停画面自动跳过，越长越省额度）</label>
            <select
              className="select"
              value={settings.liveWatchIntervalSec ?? 12}
              onChange={(e) => onUpdateSettings({ liveWatchIntervalSec: Number(e.target.value) })}
            >
              <option value={8}>每 8 秒检测一次（高响应 · 较耗额度）</option>
              <option value={12}>每 12 秒检测一次（推荐平衡）</option>
              <option value={20}>每 20 秒检测一次（省额度）</option>
              <option value={30}>每 30 秒检测一次（极省额度）</option>
            </select>
          </div>
          <label className="toggle-row">
            <span>启动客户端时自动开启「实时伴看」（需已填混元或千问 Key；默认关闭防后台烧额度）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.autoStartLiveWatch)}
              onChange={(e) => onUpdateSettings({ autoStartLiveWatch: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>仅在《三角洲行动》前台窗口时触发自动伴看与探针（防切屏后台误抓）</span>
            <input
              type="checkbox"
              checked={settings.liveWatchOnlyInGame !== false}
              onChange={(e) => onUpdateSettings({ liveWatchOnlyInGame: e.target.checked })}
            />
          </label>
          {inElectron && displays.length > 0 && (
            <div className="field-row">
              <label className="field-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Monitor size={12} color="var(--accent-teal)" />
                  伴看与截屏目标显示器
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  onClick={() => void refreshDisplays()}
                >
                  <RefreshCw size={11} />
                  刷新屏幕
                </button>
              </label>
              <select
                className="select"
                value={settings.liveWatchDisplayId ?? ''}
                onChange={(e) =>
                  onUpdateSettings({
                    liveWatchDisplayId: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              >
                <option value="">跟随桌宠所在屏幕（默认）</option>
                {displays.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                    {d.isPetDisplay ? ' · 当前桌宠屏' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <label className="toggle-row">
            <span>端侧出红 / 残血 150ms 秒级快触发（伴看期间零闪烁、不耗 Token）</span>
            <input
              type="checkbox"
              checked={settings.enableEdgeFastTrigger !== false}
              onChange={(e) => onUpdateSettings({ enableEdgeFastTrigger: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>激烈交火自动防打扰静默（高动态战斗自动暂停伴看吐槽，防止盖过脚步声）</span>
            <input
              type="checkbox"
              checked={settings.enableCombatQuietMode !== false}
              onChange={(e) => onUpdateSettings({ enableCombatQuietMode: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>免按键连麦仅在喊「小麦 / 骇爪」时回应（多人开黑语音防抢话）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.handsFreeRequireWakeWord)}
              onChange={(e) => onUpdateSettings({ handsFreeRequireWakeWord: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>免按键语音每句话都强制附带截屏（关闭则仅说出看屏关键词时截屏，省流更快）</span>
            <input
              type="checkbox"
              checked={Boolean(settings.handsFreeAlwaysAttachScreen)}
              onChange={(e) => onUpdateSettings({ handsFreeAlwaysAttachScreen: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <span>允许在小麦说话时随时开口打断（戴耳机建议开启；外放音箱防自激建议关闭）</span>
            <input
              type="checkbox"
              checked={settings.handsFreeAllowBargeIn !== false}
              onChange={(e) => onUpdateSettings({ handsFreeAllowBargeIn: e.target.checked })}
            />
          </label>
          <div className="field-row">
            <label className="field-label">免按键连麦语音唤醒灵敏度（抗机械键盘杂音）</label>
            <select
              className="select"
              value={settings.handsFreeSensitivity ?? 'normal'}
              onChange={(e) =>
                onUpdateSettings({
                  handsFreeSensitivity: e.target.value as UserSettings['handsFreeSensitivity'],
                })
              }
            >
              <option value="low">低灵敏度（适合青轴机械键盘 / 网吧喧闹环境）</option>
              <option value="normal">标准自适应（推荐 · 日常开黑滤除敲键盘）</option>
              <option value="high">高灵敏度（夜深轻声耳语也能唤醒）</option>
            </select>
          </div>
          <div className="field-row">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Mic size={12} color="var(--accent-teal)" />
                连麦 / 按住说话麦克风设备
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => void refreshMics()}
              >
                <RefreshCw size={11} />
                刷新设备
              </button>
            </label>
            <select
              className="select"
              value={settings.preferredMicDeviceId ?? ''}
              onChange={(e) => onUpdateSettings({ preferredMicDeviceId: e.target.value })}
            >
              <option value="">系统默认麦克风</option>
              {micDevices.map((m) => (
                <option key={m.deviceId} value={m.deviceId}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label className="field-label">自定义连麦唤醒词（逗号/空格分隔，默认含 小麦/骇爪）</label>
            <input
              type="text"
              className="input"
              value={settings.customWakeWords ?? ''}
              onChange={(e) => onUpdateSettings({ customWakeWords: e.target.value })}
              placeholder="例如：晓雯, 鼠鼠, 麦子"
            />
          </div>
          <div className="field-row">
            <label className="field-label">
              <span>VAD 触发阈值微调倍率（越高越抗背景噪音）</span>
              <span className="mono">{(settings.handsFreeThresholdScale ?? 1.0).toFixed(2)}×</span>
            </label>
            <input
              type="range"
              min={0.65}
              max={1.8}
              step={0.05}
              value={settings.handsFreeThresholdScale ?? 1.0}
              onChange={(e) =>
                onUpdateSettings({ handsFreeThresholdScale: Number(e.target.value) })
              }
            />
          </div>
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              background: 'rgba(15, 23, 32, 0.55)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                实时麦克风电平与 VAD 阈值校准
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => (micTesting ? stopMicTest() : void startMicProbe(false))}
                >
                  {micTesting ? '停止测麦' : '开始测麦'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  disabled={calibrating}
                  onClick={() => void startMicProbe(true)}
                >
                  {calibrating ? '采集中…' : '1.5s 环境底噪校准'}
                </button>
              </div>
            </div>
            <div
              style={{
                position: 'relative',
                height: 10,
                borderRadius: 999,
                background: 'rgba(30, 41, 59, 0.9)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, ((vadTelemetry?.rms ?? 0) / 0.12) * 100).toFixed(1)}%`,
                  height: '100%',
                  background: vadTelemetry?.isSpeaking ? 'var(--accent-emerald)' : 'var(--accent-teal)',
                  transition: 'width 60ms linear',
                }}
              />
              <div
                title="VAD 触发阈值线"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${Math.min(99, ((vadTelemetry?.speechThreshold ?? 0.025) / 0.12) * 100).toFixed(1)}%`,
                  width: 2,
                  background: '#facc15',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 10.5,
                color: 'var(--text-muted)',
              }}
            >
              <span className="mono">
                RMS {(vadTelemetry?.rms ?? 0).toFixed(4)} · 底噪{' '}
                {(vadTelemetry?.noiseFloor ?? 0.008).toFixed(4)} · 阈值{' '}
                {(vadTelemetry?.speechThreshold ?? 0.021).toFixed(4)}
              </span>
              <span
                style={{
                  color: vadTelemetry?.isSpeaking ? 'var(--accent-emerald)' : 'var(--text-secondary)',
                }}
              >
                {vadTelemetry
                  ? vadTelemetry.isSpeaking
                    ? '● 触发收音'
                    : '○ 静默监听'
                  : '未监测'}
              </span>
            </div>
            {calibrationMsg && (
              <div style={{ fontSize: 11, color: 'var(--accent-teal)' }}>{calibrationMsg}</div>
            )}
          </div>
        </div>
        <label className="toggle-row" style={{ marginBottom: 8 }}>
          <span>Windows 开机自动启动骇爪小麦桌宠</span>
          <input
            type="checkbox"
            checked={settings.autoLaunch}
            onChange={(e) => onUpdateSettings({ autoLaunch: e.target.checked })}
          />
        </label>
        <div style={{ fontSize: 11.5, lineHeight: 1.75, color: 'var(--text-secondary)' }}>
          • <span className="mono">Alt + Shift + S</span>：一键截取当前屏幕画面，让小麦立刻结合画面细节语音点评
          <br />• <span className="mono">Alt + Shift + W</span>：开启 / 关闭「实时伴看」（端侧秒级出红快触发 + 交火静默 + 12 秒巡检）
          <br />• <span className="mono">Alt + Shift + L</span>：开启 / 关闭「免按键语音连麦」（自适应 VAD 自动听话 + 随时开口打断 + 聊画面自动抓帧）
          <br />• <span className="mono">Alt + Shift + P</span>：游戏内不切窗直接语音播报今日密码
          <br />• <span className="mono">Alt + Shift + V</span>：快速切到对话语音输入（配合按住说话） · 面板内支持 <span className="mono">Ctrl + V</span> 直接粘贴截图
          <br />• <span className="mono">Alt + Shift + H</span>：呼出 / 隐藏战术助手抽屉
          <br />• <span className="mono">Alt + Shift + M</span>：一键切换语音静音 ·{' '}
          <span className="mono">Alt + Shift + X</span>：一键点击穿透
          <br />• 右键任务栏托盘可随时在<strong>主屏 / 副屏</strong>间切换小麦所在显示器（重启自动记住屏幕与桌宠位置）；Windows 端 API Key 自动通过系统 DPAPI（`safeStorage`）加密落盘。
        </div>
      </div>

      {/* Data Sources */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <Database size={14} color="var(--accent-teal)" />
            <span>实时数据源聚合配置（多源交叉核验）</span>
          </div>
        </div>

        <div className="field-grid">
          <div className="field-row">
            <label className="field-label">主源：自部署 coolxi-tech/deltaforce 地址（可选）</label>
            <input
              className="input mono"
              value={settings.coolxiBaseUrl}
              onChange={(e) => onUpdateSettings({ coolxiBaseUrl: e.target.value })}
              placeholder="例如 http://127.0.0.1:8000"
            />
          </div>

          <label className="toggle-row">
            <span>启用备源 1：dfapi.eleven.icu（密码 + 特勤处利润）</span>
            <input
              type="checkbox"
              checked={settings.enableElevenBackup}
              onChange={(e) => onUpdateSettings({ enableElevenBackup: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <span>启用备源 2：tmini.net 每日密码接口</span>
            <input
              type="checkbox"
              checked={settings.enableTminiBackup}
              onChange={(e) => onUpdateSettings({ enableTminiBackup: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <span>本地记录未识别新黑话（脱敏，用于自主补充词库）</span>
            <input
              type="checkbox"
              checked={settings.collectUnknownSlang}
              onChange={(e) => onUpdateSettings({ collectUnknownSlang: e.target.checked })}
            />
          </label>
        </div>
      </div>


        </div>
      </details>
      <details className="settings-group">
        <summary>关于与说明</summary>
        <div className="settings-group-content">
      {/* Compliance & Local Privacy Wipe */}
      <div className="compliance-box">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
          <ShieldAlert size={14} color="var(--accent-teal)" />
          <strong>非盈利粉丝二创 · 安全与合规声明</strong>
        </div>
        <div>
          • 本项目为<strong>非盈利免费粉丝二创作品</strong>，非《三角洲行动》官方产品；角色名称及原作版权归腾讯所有，2D 形象为原创矢量绘制，未使用任何官方拆包素材。
          <br />
          • <strong>安全与透明承诺</strong>：仅执行只读进程名检测、前台状态判断与操作系统标准画面捕获（仅在用户主动按 <span className="mono">Alt+Shift+S</span> / 粘贴截图 / 开启实时伴看时生效），严禁内存读写、注入、Hook 与任何宏操作。
          <br />
          • <strong>声音权与开源协议</strong>：自定义千问音色须确保来源合法（自录/授权/AI 设计，切勿克隆官方 CV）；适配开源项目 coolxi-tech/deltaforce（CC BY-NC-SA 4.0）、ThelevenFD/zhenxun_plugin_DFMInfo（Apache-2.0）、tooplick/nekro_delta_password（MIT）。
          <br />
          • <strong>本地隐私</strong>：API Key、对话记录、战况记忆全部保存在本机，语音默认不落盘存储，不收集任何游戏账号凭证。
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>一键清除全部本地聊天记录、记忆与配置</span>
        <button type="button" className="btn btn-danger" onClick={onClearAllLocalData}>
          <Trash2 size={13} />
          清除本地隐私数据
        </button>
      </div>
        </div>
      </details>
    </div>
  );
};
