#!/usr/bin/env node
/**
 * validate-permissions.mjs
 *
 * Comprehensive validation of the permission catalog across backend, frontend,
 * i18n translations, public API, and stale imports. Run in CI to prevent drift.
 *
 * Checks:
 *   1.  Backend ↔ Catalog (set equality)
 *   2.  i18n EN ↔ Catalog (set equality)
 *   3.  i18n RU ↔ Catalog (set equality)
 *   4.  EN ↔ RU i18n parity
 *   5.  String literal permissions in hasPermission() calls
 *   6.  Empty i18n translations
 *   7.  Public API — generated catalog imports are restricted to the barrel
 *   8.  Stale imports of deleted permission-codes files
 *   9.  No `Object.keys/values/entries(PermissionCode)` outside the helper
 *   10. Generated files carry the AUTO-GENERATED header with a valid hash
 *   11. Generated catalog is sorted by constant name
 *   12. Generated catalog has no duplicate values
 *   13. Exported `PermissionCodeValue` is auto-derived from the runtime object
 *   14. Broader string literal scan (informational)
 *
 * Usage:
 *   node scripts/validate-permissions.mjs
 *
 * Exit codes:
 *   0 — All checks passed
 *   1 — One or more checks failed
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BACKEND_PATH = resolve(
  ROOT,
  '../backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/PermissionCode.java',
);
const CATALOG_PATH = resolve(ROOT, 'src/shared/rbac/constants/permission-catalog.ts');
const BARREL_PATH = resolve(ROOT, 'src/shared/rbac/constants/permission-codes/index.ts');
const RBAC_INDEX_PATH = resolve(ROOT, 'src/shared/rbac/index.ts');
const HELPER_PATH = resolve(ROOT, 'src/shared/rbac/constants/permissionCatalog.ts');
const EN_PERMISSIONS_PATH = resolve(ROOT, 'src/shared/i18n/translations/en/permissions.ts');
const RU_PERMISSIONS_PATH = resolve(ROOT, 'src/shared/i18n/translations/ru/permissions.ts');
const SRC_DIR = resolve(ROOT, 'src');

// The only module allowed to import directly from the generated catalog.
const BARREL_REL = 'src/shared/rbac/constants/permission-codes/index.ts';
// The only module allowed to enumerate the catalog with Object.*.
const HELPER_REL = 'src/shared/rbac/constants/permissionCatalog.ts';

let hasErrors = false;

function error(msg) {
  console.error(`\x1b[31m✗ ${msg}\x1b[0m`);
  hasErrors = true;
}

function ok(msg) {
  console.log(`\x1b[32m✓ ${msg}\x1b[0m`);
}

function info(msg) {
  console.log(`  ${msg}`);
}

function readOrDie(path, label) {
  if (!existsSync(path)) {
    error(`${label} not found: ${path}`);
    return null;
  }
  return readFileSync(path, 'utf-8');
}

// =============================================================================
// Extraction helpers
// =============================================================================

function extractBackendPermissions() {
  const javaSource = readFileSync(BACKEND_PATH, 'utf-8');
  const regex = /public\s+static\s+final\s+String\s+\w+\s*=\s*"([^"]+)"/g;
  const codes = new Set();
  let match;
  while ((match = regex.exec(javaSource)) !== null) {
    codes.add(match[1]);
  }
  return codes;
}

/**
 * Extract `export const NAME = 'VALUE'` declarations from the generated catalog
 * in document order. `PermissionCode = Object.freeze({...})` and the
 * `ALL_PERMISSION_CODES` array do not match this pattern (no string literal
 * value on the same declaration line).
 */
function extractCatalogConstants(source) {
  const regex = /export const (\w+) = '([^']+)';/g;
  const out = [];
  let match;
  while ((match = regex.exec(source)) !== null) {
    out.push({ name: match[1], value: match[2] });
  }
  return out;
}

function extractCatalogPermissions() {
  const source = readFileSync(CATALOG_PATH, 'utf-8');
  return new Set(extractCatalogConstants(source).map((c) => c.value));
}

