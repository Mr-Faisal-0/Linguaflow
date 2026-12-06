import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Globe2, Search } from 'lucide-react';
import {
  evaluateLanguagePairCompatibility,
  getAllLanguages,
} from '@linguaflow/language-registry';
import { MODEL_CATALOG } from '@linguaflow/model-registry';
import {
  Badge,
  Card,
  LanguageSelect,
  PageHeader,
} from '@/components/ui/Primitives';
import { useAppStore } from '@/store/useAppStore';

export const LanguageExplorerPage: React.FC = () => {
  const { installedModels, preferences } = useAppStore();
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [matrixSrc, setMatrixSrc] = useState('de');
  const [matrixTgt, setMatrixTgt] = useState('en');

  const allLanguages = getAllLanguages();
  const regions = useMemo(
    () => Array.from(new Set(allLanguages.map((l) => l.region))),
    [allLanguages],
  );

  const installedIds = useMemo(
    () =>
      new Set(
        installedModels.filter((m) => m.state === 'INSTALLED').map((m) => m.modelId),
      ),
    [installedModels],
  );

  const pairResult = useMemo(
    () =>
      evaluateLanguagePairCompatibility(matrixSrc, matrixTgt, MODEL_CATALOG, installedIds, {
        allowNonCommercial: preferences.allowNonCommercialModels,
      }),
    [matrixSrc, matrixTgt, installedIds, preferences.allowNonCommercialModels],
  );

  const filtered = useMemo(() => {
    return allLanguages.filter((l) => {
      if (regionFilter !== 'all' && l.region !== regionFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          l.name.toLowerCase().includes(q) ||
          l.nativeName.toLowerCase().includes(q) ||
          l.code.toLowerCase().includes(q) ||
          l.script.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allLanguages, regionFilter, search]);

  return (
    <div>
      <PageHeader
        title="Language Explorer"
        subtitle="Inspect ASR, NMT, RTL script, TTS coverage, and real model compatibility across 47 global & regional languages."
      />

      {/* Interactive Pair Matrix Checker */}
      <Card className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Globe2 className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Language-Pair Compatibility Matrix
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <LanguageSelect
              id="matrix-src"
              label="Source Language"
              value={matrixSrc}
              onChange={setMatrixSrc}
            />
          </div>
          <div className="hidden md:flex md:col-span-1 justify-center pb-2 text-[var(--text-muted)]">
            <ArrowRight className="h-4 w-4" />
          </div>
          <div className="md:col-span-4">
            <LanguageSelect
              id="matrix-tgt"
              label="Target Language"
              value={matrixTgt}
              onChange={setMatrixTgt}
            />
          </div>
          <div className="md:col-span-3 flex items-center justify-end pb-1">
            <Badge
              variant={
                pairResult.tier === 'FULL'
                  ? 'success'
                  : pairResult.tier === 'UNSUPPORTED'
                    ? 'danger'
                    : pairResult.tier === 'EXPERIMENTAL' || pairResult.tier === 'LIMITED'
                      ? 'warning'
                      : 'accent'
              }
            >
              {pairResult.tier}
            </Badge>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 text-xs text-[var(--text-secondary)]">
          <div>{pairResult.reason}</div>
          {pairResult.recommendedModelId && (
            <div className="mt-1 font-mono-code text-[11px] text-[var(--text-muted)]">
              Recommended model: {pairResult.recommendedModelId}
              {pairResult.fallbackModelId ? ` · Fallback: ${pairResult.fallbackModelId}` : ''}
            </div>
          )}
        </div>
      </Card>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search language, native script, ISO code..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          aria-label="Filter by region"
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Regions ({allLanguages.length})</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Languages Table / Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filtered.map((lang) => (
          <Card key={lang.code} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {lang.name}
                  </span>
                  <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                    {lang.code}
                  </span>
                </div>
                <div dir={lang.direction} className="text-base text-[var(--accent)] mt-0.5">
                  {lang.nativeName}
                </div>
              </div>
              <Badge
                variant={
                  lang.testedQualityStatus === 'VERIFIED'
                    ? 'success'
                    : lang.testedQualityStatus === 'BASELINE'
                      ? 'accent'
                      : 'warning'
                }
              >
                {lang.testedQualityStatus}
              </Badge>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              <Badge>{lang.script}</Badge>
              {lang.direction === 'rtl' && <Badge variant="warning">RTL</Badge>}
              {lang.asrAvailable && (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  ASR
                </Badge>
              )}
              {lang.translationAvailable && <Badge variant="success">Translate</Badge>}
              {lang.ttsAvailable && <Badge>TTS</Badge>}
            </div>

            {lang.notes && (
              <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">{lang.notes}</p>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};
