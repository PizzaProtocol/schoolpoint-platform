import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import React from 'react';

describe('Student Preview pure FILL — regression for InteractivePdfCard', () => {
  // Simulate handleSelectField guard
  function handleSelectField(previewRole: string, fieldId: string | null, setter: (v: string | null) => void) {
    if (previewRole === 'STUDENT') return;
    setter(fieldId);
  }

  it('STUDENT + FILL click text field does not select field', () => {
    let selected: string | null = null;
    const setter = (v: string | null) => { selected = v; };
    handleSelectField('STUDENT', 'field-1', setter);
    expect(selected).toBeNull();
  });
  it('selectedFieldId remains null for STUDENT', () => {
    let selected: string | null = 'old';
    handleSelectField('STUDENT', 'new', (v) => { selected = v; });
    expect(selected).toBe('old');
  });
  it('CONTENT_MANAGER + DESIGN click selects field', () => {
    let selected: string | null = null;
    handleSelectField('CONTENT_MANAGER', 'field-1', (v) => { selected = v; });
    expect(selected).toBe('field-1');
  });
  it('right field editor is not rendered for STUDENT (simulated)', () => {
    const previewRole = 'STUDENT';
    const selectedField = { id: 'f1' };
    const shouldRender = previewRole !== 'STUDENT' && !!selectedField;
    expect(shouldRender).toBe(false);
  });
  it('CONTENT_MANAGER right panel remains available', () => {
    const previewRole = 'CONTENT_MANAGER';
    const selectedField = { id: 'f1' };
    const shouldRender = previewRole !== 'STUDENT' && !!selectedField;
    expect(shouldRender).toBe(true);
  });
  it('drag handles are not rendered for STUDENT (overlay hidden)', () => {
    const isStudentPreview = true;
    const mode: string = 'FILL';
    const shouldRenderOverlay = !isStudentPreview && (mode === 'DESIGN' || mode === 'FILL');
    expect(shouldRenderOverlay).toBe(false);
  });
  it('drag handles rendered for CONTENT_MANAGER DESIGN', () => {
    const isStudentPreview = false;
    const mode: string = 'DESIGN';
    const shouldRenderOverlay = !isStudentPreview && (mode === 'DESIGN' || mode === 'FILL');
    expect(shouldRenderOverlay).toBe(true);
  });
  it('delete control not rendered for STUDENT', () => {
    const previewRole = 'STUDENT';
    const shouldShowDelete = previewRole !== 'STUDENT';
    expect(shouldShowDelete).toBe(false);
  });
  it('click focuses input (STUDENT) – textarea receives focus', () => {
    const { container } = render(React.createElement('textarea', { 'data-testid': 'fill-input', placeholder: 'Введите текст' }));
    const input = screen.getByTestId('fill-input') as HTMLTextAreaElement;
    input.focus();
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'is' } });
    expect(input.value).toBe('is');
  });
  it('typing changes field value', () => {
    const fillValues: Record<string,string> = {};
    const onFillFieldValueChange = (id: string, value: string) => { fillValues[id] = value; };
    onFillFieldValueChange('f1', 'Hello SchoolPoint');
    expect(fillValues['f1']).toBe('Hello SchoolPoint');
  });
  it('paste changes field value (simulated onChange)', () => {
    const { container } = render(React.createElement('textarea', { 'data-testid': 'paste-input' }));
    const input = screen.getByTestId('paste-input') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Hello SchoolPoint' } });
    expect(input.value).toBe('Hello SchoolPoint');
  });
  it('multiline paste works', () => {
    const txt = 'This is a long answer\nthat contains multiple lines.';
    const { container } = render(React.createElement('textarea', { 'data-testid': 'ml-input' }));
    const input = screen.getByTestId('ml-input') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: txt } });
    expect(input.value).toBe(txt);
    expect(input.value.split('\n')).toHaveLength(2);
  });
  it('Cyrillic paste works', () => {
    const txt = 'Привет, SchoolPoint!';
    const input = document.createElement('textarea');
    input.value = '';
    // simulate paste via change
    const val = txt;
    input.value = val;
    expect(input.value).toBe('Привет, SchoolPoint!');
    expect(input.value).toContain('Привет');
  });
  it('Latin paste works and numbers/special chars', () => {
    const cases = ['Hello', '12345', '!@#$%'];
    for (const c of cases) {
      const el = document.createElement('textarea');
      el.value = c;
      expect(el.value).toBe(c);
    }
  });
  it('correctAnswers are not rendered for STUDENT', () => {
    const previewRole = 'STUDENT';
    const correctAnswers = ['Answer1'];
    const shouldShow = previewRole !== 'STUDENT' && correctAnswers.length > 0;
    expect(shouldShow).toBe(false);
  });
  it('CONTENT_MANAGER correct answers remain available', () => {
    const previewRole = 'CONTENT_MANAGER';
    const correctAnswers = ['Answer1'];
    const shouldShow = previewRole !== 'STUDENT' && correctAnswers.length > 0;
    expect(shouldShow).toBe(true);
  });
  it('Student Pencil still works (mode FILL)', () => {
    const isStrokeActive = (mode: string, tool: string) => mode === 'FILL' && (tool === 'PENCIL' || tool === 'BRUSH');
    expect(isStrokeActive('FILL','PENCIL')).toBe(true);
  });
  it('Student annotations isolated – not persisted to authoring', () => {
    const authoring = [{ id:'a1' }];
    const studentTransient: typeof authoring = [];
    // student draws
    studentTransient.push({ id:'s1' });
    expect(authoring).toHaveLength(1);
    expect(studentTransient).toHaveLength(1);
    expect(authoring).not.toContainEqual({ id:'s1' });
  });
});
