import { describe, it, expect } from 'vitest';
import { normalizeAcademicContext } from './normalizeAcademicContext';
import type { AcademicContext } from './academic-context.types';

function makeContext(overrides: Partial<AcademicContext> = {}): AcademicContext {
  return {
    educationSystemId: undefined,
    educationSystemName: undefined,
    programId: undefined,
    programName: undefined,
    programStatus: undefined,
    gradeId: undefined,
    gradeName: undefined,
    subjectId: undefined,
    subjectName: undefined,
    ...overrides,
  };
}

describe('normalizeAcademicContext', () => {
  it('preserves gradeId when programId exists but subjectId is absent', () => {
    const result = normalizeAcademicContext(
      makeContext({
        programId: 1654,
        programName: 'Program',
        gradeId: 1,
        gradeName: 'Grade 1',
      }),
    );

    expect(result.programId).toBe(1654);
    expect(result.gradeId).toBe(1);
    expect(result.gradeName).toBe('Grade 1');
    expect(result.subjectId).toBeUndefined();
    expect(result.subjectName).toBeUndefined();
  });

  it('preserves all fields when program, grade, and subject are all set', () => {
    const result = normalizeAcademicContext(
      makeContext({
        programId: 1654,
        programName: 'Program',
        gradeId: 1,
        gradeName: 'Grade 1',
        subjectId: 10,
        subjectName: 'Math',
      }),
    );

    expect(result.programId).toBe(1654);
    expect(result.gradeId).toBe(1);
    expect(result.subjectId).toBe(10);
  });

  it('drops gradeId when programId is absent', () => {
    const result = normalizeAcademicContext(
      makeContext({
        gradeId: 1,
        gradeName: 'Grade 1',
      }),
    );

    expect(result.programId).toBeUndefined();
    expect(result.gradeId).toBeUndefined();
  });

  it('drops subjectId when gradeId is absent', () => {
    const result = normalizeAcademicContext(
      makeContext({
        programId: 1654,
        programName: 'Program',
        subjectId: 10,
        subjectName: 'Math',
      }),
    );

    expect(result.programId).toBe(1654);
    expect(result.gradeId).toBeUndefined();
    expect(result.subjectId).toBeUndefined();
  });

  it('returns all undefined for empty context', () => {
    const result = normalizeAcademicContext(makeContext());

    expect(result.programId).toBeUndefined();
    expect(result.gradeId).toBeUndefined();
    expect(result.subjectId).toBeUndefined();
  });

  it('handles switching grade without subject then adding subject', () => {
    const step1 = normalizeAcademicContext(
      makeContext({
        programId: 1654,
        programName: 'Program',
        gradeId: 1,
        gradeName: 'Grade 1',
      }),
    );
    expect(step1.gradeId).toBe(1);
    expect(step1.subjectId).toBeUndefined();

    const step2 = normalizeAcademicContext(
      makeContext({
        programId: 1654,
        programName: 'Program',
        gradeId: 1,
        gradeName: 'Grade 1',
        subjectId: 10,
        subjectName: 'Math',
      }),
    );
    expect(step2.gradeId).toBe(1);
    expect(step2.subjectId).toBe(10);
  });
});
