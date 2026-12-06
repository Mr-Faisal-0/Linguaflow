import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ListOrdered, Pause, Play, RefreshCw, Square, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressTrack,
} from '@/components/ui/Primitives';
import { useAppStore } from '@/store/useAppStore';

export const QueuePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    jobs,
    pauseJob,
    cancelJob,
    resumeOrRetryJob,
    removeJob,
    selectActiveJob,
  } = useAppStore();

  return (
    <div>
      <PageHeader
        title="Processing Queue"
        subtitle="Monitor active, paused, failed, and completed local inference jobs with recoverable stage state."
        actions={
          <Button variant="primary" onClick={() => navigate('/studio')}>
            New Translation Job
          </Button>
        }
      />

      {jobs.length === 0 ? (
        <EmptyState
          icon={<ListOrdered className="h-5 w-5" />}
          title="Queue is empty"
          description="Jobs created in Translation Studio or Live Translate appear here with chunk progress and stage timings."
          action={
            <Button variant="primary" onClick={() => navigate('/studio')}>
              Go to Studio
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <Card key={job.id} className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{job.title}</h3>
                    <Badge
                      variant={
                        job.status === 'COMPLETED'
                          ? 'success'
                          : job.status === 'FAILED'
                            ? 'danger'
                            : job.status === 'RUNNING'
                              ? 'accent'
                              : 'warning'
                      }
                    >
                      {job.status} · {job.stage}
                    </Badge>
                    {job.activeAccelerator && <Badge>{job.activeAccelerator}</Badge>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] font-mono-code">
                    <span>
                      {job.config.sourceLanguage} → {job.config.targetLanguage}
                    </span>
                    <span>
                      Chunks: {job.processedChunks}/{job.totalChunks}
                    </span>
                    <span>Cues: {job.cues.length}</span>
                    {job.activeAsrModelId && <span>ASR: {job.activeAsrModelId}</span>}
                    {job.activeTranslationModelId && <span>MT: {job.activeTranslationModelId}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {job.status === 'RUNNING' && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => pauseJob(job.id)}>
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => cancelJob(job.id)}>
                        <Square className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                    </>
                  )}
                  {(job.status === 'PAUSED' || job.status === 'FAILED' || job.status === 'CANCELLED') && (
                    <Button size="sm" variant="secondary" onClick={() => void resumeOrRetryJob(job)}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      {job.status === 'PAUSED' ? 'Resume' : 'Retry'}
                    </Button>
                  )}
                  {job.cues.length > 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        selectActiveJob(job.id);
                        navigate('/subtitles');
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Subtitles
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => void removeJob(job.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                  </Button>
                </div>
              </div>

              <ProgressTrack value={job.progress} />

              {job.error && (
                <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-2.5 text-xs text-[var(--danger)]">
                  <strong>{job.error.category}:</strong> {job.error.message}
                  {job.error.suggestion ? ` — ${job.error.suggestion}` : ''}
                </div>
              )}

              {job.stageMetrics.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[11px] font-mono-code text-[var(--text-muted)]">
                  {job.stageMetrics.map((m) => (
                    <span key={m.stage} className="rounded bg-[var(--bg-panel)] px-2 py-0.5">
                      {m.stage}: {m.durationMs != null ? `${(m.durationMs / 1000).toFixed(2)}s` : 'active'}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
