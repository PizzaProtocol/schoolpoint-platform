import { describe, it, expect } from 'vitest';
import type { PdfExerciseField } from './types';

function isPdfFieldAnswerCorrect(userAnswer: string, field: PdfExerciseField): boolean {
  const trim = (s: string) => s.trim();
  const normalize = (s: string) => trim(s);
  const userNorm = field.caseSensitive ? normalize(userAnswer) : normalize(userAnswer).toLowerCase();
  const answers = field.correctAnswers ?? [];
  if (answers.length === 0) return false;
  for (const ans of answers) {
    const aNorm = field.caseSensitive ? normalize(ans) : normalize(ans).toLowerCase();
    if (userNorm === aNorm) return true;
  }
  return false;
}

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 10, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}

describe('PDF INPUT answer checking per field', () => {
  it('different fields have different answers – editing one does not affect others', () => {
    const fields: PdfExerciseField[] = [
      makeField({ id: '1', correctAnswers: ['is'] }),
      makeField({ id: '2', correctAnswers: ['is'] }),
      makeField({ id: '3', correctAnswers: ['were'] }),
      makeField({ id: '4', correctAnswers: ['was'] }),
      makeField({ id: '5', correctAnswers: ['are'] }),
    ];
    // Edit field 3 to "was"
    const updated = fields.map((f) => (f.id === '3' ? { ...f, correctAnswers: ['was'] } : f));
    expect(updated.find((f) => f.id === '1')!.correctAnswers).toEqual(['is']);
    expect(updated.find((f) => f.id === '2')!.correctAnswers).toEqual(['is']);
    expect(updated.find((f) => f.id === '3')!.correctAnswers).toEqual(['was']);
    expect(updated.find((f) => f.id === '4')!.correctAnswers).toEqual(['was']);
    expect(updated.find((f) => f.id === '5')!.correctAnswers).toEqual(['are']);
  });

  it('INPUT1 is -> correct, IS -> correct when caseSensitive false', () => {
    const f = makeField({ id: '1', correctAnswers: ['is'], caseSensitive: false });
    expect(isPdfFieldAnswerCorrect('is', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect('IS', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect('Is', f)).toBe(true);
  });

  it('INPUT3 were -> correct, was -> incorrect', () => {
    const f = makeField({ id: '3', correctAnswers: ['were'] });
    expect(isPdfFieldAnswerCorrect('were', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect('was', f)).toBe(false);
  });

  it('after changing INPUT3 to was, were becomes incorrect', () => {
    let f = makeField({ id: '3', correctAnswers: ['were'] });
    expect(isPdfFieldAnswerCorrect('were', f)).toBe(true);
    f = { ...f, correctAnswers: ['was'] };
    expect(isPdfFieldAnswerCorrect('were', f)).toBe(false);
    expect(isPdfFieldAnswerCorrect('was', f)).toBe(true);
    // other fields unchanged
    const f1 = makeField({ id: '1', correctAnswers: ['is'] });
    expect(isPdfFieldAnswerCorrect('is', f1)).toBe(true);
  });

  it('acceptedAnswers: is and \'s both correct', () => {
    const f = makeField({ id: '1', correctAnswers: ['is', "'s"], caseSensitive: false });
    expect(isPdfFieldAnswerCorrect('is', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect("'s", f)).toBe(true);
    expect(isPdfFieldAnswerCorrect('are', f)).toBe(false);
  });

  it('caseSensitive true: IS != is', () => {
    const f = makeField({ id: '1', correctAnswers: ['is'], caseSensitive: true });
    expect(isPdfFieldAnswerCorrect('is', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect('IS', f)).toBe(false);
  });

  it('trim before compare', () => {
    const f = makeField({ id: '1', correctAnswers: ['is'] });
    expect(isPdfFieldAnswerCorrect('  is  ', f)).toBe(true);
    expect(isPdfFieldAnswerCorrect(' is ', f)).toBe(true);
  });

  it('backward compat: undefined correctAnswers -> incorrect', () => {
    const f = makeField({ id: '1', correctAnswers: undefined });
    expect(isPdfFieldAnswerCorrect('is', f)).toBe(false);
    const f2 = makeField({ id: '2', correctAnswers: [] });
    expect(isPdfFieldAnswerCorrect('is', f2)).toBe(false);
  });
});
