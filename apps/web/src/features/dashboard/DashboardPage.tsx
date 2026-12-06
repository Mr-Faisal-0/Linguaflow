import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Globe2,
  HardDrive,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getAllLanguages, evaluateLanguagePairCompatibility } from '@linguaflow/language-registry';
import { MODEL_CATALOG } from '@linguaflow/model-registry';
import { Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui/Primitives';
import { formatBytes, formatDurationSec } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

const FEATURED_PAIRS = [
  { src: 'de', tgt: 'en', label: 'German → English' },
  { src: 'en', tgt: 'hi', label: 'English → Hindi' },
  { src: 'hi', tgt: 'en', label: 'Hindi → English' },
  { src: 'ja', tgt: 'en', label: 'Japanese → English' },
  { src: 'ar', tgt: 'en', label: 'Arabic → English' },
  { src: 'fr', tgt: 'en', label: 'French → English' },
];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    jobs,
    installedModels,
    hardware,
    preferences,
    privacyAudit,
    selectActiveJob,
  } = useAppStore();

  const installedIds = new Set(
    installedModels.filter((m) => m.state === 'INSTALLED').map((m) => m.modelId),
  );
  const activeJobs = jobs.filter((j) => j.status === 'RUNNING' || j.status === 'QUEUED');
  const recentJobs = jobs.slice(0, 5);
  const allLanguages = getAllLanguages();

  const storageRemaining =
    hardware?.storageQuotaBytes != null && hardware.storageUsedBytes != null
      ? Math.max(0, hardware.storageQuotaBytes - hardware.storageUsedBytes)
      : null;

  return (
    <div>
      <PageHeader
        title="Studio Overview"
        subtitle="Your Media. Your Language. Your Device. Local-first speech recognition and translation."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/live')}>
              <Mic className="h-4 w-4" />
              Live Translate
            </Button>
            <Button variant="primary" onClick={() => navigate('/studio')}>
              <Film className="h-4 w-4" />
              Open Translation Studio
            </Button>
          </>
        }
      />

      {/* Local-first assurance strip */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--success-soft)] text-[var(--success)]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              {preferences.strictOfflineMode ? 'Strict Offline Air-Gap Active' : 'Private Device Execution'}
            </span>
            <span className="text-[var(--text-secondary)]">
              {' '}
              — Media stays in browser memory & IndexedDB. Zero accounts, zero analytics, zero remote translation APIs.
            </span>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => navigate('/privacy')}>
          Privacy Audit
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Real telemetry KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Installed Offline Models</span>
            <Download className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">{installedIds.size}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {formatBytes(privacyAudit.installedModelBytes)} cached locally
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Recent Projects</span>
            <Activity className="h-4 w-4 text-[var(--success)]" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">{jobs.length}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {activeJobs.length > 0
              ? `${activeJobs.length} job currently running`
              : `${formatBytes(privacyAudit.subtitleAndHistoryBytes)} subtitle DB`}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Browser Storage Available</span>
            <HardDrive className="h-4 w-4 text-[var(--warning)]" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">
            {storageRemaining !== null ? formatBytes(storageRemaining) : 'Checking…'}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {hardware?.opfsAvailable ? 'OPFS + IndexedDB active' : 'IndexedDB persistence'}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Compute Runtime</span>
            <Cpu className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-2 text-lg font-semibold truncate">
            {hardware?.activeAccelerators[0] ?? 'Detecting…'}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {hardware?.cpuCores ?? '-'} cores · Profile {preferences.qualityProfile}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Projects */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Translations</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Persisted locally in IndexedDB; click to inspect or export subtitles.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate('/history')}>
              View all
            </Button>
          </div>

          {recentJobs.length === 0 ? (
            <EmptyState
              icon={<Film className="h-5 w-5" />}
              title="No local translation projects yet"
              description="Import a movie, lecture, or podcast in Translation Studio or start a Live Translate session."
              action={
                <Button variant="primary" onClick={() => navigate('/studio')}>
                  Import Media File
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {job.title}
                      </span>
                      <Badge
                        variant={
                          job.status === 'COMPLETED'
                            ? 'success'
                            : job.status === 'FAILED'
                              ? 'danger'
                              : job.status === 'RUNNING'
                                ? 'accent'
                                : 'neutral'
                        }
                      >
                        {job.status}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] font-mono-code">
                      <span>
                        {job.config.sourceLanguage.toUpperCase()} → {job.config.targetLanguage.toUpperCase()}
                      </span>
                      <span>{job.cues.length} cues</span>
                      {job.mediaMetadata?.durationSec ? (
                        <span>{formatDurationSec(job.mediaMetadata.durationSec)}</span>
                      ) : null}
                      {job.activeAccelerator && <span>{job.activeAccelerator}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        selectActiveJob(job.id);
                        navigate('/subtitles');
                      }}
                    >
                      Edit Subtitles
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        selectActiveJob(job.id);
                        navigate('/studio');
                      }}
                    >
                      Studio
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Language Pair Readiness */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Offline Pair Readiness
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {allLanguages.length} languages registered · live model check
              </p>
            </div>
            <Globe2 className="h-4 w-4 text-[var(--text-muted)]" />
          </div>

          <div className="space-y-2.5">
            {FEATURED_PAIRS.map((pair) => {
              const compat = evaluateLanguagePairCompatibility(
                pair.src,
                pair.tgt,
                MODEL_CATALOG,
                installedIds,
                { allowNonCommercial: preferences.allowNonCommercialModels },
              );
              const ready = !compat.requiresDownload && installedIds.size > 0;
              return (
                <div
                  key={`${pair.src}-${pair.tgt}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-medium text-[var(--text-primary)]">{pair.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[175px]">
                      {compat.recommendedModelId ?? 'Whisper direct'}
                    </div>
                  </div>
                  {ready ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Offline
                    </Badge>
                  ) : (
                    <Badge variant="warning">On-Demand</Badge>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <Button size="sm" variant="ghost" onClick={() => navigate('/languages')}>
              Language Matrix
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/models')}>
              <Sparkles className="h-3.5 w-3.5" />
              Model Library
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};
