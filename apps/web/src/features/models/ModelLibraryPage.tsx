import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { ModelTask, QualityProfile } from '@linguaflow/contracts';
import { getLanguageByCode } from '@linguaflow/language-registry';
import { MODEL_CATALOG, isModelLicensePermitted } from '@linguaflow/model-registry';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  ProgressTrack,
} from '@/components/ui/Primitives';
import { formatBytes } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

export const ModelLibraryPage: React.FC = () => {
  const {
    installedModels,
    downloadProgress,
    preferences,
    hardware,
    downloadModel,
    pauseModelDownload,
    cancelModelDownload,
    removeInstalledModel,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | ModelTask>('all');
  const [profileFilter, setProfileFilter] = useState<'all' | QualityProfile>('all');
  const [onlyInstalled, setOnlyInstalled] = useState(false);

  const installedMap = useMemo(
    () => new Map(installedModels.map((m) => [m.modelId, m])),
    [installedModels],
  );

  const totalInstalledBytes = useMemo(
    () =>
      installedModels
        .filter((m) => m.state === 'INSTALLED')
        .reduce((sum, m) => sum + m.downloadedBytes, 0),
    [installedModels],
  );

  const filteredModels = useMemo(() => {
    return MODEL_CATALOG.filter((m) => {
      if (taskFilter !== 'all' && m.task !== taskFilter) return false;
      if (profileFilter !== 'all' && m.profileTier !== profileFilter) return false;
      const rec = installedMap.get(m.id);
      if (onlyInstalled && rec?.state !== 'INSTALLED') return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const langMatch = m.supportedLanguages.some((c) => {
          const info = getLanguageByCode(c);
          return c.includes(q) || (info?.name.toLowerCase().includes(q) ?? false);
        });
        const textMatch =
          m.name.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.license.toLowerCase().includes(q);
        if (!langMatch && !textMatch) return false;
      }
      return true;
    });
  }, [taskFilter, profileFilter, onlyInstalled, search, installedMap]);

  return (
    <div>
      <PageHeader
        title="Model Library"
        subtitle="Download, verify (SHA-256), and manage offline open-weight AI models directly from official sources."
        actions={
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <HardDrive className="h-4 w-4 text-[var(--accent)]" />
            <span className="font-mono-code">
              {installedModels.filter((m) => m.state === 'INSTALLED').length} installed ·{' '}
              {formatBytes(totalInstalledBytes)}
            </span>
          </div>
        }
      />

      {/* Filters */}
      <Card className="mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model, language (German, Hindi, Japanese), or license..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <select
            aria-label="Filter by task"
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value as 'all' | ModelTask)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Tasks</option>
            <option value="asr">Speech Recognition (ASR)</option>
            <option value="translation">Translation (NMT)</option>
            <option value="vad">Voice Activity (VAD)</option>
          </select>

          <select
            aria-label="Filter by profile"
            value={profileFilter}
            onChange={(e) => setProfileFilter(e.target.value as 'all' | QualityProfile)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Hardware Profiles</option>
            <option value="FAST">FAST</option>
            <option value="BALANCED">BALANCED</option>
            <option value="MAX_QUALITY">MAX QUALITY</option>
          </select>

          <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={onlyInstalled}
              onChange={(e) => setOnlyInstalled(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Installed Offline Only</span>
          </label>
        </div>
      </Card>

      {/* Catalog Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredModels.map((model) => {
          const rec = installedMap.get(model.id);
          const prog = downloadProgress[model.id];
          const isWebCompatible =
            model.runtimes.includes('web_onnx') || model.runtimes.includes('web_wasm');
          const permitted = isModelLicensePermitted(model, preferences.allowNonCommercialModels);
          const ramWarning =
            hardware?.estimatedRamGb != null &&
            model.estimatedRamMb > hardware.estimatedRamGb * 1024 * 0.7;

          return (
            <Card key={model.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {model.name}
                      </h3>
                      <Badge variant="accent">{model.task.toUpperCase()}</Badge>
                      <Badge>{model.profileTier}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono-code">
                      <span>v{model.version}</span>
                      <span>·</span>
                      <span>{formatBytes(model.requiredStorageBytes)}</span>
                      <span>·</span>
                      <span>~{model.estimatedRamMb} MB RAM</span>
                      <span>·</span>
                      <span>{model.quantization}</span>
                    </div>
                  </div>

                  <Badge variant={model.commercialAllowed ? 'success' : 'warning'}>
                    {model.license}
                  </Badge>
                </div>

                <p className="mt-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {model.description}
                </p>

                {/* Hardware & License Warnings */}
                {!permitted && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-2.5 text-[11px] text-[var(--warning)]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Blocked by commercial-safe license policy ({model.license}). Enable "Allow Non-Commercial Models" in Settings to use for personal/research tasks.
                    </span>
                  </div>
                )}

                {ramWarning && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-2 text-[11px] text-[var(--warning)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Estimated RAM ({model.estimatedRamMb} MB) approaches browser limit (~{hardware?.estimatedRamGb} GB device memory).
                    </span>
                  </div>
                )}

                {!isWebCompatible && (
                  <div className="mt-2 text-[11px] text-[var(--text-muted)]">
                    Target runtime: <span className="font-mono-code">Android Native ({model.runtimes.join(', ')})</span> — managed in the Android APK.
                  </div>
                )}

                {model.sha256 && (
                  <div className="mt-2.5 text-[11px] text-[var(--text-muted)] font-mono-code truncate">
                    SHA-256: {model.sha256}
                  </div>
                )}

                {model.knownLimitations.length > 0 && (
                  <div className="mt-2 text-[11px] text-[var(--text-muted)]">
                    Note: {model.knownLimitations[0]}
                  </div>
                )}
              </div>

              {/* Download / Install Controls */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                {prog && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-code text-[var(--text-secondary)]">
                      <span>
                        {prog.stage === 'verifying'
                          ? 'Verifying SHA-256...'
                          : prog.stage === 'storing'
                            ? 'Persisting to OPFS/IndexedDB...'
                            : `${formatBytes(prog.downloadedBytes)} / ${formatBytes(prog.totalBytes)} (${formatBytes(prog.bytesPerSec)}/s)`}
                      </span>
                      <span>{prog.percent}%</span>
                    </div>
                    <ProgressTrack value={prog.percent} />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={model.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                  >
                    Source Repo
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <div className="flex items-center gap-2">
                    {!isWebCompatible ? (
                      <Badge>Android APK Only</Badge>
                    ) : rec?.state === 'INSTALLED' ? (
                      <>
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified Offline ({rec.storageBackend.toUpperCase()})
                        </Badge>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void removeInstalledModel(model.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </>
                    ) : rec?.state === 'DOWNLOADING' || prog ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => pauseModelDownload(model.id)}
                        >
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => cancelModelDownload(model.id)}
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      </>
                    ) : rec?.state === 'PAUSED' ? (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => downloadModel(model.id)}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Resume
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => cancelModelDownload(model.id)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant={rec?.state === 'FAILED' ? 'secondary' : 'primary'}
                        disabled={!permitted}
                        onClick={() => downloadModel(model.id)}
                      >
                        {rec?.state === 'FAILED' ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry Download
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            Download ({formatBytes(model.requiredStorageBytes)})
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