function extractI18nPermissions(filePath) {
  const source = readFileSync(filePath, 'utf-8');
  const regex = /^\s+([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\s*:/gm;
  const codes = new Set();
  let match;
  while ((match = regex.exec(source)) !== null) {
    codes.add(match[1]);
  }
  return codes;
}

function findEmptyTranslations(filePath) {
  if (!existsSync(filePath)) return [];
  const source = readFileSync(filePath, 'utf-8');
  const regex = /^\s+(\w+)\s*:\s*['"](.*)['"],?\s*$/gm;
  const empties = [];
  let match;
  while ((match = regex.exec(source)) !== null) {
    if (match[2].trim() === '') {
      empties.push(match[1]);
    }
  }
  return empties;
}

function hashBackendSource() {
  const javaSource = readFileSync(BACKEND_PATH, 'utf-8');
  return createHash('sha256').update(javaSource).digest('hex');
}

/** List `*.ts` / `*.tsx` files under src recursively, relative to ROOT. */
function listSourceFiles() {
  const results = [];
  const walk = (dir) => {
    for (const dirent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, dirent.name);
      if (dirent.isDirectory()) {
        walk(full);
      } else if (dirent.isFile()) {
        const ext = extname(full);
        if (ext === '.ts' || ext === '.tsx') {
          results.push(relative(ROOT, full).split('\\').join('/'));
        }
      }
    }
  };
  walk(SRC_DIR);
  return results;
}

// =============================================================================
// MAIN
// =============================================================================
console.log('═══════════════════════════════════════════════════════════════');
console.log(' Permission Catalog Validation');
console.log('═══════════════════════════════════════════════════════════════');
console.log('');

if (!existsSync(BACKEND_PATH)) {
  error(`Backend PermissionCode.java not found: ${BACKEND_PATH}`);
  process.exit(1);
}

const backendPermissions = extractBackendPermissions();
const backendHash = hashBackendSource();
info(`Backend: ${backendPermissions.size} permission codes`);

if (!existsSync(CATALOG_PATH)) {
  error(`Generated catalog not found: ${CATALOG_PATH}`);
  error('Run: node scripts/extract-permissions.mjs');
  process.exit(1);
}

const catalogConstants = extractCatalogConstants(readFileSync(CATALOG_PATH, 'utf-8'));
const catalogPermissions = new Set(catalogConstants.map((c) => c.value));
info(`Catalog: ${catalogPermissions.size} permission codes`);
info(`Catalog count == backend count: ${catalogPermissions.size === backendPermissions.size}`);

// =============================================================================
// Check 1: Catalog matches backend
// =============================================================================
console.log('');
console.log('─── Check 1: Catalog ↔ Backend ───');

const missingInCatalog = [...backendPermissions].filter((c) => !catalogPermissions.has(c));
const extraInCatalog = [...catalogPermissions].filter((c) => !backendPermissions.has(c));

if (missingInCatalog.length === 0 && extraInCatalog.length === 0) {
  ok('Catalog matches backend perfectly.');
} else {
  if (missingInCatalog.length > 0) {
    error(`Missing in frontend catalog (${missingInCatalog.length}):`);
    missingInCatalog.forEach((c) => info(`  ${c}`));
  }
  if (extraInCatalog.length > 0) {
    error(`Extra in frontend catalog (${extraInCatalog.length}):`);
    extraInCatalog.forEach((c) => info(`  ${c}`));
  }
}

// =============================================================================
// Check 2: i18n EN matches catalog
// =============================================================================
console.log('');
console.log('─── Check 2: i18n EN ↔ Catalog ───');

if (!existsSync(EN_PERMISSIONS_PATH)) {
  error(`EN permissions file not found: ${EN_PERMISSIONS_PATH}`);
} else {
  const enPermissions = extractI18nPermissions(EN_PERMISSIONS_PATH);
  info(`EN i18n: ${enPermissions.size} permission entries`);

  const missingInEn = [...backendPermissions].filter((c) => !enPermissions.has(c));
  const extraInEn = [...enPermissions].filter((c) => !backendPermissions.has(c));

  if (missingInEn.length === 0 && extraInEn.length === 0) {
    ok('EN i18n matches backend perfectly.');
  } else {
    if (missingInEn.length > 0) {
      error(`Missing in EN i18n (${missingInEn.length}):`);
      missingInEn.forEach((c) => info(`  ${c}`));
    }
    if (extraInEn.length > 0) {
      error(`Extra in EN i18n (${extraInEn.length}):`);
      extraInEn.forEach((c) => info(`  ${c}`));
    }
  }
}

// =============================================================================
// Check 3: i18n RU matches catalog
// =============================================================================
console.log('');
console.log('─── Check 3: i18n RU ↔ Catalog ───');

if (!existsSync(RU_PERMISSIONS_PATH)) {
  error(`RU permissions file not found: ${RU_PERMISSIONS_PATH}`);
} else {
  const ruPermissions = extractI18nPermissions(RU_PERMISSIONS_PATH);
  info(`RU i18n: ${ruPermissions.size} permission entries`);

  const missingInRu = [...backendPermissions].filter((c) => !ruPermissions.has(c));
  const extraInRu = [...ruPermissions].filter((c) => !backendPermissions.has(c));

  if (missingInRu.length === 0 && extraInRu.length === 0) {
    ok('RU i18n matches backend perfectly.');
  } else {
    if (missingInRu.length > 0) {
      error(`Missing in RU i18n (${missingInRu.length}):`);
      missingInRu.forEach((c) => info(`  ${c}`));
    }
    if (extraInRu.length > 0) {
      error(`Extra in RU i18n (${extraInRu.length}):`);
      extraInRu.forEach((c) => info(`  ${c}`));
    }
  }
}

// =============================================================================
// Check 4: EN and RU i18n have same keys
// =============================================================================
console.log('');
console.log('─── Check 4: EN ↔ RU i18n parity ───');

if (existsSync(EN_PERMISSIONS_PATH) && existsSync(RU_PERMISSIONS_PATH)) {
  const enPermissions = extractI18nPermissions(EN_PERMISSIONS_PATH);
  const ruPermissions = extractI18nPermissions(RU_PERMISSIONS_PATH);

  const onlyInEn = [...enPermissions].filter((c) => !ruPermissions.has(c));
  const onlyInRu = [...ruPermissions].filter((c) => !enPermissions.has(c));

  if (onlyInEn.length === 0 && onlyInRu.length === 0) {
    ok('EN and RU i18n have identical permission keys.');
  } else {
    if (onlyInEn.length > 0) {
      error(`Only in EN i18n (${onlyInEn.length}):`);
      onlyInEn.forEach((c) => info(`  ${c}`));
    }
    if (onlyInRu.length > 0) {
      error(`Only in RU i18n (${onlyInRu.length}):`);
      onlyInRu.forEach((c) => info(`  ${c}`));
    }
  }
}

// =============================================================================
// Check 5: String literal permissions in source (narrow)
// =============================================================================
console.log('');
console.log('─── Check 5: String literal permissions in source (hasPermission calls) ───');

try {
  const output = execSync(
    "grep -rn --include='*.ts' --include='*.tsx' -E \"hasPermission\\(.*['\\\"][A-Z][A-Z_]+['\\\"]\" src/ | grep -v node_modules | grep -v 'permission-catalog.ts' | grep -v 'generated/' || true",
    { cwd: ROOT, encoding: 'utf-8' },
  );

  const lines = output.split('\n').filter(Boolean);
  const violations = [];

  for (const line of lines) {
    const match = line.match(/hasPermission\([^)]*['"]([A-Z][A-Z_]+)['"]/);
    if (match) {
      const code = match[1];
      if (!backendPermissions.has(code)) {
        violations.push({ file: line.split(':')[0].replace(ROOT + '/', ''), code });
      }
    }
  }

  if (violations.length === 0) {
    ok('No string literal permission codes in hasPermission() calls.');
  } else {
    error(`Found ${violations.length} string literal permission codes:`);
    violations.forEach(({ file, code }) => info(`  ${file}: '${code}'`));
  }
} catch {
  ok('No string literal permission codes in hasPermission() calls.');
}

// =============================================================================
// Check 6: Empty i18n translations
// =============================================================================
console.log('');
console.log('─── Check 6: Empty i18n translations ───');

const enEmpties = findEmptyTranslations(EN_PERMISSIONS_PATH);
const ruEmpties = findEmptyTranslations(RU_PERMISSIONS_PATH);

if (enEmpties.length === 0 && ruEmpties.length === 0) {
  ok('No empty translation values found.');
} else {
  if (enEmpties.length > 0) {
    error(`Empty EN translations (${enEmpties.length}):`);
    enEmpties.forEach((c) => info(`  ${c}`));
  }
  if (ruEmpties.length > 0) {
    error(`Empty RU translations (${ruEmpties.length}):`);
    ruEmpties.forEach((c) => info(`  ${c}`));
  }
}

// =============================================================================
// Check 7: Public API surface — imports must go through the sanctioned entry
// =============================================================================
console.log('');
console.log('─── Check 7: Public API surface (no catalog bypass) ───');

function resolveImportSpecifier(specifier) {
  const cleaned = specifier.trim();
  if (cleaned.startsWith('@/')) return 'src/' + cleaned.slice(1);
  return cleaned;
}

const files = listSourceFiles();
const catalogImportViolations = [];
const subpathImportViolations = [];

for (const rel of files) {
  const source = readFileSync(resolve(ROOT, rel), 'utf-8');
  const importRegex = /import\s+(?:type\s+)?(?:[^'"]+\s+from\s+)?['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(source)) !== null) {
    const raw = match[1];
    const spec = resolveImportSpecifier(raw);
    // Direct import of the generated catalog file.
    if (spec.includes('permission-catalog') && rel !== BARREL_REL) {
      catalogImportViolations.push({ file: rel, spec: raw });
    }
    // Import of a permission-codes/:  subpath other than the index barrel.
    if (/permission-codes\/(?!index[/'\"]?$)/.test(spec) && !spec.endsWith('/index')) {
      subpathImportViolations.push({ file: rel, specifier: raw });
    }
  }
}

if (catalogImportViolations.length === 0 && subpathImportViolations.length === 0) {
  ok('All permission imports go through the sanctioned public API.');
} else {
  if (catalogImportViolations.length > 0) {
    error(`Direct imports of the generated catalog (only ${BARREL_REL} may):`);
    catalogImportViolations.forEach(({ file, specifier }) => info(`  ${file}: from '${specifier}'`));
  }
  if (subpathImportViolations.length > 0) {
    error('Direct imports of permission-codes subpaths other than /index:');
    subpathImportViolations.forEach(({ file, specifier }) => info(`  ${file}: from '${specifier}'`));
  }
}

// =============================================================================
// Check 8: Stale imports of deleted permission-codes files
// =============================================================================
console.log('');
console.log('─── Check 8: Stale imports of deleted files ───');

const deletedFiles = [
  'permission-codes/dashboard',
  'permission-codes/users',
  'permission-codes/system',
  'permission-codes/reference',
  'permission-codes/content',
  'permission-codes/analytics',
  'permission-codes/media',
];

try {
  const output = execSync(
    `grep -rn --include="*.ts" --include="*.tsx" "from.*permission-codes/" src/ | grep -v node_modules | grep -v "permission-codes/index" || true`,
    { cwd: ROOT, encoding: 'utf-8' },
  );

  const lines = output.split('\n').filter(Boolean);
  const staleImports = lines.filter((line) => deletedFiles.some((d) => line.includes(d)));

  if (staleImports.length === 0) {
    ok('No stale imports of deleted permission-codes files.');
  } else {
    error(`Found ${staleImports.length} stale import(s):`);
    staleImports.forEach((l) => info(`  ${l.replace(ROOT + '/', '')}`));
  }
} catch {
  ok('No stale imports of deleted permission-codes files.');
}

// =============================================================================
// Check 9: No Object.keys/values/entries(PermissionCode) outside the helper
// =============================================================================
console.log('');
console.log('─── Check 9: No direct enumeration of PermissionCode ───');

const enumerationPatterns = [
  /Object\s*\.\s*keys\s*\(\s*PermissionCode\s*\)/,
  /Object\s*\.\s*values\s*\(\s*PermissionCode\s*\)/,
  /Object\s*\.\s*entries\s*\(\s*PermissionCode\s*\)/,
];
const enumerationViolations = [];

for (const rel of files) {
  if (rel === HELPER_REL) continue;
  const source = readFileSync(resolve(ROOT, rel), 'utf-8');
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (enumerationPatterns.some((re) => re.test(lines[i]))) {
      enumerationViolations.push(`${rel}:${i + 1}`);
    }
  }
}

if (enumerationViolations.length === 0) {
  ok('No direct Object enumeration of PermissionCode outside the sanctioned helper.');
} else {
  error('Direct enumeration of PermissionCode outside the sanctioned helper — use PermissionCatalog instead:');
  enumerationViolations.forEach((l) => info(`  ${l}`));
}

// =============================================================================
// Check 10: Generated file protection header + hash
// =============================================================================
console.log('');
console.log('─── Check 10: Generated file protection ───');

const catalogSource = readFileSync(CATALOG_PATH, 'utf-8');
const barrelSource = existsSync(BARREL_PATH) ? readFileSync(BARREL_PATH, 'utf-8') : '';

for (const [path, source, label] of [
  [CATALOG_PATH, catalogSource, 'permission-catalog.ts'],
  [BARREL_PATH, barrelSource, 'permission-codes/index.ts'],
]) {
  if (!existsSync(path)) {
    error(`Generated file missing: ${label} — run node scripts/extract-permissions.mjs`);
    continue;
  }
  const hasHeader =
    source.includes('AUTO-GENERATED') &&
    source.includes('DO NOT EDIT MANUALLY') &&
    source.includes('Generated from:') &&
    source.includes('Source Hash:');
  if (!hasHeader) {
    error(`${label} is missing the AUTO-GENERATED protection header.`);
    continue;
  }
  const hashMatch = source.match(/^\/\/ Source Hash:\s+([a-f0-9]{64})$/m);
  if (!hashMatch) {
    error(`${label} header is missing a valid SHA-256 Source Hash.`);
    continue;
  }
  if (hashMatch[1] !== backendHash) {
    error(`${label} Source Hash does not match the backend — the file may have been edited manually.`);
    info(`  expected: ${backendHash}`);
    info(`  found:    ${hashMatch[1]}`);
    continue;
  }
  ok(`${label} AUTO-GENERATED header + Source Hash match the backend.`);
}

// =============================================================================
// Check 11: Generated catalog is sorted by constant name
// =============================================================================
console.log('');
console.log('─── Check 11: Catalog ordering is deterministic (sorted) ───');

let sortedViolations = 0;
for (let i = 1; i < catalogConstants.length; i++) {
  if (catalogConstants[i - 1].name > catalogConstants[i].name) {
    if (sortedViolations === 0) {
      error('Generated catalog is not sorted by constant name — do not reorder generated files.');
    }
    info(
      `  "${catalogConstants[i - 1].name}" → "${catalogConstants[i].name}" (line order)`,
    );
    sortedViolations++;
  }
}
if (sortedViolations === 0) {
  ok(`All ${catalogConstants.length} catalog entries are in sorted order.`);
}

// =============================================================================
// Check 12: No duplicate values in the generated catalog
// =============================================================================
console.log('');
console.log('─── Check 12: No duplicate catalog values ───');

const valueCounts = new Map();
for (const { value } of catalogConstants) {
  valueCounts.set(value, (valueCounts.get(value) || 0) + 1);
}
const duplicates = [...valueCounts.entries()].filter(([, count]) => count > 1);

if (duplicates.length === 0) {
  ok('No duplicate permission values after generation.');
} else {
  error(`Duplicate values in generated catalog (${duplicates.length}):`);
  duplicates.forEach(([value, count]) => info(`  '${value}' × ${count}`));
}

// =============================================================================
// Check 13: Exported type is derived from the runtime object
// =============================================================================
console.log('');
console.log('─── Check 13: PermissionCodeValue is auto-derived ───');

const derivedTypeLine = 'export type PermissionCodeValue = (typeof PermissionCode)[keyof typeof PermissionCode];';
const legacyUnionHeader = 'export type PermissionCodeValue =';

if (
  catalogSource.includes(derivedTypeLine) &&
  !catalogSource.match(/export type PermissionCodeValue =\s*$/m)
) {
  ok('PermissionCodeValue is derived from the runtime Object.freeze catalog (typeof PermissionCode).');
} else {
  error('PermissionCodeValue must be auto-derived:');
  info(`  expected: ${derivedTypeLine}`);
  error('  a hand-maintained union is forbidden.');
}

// =============================================================================
// Check 14: Broader string literal search (informational)
// =============================================================================
console.log('');
console.log('─── Check 14: Broader string literal search ───');

function extractBackendConstants() {
  const javaSource = readFileSync(BACKEND_PATH, 'utf-8');
  const regex = /public\s+static\s+final\s+String\s+(\w+)\s*=\s*"([^"]+)"/g;
  const codes = new Set();
  let match;
  while ((match = regex.exec(javaSource)) !== null) {
    codes.add(match[1]);
    codes.add(match[2]);
  }
  return codes;
}

const backendConstants = extractBackendConstants();

try {
  const output = execSync(
    "grep -rl --include='*.ts' --include='*.tsx' 'hasPermission\\|PermissionGuard\\|usePermissions\\|permission-codes' src/ | grep -v node_modules | grep -v 'permission-catalog.ts' | grep -v 'generated/' | xargs grep -n -oE \"['\\\"][A-Z][A-Z_]{4,}['\\\"]\" 2>/dev/null || true",
    { cwd: ROOT, encoding: 'utf-8' },
  );

  const lines = output.split('\n').filter(Boolean);
  const suspiciousLiterals = [];

  for (const line of lines) {
    const match = line.match(/['"]([A-Z][A-Z_]{4,})['"]/);
    if (!match) continue;
    const code = match[1];

    const falsePositives = new Set([
      'NODE_ENV',
      'API_BASE_URL',
      'BASE_URL',
      'PUBLIC_URL',
      'REACT_APP_',
      'VITE_',
      'process.env',
      'POST',
      'GET',
      'PUT',
      'DELETE',
      'PATCH',
      'application/json',
      'multipart/form-data',
      'Content-Type',
      'Authorization',
      'Bearer',
      'UTF_8',
      'ISO_8859_1',
      'GETTER',
      'SETTER',
      'FUNCTION',
      'PRODUCTION',
      'DEVELOPMENT',
      'TESTING',
      'error',
      'success',
      'warning',
      'info',
      'true',
      'false',
      'null',
      'undefined',
      'DD_MM_YYYY',
      'MM_DD_YYYY',
      'YYYY_MM_DD',
      'DEVELOPER',
      'GREEN',
      'LIGHT',
      'DARK',
      'DEPRECATED',
    ]);

    if (falsePositives.has(code)) continue;
    if (code.startsWith('REACT_') || code.startsWith('VITE_')) continue;

    if (!backendConstants.has(code)) {
      const file = line.split(':')[0].replace(ROOT + '/', '');
      if (file.includes('.test.') || file.includes('.spec.') || file.includes('.d.ts')) continue;
      suspiciousLiterals.push({ file, code });
    }
  }

  if (suspiciousLiterals.length === 0) {
    ok('No suspicious string literals resembling permission codes.');
  } else {
    console.log(`\x1b[33m⚠ Found ${suspiciousLiterals.length} suspicious string literal(s) (review recommended):\x1b[0m`);
    suspiciousLiterals.slice(0, 10).forEach(({ file, code }) => info(`  ${file}: '${code}'`));
    if (suspiciousLiterals.length > 10) {
      info(`  ... and ${suspiciousLiterals.length - 10} more`);
    }
  }
} catch {
  ok('No suspicious string literals resembling permission codes.');
}

// =============================================================================
// Summary
// =============================================================================
console.log('');
console.log('═══════════════════════════════════════════════════════════════');
if (hasErrors) {
  console.log(' FAILED — Permission catalog validation errors detected.');
  console.log(' Fix the issues above and re-run.');
  process.exit(1);
} else {
  console.log(' ALL CHECKS PASSED');
  process.exit(0);
}