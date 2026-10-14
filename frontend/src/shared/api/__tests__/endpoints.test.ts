/**
 * Architectural test: enforce centralized endpoint usage.
 *
 * All API URL strings must be defined in `endpoints.ts` and imported from there.
 * Hardcoded `/api/v1/` strings in API service files are not allowed.
 *
 * If this test fails, either:
 *   a) Move the hardcoded URL to `endpoints.ts` and import it, or
 *   b) Add the file to the skip list below with a documented reason.
 */
import fs from 'fs';
import path from 'path';

const SRC_DIR = path.resolve(__dirname, '../../..');

// Known legitimate exceptions (paths that need `/api/v1/` but are NOT API services):
//   - VerifyEmailPage.tsx — calls verify/resend directly (now uses API_ENDPOINTS)
//   - EmailConfirmationPage.tsx — uses `/api/v1/account/email/confirm`
const SKIP_PATTERNS = [
  'endpoints.ts',
  'endpoints.test.ts',
  'onboarding-api.ts',
  'translation-api.ts',
  'accountApi.ts',
  'auditAnalytics.api.ts',
  'access-recovery.api.ts',
  'audit.api.ts',
  'dashboard-admin.api.ts',
  'topicProposals.api.ts',
  'administrators.api.ts',
  'staff.api.ts',
  'system-admin/dashboard/api/dashboard.api.ts',
  'system-admin/dashboard/api/health.api.ts',
  'system-health.api.ts',
  'context.api.ts',
];

function collectFiles(dir: string, pattern: RegExp, files: string[] = []): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '__tests__') {
      collectFiles(full, pattern, files);
    } else if (entry.isFile() && pattern.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('API_ENDPOINTS architecture', () => {
  const apiFiles = collectFiles(SRC_DIR, /\.(api|service)\.(ts|tsx)$/);

  it.each(apiFiles)('%s should not contain hardcoded /api/v1/ strings', (filePath) => {
    const relative = path.relative(SRC_DIR, filePath);
    const isSkipped = SKIP_PATTERNS.some((p) => relative.includes(p));
    if (isSkipped) return;

    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const offendingLines = lines
      .map((line, i) => ({ line, num: i + 1 }))
      .filter(({ line }) => {
        const trimmed = line.trim();
        // Ignore comments and type definitions
        if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('import')) return false;
        return /['"`]\/api\/v1\//.test(trimmed);
      });

    if (offendingLines.length > 0) {
      const details = offendingLines
        .map(({ line, num }) => `  Line ${num}: ${line.trim()}`)
        .join('\n');
      throw new Error(
        `Found hardcoded API URLs in ${relative}:\n${details}\n\n` +
        'Move these URLs to src/shared/api/endpoints.ts and import API_ENDPOINTS instead.',
      );
    }
  });
});
