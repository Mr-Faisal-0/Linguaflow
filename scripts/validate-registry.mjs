import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const catalogPath = path.join(rootDir, 'packages/model-registry/catalog.json');
const compatPath = path.join(rootDir, 'packages/model-registry/compatibility.json');
const langIndexPath = path.join(rootDir, 'packages/language-registry/src/index.ts');
const androidAssetsDir = path.join(rootDir, 'apps/android/app/src/main/assets');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const compat = JSON.parse(fs.readFileSync(compatPath, 'utf8'));

if (!Array.isArray(catalog.models) || catalog.models.length === 0) {
  throw new Error('catalog.json must contain a non-empty models array.');
}

const seenIds = new Set();
const sha256Pattern = /^[a-f0-9]{64}$/;

for (const model of catalog.models) {
  if (!model.id || seenIds.has(model.id)) {
    throw new Error(`Duplicate or missing model id: ${model.id}`);
  }
  seenIds.add(model.id);

  if (!model.license || !model.sourceUrl || !model.repoId) {
    throw new Error(`Model ${model.id} is missing license, sourceUrl, or repoId.`);
  }

  if (model.licenseClass === 'NON_COMMERCIAL' && model.commercialAllowed) {
    throw new Error(`Model ${model.id} is NON_COMMERCIAL but commercialAllowed is true!`);
  }

  if (model.sha256 !== null && !sha256Pattern.test(model.sha256)) {
    throw new Error(`Model ${model.id} has invalid sha256 digest: ${model.sha256}`);
  }

  for (const file of model.files ?? []) {
    if (!file.url || !file.relativePath || typeof file.sizeBytes !== 'number' || file.sizeBytes <= 0) {
      throw new Error(`Invalid file metadata on model ${model.id}: ${JSON.stringify(file)}`);
    }
    if (file.sha256 !== null && !sha256Pattern.test(file.sha256)) {
      throw new Error(`Invalid file sha256 on ${model.id}/${file.relativePath}: ${file.sha256}`);
    }
  }
}

for (const tier of ['FAST', 'BALANCED', 'MAX_QUALITY']) {
  if (!compat.profiles?.[tier]) {
    throw new Error(`compatibility.json missing profile ${tier}`);
  }
}

// Sync catalog.json into Android assets so Web and Android share identical catalog metadata
fs.mkdirSync(androidAssetsDir, { recursive: true });
fs.copyFileSync(catalogPath, path.join(androidAssetsDir, 'catalog.json'));

// Parse LANGUAGE_REGISTRY export cleanly via TS object evaluation or extract JSON-safe snapshot
const langSrc = fs.readFileSync(langIndexPath, 'utf8');
const match = langSrc.match(/export const LANGUAGE_REGISTRY:\s*readonly LanguageInfo\[\]\s*=\s*(\[[\s\S]*?\n\]);/);
if (!match?.[1]) {
  throw new Error('Could not locate LANGUAGE_REGISTRY array in packages/language-registry/src/index.ts');
}
// Safely evaluate literal array expression (only static object literals exist inside LANGUAGE_REGISTRY)
const languages = new Function(`return (${match[1]});`)();
fs.writeFileSync(
  path.join(androidAssetsDir, 'languages.json'),
  JSON.stringify({ schemaVersion: 1, languages }, null, 2) + '\n',
);

console.log(`Validated ${catalog.models.length} models and ${languages.length} languages; synced Android assets.`);
