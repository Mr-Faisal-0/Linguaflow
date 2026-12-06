import React, { useRef, useState } from 'react';
import { BookMarked, Download, Plus, Trash2, Upload } from 'lucide-react';
import type { GlossaryEntry } from '@linguaflow/contracts';
import {
  exportGlossaryToJson,
  importGlossaryFromJson,
} from '@linguaflow/glossary-core';
import { getAllLanguages } from '@linguaflow/language-registry';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from '@/components/ui/Primitives';
import { triggerTextDownload } from '@/components/ui/formatters';
import { useAppStore } from '@/store/useAppStore';

export const GlossaryPage: React.FC = () => {
  const fileRef = useRef<HTMLInputElement>(null);
  const {
    glossary,
    translationMemory,
    upsertGlossary,
    removeGlossary,
    importGlossaryBatch,
    clearTm,
    pushToast,
  } = useAppStore();

  const [sourceTerm, setSourceTerm] = useState('');
  const [targetTerm, setTargetTerm] = useState('');
  const [sourceLang, setSourceLang] = useState('*');
  const [targetLang, setTargetLang] = useState('*');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [isProperNoun, setIsProperNoun] = useState(true);
  const [notes, setNotes] = useState('');

  const languages = getAllLanguages();

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceTerm.trim() || !targetTerm.trim()) return;
    const now = Date.now();
    const entry: GlossaryEntry = {
      id: `gloss-${now}-${Math.random().toString(36).slice(2, 6)}`,
      sourceTerm: sourceTerm.trim(),
      targetTerm: targetTerm.trim(),
      sourceLang,
      targetLang,
      caseSensitive,
      isProperNoun,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    await upsertGlossary(entry);
    setSourceTerm('');
    setTargetTerm('');
    setNotes('');
    pushToast({ kind: 'success', title: 'Glossary Rule Saved' });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const entries = importGlossaryFromJson(text);
      await importGlossaryBatch(entries);
      pushToast({
        kind: 'success',
        title: 'Glossary Imported',
        detail: `Added ${entries.length} rules from ${file.name}.`,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Invalid Glossary File',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div>
      <PageHeader
        title="Glossary & Translation Memory"
        subtitle="Preserve proper nouns, technical terms, and consistent phrasing across every local translation."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportJson(f);
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={glossary.length === 0}
              onClick={() =>
                triggerTextDownload(
                  exportGlossaryToJson(glossary),
                  'linguaflow-glossary.json',
                  'application/json',
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Rule Form */}
        <Card className="lg:col-span-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            Add Terminology Rule
          </h2>
          <form onSubmit={(e) => void handleAdd(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Source Term / Proper Noun
              </label>
              <input
                type="text"
                required
                value={sourceTerm}
                onChange={(e) => setSourceTerm(e.target.value)}
                placeholder="e.g. Bundesverfassungsgericht"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Preferred Translation
              </label>
              <input
                type="text"
                required
                value={targetTerm}
                onChange={(e) => setTargetTerm(e.target.value)}
                placeholder="e.g. Federal Constitutional Court"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Source Language
                </label>
                <select
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
                >
                  <option value="*">Any (*)</option>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Target Language
                </label>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
                >
                  <option value="*">Any (*)</option>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[var(--text-secondary)] pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Case sensitive
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isProperNoun}
                  onChange={(e) => setIsProperNoun(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Protect as proper noun
              </label>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional domain note..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
            />

            <Button type="submit" variant="primary" className="w-full">
              <Plus className="h-4 w-4" />
              Save Glossary Rule
            </Button>
          </form>
        </Card>

        {/* Active Glossary Rules & Translation Memory */}
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Active Glossary Rules ({glossary.length})
              </h2>
            </div>

            {glossary.length === 0 ? (
              <EmptyState
                icon={<BookMarked className="h-5 w-5" />}
                title="No glossary rules yet"
                description="Add character names, technical acronyms, or domain terminology to enforce consistent translation."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {glossary.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium text-[var(--text-primary)]">
                          {entry.sourceTerm}
                        </span>
                        <span className="text-[var(--text-muted)]">→</span>
                        <span className="font-medium text-[var(--accent)]">
                          {entry.targetTerm}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono-code">
                        <span>
                          {entry.sourceLang}→{entry.targetLang}
                        </span>
                        {entry.isProperNoun && <Badge>Proper Noun</Badge>}
                        {entry.caseSensitive && <Badge>Case Sensitive</Badge>}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void removeGlossary(entry.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Local Translation Memory ({translationMemory.length})
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Caches identical translated segments locally for instant reuse.
                </p>
              </div>
              {translationMemory.length > 0 && (
                <Button size="sm" variant="danger" onClick={() => void clearTm()}>
                  Clear TM
                </Button>
              )}
            </div>

            {translationMemory.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Translation Memory populates automatically as you translate media.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)] text-xs">
                {translationMemory.slice(0, 40).map((tm) => (
                  <div key={tm.key} className="py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[var(--text-secondary)] truncate">{tm.sourceText}</div>
                      <div className="text-[var(--text-primary)] font-medium truncate">
                        {tm.translatedText}
                      </div>
                    </div>
                    <Badge>{tm.hitCount} hits</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
