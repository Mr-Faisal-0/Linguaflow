import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FolderOpen, History, Search, Trash2 } from 'lucide-react';
import { serializeToSrt } from '@linguaflow/subtitle-core';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from '@/components/ui/Primitives';
import { triggerTextDownload } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

export const HistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { jobs, selectActiveJob, removeJob } = useAppStore();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return jobs;
    const q = query.toLowerCase();
    return jobs.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.config.sourceLanguage.toLowerCase().includes(q) ||
        j.config.targetLanguage.toLowerCase().includes(q),
    );
  }, [jobs, query]);

  return (
    <div>
      <PageHeader
        title="Translation History"
        subtitle="Reopen previously processed projects, edit synchronized subtitles, or export tracks offline."
      />

      <div className="relative mb-5 max-w-md">
        <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter projects by title or language..."
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)]"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No saved history entries"
          description="Completed or in-progress media translations are automatically saved to local IndexedDB."
          action={
            <Button variant="primary" onClick={() => navigate('/studio')}>
              Translate Media
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((job) => (
            <Card key={job.id} className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {job.title}
                  </h3>
                  <Badge variant={job.status === 'COMPLETED' ? 'success' : 'neutral'}>
                    {job.status}
                  </Badge>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-[var(--text-secondary)] font-mono-code">
                  <span>
                    {job.config.sourceLanguage.toUpperCase()} → {job.config.targetLanguage.toUpperCase()}
                  </span>
                  <span>·</span>
                  <span>{job.cues.length} cues</span>
                  <span>·</span>
                  <span>{new Date(job.updatedAt).toLocaleString()}</span>
                </div>
                {job.cues[0] && (
                  <p className="mt-2.5 text-xs text-[var(--text-muted)] line-clamp-2 italic">
                    “{job.cues[0].translatedText || job.cues[0].sourceText}”
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      selectActiveJob(job.id);
                      navigate('/studio');
                    }}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Reopen
                  </Button>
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
                </div>

                <div className="flex items-center gap-1.5">
                  {job.cues.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        triggerTextDownload(
                          serializeToSrt(job.cues, { mode: 'translated' }),
                          `${job.title}.srt`,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => void removeJob(job.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
