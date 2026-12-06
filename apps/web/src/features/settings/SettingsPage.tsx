import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { QualityProfile } from '@linguaflow/contracts';
import { COMPATIBILITY_PROFILES, MODEL_CATALOG } from '@linguaflow/model-registry';
import {
  Badge,
  Button,
  Card,
  LanguageSelect,
  PageHeader,
  ToggleSwitch,
} from '@/components/ui/Primitives';
import { useAppStore } from '@/store/useAppStore';

export const SettingsPage: React.FC = () => {
  const {
    preferences,
    hardware,
    updatePreferences,
    updateSubtitleAppearance,
  } = useAppStore();

  const asrModels = MODEL_CATALOG.filter(
    (m) => m.task === 'asr' && (m.runtimes.includes('web_onnx') || m.runtimes.includes('web_wasm')),
  );
  const transModels = MODEL_CATALOG.filter(
    (m) =>
      m.task === 'translation' &&
      (m.runtimes.includes('web_onnx') || m.runtimes.includes('web_wasm')) &&
      (m.commercialAllowed || preferences.allowNonCommercialModels),
  );

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Configure theme, default languages, compute profiles, subtitle styling, and model licensing policies."
        actions={
          <Button
            variant="secondary"
            onClick={() =>
              void updatePreferences({
                theme: preferences.theme === 'dark' ? 'light' : 'dark',
              })
            }
          >
            {preferences.theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" />
                Switch to Light Theme
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" />
                Switch to Dark Graphite
              </>
            )}
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Quality Profile */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Hardware Quality Profile
            </h2>
            {hardware && (
              <Badge variant="accent">Recommended: {hardware.recommendedProfile}</Badge>
            )}
          </div>

          <div className="space-y-2.5">
            {(['FAST', 'BALANCED', 'MAX_QUALITY'] as QualityProfile[]).map((tier) => {
              const info = COMPATIBILITY_PROFILES[tier];
              const selected = preferences.qualityProfile === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => void updatePreferences({ qualityProfile: tier })}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {info.label}
                    </span>
                    <Badge>{info.minRecommendedRamGb}+ GB RAM</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{info.description}</p>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Languages & Preferred Models */}
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Default Languages & Models
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <LanguageSelect
              id="set-src-lang"
              label="Default Source Language"
              value={preferences.defaultSourceLanguage}
              onChange={(v) => void updatePreferences({ defaultSourceLanguage: v })}
              includeAuto
            />
            <LanguageSelect
              id="set-tgt-lang"
              label="Default Target Language"
              value={preferences.defaultTargetLanguage}
              onChange={(v) => void updatePreferences({ defaultTargetLanguage: v })}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Preferred ASR Model
            </label>
            <select
              value={preferences.preferredAsrModelId}
              onChange={(e) => void updatePreferences({ preferredAsrModelId: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {asrModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.license})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Preferred Translation Model Override
            </label>
            <select
              value={preferences.preferredTranslationModelId}
              onChange={(e) =>
                void updatePreferences({ preferredTranslationModelId: e.target.value })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <option value="">Automatic Language-Pair Router (Recommended)</option>
              {transModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.license})
                </option>
              ))}
            </select>
          </div>
        </Card>

        {/* Processing & Licensing Toggles */}
        <Card className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
            AI Pipeline & License Policy
          </h2>
          <ToggleSwitch
            label="Voice Activity Detection (VAD)"
            description="Skip silent media intervals before Whisper inference to reduce hallucinations."
            checked={preferences.enableVad}
            onChange={(v) => void updatePreferences({ enableVad: v })}
          />
          <ToggleSwitch
            label="Context-Aware Segmentation"
            description="Refine subtitle split boundaries around sentence punctuation."
            checked={preferences.enableContextWindow}
            onChange={(v) => void updatePreferences({ enableContextWindow: v })}
          />
          <ToggleSwitch
            label="Glossary & Entity Protection"
            description="Protect proper nouns and enforce custom glossary terms during translation."
            checked={preferences.enableGlossary}
            onChange={(v) => void updatePreferences({ enableGlossary: v })}
          />
          <ToggleSwitch
            label="Punctuation Restoration"
            description="Normalize punctuation spacing and preserve question/exclamation cadence."
            checked={preferences.enablePunctuationRefinement}
            onChange={(v) => void updatePreferences({ enablePunctuationRefinement: v })}
          />
          <ToggleSwitch
            label="Allow Non-Commercial Models (CC-BY-NC-4.0)"
            description="Unlocks Meta NLLB-200 Distilled 600M for Telugu, Sanskrit, and Cantonese. Restricted to non-commercial personal/research use."
            checked={preferences.allowNonCommercialModels}
            onChange={(v) => void updatePreferences({ allowNonCommercialModels: v })}
          />
        </Card>

        {/* Subtitle Appearance */}
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Subtitle Display Defaults
          </h2>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                <span>Font Size</span>
                <span className="font-mono-code">{preferences.subtitleAppearance.fontSizePx}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={34}
                value={preferences.subtitleAppearance.fontSizePx}
                onChange={(e) =>
                  void updateSubtitleAppearance({ fontSizePx: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                <span>Backdrop Opacity</span>
                <span className="font-mono-code">
                  {Math.round(preferences.subtitleAppearance.backgroundOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={preferences.subtitleAppearance.backgroundOpacity}
                onChange={(e) =>
                  void updateSubtitleAppearance({ backgroundOpacity: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Primary Subtitle Color
              </label>
              <input
                type="color"
                value={preferences.subtitleAppearance.textColor}
                onChange={(e) => void updateSubtitleAppearance({ textColor: e.target.value })}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Secondary (Source) Color
              </label>
              <input
                type="color"
                value={preferences.subtitleAppearance.secondaryColor}
                onChange={(e) => void updateSubtitleAppearance({ secondaryColor: e.target.value })}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 cursor-pointer"
              />
            </div>
          </div>

          <ToggleSwitch
            label="Dual-Language Subtitles"
            description="Render translated subtitle above original transcript."
            checked={preferences.subtitleAppearance.dualSubtitles}
            onChange={(v) => void updateSubtitleAppearance({ dualSubtitles: v })}
          />
          <ToggleSwitch
            label="Show Speaker Labels"
            checked={preferences.subtitleAppearance.showSpeakerLabels}
            onChange={(v) => void updateSubtitleAppearance({ showSpeakerLabels: v })}
          />
        </Card>
      </div>
    </div>
  );
};
