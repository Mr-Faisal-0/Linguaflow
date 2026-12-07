import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookMarked,
  BookOpen,
  Captions,
  Cpu,
  Download,
  ExternalLink,
  Film,
  Globe2,
  HardDriveDownload,
  HelpCircle,
  History,
  Keyboard,
  LayoutDashboard,
  ListOrdered,
  Mic,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader } from '@/components/ui/Primitives';

type HelpCategory = 'all' | 'web' | 'android' | 'models' | 'troubleshooting';

interface ManualSection {
  id: string;
  category: Exclude<HelpCategory, 'all'>;
  title: string;
  badge: string;
  keywords: string;
  content: React.ReactNode;
}

const KEYBOARD_SHORTCUTS = [
  { keys: 'Space or k', action: 'Play / Pause media in Translation Studio player' },
  { keys: 'ArrowLeft or j', action: 'Seek backward 5 seconds' },
  { keys: 'ArrowRight or l', action: 'Seek forward 5 seconds' },
  { keys: 'm', action: 'Mute / Unmute audio' },
  { keys: 'f', action: 'Toggle Fullscreen player mode' },
];

export const HelpPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<HelpCategory>('all');

  const sections: ManualSection[] = useMemo(
    () => [
      {
        id: 'install-web-android',
        category: 'web',
        title: '1. Setup & Installation (Website PWA & Android APK)',
        badge: 'Getting Started',
        keywords: 'install pwa browser chrome safari edge offline android apk download permissions sideload',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Globe2 className="h-4 w-4 text-[var(--accent)]" />
                Web App &amp; Offline PWA Install
              </div>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  Use Chrome, Edge, or Brave on desktop for <strong>WebGPU</strong> acceleration and{' '}
                  <code>Tab Audio</code> support (Safari &amp; Firefox work via WASM fallback).
                </li>
                <li>
                  <strong>Install as Offline App:</strong> Click the install icon in your address bar (or
                  browser menu → <em>Install LINGUAFLOW / Add to Home Screen</em>). The service worker
                  caches the app shell for offline launches.
                </li>
                <li>
                  Downloaded AI weights stay saved in <strong>OPFS / IndexedDB / Cache API</strong>.
                  Avoid Incognito windows if you want models and subtitle history persisted.
                </li>
              </ol>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-[var(--success)]" />
                Android App (APK v1.0.0 · Android 8.0+)
              </div>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  Download <code>linguaflow-android-debug-unsigned-release.apk</code> from{' '}
                  <a
                    href="https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.0"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
                  >
                    GitHub Releases v1.0.0 <ExternalLink className="h-3 w-3" />
                  </a>
                  .
                </li>
                <li>
                  Tap the APK and allow <em>Install unknown apps</em> if prompted (v1.0.0 is debug-signed{' '}
                  <code>com.linguaflow.app.debug</code>).
                </li>
                <li>
                  <strong>Permissions:</strong> File selection uses Android Storage Access Framework;
                  Microphone (<code>RECORD_AUDIO</code>) and Android 10+ <code>Playback Capture</code>{' '}
                  only prompt when you start Live Translate.
                </li>
              </ol>
            </div>
          </div>
        ),
      },
      {
        id: 'models-profiles',
        category: 'models',
        title: '2. Models, Quality Profiles & Compatibility Tiers',
        badge: '21 Models · 47 Languages',
        keywords: 'whisper tiny base small opus m2m100 nllb silero vad quality profile fast balanced max license non-commercial android onnx ggml',
        content: (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1">
                <div className="font-semibold text-[var(--text-primary)]">ASR (Speech Recognition)</div>
                <p>
                  <strong>Whisper Tiny (~41 MB, ~380 MB RAM):</strong> Fastest, ideal for Live Translate
                  and mobile/low-RAM tabs.
                </p>
                <p>
                  <strong>Whisper Base (~77 MB, ~580 MB RAM):</strong> Recommended daily default for
                  movies &amp; podcasts.
                </p>
                <p>
                  <strong>Whisper Small (~249 MB, ~1.45 GB RAM):</strong> Best accuracy on noisy dialogue,
                  Hindi, Japanese, Arabic &amp; German (best with WebGPU / 8+ GB RAM).
                </p>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1">
                <div className="font-semibold text-[var(--text-primary)]">Translation &amp; VAD Models</div>
                <p>
                  <strong>OPUS-MT (~106–113 MB, CC-BY-4.0):</strong> Dedicated fast bilingual models (
                  <code>de↔en</code>, <code>en↔hi</code>, <code>ja→en</code>, <code>fr↔en</code>,{' '}
                  <code>es↔en</code>, <code>ar→en</code>, <code>zh→en</code>, <code>ko→en</code>,{' '}
                  <code>ru→en</code>).
                </p>
                <p>
                  <strong>M2M-100 418M (~632 MB, MIT):</strong> 100 languages direct many-to-many.
                </p>
                <p>
                  <strong>NLLB-200 600M (~895 MB, CC-BY-NC-4.0):</strong> Opt-in non-commercial model
                  for Telugu (<code>te</code>), Sanskrit (<code>sa</code>), Cantonese (<code>yue</code>).
                </p>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1">
                <div className="font-semibold text-[var(--text-primary)]">Quality Profiles &amp; Tiers</div>
                <p>
                  <strong>FAST:</strong> 20s chunks, 2+ GB RAM, prefers <code>Whisper Tiny</code>.
                </p>
                <p>
                  <strong>BALANCED:</strong> 25s chunks, 4+ GB RAM, prefers <code>Whisper Base</code>.
                </p>
                <p>
                  <strong>MAX_QUALITY:</strong> 30s chunks, 8+ GB RAM, prefers <code>Whisper Small</code>.
                </p>
                <p className="pt-1 text-[var(--text-primary)]">
                  Tiers: <Badge variant="success">FULL</Badge> <Badge variant="warning">DOWNLOAD_REQUIRED</Badge>{' '}
                  <Badge variant="accent">LIMITED</Badge> <Badge variant="danger">UNSUPPORTED</Badge>
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-3 text-[var(--text-primary)]">
              <strong>Important Android Tip:</strong> In the Android app’s <strong>Models</strong> tab,
              always download <strong>Whisper Base (Quantized ONNX)</strong> or{' '}
              <strong>Whisper Tiny (Quantized ONNX)</strong> (alongside your OPUS-MT / M2M-100 model) so
              Android’s <code>OnDeviceInferenceEngine</code> can execute neural ONNX sessions cleanly.
            </div>
          </div>
        ),
      },
      {
        id: 'web-studio-player',
        category: 'web',
        title: '3. Translation Studio & Media Player (Video / Audio Files)',
        badge: 'Studio',
        keywords: 'studio import mp4 mkv mov webm mp3 wav flac ogg subtitles overlay sync delay font size dual tts chapters flashcards export srt vtt ass',
        content: (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-[var(--accent)]" />
                  Step-by-Step Studio Workflow
                </div>
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Drop one or multiple files into the dropzone (<strong>MP4, MKV, MOV, WEBM, M4V, AVI, MP3, WAV, M4A, AAC, FLAC, OGG, OPUS</strong>).
                  </li>
                  <li>
                    Choose <strong>Source Speech Language</strong> (explicit choice improves accuracy over{' '}
                    <em>Auto-detect</em>) and <strong>Target Subtitle Language</strong>. Optionally pick an{' '}
                    <strong>Extra Track</strong> to produce a second target language simultaneously.
                  </li>
                  <li>
                    Review the compatibility status card; click <strong>Pre-download</strong> if you want weights cached before starting, then click <strong>Transcribe &amp; Translate</strong>.
                  </li>
                  <li>
                    Watch subtitles appear chunk-by-chunk in <strong>Live Subtitles</strong> and on the video while processing continues. Click any cue or 2-minute <strong>Chapter</strong> to seek there.
                  </li>
                  <li>
                    Open the <strong>Chapters &amp; Study</strong> tab to browse timeline chapters and automatically extracted bilingual <strong>Vocabulary Flashcards</strong>.
                  </li>
                  <li>
                    Click <strong>Export SRT</strong>, <strong>Dual VTT</strong>, <strong>Dual ASS</strong>, or <strong>Open Editor</strong>.
                  </li>
                </ol>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
                  <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Captions className="h-4 w-4 text-[var(--accent)]" />
                    Player Overlay Controls (Captions Icon)
                  </div>
                  <ul className="list-disc list-inside space-y-1">
                    <li><strong>Sync Delay:</strong> Nudge display timing <code>-5000ms</code> to <code>+5000ms</code> live.</li>
                    <li><strong>Font Size &amp; Backdrop:</strong> Adjust <code>14px–34px</code> text &amp; <code>0–100%</code> backdrop opacity.</li>
                    <li><strong>Dual Subtitles &amp; Position:</strong> Show translated + original source stacked at Bottom or Top.</li>
                    <li><strong>Local TTS Readback:</strong> Speaks each active subtitle cue aloud via OS SpeechSynthesis.</li>
                  </ul>
                </div>

                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3">
                  <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5 mb-2">
                    <Keyboard className="h-4 w-4 text-[var(--accent)]" />
                    Player Keyboard Shortcuts (Focus player first)
                  </div>
                  <div className="space-y-1">
                    {KEYBOARD_SHORTCUTS.map((s) => (
                      <div key={s.keys} className="flex items-center justify-between gap-2">
                        <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] font-mono-code text-[var(--text-primary)]">
                          {s.keys}
                        </code>
                        <span className="text-right">{s.action}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'web-live-editor',
        category: 'web',
        title: '4. Live Translate & Subtitle Editor',
        badge: 'Live & Editor',
        keywords: 'live microphone tab audio displaymedia getdisplaymedia editor srt vtt ass cps line length split merge shift replace glossary',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Mic className="h-4 w-4 text-[var(--accent)]" />
                Live Translate (`/live`)
              </div>
              <ul className="list-disc list-inside space-y-1.5">
                <li>
                  <strong>Microphone:</strong> Pick your input device, set Spoken &amp; Target languages, and click <strong>Start Live Translation</strong>.
                </li>
                <li>
                  <strong>Tab Audio:</strong> Available on Chromium desktop browsers. In the share dialog, tick <strong>“Also share tab/system audio”</strong>.
                </li>
                <li>
                  Captures 4-second VAD-gated windows locally. Click <strong>Pause / Resume</strong>, <strong>Stop</strong>, <strong>Save to History</strong>, or export dual <strong>SRT / VTT</strong>.
                </li>
              </ul>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Captions className="h-4 w-4 text-[var(--accent)]" />
                Subtitle Editor (`/subtitles`)
              </div>
              <ul className="list-disc list-inside space-y-1.5">
                <li>
                  Edit translated projects or click <strong>Import SRT/VTT/ASS</strong>. Original transcripts stay preserved read-only alongside editable translations.
                </li>
                <li>
                  <strong>QA Warnings:</strong> Flags <code>TOO_FAST_CPS</code> (&gt; 21 CPS), <code>LINE_TOO_LONG</code> (&gt; 42 chars), <code>TOO_MANY_LINES</code> (&gt; 2 lines), and <code>TOO_SHORT</code> (&lt; 700ms).
                </li>
                <li>
                  <strong>Tools:</strong> Edit timestamps/speakers, <strong>Split</strong>, <strong>Merge Next</strong>, global <strong>Shift all</strong> (<code>±100ms / ±500ms</code>), <strong>Apply Glossary</strong>, <strong>Find &amp; Replace</strong>, and export <strong>SRT / Dual VTT / Dual ASS / Source SRT</strong>.
                </li>
              </ul>
            </div>
          </div>
        ),
      },
      {
        id: 'web-all-screens',
        category: 'web',
        title: '5. Glossary, Queue, History, Privacy Center, Diagnostics & Settings',
        badge: 'Operations & Trust',
        keywords: 'glossary translation memory json queue history strict offline air gap wipe webgpu wasm simd benchmark settings theme',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <BookMarked className="h-3.5 w-3.5 text-[var(--accent)]" />
                Glossary &amp; TM
              </div>
              <p>
                Add rules (<code>Source Term → Preferred Translation</code>) with{' '}
                <em>Protect as proper noun</em> so names/jargon survive neural translation. Supports{' '}
                <strong>Export / Import JSON</strong> and shows cached <strong>Translation Memory</strong> hits.
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <ListOrdered className="h-3.5 w-3.5 text-[var(--accent)]" />
                Queue &amp; History
              </div>
              <p>
                Track chunk stages, timings, Pause/Cancel/Retry in <strong>Processing Queue</strong>; search
                and reopen saved sessions in <strong>History</strong>. *(Resuming after reload requires
                re-selecting the same local file in Studio.)*
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <WifiOff className="h-3.5 w-3.5 text-[var(--success)]" />
                Privacy Center
              </div>
              <p>
                Inspect exact local byte footprints and toggle <strong>Strict Offline Mode (Air-Gap)</strong>{' '}
                to block all external Hugging Face fetches, or perform selective/full data wipes.
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                Diagnostics
              </div>
              <p>
                Verify <strong>WebGPU</strong>, <strong>WASM + SIMD</strong>, storage quota, TTS voices,
                and run <strong>Run Local Engine Benchmark</strong> (real timed SRT, 60s VAD, glossary, &amp;
                SHA-256 tests).
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Settings className="h-3.5 w-3.5 text-[var(--accent)]" />
                Settings
              </div>
              <p>
                Toggle Dark Graphite / Light Studio theme, Quality Profile, VAD, Context Segmentation,
                Punctuation Restoration, <strong>Allow Non-Commercial Models (NLLB-200)</strong>, and default
                subtitle appearance.
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                Language Explorer
              </div>
              <p>
                Test any pair in the <strong>Language-Pair Compatibility Matrix</strong> and browse all 47
                languages with RTL badges, script info, and quality status.
              </p>
            </div>
          </div>
        ),
      },
      {
        id: 'android-guide',
        category: 'android',
        title: '6. Android App Complete Walkthrough (All 12 Screens)',
        badge: 'Android APK',
        keywords: 'android home studio live editor models menu hub exoplayer playback capture mediaprojection workmanager foreground service nnapi thermal room',
        content: (
          <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              The Android app organizes its 5 core screens on the <strong>Bottom Navigation Bar</strong> (
              <code>Home</code>, <code>Studio</code>, <code>Live</code>, <code>Editor</code>,{' '}
              <code>Models</code>) and all 12 modules under the top-right <strong>☰ Menu (All Sections)</strong>{' '}
              hub.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
                <div className="font-semibold text-[var(--text-primary)]">Bottom Tabs Workflow</div>
                <ul className="list-disc list-inside space-y-1">
                  <li>
                    <strong>Models:</strong> Download <code>Whisper Base / Tiny (Quantized ONNX)</code> +{' '}
                    <code>OPUS-MT</code> / <code>M2M-100</code> via WorkManager with SHA-256 verification.
                  </li>
                  <li>
                    <strong>Studio:</strong> Tap <strong>Pick Media File</strong>, preview with{' '}
                    <strong>Media3 ExoPlayer</strong> dual subtitle overlay, pick Source/Target, tap{' '}
                    <strong>Run Local Translation</strong> (runs in foreground service notification), and{' '}
                    <strong>Export SRT</strong>.
                  </li>
                  <li>
                    <strong>Live:</strong> Use <strong>Start Mic</strong> (<code>RECORD_AUDIO</code>) or{' '}
                    <strong>Playback Capture</strong> (Android 10+ <code>MediaProjection</code> for
                    permitted app audio), pause/stop, and <strong>Save Session to History</strong>.
                  </li>
                  <li>
                    <strong>Editor:</strong> Import SRT/VTT, shift <code>-500ms / +500ms</code>, fix CPS
                    warnings, edit translations (auto-saved to Room), and export <strong>SRT / VTT</strong>.
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
                <div className="font-semibold text-[var(--text-primary)]">☰ Menu Hub Screens</div>
                <ul className="list-disc list-inside space-y-1">
                  <li>
                    <strong>Language Explorer &amp; Queue/History:</strong> Pair checker across 47 languages;
                    reopen or delete past Room jobs.
                  </li>
                  <li>
                    <strong>Glossary &amp; TM:</strong> Add custom rules &amp; view local TM hit count.
                  </li>
                  <li>
                    <strong>Settings:</strong> Dark Graphite toggle, <code>FAST / BALANCED / MAX_QUALITY</code>{' '}
                    profiles, VAD, Dual Subtitles, Non-Commercial NLLB-200 opt-in.
                  </li>
                  <li>
                    <strong>Privacy Center:</strong> App-private storage summary, <strong>Strict Offline Air-Gap Mode</strong>, and <strong>Wipe All Local Models &amp; History</strong>.
                  </li>
                  <li>
                    <strong>Diagnostics &amp; About:</strong> Tap <strong>Re-probe</strong> to see API level,
                    CPU ABIs, RAM, NNAPI eligibility, Thermal Status, ONNX Runtime v1.20.0, &amp; C++ JNI status.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'troubleshooting-faq',
        category: 'troubleshooting',
        title: '7. Offline Workflows & Troubleshooting',
        badge: 'FAQ',
        keywords: 'troubleshooting strict offline mkv ffmpeg wasm tab audio playback capture silence slow crash out of memory cc-by-nc-4.0 nllb',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)]">
                Movie Offline Checklist (e.g. German / Japanese / Hindi → English)
              </div>
              <ol className="list-decimal list-inside space-y-1">
                <li>Download <code>Whisper Base</code> (or <code>Tiny</code>) + matching <code>OPUS-MT</code> in <strong>Model Library</strong>.</li>
                <li>Optionally switch ON <strong>Strict Offline Mode</strong> in <strong>Privacy Center</strong>.</li>
                <li>Run <strong>Translation Studio</strong>, enable <strong>Dual Subtitles</strong>, and export <code>.srt</code> / <code>.vtt</code> / <code>.ass</code>.</li>
              </ol>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 text-[var(--warning)]" />
                Common Issues &amp; Honest Platform Limits
              </div>
              <ul className="list-disc list-inside space-y-1">
                <li>
                  <strong>Route Blocked in Strict Offline:</strong> Disable Strict Offline in Privacy Center
                  briefly to download missing models, then re-enable.
                </li>
                <li>
                  <strong>NLLB-200 Disabled:</strong> Enable <em>Allow Non-Commercial Models</em> in Settings
                  for Telugu/Sanskrit/Cantonese NMT (personal/research use only).
                </li>
                <li>
                  <strong>Web MKV fails offline:</strong> Browser MKV decoding uses <code>@ffmpeg/ffmpeg</code>{' '}
                  WASM; load once online or use MP4/WEBM/WAV/MP3.
                </li>
                <li>
                  <strong>Android Playback Capture records silence:</strong> Android blocks DRM streams and
                  apps that opt out (<code>ALLOW_CAPTURE_BY_NONE</code>); use Mic or Studio file import.
                </li>
                <li>
                  <strong>Memory warnings / slow speed:</strong> Switch Settings profile to{' '}
                  <code>FAST</code> (<code>Whisper Tiny</code>).
                </li>
              </ul>
            </div>
          </div>
        ),
      },
    ],
    [],
  );

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sections.filter((sec) => {
      if (category !== 'all' && sec.category !== category) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.badge.toLowerCase().includes(q) ||
        sec.keywords.toLowerCase().includes(q)
      );
    });
  }, [sections, category, search]);

  return (
    <div>
      <PageHeader
        title="Help & Complete User Manual"
        subtitle="Your Media. Your Language. Your Device. Step-by-step instructions for Web and Android."
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => navigate('/models')}>
              <HardDriveDownload className="h-3.5 w-3.5" />
              Model Library
            </Button>
            <Button size="sm" variant="primary" onClick={() => navigate('/studio')}>
              <Film className="h-3.5 w-3.5" />
              Open Studio
            </Button>
            <a
              href="https://github.com/Mr-Faisal-0/Linguaflow/releases/tag/v1.0.0"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Smartphone className="h-3.5 w-3.5 text-[var(--success)]" />
              Android APK
              <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" />
            </a>
          </>
        }
      />

      {/* Quick Start Steps Strip */}
      <Card className="mb-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Quick Start — What You Need to Do First
            </h2>
          </div>
          <Badge variant="success">
            <ShieldCheck className="h-3 w-3" />
            100% Local AI
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Step 1 · Download Models</div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Cache <strong>Whisper Base</strong> (or Tiny) + your pair model (e.g. OPUS-MT German→English)
                once with SHA-256 verification.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/models')}>
              <Download className="h-3.5 w-3.5" />
              Go to Model Library
            </Button>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Step 2 · Import Media or Live Audio</div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Drop MP4/MKV/MP3/WAV files in <strong>Studio</strong> or use Microphone / Tab Audio in{' '}
                <strong>Live Translate</strong>.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/studio')}>
              <Film className="h-3.5 w-3.5" />
              Open Translation Studio
            </Button>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Step 3 · Edit, Terms &amp; Export</div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Adjust timing shifts, enforce Glossary rules, verify CPS speed, and export{' '}
                <code>.srt</code>, Dual <code>.vtt</code>, or Dual <code>.ass</code>.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/subtitles')}>
              <Captions className="h-3.5 w-3.5" />
              Open Subtitle Editor
            </Button>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Step 4 · Verify Privacy &amp; Offline</div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Turn on <strong>Strict Offline Mode</strong> for air-gapped processing or check hardware
                acceleration in Diagnostics.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/privacy')}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Open Privacy Center
            </Button>
          </div>
        </div>
      </Card>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
          <input
            type="text"
            aria-label="Search user manual"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search manual (e.g. shortcuts, Android APK, MKV, offline, Whisper, glossary)..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All Sections'],
              ['web', 'Web Guide'],
              ['models', 'Models & Profiles'],
              ['android', 'Android Guide'],
              ['troubleshooting', 'Workflows & FAQ'],
            ] as Array<[HelpCategory, string]>
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={category === id ? 'primary' : 'secondary'}
              onClick={() => setCategory(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Quick Module Directory */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 mb-6">
        {[
          { to: '/', label: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
          { to: '/studio', label: 'Studio', icon: <Film className="h-3.5 w-3.5" /> },
          { to: '/live', label: 'Live Translate', icon: <Mic className="h-3.5 w-3.5" /> },
          { to: '/subtitles', label: 'Subtitle Editor', icon: <Captions className="h-3.5 w-3.5" /> },
          { to: '/models', label: 'Models', icon: <HardDriveDownload className="h-3.5 w-3.5" /> },
          { to: '/languages', label: 'Languages', icon: <Globe2 className="h-3.5 w-3.5" /> },
          { to: '/glossary', label: 'Glossary & TM', icon: <BookMarked className="h-3.5 w-3.5" /> },
          { to: '/queue', label: 'Queue', icon: <ListOrdered className="h-3.5 w-3.5" /> },
          { to: '/history', label: 'History', icon: <History className="h-3.5 w-3.5" /> },
          { to: '/privacy', label: 'Privacy', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
          { to: '/diagnostics', label: 'Diagnostics', icon: <Cpu className="h-3.5 w-3.5" /> },
          { to: '/settings', label: 'Settings', icon: <Settings className="h-3.5 w-3.5" /> },
        ].map((item) => (
          <button
            key={item.to}
            type="button"
            onClick={() => navigate(item.to)}
            className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="text-[var(--accent)]">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Filtered Manual Sections */}
      {filteredSections.length === 0 ? (
        <Card className="text-center py-10 text-xs text-[var(--text-muted)]">
          No manual sections match “{search}”. Try clearing the search box or choosing All Sections.
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredSections.map((sec) => (
            <Card key={sec.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  {sec.title}
                </h2>
                <Badge variant="accent">
                  <Sparkles className="h-3 w-3" />
                  {sec.badge}
                </Badge>
              </div>
              {sec.content}
            </Card>
          ))}
        </div>
      )}

      {/* Markdown Documentation Link */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <span>
          Prefer the full standalone Markdown guide (for offline reading or GitHub)?
        </span>
        <a
          href="https://github.com/Mr-Faisal-0/Linguaflow/blob/main/docs/USER_MANUAL.md"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline"
        >
          View docs/USER_MANUAL.md on GitHub
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
};
