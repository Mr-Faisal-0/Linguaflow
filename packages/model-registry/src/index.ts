import type { ModelCatalogEntry, QualityProfile } from '@linguaflow/contracts';
import catalogJson from '../catalog.json' with { type: 'json' };
import compatibilityJson from '../compatibility.json' with { type: 'json' };

export interface CompatibilityProfileConfig {
  label: string;
  description: string;
  preferredAsr: string[];
  preferredTranslationStrategy: string;
  maxConcurrentChunks: number;
  chunkDurationSec: number;
  chunkOverlapSec: number;
  minRecommendedRamGb: number;
}

export const MODEL_CATALOG: readonly ModelCatalogEntry[] =
  catalogJson.models as unknown as readonly ModelCatalogEntry[];

export const COMPATIBILITY_PROFILES =
  compatibilityJson.profiles as Record<QualityProfile, CompatibilityProfileConfig>;

export const LICENSE_POLICY = compatibilityJson.licensePolicy;

export function getModelById(id: string): ModelCatalogEntry | undefined {
  return MODEL_CATALOG.find((m) => m.id === id);
}

export function getModelsByTask(task: ModelCatalogEntry['task']): ModelCatalogEntry[] {
  return MODEL_CATALOG.filter((m) => m.task === task);
}

export function isModelLicensePermitted(
  model: ModelCatalogEntry,
  allowNonCommercial: boolean,
): boolean {
  if (model.licenseClass === 'RESTRICTED') return false;
  if (model.commercialAllowed) return true;
  return allowNonCommercial;
}
