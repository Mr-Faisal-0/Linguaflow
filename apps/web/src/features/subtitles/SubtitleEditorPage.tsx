import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Merge,
  Replace,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SubtitleFormat } from '@linguaflow/contracts';
import {
  analyzeSubtitleDiagnostics,
  formatSrtTimestamp,
  parseTimestampToMs,
  serializeSubtitles,
} from '@linguaflow/subtitle-core';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from '@/components/ui/Primitives';
import { triggerTextDownload } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

export const SubtitleEditorPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    jobs,
    activeJobId,
    preferences,
    selectActiveJob,
    updateActiveJobCue,
    deleteActiveJobCue,
    mergeActiveJobCueWithNext,
    splitActiveJobCue,
    shiftActiveJobCues,
    searchReplaceActiveJobCues,
    importSubtitlesIntoActiveJob,
    applyGlossaryToActiveJob,
    pushToast,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [replaceField, setReplaceField] = useState<'translatedText' | 'sourceText' | 'both'>(
    'translatedText',
  );
  const [filterText, setFilterText] = useState('');

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) ?? jobs[0] ?? null,
    [jobs, activeJobId],
  );

  const diagnostics = useMemo(
    () => new Map(analyzeSubtitleDiagnostics(activeJob?.cues ?? []).map((d) => [d.cueId, d])),
    [activeJob?.cues],
  );

  const visibleCues = useMemo(() => {
    const all = activeJob?.cues ?? [];
    if (!filterText.trim()) return all;
    const q = filterText.toLowerCase();
    return all.filter(
      (c) =>
        c.translatedText.toLowerCase().includes(q) ||
        c.sourceText.toLowerCase().includes(q) ||
        (c.speaker ?? '').toLowerCase().includes(q),
    );
  }, [activeJob?.cues, filterText]);

  const warningCount = useMemo(() => {
    let count = 0;
    for (const d of diagnostics.values()) {
      if (d.warnings.length > 0) count += 1;
    }
    return count;
  }, [diagnostics]);

  const handleImportSubtitleFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    const format: SubtitleFormat =
      ext === 'vtt' ? 'vtt' : ext === 'ass' || ext === 'ssa' ? 'ass' : 'srt';
    const text = await file.text();
    const count = await importSubtitlesIntoActiveJob(text, format, file.name);
    pushToast({
      kind: 'success',
      title: `Imported ${count} cues`,
      detail: `Loaded ${file.name} (${format.toUpperCase()}).`,
    });
  };

  const handleExport = (format: SubtitleFormat, mode: 'translated' | 'source' | 'dual') => {
    if (!activeJob || activeJob.cues.length === 0) return;
    const out = serializeSubtitles(activeJob.cues, format, {
      mode,
      includeSpeakerLabels: preferences.subtitleAppearance.showSpeakerLabels,
      title: activeJob.title,
    });
    triggerTextDownload(out, `${activeJob.title}.${mode}.${format}`);
  };

  const handleSearchReplace = async () => {
    if (!searchQuery) return;
    const count = await searchReplaceActiveJobCues(searchQuery, replaceValue, replaceField);
    pushToast({
      kind: 'info',
      title: 'Search & Replace Complete',
      detail: `Updated ${count} occurrence${count === 1 ? '' : 's'}.`,
    });
  };

  const handleApplyGlossary = async () => {
    const count = await applyGlossaryToActiveJob();
    pushToast({
      kind: 'success',
      title: 'Glossary Applied',
      detail:
        count > 0
          ? `Enforced ${count} glossary term match${count === 1 ? '' : 'es'}.`
          : 'No matching glossary rules needed changes.',
    });
  };

  return (
    <div>
      <PageHeader
        title="Subtitle Editor"
        subtitle="Edit translated text, preserve original transcripts, adjust timestamps, and validate reading speed."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".srt,.vtt,.ass,.ssa"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportSubtitleFile(f);
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              Import SRT/VTT/ASS
            </Button>
            {activeJob && activeJob.cues.length > 0 && (
              <>
                <Button size="sm" variant="primary" onClick={() => handleExport('srt', 'translated')}>
                  <Download className="h-3.5 w-3.5" />
                  SRT
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleExport('vtt', 'dual')}>
                  Dual VTT
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleExport('ass', 'dual')}>
                  Dual ASS
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleExport('srt', 'source')}>
                  Source SRT
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Project switcher + global timing/search tools */}
      <Card className="mb-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select project"
              value={activeJob?.id ?? ''}
              onChange={(e) => selectActiveJob(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
            >
              {jobs.length === 0 && <option value="">No active project</option>}
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.cues.length} cues)
                </option>
              ))}
            </select>

            <Badge variant={warningCount > 0 ? 'warning' : 'success'}>
              {warningCount > 0 ? (
                <>
                  <AlertTriangle className="h-3 w-3" />
                  {warningCount} timing/CPS alerts
                </>
              ) : (
                'All cues within CPS limits'
              )}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[var(--text-secondary)] mr-1">Shift all:</span>
            {[-500, -100, 100, 500].map((delta) => (
              <Button
                key={delta}
                size="sm"
                variant="secondary"
                disabled={!activeJob}
                onClick={() => void shiftActiveJobCues(delta)}
              >
                {delta > 0 ? `+${delta}ms` : `${delta}ms`}
              </Button>
            ))}
            <Button size="sm" variant="secondary" disabled={!activeJob} onClick={() => void handleApplyGlossary()}>
              <Sparkles className="h-3.5 w-3.5" />
              Apply Glossary
            </Button>
          </div>
        </div>

        {/* Search, filter & replace */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter visible cues..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find text..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={replaceValue}
            onChange={(e) => setReplaceValue(e.target.value)}
            placeholder="Replace with..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
          <select
            value={replaceField}
            onChange={(e) =>
              setReplaceField(e.target.value as 'translatedText' | 'sourceText' | 'both')
            }
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="translatedText">Translated Track</option>
            <option value="sourceText">Source Transcript</option>
            <option value="both">Both Tracks</option>
          </select>
          <Button
            size="sm"
            variant="secondary"
            disabled={!searchQuery || !activeJob}
            onClick={() => void handleSearchReplace()}
          >
            <Replace className="h-3.5 w-3.5" />
            Replace All
          </Button>
        </div>
      </Card>

      {/* Cue Rows */}
      {!activeJob || activeJob.cues.length === 0 ? (
        <EmptyState
          icon={<Upload className="h-5 w-5" />}
          title="No subtitles loaded"
          description="Translate a media file in Translation Studio or import an existing SRT, VTT, or ASS subtitle file."
          action={
            <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
              Import Subtitle File
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleCues.map((cue) => {
            const diag = diagnostics.get(cue.id);
            return (
              <Card key={cue.id} className="p-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-code">
                    <Badge>#{cue.index}</Badge>
                    <input
                      aria-label={`Start timestamp cue ${cue.index}`}
                      defaultValue={formatSrtTimestamp(cue.startMs)}
                      onBlur={(e) => {
                        try {
                          const ms = parseTimestampToMs(e.target.value);
                          void updateActiveJobCue(cue.id, { startMs: ms });
                        } catch {
                          // Ignore malformed intermediate edit
                        }
                      }}
                      className="w-28 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                    />
                    <span className="text-[var(--text-muted)]">→</span>
                    <input
                      aria-label={`End timestamp cue ${cue.index}`}
                      defaultValue={formatSrtTimestamp(cue.endMs)}
                      onBlur={(e) => {
                        try {
                          const ms = parseTimestampToMs(e.target.value);
                          void updateActiveJobCue(cue.id, { endMs: ms });
                        } catch {
                          // Ignore malformed intermediate edit
                        }
                      }}
                      className="w-28 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                    />
                    <input
                      aria-label={`Speaker label cue ${cue.index}`}
                      placeholder="Speaker"
                      defaultValue={cue.speaker ?? ''}
                      onBlur={(e) =>
                        void updateActiveJobCue(cue.id, {
                          speaker: e.target.value.trim() || undefined,
                        })
                      }
                      className="w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-sans"
                    />
                    {diag && (
                      <Badge variant={diag.warnings.length > 0 ? 'warning' : 'neutral'}>
                        {diag.charsPerSecond} CPS · {diag.maxLineLength}c
                        {diag.warnings.length > 0 ? ` (${diag.warnings[0]})` : ''}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Split cue in half"
                      onClick={() => void splitActiveJobCue(cue.id)}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Split
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Merge with next cue"
                      onClick={() => void mergeActiveJobCueWithNext(cue.id)}
                    >
                      <Merge className="h-3.5 w-3.5" />
                      Merge Next
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Delete cue"
                      onClick={() => void deleteActiveJobCue(cue.id)}
                      className="text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Original Transcript (Preserved Read-Only Source Track)
                    </div>
                    <textarea
                      rows={2}
                      dir="auto"
                      value={cue.sourceText}
                      readOnly
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs text-[var(--text-secondary)] resize-y"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Translated Subtitle Track (Editable)
                    </div>
                    <textarea
                      rows={2}
                      dir="auto"
                      value={cue.translatedText}
                      onChange={(e) =>
                        void updateActiveJobCue(cue.id, { translatedText: e.target.value })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] resize-y focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
