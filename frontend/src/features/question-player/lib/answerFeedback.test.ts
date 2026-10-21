import { describe, it, expect } from 'vitest';
import { resolveFeedbackVisibility } from './answerFeedback';
import type { AnswerFeedbackMode } from '../../content-studio/questions/types/Question';

/**
 * Политика раскрытия обратной связи — два независимых уровня:
 * вердикт (сразу) и авторская обратная связь (после завершения задания).
 */
describe('resolveFeedbackVisibility', () => {
  const modes: AnswerFeedbackMode[] = ['IMMEDIATE', 'CREATOR_ONLY', 'AFTER_COMPLETION'];

  it('вердикт о правильности виден сразу при любом режиме и для обеих ролей', () => {
    for (const mode of modes) {
      for (const audience of ['AUTHOR', 'STUDENT'] as const) {
        const visibility = resolveFeedbackVisibility({
          audience,
          answerFeedbackMode: mode,
          assignmentCompleted: false,
        });
        expect(visibility.showVerdict).toBe(true);
      }
    }
  });

  it('автор (создатель вопроса) видит свою обратную связь всегда', () => {
    for (const mode of modes) {
      const visibility = resolveFeedbackVisibility({
        audience: 'AUTHOR',
        answerFeedbackMode: mode,
        assignmentCompleted: false,
      });
      expect(visibility.showReferenceAnswer).toBe(true);
      expect(visibility.showExplanation).toBe(true);
    }
  });

  it('ученику авторская обратная связь не раскрывается до завершения задания', () => {
    for (const mode of modes) {
      const visibility = resolveFeedbackVisibility({
        audience: 'STUDENT',
        answerFeedbackMode: mode,
        assignmentCompleted: false,
      });
      expect(visibility.showVerdict).toBe(true);
      expect(visibility.showReferenceAnswer).toBe(false);
      expect(visibility.showExplanation).toBe(false);
    }
  });

  it('после подтверждённого завершения задания ученик получает разрешённую обратную связь', () => {
    for (const mode of ['IMMEDIATE', 'AFTER_COMPLETION'] as AnswerFeedbackMode[]) {
      const visibility = resolveFeedbackVisibility({
        audience: 'STUDENT',
        answerFeedbackMode: mode,
        assignmentCompleted: true,
      });
      expect(visibility.showVerdict).toBe(true);
      expect(visibility.showReferenceAnswer).toBe(true);
      expect(visibility.showExplanation).toBe(true);
    }
  });

  it('CREATOR_ONLY запрещает раскрытие авторской обратной связи ученику даже после завершения', () => {
    const visibility = resolveFeedbackVisibility({
      audience: 'STUDENT',
      answerFeedbackMode: 'CREATOR_ONLY',
      assignmentCompleted: true,
    });
    expect(visibility.showVerdict).toBe(true);
    expect(visibility.showReferenceAnswer).toBe(false);
    expect(visibility.showExplanation).toBe(false);
  });
});
