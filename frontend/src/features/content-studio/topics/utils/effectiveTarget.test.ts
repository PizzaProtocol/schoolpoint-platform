import { describe, expect, it } from 'vitest';
import { effectiveTarget, topicLessonsProgress } from './effectiveTarget';

describe('effectiveTarget', () => {
  it('uses topic override when present', () => {
    expect(effectiveTarget({ targetLessonsCount: 4 }, 5)).toBe(4);
  });

  it('falls back to user default when topic has no override', () => {
    expect(effectiveTarget({ targetLessonsCount: null }, 7)).toBe(7);
  });

  it('falls back to 5 when neither override nor user default is available', () => {
    expect(effectiveTarget({ targetLessonsCount: null }, undefined)).toBe(5);
    expect(effectiveTarget({ targetLessonsCount: null }, null)).toBe(5);
  });
});

describe('topicLessonsProgress', () => {
  it('shows actual/target with topic override', () => {
    expect(topicLessonsProgress({ lessonCount: 2, targetLessonsCount: 4 }, 5)).toEqual({
      actual: 2,
      target: 4,
      label: '2/4',
    });
  });

  it('shows actual/target with user default when override is absent', () => {
    expect(topicLessonsProgress({ lessonCount: 2, targetLessonsCount: null }, 5)).toEqual({
      actual: 2,
      target: 5,
      label: '2/5',
    });
  });

  it('treats missing lessonCount as 0', () => {
    expect(topicLessonsProgress({ targetLessonsCount: null }, 5).label).toBe('0/5');
  });
});
