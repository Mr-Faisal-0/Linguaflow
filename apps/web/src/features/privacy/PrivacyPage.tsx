import React, { useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, Trash2, WifiOff } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  ToggleSwitch,
} from '@/components/ui/Primitives';
import { formatBytes } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

export const PrivacyPage: React.FC = () => {
  const {
    preferences,
    privacyAudit,
    updatePreferences,
    clearHistory,
    clearTm,
    wipeEverything,
    pushToast,
  } = useAppStore();

  const [confirmWipe, setConfirmWipe] = useState(false);

  return (
    <div>
      <PageHeader
        title="Privacy Center"
        subtitle="Verify exactly what stays on your device, inspect local storage footprints, and enforce air-gapped offline execution."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[var(--success)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Local-First Guarantees
              </h2>
            </div>
            <Badge variant="success">Zero Cloud Uploads</Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                Processed 100% Locally
              </div>
              <ul className="mt-2 space-y-1 text-[var(--text-secondary)] list-disc list-inside">
                <li>Video & audio file decoding</li>
                <li>16 kHz PCM extraction & VAD</li>
                <li>Whisper speech recognition</li>
                <li>OPUS-MT / M2M-100 translation</li>
                <li>Microphone & tab audio streams</li>
              </ul>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[var(--accent)]" />
                External Network Activity
              </div>
              <ul className="mt-2 space-y-1 text-[var(--text-secondary)] list-disc list-inside">
                <li>Zero user accounts or sign-in</li>
                <li>Zero analytics or telemetry</li>
                <li>Zero media bytes sent remotely</li>
                <li>Only user-initiated model downloads from huggingface.co</li>
              </ul>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <ToggleSwitch
              label="Strict Offline Mode (Air-Gap)"
              description="Blocks all Hugging Face network fetches and runs inference strictly from locally cached OPFS / IndexedDB / Cache API weights."
              checked={preferences.strictOfflineMode}
              onChange={(v) => void updatePreferences({ strictOfflineMode: v })}
            />
            {preferences.strictOfflineMode && (
              <div className="mt-2 flex items-center gap-2 text-xs text-[var(--success)]">
                <WifiOff className="h-3.5 w-3.5" />
                <span>External model network calls are blocked in AI and download workers.</span>
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Local Data Footprint & Cleanup
          </h2>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Installed Model Weights</span>
              <span className="font-mono-code">{formatBytes(privacyAudit.installedModelBytes)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">History & Subtitle Tracks</span>
              <span className="font-mono-code">
                {formatBytes(privacyAudit.subtitleAndHistoryBytes)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Active Session Media (RAM only)</span>
              <span className="font-mono-code">{formatBytes(privacyAudit.localMediaBytes)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Glossary & Translation Memory</span>
              <span className="font-mono-code">
                {privacyAudit.glossaryCount} rules · {privacyAudit.translationMemoryCount} TM
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Button
              size="sm"
              variant="secondary"
              className="w-full justify-start"
              onClick={async () => {
                await clearHistory();
                pushToast({ kind: 'info', title: 'Project History Cleared' });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete All Project History & Subtitles
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="w-full justify-start"
              onClick={async () => {
                await clearTm();
                pushToast({ kind: 'info', title: 'Translation Memory Cleared' });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Translation Memory Cache
            </Button>

            {!confirmWipe ? (
              <Button
                size="sm"
                variant="danger"
                className="w-full justify-start"
                onClick={() => setConfirmWipe(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Wipe All Local Data & Models
              </Button>
            ) : (
              <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 space-y-2">
                <div className="text-xs text-[var(--danger)] font-medium">
                  Confirm wiping all IndexedDB stores, OPFS weights, and Transformers cache?
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await wipeEverything();
                      setConfirmWipe(false);
                      pushToast({ kind: 'success', title: 'All Local Data Wiped' });
                    }}
                  >
                    Confirm Full Wipe
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmWipe(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
