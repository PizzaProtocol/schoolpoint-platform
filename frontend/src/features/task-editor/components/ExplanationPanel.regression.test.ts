/**
 * Regression: the activity question view (TaskEditorPage) must not compose
 * ExplanationSidebar. The panel stays in the codebase for other editors but
 * must not occupy width on this screen.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

describe('TaskEditorPage composition — no Explanation panel', () => {
  it('does not import or render ExplanationSidebar in the activity question view', () => {
    const src = readFileSync(join(here, 'TaskEditorPage.tsx'), 'utf8');
    expect(src).not.toContain('ExplanationSidebar');
  });

  it('keeps ExplanationSidebar module available for other editors', () => {
    const src = readFileSync(join(here, 'ExplanationSidebar.tsx'), 'utf8');
    expect(src).toContain('export function ExplanationSidebar');
  });

  it('main content area still flexes to fill space beside the question list', () => {
    const src = readFileSync(join(here, 'TaskEditorPage.tsx'), 'utf8');
    // Sidebar list + main column: main must be flex: 1 (no reserved panel width)
    expect(src).toMatch(/flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'/);
  });

  it('still keeps the question list and back-to-list control', () => {
    const src = readFileSync(join(here, 'TaskEditorPage.tsx'), 'utf8');
    expect(src).toContain('ActivityQuestionsPanel');
    expect(src).toContain('Назад к списку');
  });
});
