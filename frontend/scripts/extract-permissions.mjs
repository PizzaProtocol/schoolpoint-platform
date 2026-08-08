#!/usr/bin/env node
/**
 * extract-permissions.mjs
 *
 * Reads the backend PermissionCode.java (the SINGLE SOURCE OF TRUTH for every
 * permission in the system) and generates the frontend permission catalog.
 *
 * Generated files:
 *   1. src/shared/rbac/constants/permission-catalog.ts
 *   2. src/shared/rbac/constants/permission-codes/index.ts (barrel re-exports)
 *
 * Both generated files carry an AUTO-GENERATED header that contains a
 * SHA-256 hash of the backend source. Any manual edit is detectable by
 * comparing either the regenerated content or the embedded hash.
 *
 * Usage:
 *   node scripts/extract-permissions.mjs            # regenerate both files
 *   node scripts/extract-permissions.mjs --check    # fail if files drift from backend
 *
 * Exit codes:
 *   0 - success
 *   1 - structure error in backend source, or (with --check) drift detected
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BACKEND_PATH = resolve(
  ROOT,
  '../backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/PermissionCode.java',
);
const BACKEND_DISPLAY_PATH =
  'backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/PermissionCode.java';
const CATALOG_PATH = resolve(ROOT, 'src/shared/rbac/constants/permission-catalog.ts');
const BARREL_PATH = resolve(ROOT, 'src/shared/rbac/constants/permission-codes/index.ts');

const isCheck = process.argv.includes('--check');

const SOURCE_HASH_PATTERN = /^\/\/ Source Hash:\s+([a-f0-9]{64})$/m;

/**
 * Generate the AUTO-GENERATED protection header shared by every generated file.
 *
 * @param {string} sourceHash SHA-256 of the backend source bytes.
 */
function generatedHeader(sourceHash) {
  return [
    '////////////////////////////////////////////////////////////',
    '//',
    '// AUTO-GENERATED',
    '//',
    '// DO NOT EDIT MANUALLY',
    '//',
    '// Generated from:',
    '//',
    `//   ${BACKEND_DISPLAY_PATH}`,
    '//',
    `// Source Hash: ${sourceHash}`,
    '//',
    '// Regenerate with:',
    '//',
    '//   node scripts/extract-permissions.mjs',
    '//',
    '////////////////////////////////////////////////////////////',
    '',
  ].join('\n');
}

// =============================================================================
// 1. Parse PermissionCode.java — robust enum / static-final-String extraction
// =============================================================================

function stripComments(source) {
  let s = source.replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/\/\/.*$/gm, '');
  return s;
}

function stripAnnotations(source) {
  return source.replace(/^\s*@\w+(\([^)]*\))?\s*$/gm, '');
}

function parsePermissionCodes(javaSource) {
  const cleaned = stripAnnotations(stripComments(javaSource));

  // --- Strategy A: enum with constructor calls  ENUM("VALUE"), ---
  const enumBodyMatch = cleaned.match(/enum\s+(\w+)\s*\{([\s\S]*?)\}\s*;/);
  if (enumBodyMatch) {
    const enumConstants = [];
    const body = enumBodyMatch[2];
    const enumRegex = /(\w+)\s*\(\s*"([^"]+)"\s*(?:,\s*[^)]*)?\)/g;
    let m;
    while ((m = enumRegex.exec(body)) !== null) {
      enumConstants.push({ constant: m[1], value: m[2] });
    }
    if (enumConstants.length > 0) return enumConstants;
  }

  // --- Strategy B: public static final String NAME = "VALUE"; ---
  const staticFinalRegex = /public\s+static\s+final\s+String\s+(\w+)\s*=\s*"([^"]+)"/g;
  const constants = [];
  let m;
  while ((m = staticFinalRegex.exec(cleaned)) !== null) {
    constants.push({ constant: m[1], value: m[2] });
  }
  return constants;
}

// =============================================================================
// 2. Validate structure of PermissionCode.java before generating
// =============================================================================

