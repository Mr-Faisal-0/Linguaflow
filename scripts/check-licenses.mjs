import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const catalog = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'packages/model-registry/catalog.json'), 'utf8'),
);

let nonCommercialDefaultCount = 0;
let commercialReadyCount = 0;

for (const model of catalog.models) {
  if (model.licenseClass === 'NON_COMMERCIAL' || !model.commercialAllowed) {
    if (model.licenseClass !== 'NON_COMMERCIAL') {
      throw new Error(`Model ${model.id} has commercialAllowed=false without NON_COMMERCIAL class.`);
    }
    console.log(`[OPT-IN ONLY] ${model.id} | ${model.license} | commercialAllowed=${model.commercialAllowed}`);
    nonCommercialDefaultCount += 1;
  } else {
    commercialReadyCount += 1;
    console.log(`[COMMERCIAL OK] ${model.id} | ${model.license} | class=${model.licenseClass}`);
  }
}

console.log(
  `\nLicense Audit Passed: ${commercialReadyCount} default commercial-compatible models, ${nonCommercialDefaultCount} opt-in non-commercial models.`,
);
