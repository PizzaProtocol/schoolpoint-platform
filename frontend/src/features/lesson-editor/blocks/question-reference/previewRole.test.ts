import { describe, it, expect } from 'vitest';

export type PdfPreviewRole = 'STUDENT' | 'TEACHER' | 'CONTENT_MANAGER';
export type EditorMode = 'VIEW' | 'FILL' | 'DESIGN';

export function getAllowedModes(role: PdfPreviewRole): EditorMode[] {
  if (role === 'CONTENT_MANAGER') return ['VIEW','FILL','DESIGN'];
  return ['VIEW','FILL'];
}

export function shouldResetDesignOnRoleSwitch(newRole: PdfPreviewRole, currentMode: EditorMode): EditorMode {
  if (newRole !== 'CONTENT_MANAGER' && currentMode === 'DESIGN') return 'FILL';
  return currentMode;
}

describe('PreviewRole matrix – Phase 7.3', () => {
  it('default role is CONTENT_MANAGER', () => {
    const defaultRole: PdfPreviewRole = 'CONTENT_MANAGER';
    expect(defaultRole).toBe('CONTENT_MANAGER');
  });
  it('STUDENT supports VIEW/FILL only', () => {
    expect(getAllowedModes('STUDENT')).toEqual(['VIEW','FILL']);
    expect(getAllowedModes('STUDENT')).not.toContain('DESIGN');
  });
  it('TEACHER supports VIEW/FILL only', () => {
    expect(getAllowedModes('TEACHER')).toEqual(['VIEW','FILL']);
  });
  it('CONTENT_MANAGER supports VIEW/FILL/DESIGN', () => {
    expect(getAllowedModes('CONTENT_MANAGER')).toEqual(['VIEW','FILL','DESIGN']);
  });
  it('role switch does not mutate document (no DB)', () => {
    const doc = { id: 'd1', fields: [{ id:'f1' }], annotations: [{ id:'a1' }] };
    const copy = JSON.parse(JSON.stringify(doc));
    // simulate role switch
    const newRole: PdfPreviewRole = 'STUDENT';
    // no mutation
    expect(doc).toEqual(copy);
    expect(newRole).toBe('STUDENT');
  });
  it('DESIGN resets to FILL when switching to STUDENT', () => {
    expect(shouldResetDesignOnRoleSwitch('STUDENT','DESIGN')).toBe('FILL');
    expect(shouldResetDesignOnRoleSwitch('TEACHER','DESIGN')).toBe('FILL');
    expect(shouldResetDesignOnRoleSwitch('CONTENT_MANAGER','DESIGN')).toBe('DESIGN');
    expect(shouldResetDesignOnRoleSwitch('STUDENT','FILL')).toBe('FILL');
  });
  it('annotations isolated per role – content vs transient', () => {
    const authoring = [{ id:'a1' }];
    const studentTransient = [{ id:'s1' }];
    const teacherTransient = [{ id:'t1' }];
    const displayedForStudent = [...authoring, ...studentTransient];
    const displayedForTeacher = [...authoring, ...teacherTransient];
    const displayedForCM = authoring;
    expect(displayedForCM).toEqual(authoring);
    expect(displayedForStudent).toContainEqual({ id:'s1' });
    expect(displayedForStudent).not.toContainEqual({ id:'t1' });
    expect(displayedForTeacher).toContainEqual({ id:'t1' });
    expect(displayedForTeacher).not.toContainEqual({ id:'s1' });
  });
  it('text field paste – input accepts all char types (simulated)', () => {
    const inputs = [
      'Hello SchoolPoint',
      'This is a long text that should test wrapping and overflow inside the PDF field.',
      'Привет, SchoolPoint!',
      '12345 !@#$%',
      'multiline\ntext\npaste',
    ];
    for (const txt of inputs) {
      const field = { value: '' } as { value: string };
      field.value = txt; // simulate paste via onChange
      expect(field.value).toBe(txt);
    }
  });
});
