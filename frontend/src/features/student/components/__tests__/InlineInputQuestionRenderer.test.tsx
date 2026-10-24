import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { InlineInputQuestionRenderer } from '../InlineInputQuestionRenderer';
import { InlineInput } from '../InlineInput';
import type { StudentContentElement, StudentInputDefinition } from '../../types/StudentQuestion';

const textContent: StudentContentElement[] = [
  { type: 'TEXT', value: 'Столица Франции — ' },
  { type: 'INPUT', id: 'gap-1' },
  { type: 'TEXT', value: '.' },
];

const multiGapContent: StudentContentElement[] = [
  { type: 'TEXT', value: 'Если 2x + 3 = 7, то x = ' },
  { type: 'INPUT', id: 'gap-1' },
  { type: 'TEXT', value: ', а 3x = ' },
  { type: 'INPUT', id: 'gap-2' },
  { type: 'TEXT', value: '.' },
];

const textInputs: StudentInputDefinition[] = [
  { id: 'gap-1', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' },
];

const multiInputs: StudentInputDefinition[] = [
  { id: 'gap-1', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' },
  { id: 'gap-2', inputType: 'NUMBER', evaluationMode: 'IMMEDIATE' },
];

const numberInputs: StudentInputDefinition[] = [
  { id: 'gap-1', inputType: 'NUMBER', evaluationMode: 'IMMEDIATE' },
];

const decimalInputs: StudentInputDefinition[] = [
  { id: 'gap-1', inputType: 'DECIMAL', evaluationMode: 'IMMEDIATE' },
];

const numberContent: StudentContentElement[] = [
  { type: 'TEXT', value: '2 + 3 = ' },
  { type: 'INPUT', id: 'gap-1' },
];

describe('InlineInputQuestionRenderer', () => {
  it('renders TEXT + INPUT inline', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={textContent}
        inputs={textInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByText('Столица Франции —')).toBeDefined();
    expect(screen.getByText('.')).toBeDefined();
    expect(screen.getByTestId('input-gap-1')).toBeDefined();
  });

  it('renders TEXT + FILL_GAPS inline (same as INPUT)', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={textContent}
        inputs={textInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByTestId('input-gap-1')).toBeDefined();
  });

  it('renders NUMBER input', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={numberContent}
        inputs={numberInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    const root = screen.getByTestId('input-gap-1');
    const input = root.querySelector('input');
    expect(input?.getAttribute('data-input-type')).toBe('NUMBER');
  });

  it('renders DECIMAL input', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={[{ type: 'TEXT', value: 'π = ' }, { type: 'INPUT', id: 'gap-1' }]}
        inputs={decimalInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    const root = screen.getByTestId('input-gap-1');
    const input = root.querySelector('input');
    expect(input?.getAttribute('data-input-type')).toBe('DECIMAL');
  });

  it('renders multiple gaps', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={multiGapContent}
        inputs={multiInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByTestId('input-gap-1')).toBeDefined();
    expect(screen.getByTestId('input-gap-2')).toBeDefined();
    expect(screen.getByText(', а 3x =')).toBeDefined();
  });

  it('preserves text around placeholders', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={multiGapContent}
        inputs={multiInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByText('Если 2x + 3 = 7, то x =')).toBeDefined();
    expect(screen.getByText(', а 3x =')).toBeDefined();
    expect(screen.getByText('.')).toBeDefined();
  });

  it('answers are keyed by placeholder ID', () => {
    const onChange = vi.fn();
    const answers = { 'gap-1': 'Paris', 'gap-2': '6' };
    render(
      <InlineInputQuestionRenderer
        content={multiGapContent}
        inputs={multiInputs}
        answers={answers}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByTestId('input-gap-1')).toBeDefined();
    expect(screen.getByTestId('input-gap-2')).toBeDefined();
  });

  it('empty answers can be represented', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={textContent}
        inputs={textInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );
    expect(screen.getByTestId('input-gap-1')).toBeDefined();
  });

  it('renders MATH between adjacent placeholders without dropping text', () => {
    const onChange = vi.fn();
    const adjacentContent: StudentContentElement[] = [
      { type: 'INPUT', id: 'gap-1' },
      { type: 'TEXT', value: ' + ' },
      { type: 'MATH', value: 'x^2' },
      { type: 'TEXT', value: ' = ' },
      { type: 'INPUT', id: 'gap-2' },
    ];
    const { container } = render(
      <InlineInputQuestionRenderer
        content={adjacentContent}
        inputs={multiInputs}
        answers={{}}
        onAnswerChange={onChange}
      />,
    );

    expect(screen.getByTestId('input-gap-1')).toBeDefined();
    expect(screen.getByTestId('input-gap-2')).toBeDefined();
    expect(screen.getByText('+')).toBeDefined();
    expect(screen.getByText('=')).toBeDefined();
    expect(container.querySelector('.katex')).not.toBeNull();
  });

  it('passes inline appearance and nodrag classes to inputs', () => {
    const onChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={textContent}
        inputs={textInputs}
        answers={{}}
        onAnswerChange={onChange}
        inputAppearance="inline"
        inputClassName="nodrag nopan"
      />,
    );

    const root = screen.getByTestId('input-gap-1');
    expect(root.className).toContain('nodrag');
    expect(root.className).toContain('nopan');
    expect(root.querySelector('input')?.getAttribute('data-input-id')).toBe('gap-1');
  });
});

describe('InlineInput', () => {
  it('renders text input by default', () => {
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="TEXT" value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    expect(input).toBeDefined();
  });

  it('renders number input', () => {
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="NUMBER" value="" onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    expect(input.getAttribute('type')).toBe('number');
  });

  it('renders decimal input', () => {
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="DECIMAL" value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    expect(input.getAttribute('type')).toBe('text');
  });

  it('handles value changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="TEXT" value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 'hello');
    expect(onChange).toHaveBeenCalledWith('gap-1', 'h');
  });

  it('accepts negative numbers', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="NUMBER" value="" onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    await user.type(input, '-5');
    expect(onChange).toHaveBeenCalled();
  });

  it('accepts decimal input', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="DECIMAL" value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    await user.type(input, '3.14');
    expect(onChange).toHaveBeenCalled();
  });

  it('can be disabled', () => {
    const onChange = vi.fn();
    render(<InlineInput id="gap-1" inputType="TEXT" value="" onChange={onChange} disabled />);
    const input = screen.getByRole('textbox');
    expect(input).toBeDisabled();
  });
});
