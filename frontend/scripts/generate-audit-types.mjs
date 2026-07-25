import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { load as yamlLoad } from 'js-yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const YAML_PATH = path.resolve(__dirname, '../../backend/docs/architecture/audit-event-types.yaml');
const SHARED_GENERATED = path.resolve(__dirname, '../src/shared/audit/generated');
const I18N_GENERATED = path.resolve(__dirname, '../src/features/audit/i18n/generated');

const DEFAULT_RISK = 'MEDIUM';

function toPascalCase(s) {
  return s
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
}

function toCamelCase(s) {
  const pascal = toPascalCase(s);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

/**
 * Build a relative import path from one file to another.
 * Uses path.relative() to avoid hardcoded "../" chains.
 *
 * @param {string} fromDir - Directory of the importing file
 * @param {string} toFile - Absolute path to the target file
 * @returns {string} Relative import path (e.g., '../../../../shared/audit/generated/AuditEventType')
 */
function buildImportPath(fromDir, toFile) {
  const ext = path.extname(toFile);
  const baseName = path.basename(toFile, ext);
  const relative = path.relative(fromDir, toFile);
  // Normalize to forward slashes for TypeScript imports
  return './' + relative.split(path.sep).join('/');
}

function constObjectCode(name, values) {
  const entries = values.map((v) => `  ${v}: '${v}'`).join(',\n');
  return `// AUTO-GENERATED from audit-event-types.yaml. DO NOT EDIT.\n\nexport const ${name} = {\n${entries},\n} as const;\n\nexport type ${name} = (typeof ${name})[keyof typeof ${name}];\n`;
}

function generateHeaderComment(source) {
  return `// AUTO-GENERATED from ${source}. DO NOT EDIT.\n`;
}

async function generate() {
  console.log('📖 Reading audit-event-types.yaml...');
  const yamlContent = fs.readFileSync(YAML_PATH, 'utf-8');
  const data = yamlLoad(yamlContent);

  const categories = data.categories || [];
  const allEvents = [];

  for (const cat of categories) {
    const catName = cat.name;
    for (const evt of cat.events || []) {
      allEvents.push({
        code: evt.code,
        category: catName,
        risk: evt.risk || DEFAULT_RISK,
        kind: evt.kind,
        description: evt.description,
      });
    }
  }

  const eventCodes = allEvents.map((e) => e.code);
  const categoryNames = categories.map((c) => c.name);
  const riskLevels = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

  // ResourceType & ActorType from backend Java enums (hardcoded SSOT until codegen from Java is available)
  const resourceTypes = [
    'USER', 'ROLE', 'PERMISSION', 'SUBJECT', 'SUBJECT_TYPE',
    'TOPIC', 'SECTION', 'LESSON', 'QUESTION', 'QUIZ',
    'PROGRAM', 'CURRICULUM', 'GRADE', 'GRADE_SUBJECT', 'ACHIEVEMENT',
    'SCHOOL', 'ORGANIZATION', 'CLASS_LETTER', 'CLASS_TEMPLATE',
    'SYSTEM_CONFIGURATION', 'FEATURE_FLAG', 'PLATFORM_FEATURE', 'NAVIGATION',
    'EMAIL_TEMPLATE', 'DELEGATION_RULE', 'PERMISSION_GRANT', 'TOPIC_PROPOSAL',
    'USER_SETTINGS', 'IMPORT', 'EXPORT', 'BACKUP', 'INVITATION', 'SYSTEM',
    'UNKNOWN', 'EDUCATION_SYSTEM',
  ];

  const actorTypes = [
    'USER', 'SYSTEM_ADMIN', 'ADMINISTRATOR', 'SYSTEM',
    'SCHEDULER', 'SERVICE_ACCOUNT', 'ANONYMOUS', 'UNAUTHORIZED',
  ];

  // ──────────────────────────────────────────────
  // Pre-compute import paths
  // ──────────────────────────────────────────────
  const auditEventTypePath = path.join(SHARED_GENERATED, 'AuditEventType.ts');
  const auditEventCategoryPath = path.join(SHARED_GENERATED, 'AuditEventCategory.ts');
  const riskLevelPath = path.join(SHARED_GENERATED, 'RiskLevel.ts');
  const resourceTypePath = path.join(SHARED_GENERATED, 'ResourceType.ts');

  // ──────────────────────────────────────────────
  // 1. Generate TypeScript types
  // ──────────────────────────────────────────────

  fs.mkdirSync(SHARED_GENERATED, { recursive: true });
  fs.mkdirSync(I18N_GENERATED, { recursive: true });

  fs.writeFileSync(
    path.join(SHARED_GENERATED, 'AuditEventType.ts'),
    constObjectCode('AuditEventType', eventCodes),
    'utf-8',
  );
  console.log(`  ✅ AuditEventType.ts — ${eventCodes.length} values`);

  fs.writeFileSync(
    path.join(SHARED_GENERATED, 'AuditEventCategory.ts'),
    constObjectCode('AuditEventCategory', categoryNames),
    'utf-8',
  );
  console.log(`  ✅ AuditEventCategory.ts — ${categoryNames.length} values`);

  fs.writeFileSync(
    path.join(SHARED_GENERATED, 'RiskLevel.ts'),
    constObjectCode('RiskLevel', riskLevels),
    'utf-8',
  );
  console.log(`  ✅ RiskLevel.ts — ${riskLevels.length} values`);

  fs.writeFileSync(
    path.join(SHARED_GENERATED, 'ResourceType.ts'),
    constObjectCode('ResourceType', resourceTypes),
    'utf-8',
  );
  console.log(`  ✅ ResourceType.ts — ${resourceTypes.length} values`);

  fs.writeFileSync(
    path.join(SHARED_GENERATED, 'ActorType.ts'),
    constObjectCode('ActorType', actorTypes),
    'utf-8',
  );
  console.log(`  ✅ ActorType.ts — ${actorTypes.length} values`);

  // ──────────────────────────────────────────────
  // 2. Generate i18n label mappings
  // ──────────────────────────────────────────────

  // 2a. Event labels
  const eventLabelImport = buildImportPath(I18N_GENERATED, auditEventTypePath);
  const eventLabelCode = generateHeaderComment('audit-event-types.yaml')
    + `import { AuditEventType } from '${eventLabelImport}';\n\n`
    + `export const AUDIT_EVENT_LABELS: Record<AuditEventType, string> = {\n`;
  const eventLabelEntries = eventCodes.map((code) => {
    const key = `audit.event${toPascalCase(code)}`;
    return `  [AuditEventType.${code}]: '${key}',`;
  });
  const eventLabelFile = eventLabelCode + eventLabelEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(I18N_GENERATED, 'auditEventLabels.ts'), eventLabelFile, 'utf-8');
  console.log(`  ✅ i18n/generated/auditEventLabels.ts — ${eventCodes.length} mappings`);

  // 2b. Category labels
  const categoryLabelImport = buildImportPath(I18N_GENERATED, auditEventCategoryPath);
  const categoryLabelCode = generateHeaderComment('audit-event-types.yaml')
    + `import { AuditEventCategory } from '${categoryLabelImport}';\n\n`
    + `export const AUDIT_CATEGORY_LABELS: Record<AuditEventCategory, string> = {\n`;
  const categoryLabelEntries = categoryNames.map((name) => {
    const key = `audit.category${toPascalCase(name)}`;
    return `  [AuditEventCategory.${name}]: '${key}',`;
  });
  const categoryLabelFile = categoryLabelCode + categoryLabelEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(I18N_GENERATED, 'auditCategoryLabels.ts'), categoryLabelFile, 'utf-8');
  console.log(`  ✅ i18n/generated/auditCategoryLabels.ts — ${categoryNames.length} mappings`);

  // 2c. Resource type labels
  const resourceLabelImport = buildImportPath(I18N_GENERATED, resourceTypePath);
  const resourceLabelCode = generateHeaderComment('ResourceType.java')
    + `import { ResourceType } from '${resourceLabelImport}';\n\n`
    + `export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {\n`;
  const resourceLabelEntries = resourceTypes.map((rt) => {
    const key = `audit.targetType${toPascalCase(rt)}`;
    return `  [ResourceType.${rt}]: '${key}',`;
  });
  const resourceLabelFile = resourceLabelCode + resourceLabelEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(I18N_GENERATED, 'resourceTypeLabels.ts'), resourceLabelFile, 'utf-8');
  console.log(`  ✅ i18n/generated/resourceTypeLabels.ts — ${resourceTypes.length} mappings`);

  // ──────────────────────────────────────────────
  // 3. Generate event → category & risk metadata
  // ──────────────────────────────────────────────
  const metaImport1 = buildImportPath(SHARED_GENERATED, auditEventTypePath);
  const metaImport2 = buildImportPath(SHARED_GENERATED, auditEventCategoryPath);
  const metaImport3 = buildImportPath(SHARED_GENERATED, riskLevelPath);
  const metadataCode = generateHeaderComment('audit-event-types.yaml')
    + `import { AuditEventType } from '${metaImport1}';\n`
    + `import { AuditEventCategory } from '${metaImport2}';\n`
    + `import { RiskLevel } from '${metaImport3}';\n\n`
    + `export interface AuditEventMeta {\n`
    + `  category: AuditEventCategory;\n`
    + `  risk: RiskLevel;\n`
    + `  kind: 'SUCCESS' | 'FAILED' | 'STANDALONE';\n`
    + `  description: string;\n`
    + `}\n\n`
    + `export const AUDIT_EVENT_META: Record<AuditEventType, AuditEventMeta> = {\n`;

  const metaEntries = allEvents.map((e) => {
    return `  [AuditEventType.${e.code}]: { category: '${e.category}', risk: '${e.risk}', kind: '${e.kind}', description: '${e.description.replace(/'/g, "\\'")}' },`;
  });
  const metaFile = metadataCode + metaEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(SHARED_GENERATED, 'AuditEventMeta.ts'), metaFile, 'utf-8');
  console.log(`  ✅ AuditEventMeta.ts — ${allEvents.length} entries`);

  console.log('\n✨ Generation complete!');
}

generate().catch((err) => {
  console.error('❌ Generation failed:', err.message);
  process.exit(1);
});