function validateJavaStructure(javaSource, permissions) {
  const errors = [];

  if (
    !javaSource.includes('public final class PermissionCode') &&
    !javaSource.match(/enum\s+PermissionCode\s*\{/)
  ) {
    errors.push('PermissionCode.java does not contain a public final class or enum named PermissionCode');
  }

  if (permissions.length === 0) {
    errors.push('No permission constants found in PermissionCode.java');
  }

  // Check for duplicate constant names
  const names = permissions.map((p) => p.constant);
  const nameSet = new Set(names);
  if (nameSet.size !== names.length) {
    const seen = new Set();
    const dups = names.filter((n) => {
      if (seen.has(n)) return true;
      seen.add(n);
      return false;
    });
    errors.push(`Duplicate constant names: ${dups.join(', ')}`);
  }

  // Check for duplicate string values
  const values = permissions.map((p) => p.value);
  const valueSet = new Set(values);
  if (valueSet.size !== values.length) {
    const seen = new Set();
    const dups = values.filter((v) => {
      if (seen.has(v)) return true;
      seen.add(v);
      return false;
    });
    errors.push(`Duplicate string values: ${dups.join(', ')}`);
  }

  return errors;
}

// =============================================================================
// 3. Deterministic ordering
// =============================================================================

function sortLexicographically(permissions) {
  return [...permissions].sort((a, b) => (a.constant < b.constant ? -1 : a.constant > b.constant ? 1 : 0));
}

// =============================================================================
// 4. Generate permission-catalog.ts
// =============================================================================

function generateCatalog(permissions, sourceHash) {
  // Deterministic, locale-independent ordering (ASCII code point order).
  // Generated files are written in exactly this order, so any manual reorder
  // is always detectable.
  const sorted = sortLexicographically(permissions);
  const lines = [generatedHeader(sourceHash)];

  for (const { constant, value } of sorted) {
    lines.push(`export const ${constant} = '${value}';`);
  }
  lines.push('');

  // Aggregate runtime object. Frozen so feature code can never mutate it.
  lines.push('// --- Aggregate ---');
  lines.push('export const PermissionCode = Object.freeze({');
  for (const { constant } of sorted) {
    lines.push(`  ${constant},`);
  }
  lines.push('});');
  lines.push('');

  // Strict union type, always derived from the runtime object. Never written
  // by hand: adding a permission in the backend extends this automatically.
  lines.push('/**');
  lines.push(' * Strict permission code type. Auto-derived from `PermissionCode`.');
  lines.push(' * A string literal not present in the backend catalog fails type-checking.');
  lines.push(' */');
  lines.push("export type PermissionCodeValue = (typeof PermissionCode)[keyof typeof PermissionCode];");
  lines.push('');
  lines.push('export type StrictPermissionCode = PermissionCodeValue;');
  lines.push('');

  // `PermissionCode` exists in two namespaces on purpose:
  //   - as a runtime value  (the frozen catalog object)
  //   - as a type alias      (the strict union of permission code strings)
  // for backwards compatibility with existing `permissions: PermissionCode[]`
  // annotations across the application.
  lines.push('/**');
  lines.push(' * Type alias so `PermissionCode` can also be used as a type.');
  lines.push(' * Identical to `PermissionCodeValue`.');
  lines.push(' */');
  lines.push('export type PermissionCode = PermissionCodeValue;');
  lines.push('');

  // Runtime list of all values, useful for validation loops.
  const valueStrings = sorted.map((p) => `'${p.value}'`).join(', ');
  lines.push(`export const ALL_PERMISSION_CODES = [${valueStrings}] as const;`);
  lines.push('');

  return lines.join('\n');
}

// =============================================================================
// 5. Generate barrel file (permission-codes/index.ts)
// =============================================================================

function generateBarrel(permissions, sourceHash) {
  const sorted = sortLexicographically(permissions);
  const constants = sorted.map((p) => p.constant);

  const lines = [
    generatedHeader(sourceHash),
    '/**',
    ' * Public permission API entry point.',
    ' *',
    ' * The single source of truth is `../permission-catalog.ts` (auto-generated',
    ' * from the backend). Application code should import permission codes from',
    ' * this module or from the `@/shared/rbac` facade — never from the generated',
    ' * catalog directly.',
    ' */',
    '',
    "import type { PermissionCode as PermissionCodeType } from '../permission-catalog';",
    '',
    'export {',
    '  PermissionCode,',
    '  ALL_PERMISSION_CODES,',
    '  type PermissionCodeValue,',
    '  type StrictPermissionCode,',
    "} from '../permission-catalog';",
    '',
    '// Re-export individual constants for tree-shaking and direct imports.',
    'export {',
  ];

  for (let i = 0; i < constants.length; i++) {
    const comma = i < constants.length - 1 ? ',' : '';
    lines.push(`  ${constants[i]}${comma}`);
  }

  lines.push("} from '../permission-catalog';");
  lines.push('');
  lines.push('// Backwards-compatible type alias.');
  lines.push('export type KnownPermissionCode = PermissionCodeType;');
  lines.push('');

  return lines.join('\n');
}

// =============================================================================
// 6. Hash helpers
// =============================================================================

function hashSource(javaSource) {
  return createHash('sha256').update(javaSource).digest('hex');
}

function extractEmbeddedHash(content) {
  const m = content.match(SOURCE_HASH_PATTERN);
  return m ? m[1] : null;
}

// =============================================================================
// MAIN
// =============================================================================

if (!existsSync(BACKEND_PATH)) {
  console.error(`ERROR: Backend ${BACKEND_DISPLAY_PATH} not found: ${BACKEND_PATH}`);
  process.exit(1);
}

const javaSource = readFileSync(BACKEND_PATH, 'utf-8');
const permissions = parsePermissionCodes(javaSource);
const sourceHash = hashSource(javaSource);

const structureErrors = validateJavaStructure(javaSource, permissions);
if (structureErrors.length > 0) {
  console.error('ERROR: Backend structure validation failed:');
  structureErrors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

console.log(`Parsed ${permissions.length} permission codes from backend.`);

const catalogContent = generateCatalog(permissions, sourceHash);
const barrelContent = generateBarrel(permissions, sourceHash);

if (isCheck) {
  let failed = false;

  if (!existsSync(CATALOG_PATH)) {
    console.error(`ERROR: Generated file does not exist: ${CATALOG_PATH}`);
    console.error('Run: node scripts/extract-permissions.mjs');
    process.exit(1);
  }
  if (!existsSync(BARREL_PATH)) {
    console.error(`ERROR: Generated barrel does not exist: ${BARREL_PATH}`);
    console.error('Run: node scripts/extract-permissions.mjs');
    process.exit(1);
  }

  const existingCatalog = readFileSync(CATALOG_PATH, 'utf-8');
  const existingBarrel = readFileSync(BARREL_PATH, 'utf-8');

  // --- Content comparison: any manual edit, reorder or addition is caught. ---
  if (existingCatalog !== catalogContent) {
    console.error('ERROR: permission-catalog.ts is out of sync with backend (or was edited manually).');
    console.error('Run: node scripts/extract-permissions.mjs');
    const existingLines = existingCatalog.split('\n');
    const generatedLines = catalogContent.split('\n');
    const missing = generatedLines.filter((l) => l.startsWith('export const') && !existingLines.includes(l));
    const extra = existingLines.filter((l) => l.startsWith('export const') && !generatedLines.includes(l));
    if (missing.length > 0) {
      console.error('Missing in frontend:');
      missing.forEach((l) => console.error('  ' + l));
    }
    if (extra.length > 0) {
      console.error('Extra in frontend (not in backend):');
      extra.forEach((l) => console.error('  ' + l));
    }
    failed = true;
  }

  if (existingBarrel !== barrelContent) {
    console.error('ERROR: permission-codes/index.ts is out of sync with backend (or was edited manually).');
    console.error('Run: node scripts/extract-permissions.mjs');
    failed = true;
  }

  // --- Hash comparison: header must exist and match the current backend. ---
  for (const [path, content, label] of [
    [CATALOG_PATH, existingCatalog, 'permission-catalog.ts'],
    [BARREL_PATH, existingBarrel, 'permission-codes/index.ts'],
  ]) {
    const embeddedHash = extractEmbeddedHash(content);
    if (embeddedHash === null) {
      console.error(`ERROR: ${label} is missing the AUTO-GENERATED Source Hash header.`);
      console.error('The file was likely edited manually. Run: node scripts/extract-permissions.mjs');
      failed = true;
    } else if (embeddedHash !== sourceHash) {
      console.error(`ERROR: ${label} Source Hash does not match the backend.`);
      console.error('Run: node scripts/extract-permissions.mjs');
      failed = true;
    }
  }

  if (failed) process.exit(1);

  console.log(`OK: Permission catalog is in sync (${permissions.length} codes).`);
  process.exit(0);
}

const dir = dirname(CATALOG_PATH);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

writeFileSync(CATALOG_PATH, catalogContent, 'utf-8');
console.log(`Generated ${CATALOG_PATH}`);

writeFileSync(BARREL_PATH, barrelContent, 'utf-8');
console.log(`Generated ${BARREL_PATH}`);

console.log(`  ${permissions.length} permission codes extracted from backend.`);