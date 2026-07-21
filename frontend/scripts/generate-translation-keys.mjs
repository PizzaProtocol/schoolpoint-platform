import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// TODO: Replace with /api/v1/translations/keys endpoint when available.
// Currently using /export/json as a temporary source until a dedicated
// lightweight endpoint for key-only retrieval is introduced.
const apiBaseUrl = process.env.TRANSLATION_API_URL || 'http://localhost:8080';
const TIMEOUT_MS = 10000;
const outputPath = path.resolve(__dirname, '../src/shared/types/translation-keys.ts');

const isCI = Boolean(
  process.env.CI ||
  process.env.GITHUB_ACTIONS ||
  process.env.GITLAB_CI ||
  process.env.JENKINS_URL ||
  process.env.CIRCLECI
);

async function fetchWithTimeout(url, timeout) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

async function generate() {
  const url = `${apiBaseUrl}/api/v1/translations/export/json?language=EN`;

  console.log(`Fetching translation keys from: ${url}`);

  try {
    const response = await fetchWithTimeout(url, TIMEOUT_MS);

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status} ${response.statusText}`);
    }

    const dictionary = await response.json();
    const keys = Object.keys(dictionary).sort();

    if (keys.length === 0) {
      throw new Error('Backend returned empty translation dictionary');
    }

    const typeDefinition = `// AUTO-GENERATED. DO NOT EDIT.\n// Generated from backend translations at build time.\n// Source: ${url}\n// TODO: Replace /export/json with /translations/keys when available.\n\nexport type TranslationKey =\n${keys.map(k => `  | "${k}"`).join('\n')}\n;\n`;

    fs.writeFileSync(outputPath, typeDefinition, 'utf-8');

    console.log(`✅ Generated ${keys.length} translation keys.`);
  } catch (error) {
    const fileExists = fs.existsSync(outputPath);

    if (isCI) {
      console.error('❌ Failed to generate translation keys in CI environment.');
      console.error(`   Error: ${error.message}`);
      console.error('   Build cannot continue without translation keys.');
      process.exit(1);
    }

    if (fileExists) {
      console.warn('⚠️  Warning: Could not fetch translation keys from backend.');
      console.warn(`   Error: ${error.message}`);
      console.warn('   Using existing translation-keys.ts file.');
    } else {
      console.warn('⚠️  Warning: Could not fetch translation keys from backend.');
      console.warn(`   Error: ${error.message}`);
      console.warn('   No existing translation-keys.ts found. Creating fallback type.');

      const fallbackType = `// AUTO-GENERATED. DO NOT EDIT.\n// Backend was unavailable during build and no cached file exists.\n// TODO: Replace /export/json with /translations/keys when available.\n\nexport type TranslationKey = string;\n`;

      fs.writeFileSync(outputPath, fallbackType, 'utf-8');
    }
  }
}

generate();
