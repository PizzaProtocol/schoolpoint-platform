import { describe, it, expect } from 'vitest';
import { DOCUMENT_EXPORT_STYLES } from './documentExport.css';

describe('DOCUMENT_EXPORT_STYLES', () => {
  it('is a non-empty string', () => {
    expect(typeof DOCUMENT_EXPORT_STYLES).toBe('string');
    expect(DOCUMENT_EXPORT_STYLES.length).toBeGreaterThan(0);
  });

  it('contains A4 page size declaration', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('size: A4');
  });

  it('contains @page margin declaration', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('margin: 15mm 18mm 25mm 18mm');
  });

  it('contains page number counter', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('counter(page)');
    expect(DOCUMENT_EXPORT_STYLES).toContain('counter(pages)');
  });

  it('does NOT contain stale .youtube-embed rules', () => {
    expect(DOCUMENT_EXPORT_STYLES).not.toContain('.youtube-embed');
  });

  it('contains .youtube-placeholder styles', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('.youtube-placeholder');
    expect(DOCUMENT_EXPORT_STYLES).toContain('.youtube-icon');
    expect(DOCUMENT_EXPORT_STYLES).toContain('.youtube-label');
  });

  it('does NOT have break-inside on .document (documents span pages)', () => {
    const lines = DOCUMENT_EXPORT_STYLES.split('\n');
    let inDocumentBlock = false;
    let braceDepth = 0;
    for (const line of lines) {
      if (line.includes('.document {') || line.includes('.document{')) {
        inDocumentBlock = true;
        braceDepth = 0;
      }
      if (inDocumentBlock) {
        braceDepth += (line.match(/{/g) || []).length;
        braceDepth -= (line.match(/}/g) || []).length;
        if (line.includes('break-inside')) {
          expect(line).not.toContain('break-inside');
        }
        if (braceDepth <= 0) inDocumentBlock = false;
      }
    }
  });

  it('contains .question break-inside: avoid', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('.question');
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/question[\s\S]*?break-inside:\s*avoid/);
  });

  it('contains orphan/widow protection for paragraphs', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('orphans: 3');
    expect(DOCUMENT_EXPORT_STYLES).toContain('widows: 3');
  });

  it('contains image height: auto for aspect ratio preservation', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/image-block img[\s\S]*?height:\s*auto/);
  });

  it('contains image max-width: 100% to prevent overflow', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/image-block img[\s\S]*?max-width:\s*100%/);
  });

  it('contains image break-inside: avoid', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/\.image-block[\s\S]*?break-inside:\s*avoid/);
  });

  it('contains print-color-adjust for callout backgrounds', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/\.callout[\s\S]*?print-color-adjust:\s*exact/);
  });

  it('contains print-color-adjust for correct answer backgrounds', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/\.correct-answer[\s\S]*?print-color-adjust:\s*exact/);
  });

  it('contains print-color-adjust for correct choice options', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/choice-option\.correct[\s\S]*?print-color-adjust:\s*exact/);
  });

  it('contains .export-root with width: 100% (no double margins)', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/\.export-root[\s\S]*?width:\s*100%/);
    expect(DOCUMENT_EXPORT_STYLES).not.toContain('padding: 15mm');
    expect(DOCUMENT_EXPORT_STYLES).not.toContain('max-width: 210mm');
  });

  it('contains @media print rules', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('@media print');
    // @media print should only contain .export-root padding reset
    // (break-inside rules are in base selectors to avoid duplication)
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/@media print[\s\S]*?\.export-root[\s\S]*?padding:\s*0/);
  });

  it('math-block rule exists but does NOT reference .katex-display', () => {
    expect(DOCUMENT_EXPORT_STYLES).toContain('.math-block');
    expect(DOCUMENT_EXPORT_STYLES).not.toContain('.katex-display');
  });

  it('contains code overflow protection', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/code[\s\S]*?white-space:\s*pre-wrap/);
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/code[\s\S]*?word-break:\s*break-word/);
  });

  it('question uses both modern and legacy break properties for Chromium compat', () => {
    const questionSection = DOCUMENT_EXPORT_STYLES.substring(
      DOCUMENT_EXPORT_STYLES.indexOf('.question {'),
      DOCUMENT_EXPORT_STYLES.indexOf('.question:last-child'),
    );
    expect(questionSection).toContain('break-inside: avoid');
    expect(questionSection).toContain('page-break-inside: avoid');
  });

  it('math-block has break-inside: avoid for pagination', () => {
    expect(DOCUMENT_EXPORT_STYLES).toMatch(/\.math-block[\s\S]*?break-inside:\s*avoid/);
  });
});
