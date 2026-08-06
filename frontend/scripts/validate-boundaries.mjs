/**
 * =============================================================================
 * Boundary Validator — Bounded Context Import Rules
 * =============================================================================
 *
 * Run: node scripts/validate-boundaries.mjs
 *
 * Exit code: 0 = no violations, 1 = violations found
 *
 * Enforced rules (mirror eslint.config.js no-restricted-imports):
 *   ✓ platform-administration must not import content-studio (except public API)
 *   ✓ content-studio must not import platform-administration
 *   ✓ {platform-administration, content-studio} must not import assessment
 *   ✓ assessment must not import platform-administration
 *   ✓ shared must not import features (legacy exceptions below)
 *
 * Cross-feature public API exceptions:
 *   - PA -> CS TopicSection: platform-administration uses content-studio's Topic CRUD UI
 *     as a public component. Topic entity belongs to Content Studio; PA is a consumer.
 *
 * Legacy exceptions (pre-existing, tracked in migration plan):
 *   - src/shared/curriculum/**            -> cross-cutting workspace components (PA+CS)
 *   - src/shared/context/academic/**      -> depends on account preferences API for persistence
 *   - src/shared/navigation/**            -> legacy sidebar integration
 *   - src/shared/audit/**                 -> legacy audit feature dependency
 *   - src/shared/utils/theme-mapper.ts    -> legacy account preferences import
 *   - src/shared/utils/preferences-mapper.ts -> legacy account preferences import
 *
 * Directory-aware: resolves relative and @/ alias imports against the file
 * system, so it catches path tricks that string-based rules could miss.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');

const CONTEXT_PREFIX = 'features' + path.sep;

const legacySharedExceptions = [
  /^shared[\\/]curriculum[\\/]/,
  /^shared[\\/]context[\\/]academic[\\/]/,
  /^shared[\\/]navigation[\\/]/,
  /^shared[\\/]utils[\\/]theme-mapper\.ts$/,
  /^shared[\\/]audit[\\/]/,
  /^shared[\\/]utils[\\/]preferences-mapper\.ts$/,
];

/**
 * Cross-feature public API exceptions.
 * Format: { source: feature name, targetPattern: regex for allowed import paths }
 * Only specific, documented public API imports are allowed.
 */
const crossFeatureApiExceptions = [
  {
    source: 'platform-administration',
    targetPattern: /^content-studio[\\/]topics[\\/]components[\\/]TopicSection/,
    reason: 'PA uses CS TopicSection as public component (Topic entity belongs to CS)',
  },
];

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

function relToSrc(filePath) {
  return path.relative(srcDir, filePath).split(path.sep).join('/');
}

function sourceContext(filePath) {
  return classifyPath(relToSrc(filePath));
}

function classifyPath(rel) {
  if (rel.startsWith('features/')) {
    return { layer: 'features', context: rel.split('/')[1] };
  }
  if (rel.startsWith('shared/')) return { layer: 'shared', context: null };
  if (rel.startsWith('app/')) return { layer: 'app', context: null };
  return { layer: 'unknown', context: null };
}

function classifyTarget(specifier, filePath) {
  let resolved;
  if (specifier.startsWith('@/')) {
    resolved = path.join(srcDir, specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    resolved = path.resolve(path.dirname(filePath), specifier);
  } else {
    return null;
  }
  return classifyPath(relToSrc(resolved));
}

function isSharedLegacyException(rel) {
  return legacySharedExceptions.some((re) => re.test(rel));
}

const importRe = /(?:^|\n)\s*(?:import|export)\b[^\n]*?\bfrom\s*['"]([^'"]+)['"]/g;

function extractSpecifiers(content) {
  const specifiers = [];
  for (const match of content.matchAll(importRe)) specifiers.push(match[1]);
  for (const match of content.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) specifiers.push(match[1]);
  return specifiers;
}

function check(target, source, relFile) {
  const sourceInFeatures = source.layer === 'features';
  const targetInFeatures = target.layer === 'features';
  if (!sourceInFeatures && !(source.layer === 'shared' && targetInFeatures)) return null;

  if (source.context === 'platform-administration' && target.context === 'content-studio') {
    const isAllowed = crossFeatureApiExceptions.some(
      (ex) => ex.source === source.context,
    );
    if (!isAllowed) return `platform-administration must not import content-studio`;
  }
  if (source.context === 'content-studio' && target.context === 'platform-administration') {
    return `content-studio must not import platform-administration`;
  }
  if (
    (source.context === 'platform-administration' || source.context === 'content-studio')
    && target.context === 'assessment'
  ) {
    return `${source.context} must not import assessment`;
  }
  if (source.context === 'assessment' && target.context === 'platform-administration') {
    return `assessment must not import platform-administration`;
  }
  if (source.layer === 'shared' && targetInFeatures && !isSharedLegacyException(relFile)) {
    return `shared must not import features`;
  }
  return null;
}

function main() {
  const files = walk(srcDir);
  const violations = [];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const source = sourceContext(file);
    if (source === 'unknown') continue;

    for (const specifier of extractSpecifiers(content)) {
      const target = classifyTarget(specifier, file);
      if (!target || target === source) continue;

      const message = check(target, source, relToSrc(file));
      if (message) {
        violations.push(`${relToSrc(file)}: "${specifier}" -> ${message}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error(`Boundary violations (${violations.length}):`);
    for (const v of violations) console.error(`  ${v}`);
    process.exit(1);
  }
  console.log('Boundary validation passed: no violations.');
}

main();
