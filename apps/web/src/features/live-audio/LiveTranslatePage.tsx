import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Save,
  Square,
} from 'lucide-react';
import type { SubtitleCue } from '@linguaflow/contracts';
import { serializeToSrt, serializeToVtt } from '@linguaflow/subtitle-core';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LanguageSelect,
  PageHeader,
} from '@/components/ui/Primitives';
import {
  formatDurationSec,
  formatMsTimecode,
  triggerTextDownload,
} from '@/components/ui/formatters';
import { LiveAudioTranslator } from '@/services/liveAudio';
import { useAppStore } from '@/store/useAppStore';

export const LiveTranslatePage: React.FC = () => {
  const {
    preferences,
    installedModels,
    glossary,
    hardware,
    saveLiveSessionJob,
    pushToast,
  } = useAppStore();

  const translatorRef = useRef<LiveAudioTranslator | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [sourceMode, setSourceMode] = useState<'mic' | 'system'>('mic');
  const [sourceLang, setSourceLang] = useState(preferences.defaultSourceLanguage);
  const [targetLang, setTargetLang] = useState(preferences.defaultTargetLanguage);
  const [status, setStatus] = useState<'idle' | 'active' | 'paused'>('idle');
  const [statusText, setStatusText] = useState('Microphone permission requested only when you start.');
  const [audioLevel, setAudioLevel] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cues, setCues] = useState<SubtitleCue[]>([]);

  useEffect(() => {
    const loadDevices = async () => {
      try {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === 'audioinput'));
      } catch {
        // Ignore before permission grant
      }
    };
    void loadDevices();
    return () => {
      translatorRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (status !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const handleStart = async () => {
    const engine = translatorRef.current ?? new LiveAudioTranslator();
    translatorRef.current = engine;
    setCues([]);
    setElapsedSec(0);

    try {
      await engine.start({
        sourceMode,
        deviceId: selectedDeviceId || undefined,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        installedModels,
        glossary,
        hardware: hardware ?? undefined,
        allowNonCommercialModels: preferences.allowNonCommercialModels,
        strictOfflineMode: preferences.strictOfflineMode,
        callbacks: {
          onCue: (cue) => setCues((prev) => [...prev, cue]),
          onStatus: (text) => setStatusText(text),
          onLevel: (rms) => setAudioLevel(Math.min(1, rms * 8)),
          onError: (err) => setStatusText(`Inference warning: ${err}`),
        },
      });
      setStatus('active');
      // Refresh device labels after permission is granted
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'audioinput'));
    } catch (err) {
      setStatus('idle');
      const message = err instanceof Error ? err.message : String(err);
      setStatusText(message);
      pushToast({
        kind: 'error',
        title: 'Live Capture Failed',
        detail: message,
      });
    }
  };

  const handlePauseResume = () => {
    if (!translatorRef.current) return;
    if (status === 'active') {
      translatorRef.current.setPaused(true);
      setStatus('paused');
      setStatusText('Session paused — audio buffers held.');
    } else if (status === 'paused') {
      translatorRef.current.setPaused(false);
      setStatus('active');
      setStatusText('Resumed live audio translation.');
    }
  };

  const handleStop = () => {
    translatorRef.current?.stop();
    setStatus('idle');
    setAudioLevel(0);
    setStatusText('Session stopped.');
  };

  const handleSaveSession = async () => {
    if (cues.length === 0) return;
    const saved = await saveLiveSessionJob({
      title: `Live Session (${new Date().toLocaleTimeString()})`,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      cues,
    });
    pushToast({
      kind: 'success',
      title: 'Live Transcript Saved',
      detail: `Saved "${saved.title}" (${saved.cues.length} cues) to local History.`,
    });
  };

  return (
    <div>
      <PageHeader
        title="Live Translate"
        subtitle="Real-time microphone or permitted tab-audio capture processed completely on your device."
        actions={
          cues.length > 0 ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => void handleSaveSession()}>
                <Save className="h-3.5 w-3.5" />
                Save to History
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  triggerTextDownload(
                    serializeToSrt(cues, { mode: 'dual' }),
                    `linguaflow-live-${Date.now()}.srt`,
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export SRT
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  triggerTextDownload(
                    serializeToVtt(cues, { mode: 'dual' }),
                    `linguaflow-live-${Date.now()}.vtt`,
                  )
                }
              >
                VTT
              </Button>
            </>
          ) : null
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls Panel */}
        <Card className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Capture Source</span>
            <Badge
              variant={status === 'active' ? 'success' : status === 'paused' ? 'warning' : 'neutral'}
            >
              {status === 'active' ? 'LIVE' : status === 'paused' ? 'PAUSED' : 'STANDBY'}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setSourceMode('mic')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                sourceMode === 'mic'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              Microphone
            </button>
            <button
              type="button"
              disabled={status !== 'idle' || !hardware?.displayMediaAudioSupported}
              onClick={() => setSourceMode('system')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                sourceMode === 'system'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]'
              }`}
            >
              <MonitorSpeaker className="h-3.5 w-3.5" />
              Tab Audio
            </button>
          </div>

          {sourceMode === 'system' && (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-2.5 text-[11px] text-[var(--warning)]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Browser system/tab audio sharing depends on OS & browser support and explicit tab permission.
              </span>
            </div>
          )}

          {sourceMode === 'mic' && (
            <div>
              <label
                htmlFor="live-mic-select"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Input Microphone
              </label>
              <select
                id="live-mic-select"
                value={selectedDeviceId}
                disabled={status !== 'idle'}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">System Default Microphone</option>
                {devices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <LanguageSelect
            id="live-src-lang"
            label="Spoken Language"
            value={sourceLang}
            onChange={setSourceLang}
            includeAuto
          />

          <LanguageSelect
            id="live-tgt-lang"
            label="Target Translation"
            value={targetLang}
            onChange={setTargetLang}
          />

          {/* Live audio level & timer */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Input Level</span>
              <span className="font-mono-code text-[var(--text-primary)]">
                {formatDurationSec(elapsedSec)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className="h-full bg-[var(--success)] transition-[width] duration-75"
                style={{ width: `${Math.round(audioLevel * 100)}%` }}
              />
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">{statusText}</div>
          </div>

          <div className="flex items-center gap-2">
            {status === 'idle' ? (
              <Button variant="primary" className="w-full" onClick={() => void handleStart()}>
                <Play className="h-4 w-4" />
                Start Live Translation
              </Button>
            ) : (
              <>
                <Button variant="secondary" className="flex-1" onClick={handlePauseResume}>
                  {status === 'active' ? (
                    <>
                      <Pause className="h-4 w-4" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Resume
                    </>
                  )}
                </Button>
                <Button variant="danger" className="flex-1" onClick={handleStop}>
                  <Square className="h-4 w-4" />
                  Stop
                </Button>
              </>
            )}
          </div>
        </Card>

        {/* Live Captions Stream */}
        <Card className="lg:col-span-8 flex flex-col h-[540px] p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Live Transcript & Translation Stream
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                4-second VAD-gated speech windows processed locally via Whisper + NMT.
              </p>
            </div>
            <Badge>{cues.length} captions</Badge>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {cues.length === 0 ? (
              <EmptyState
                icon={<Mic className="h-5 w-5" />}
                title="Ready to listen"
                description="Grant microphone access and start speaking. Original transcription and translated subtitles will appear here."
              />
            ) : (
              cues.map((cue) => (
                <div
                  key={cue.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-code text-[var(--text-muted)] mb-1">
                    <span>
                      #{cue.index} · {formatMsTimecode(cue.startMs)} → {formatMsTimecode(cue.endMs)}
                    </span>
                    <span>{cue.targetLang?.toUpperCase()}</span>
                  </div>
                  <div
                    dir="auto"
                    className="text-base font-medium text-[var(--text-primary)]"
                  >
                    {cue.translatedText}
                  </div>
                  {cue.sourceText && cue.sourceText !== cue.translatedText && (
                    <div dir="auto" className="mt-1 text-xs text-[var(--text-secondary)]">
                      {cue.sourceText}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
