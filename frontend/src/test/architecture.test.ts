import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC = path.resolve(__dirname, '..');

function grep(pattern: string, dir: string): string[] {
  const results: string[] = [];
  function walk(d: string) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('node_modules') && !entry.name.startsWith('.')) {
        walk(full);
      } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf-8');
        if (content.includes(pattern)) {
          results.push(full);
        }
      }
    }
  }
  walk(dir);
  return results;
}

describe('Architecture cleanup', () => {
  it('no DashboardRouter references in imports', () => {
    const matches = grep('DashboardRouter', SRC);
    const filtered = matches.filter(
      (f) => !f.endsWith('DashboardRouter.tsx') && !f.includes('routes.ts') && !f.includes('architecture.test.ts'),
    );
    expect(filtered).toEqual([]);
  });

  it('no AssessmentNavigationManifest references', () => {
    const matches = grep('AssessmentNavigationManifest', SRC);
    const filtered = matches.filter((f) => !f.includes('architecture.test.ts'));
    expect(filtered).toEqual([]);
  });

  it('no imports from old config/navigation', () => {
    const matches = grep('from.*config/navigation', SRC);
    const filtered = matches.filter((f) => !f.includes('architecture.test.ts'));
    expect(filtered).toEqual([]);
  });

  it('old layout files deleted', () => {
    const oldLayouts = [
      'SystemLayout.tsx',
      'PlatformAdminLayout.tsx',
      'ContentWorkspaceLayout.tsx',
      'TeacherLayout.tsx',
      'StudentLayout.tsx',
      'ParentLayout.tsx',
    ];
    const layoutsDir = path.join(SRC, 'app', 'layouts');
    for (const file of oldLayouts) {
      expect(fs.existsSync(path.join(layoutsDir, file))).toBe(false);
    }
  });

  it('old config/navigation directory deleted', () => {
    const oldConfigDir = path.join(SRC, 'shared', 'config', 'navigation');
    expect(fs.existsSync(oldConfigDir)).toBe(false);
  });
});
