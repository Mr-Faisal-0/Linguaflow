import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  SubtitleAppearanceConfig,
  SubtitleCue,
  SubtitleTrack,
} from '@linguaflow/contracts';
import { findActiveCuesAtTime } from '@linguaflow/subtitle-core';
import { speakTextLocally } from '@/services/advancedFeatures';
import { formatDurationSec } from './formatters';

interface MediaPlayerProps {
  mediaUrl: string | null;
  hasVideo: boolean;
  title: string;
  cues: SubtitleCue[];
  additionalTracks?: SubtitleTrack[];
  appearance: SubtitleAppearanceConfig;
  targetLanguage: string;
  seekToMs?: number | null;
  onTimeUpdateMs?: (ms: number) => void;
  onUpdateAppearance?: (patch: Partial<SubtitleAppearanceConfig>) => void;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  mediaUrl,
  hasVideo,
  title,
  cues,
  additionalTracks = [],
  appearance,
  targetLanguage,
  seekToMs,
  onTimeUpdateMs,
  onUpdateAppearance,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('primary');
  const [showOverlaySettings, setShowOverlaySettings] = useState(false);
  const [ttsNarrationEnabled, setTtsNarrationEnabled] = useState(false);
  const lastSpokenCueRef = useRef<string | null>(null);

  const activeCuesSource = useMemo(() => {
    if (selectedTrackId === 'off') return [];
    if (selectedTrackId === 'primary') return cues;
    return additionalTracks.find((t) => t.id === selectedTrackId)?.cues ?? cues;
  }, [selectedTrackId, cues, additionalTracks]);

  const activeCues = useMemo(
    () => findActiveCuesAtTime(activeCuesSource, currentTimeSec * 1000, appearance.offsetMs),
    [activeCuesSource, currentTimeSec, appearance.offsetMs],
  );

  // External seek synchronization (clicking a subtitle row seeks player)
  useEffect(() => {
    if (seekToMs === null || seekToMs === undefined || !mediaRef.current) return;
    mediaRef.current.currentTime = Math.max(0, seekToMs / 1000);
    setCurrentTimeSec(seekToMs / 1000);
  }, [seekToMs]);

