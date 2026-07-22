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
  const eventLabelCode = generateHeaderComment('audit-event-types.yaml')
    + `import type { AuditEventType } from '../../../shared/audit/generated/AuditEventType';\n\n`
    + `export const AUDIT_EVENT_LABELS: Record<AuditEventType, string> = {\n`;
  const eventLabelEntries = eventCodes.map((code) => {
    const key = `audit.event${toPascalCase(code)}`;
    return `  [AuditEventType.${code}]: '${key}',`;
  });
  const eventLabelFile = eventLabelCode + eventLabelEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(I18N_GENERATED, 'auditEventLabels.ts'), eventLabelFile, 'utf-8');
  console.log(`  ✅ i18n/generated/auditEventLabels.ts — ${eventCodes.length} mappings`);

  // 2b. Category labels
  const categoryLabelCode = generateHeaderComment('audit-event-types.yaml')
    + `import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';\n\n`
    + `export const AUDIT_CATEGORY_LABELS: Record<AuditEventCategory, string> = {\n`;
  const categoryLabelEntries = categoryNames.map((name) => {
    const key = `audit.category${toPascalCase(name)}`;
    return `  [AuditEventCategory.${name}]: '${key}',`;
  });
  const categoryLabelFile = categoryLabelCode + categoryLabelEntries.join('\n') + '\n};\n';
  fs.writeFileSync(path.join(I18N_GENERATED, 'auditCategoryLabels.ts'), categoryLabelFile, 'utf-8');
  console.log(`  ✅ i18n/generated/auditCategoryLabels.ts — ${categoryNames.length} mappings`);

  // 2c. Resource type labels
  const resourceLabelCode = generateHeaderComment('ResourceType.java')
    + `import type { ResourceType } from '../../../shared/audit/generated/ResourceType';\n\n`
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
  const metadataCode = generateHeaderComment('audit-event-types.yaml')
    + `import type { AuditEventType } from '../../../shared/audit/generated/AuditEventType';\n`
    + `import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';\n`
    + `import type { RiskLevel } from '../../../shared/audit/generated/RiskLevel';\n\n`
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
