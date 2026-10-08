import { describe, it, expect } from 'vitest';
import { isImageTextBoxInteractable } from './ImagePage';

/**
 * Committed IMAGE TEXT_BOXes must stay interactive (select/move/resize/edit/
 * Delete) without requiring the TEXT_BOX tool to stay armed — a visible box
 * must never be immovable/uneditable. Any active creation/draw gesture keeps
 * boxes display-only so that gesture always wins. PDF does not use this
 * helper (its gating is untouched).
 */
describe('isImageTextBoxInteractable', () => {
  it('TEXT_BOX tool armed → interactive (creation + edit)', () => {
    expect(isImageTextBoxInteractable({
      annotationTool: 'TEXT_BOX', effectiveCreateType: null,
      annotationUiMode: 'FILL', isStudentPreview: false,
    })).toBe(true);
  });

  it('SELECT with no creation drag → interactive (the reported frozen-box case)', () => {
    expect(isImageTextBoxInteractable({
      annotationTool: 'SELECT', effectiveCreateType: null,
      annotationUiMode: 'FILL', isStudentPreview: false,
    })).toBe(true);
  });

  it('SELECT with TEXT field-creation active → display-only (creation wins)', () => {
    expect(isImageTextBoxInteractable({
      annotationTool: 'SELECT', effectiveCreateType: 'TEXT',
      annotationUiMode: 'FILL', isStudentPreview: false,
    })).toBe(false);
  });

  it('SELECT with CHECKBOX click-create active → display-only', () => {
    expect(isImageTextBoxInteractable({
      annotationTool: 'SELECT', effectiveCreateType: 'CHECKBOX',
      annotationUiMode: 'FILL', isStudentPreview: false,
    })).toBe(false);
  });

  it('draw tools keep boxes display-only (stroke/eraser/highlight win)', () => {
    for (const tool of ['PENCIL', 'BRUSH', 'ERASER', 'HIGHLIGHT'] as const) {
      expect(isImageTextBoxInteractable({
        annotationTool: tool, effectiveCreateType: null,
        annotationUiMode: 'FILL', isStudentPreview: false,
      })).toBe(false);
    }
  });

  it('VIEW mode and student preview → display-only', () => {
    expect(isImageTextBoxInteractable({
      annotationTool: 'SELECT', effectiveCreateType: null,
      annotationUiMode: 'VIEW', isStudentPreview: false,
    })).toBe(false);
    expect(isImageTextBoxInteractable({
      annotationTool: 'TEXT_BOX', effectiveCreateType: null,
      annotationUiMode: 'FILL', isStudentPreview: true,
    })).toBe(false);
  });
});