  // Local TTS dubbed cue narration when enabled
  useEffect(() => {
    if (!ttsNarrationEnabled || !playing || activeCues.length === 0) return;
    const cue = activeCues[0]!;
    if (lastSpokenCueRef.current !== cue.id) {
      lastSpokenCueRef.current = cue.id;
      const text = cue.translatedText || cue.sourceText;
      speakTextLocally(text, cue.targetLang || targetLanguage, undefined, playbackRate);
    }
  }, [ttsNarrationEnabled, playing, activeCues, targetLanguage, playbackRate]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  const seekDelta = (deltaSec: number) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || durationSec, el.currentTime + deltaSec));
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (mediaRef.current) mediaRef.current.playbackRate = rate;
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    if (mediaRef.current) {
      mediaRef.current.volume = val;
      mediaRef.current.muted = val === 0;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (mediaRef.current) mediaRef.current.muted = next;
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
      e.preventDefault();
      seekDelta(-5);
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
      e.preventDefault();
      seekDelta(5);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#06070A] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
    >
      {/* Stage */}
      <div className="relative aspect-video w-full bg-[#06070A] flex items-center justify-center overflow-hidden">
        {mediaUrl ? (
          <>
            <video
              ref={mediaRef}
              src={mediaUrl}
              playsInline
              onClick={togglePlay}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => {
                const sec = e.currentTarget.currentTime;
                setCurrentTimeSec(sec);
                onTimeUpdateMs?.(Math.round(sec * 1000));
              }}
              className={`h-full w-full ${hasVideo ? 'object-contain' : 'hidden'}`}
            />
            {!hasVideo && (
              <div
                onClick={togglePlay}
                className="flex flex-col items-center justify-center gap-3 text-center px-6 cursor-pointer"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#171B24] border border-white/10 text-[#4F7DF3]">
                  <Music2 className="h-8 w-8" />
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{title}</div>
                  <div className="text-xs text-[#8A94A8] mt-1 font-mono-code">
                    Audio Stream · {formatDurationSec(currentTimeSec)} / {formatDurationSec(durationSec)}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 text-center px-6">
            <div className="text-sm font-medium text-[#A1ABBE]">No local media loaded</div>
            <div className="text-xs text-[#6C768A]">
              Drop a movie, podcast, or recording above to preview synchronized subtitles
            </div>
          </div>
        )}

        {/* Synchronized Subtitle Overlay */}
        {selectedTrackId !== 'off' && activeCues.length > 0 && (
          <div
            className={`pointer-events-none absolute inset-x-4 flex flex-col items-center gap-1.5 text-center transition-all ${
              appearance.position === 'top' ? 'top-5' : 'bottom-6'
            }`}
          >
            {activeCues.map((cue) => {
              const showTranslated =
                appearance.showTranslatedSubtitles && Boolean(cue.translatedText.trim());
              const showSource =
                (appearance.dualSubtitles || appearance.showSourceTranscript) &&
                Boolean(cue.sourceText.trim()) &&
                cue.sourceText.trim() !== cue.translatedText.trim();

              if (!showTranslated && !showSource) return null;
              return (
                <div
                  key={cue.id}
                  dir="auto"
                  className="max-w-[88%] rounded-lg px-3.5 py-1.5 leading-snug shadow-lg"
                  style={{
                    backgroundColor: `rgba(8, 10, 14, ${appearance.backgroundOpacity})`,
                  }}
                >
                  {appearance.showSpeakerLabels && cue.speaker && (
                    <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#648EF7]">
                      [{cue.speaker}]
                    </span>
                  )}
                  {showTranslated && (
                    <div
                      className="font-medium whitespace-pre-line"
                      style={{
                        fontSize: `${appearance.fontSizePx}px`,
                        color: appearance.textColor,
                      }}
                    >
                      {cue.translatedText}
                    </div>
                  )}
                  {showSource && (
                    <div
                      className="mt-0.5 whitespace-pre-line"
                      style={{
                        fontSize: `${Math.max(12, Math.round(appearance.fontSizePx * 0.78))}px`,
                        color: appearance.secondaryColor,
                      }}
                    >
                      {cue.sourceText}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Subtitle Overlay Popover Settings */}
        {showOverlaySettings && (
          <div className="absolute bottom-3 right-3 z-20 w-72 rounded-xl border border-white/12 bg-[#12151C]/95 p-3.5 text-xs text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-semibold">Subtitle Overlay Controls</span>
              <button
                type="button"
                onClick={() => setShowOverlaySettings(false)}
                className="text-[#8A94A8] hover:text-white cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[#A1ABBE] mb-1">
                  <span>Sync Delay</span>
                  <span className="font-mono-code">{appearance.offsetMs >= 0 ? `+${appearance.offsetMs}` : appearance.offsetMs} ms</span>
                </div>
                <input
                  type="range"
                  min={-5000}
                  max={5000}
                  step={100}
                  value={appearance.offsetMs}
                  onChange={(e) => onUpdateAppearance?.({ offsetMs: Number(e.target.value) })}
                  className="w-full accent-[#4F7DF3]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[#A1ABBE] mb-1">
                  <span>Font Size</span>
                  <span className="font-mono-code">{appearance.fontSizePx}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={34}
                  step={1}
                  value={appearance.fontSizePx}
                  onChange={(e) => onUpdateAppearance?.({ fontSizePx: Number(e.target.value) })}
                  className="w-full accent-[#4F7DF3]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[#A1ABBE] mb-1">
                  <span>Backdrop Opacity</span>
                  <span className="font-mono-code">{Math.round(appearance.backgroundOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={appearance.backgroundOpacity}
                  onChange={(e) => onUpdateAppearance?.({ backgroundOpacity: Number(e.target.value) })}
                  className="w-full accent-[#4F7DF3]"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[#A1ABBE]">Dual Subtitles</span>
                <input
                  type="checkbox"
                  checked={appearance.dualSubtitles}
                  onChange={(e) => onUpdateAppearance?.({ dualSubtitles: e.target.checked })}
                  className="accent-[#4F7DF3]"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A1ABBE]">Position</span>
                <select
                  value={appearance.position}
                  onChange={(e) =>
                    onUpdateAppearance?.({ position: e.target.value as 'bottom' | 'top' })
                  }
                  className="rounded bg-[#1D222E] px-2 py-1 text-white"
                >
                  <option value="bottom">Bottom</option>
                  <option value="top">Top</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A1ABBE]">Local TTS Readback</span>
                <input
                  type="checkbox"
                  checked={ttsNarrationEnabled}
                  onChange={(e) => setTtsNarrationEnabled(e.target.checked)}
                  className="accent-[#4F7DF3]"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Transport Bar */}
      <div className="flex flex-col gap-2 border-t border-white/10 bg-[#0F1218] px-3.5 py-2.5 text-white">
        <div className="flex items-center gap-2">
          <span className="font-mono-code text-[11px] text-[#A1ABBE] w-12">
            {formatDurationSec(currentTimeSec)}
          </span>
          <input
            type="range"
            aria-label="Seek timeline"
            min={0}
            max={Math.max(1, durationSec)}
            step={0.05}
            value={Math.min(currentTimeSec, Math.max(1, durationSec))}
            onChange={(e) => {
              const sec = Number(e.target.value);
              setCurrentTimeSec(sec);
              if (mediaRef.current) mediaRef.current.currentTime = sec;
            }}
            className="flex-1 h-1.5 accent-[#4F7DF3] cursor-pointer"
          />
          <span className="font-mono-code text-[11px] text-[#A1ABBE] w-12 text-right">
            {formatDurationSec(durationSec)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!mediaUrl}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F7DF3] text-white hover:bg-[#648EF7] disabled:opacity-40 cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => seekDelta(-5)}
              disabled={!mediaUrl}
              aria-label="Back 5 seconds"
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-[#A1ABBE] hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>5s</span>
            </button>
            <button
              type="button"
              onClick={() => seekDelta(5)}
              disabled={!mediaUrl}
              aria-label="Forward 5 seconds"
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-[#A1ABBE] hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>5s</span>
            </button>

            <div className="hidden sm:flex items-center gap-1.5 ml-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="text-[#A1ABBE] hover:text-white cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-16 accent-[#4F7DF3] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="rounded-md border border-white/12 bg-[#171B24] px-2 py-1 text-xs font-mono-code text-[#D6DCE8] cursor-pointer"
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>

            <select
              aria-label="Subtitle track"
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
              className="rounded-md border border-white/12 bg-[#171B24] px-2 py-1 text-xs text-[#D6DCE8] cursor-pointer max-w-[140px]"
            >
              <option value="primary">Primary Subtitles ({cues.length})</option>
              {additionalTracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
              <option value="off">Subtitles Off</option>
            </select>

            <button
              type="button"
              onClick={() => setShowOverlaySettings((v) => !v)}
              aria-label="Subtitle appearance settings"
              className={`flex h-8 items-center gap-1 rounded-lg px-2 text-xs cursor-pointer ${
                showOverlaySettings ? 'bg-[#4F7DF3]/25 text-[#85A6FF]' : 'text-[#A1ABBE] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Captions className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1ABBE] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
