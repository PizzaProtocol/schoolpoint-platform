import type { AnswerFeedbackMode } from '../../content-studio/questions/types/Question';

/**
 * Политика обратной связи при проверке ответов — единый источник для всех
 * поверхностей (локальная проверка в `QUESTION_REFERENCE`, страница вопроса
 * ученика, предварительный просмотр автора).
 *
 * Два независимых уровня:
 *
 * 1. **Вердикт о правильности** (верно/неверно по полям, итог, баллы) —
 *    показывается сразу после проверки. Ученик должен сразу понимать, верно ли
 *    он ответил, поэтому уровень 1 не маскируется ни одним режимом и не
 *    зависит от завершения задания.
 * 2. **Раскрытие правильного ответа и объяснения** (авторская обратная связь) —
 *    открывается только после подтверждённого завершения ВСЕГО задания.
 *    Проверка отдельного вопроса завершением задания не является.
 *
 * Режим `CREATOR_ONLY` запрещает раскрытие уровня 2 ученику в любом случае:
 * авторская обратная связь — это то, что автор написал как подсказку, и ученику
 * она не показывается. Автор (создатель вопроса) свою обратную связь видит всегда —
 * это и есть смысл режима «только создателю».
 *
 * Модель `EvaluationMode` (режим проверки отдельного поля) и `AnswerFeedbackMode`
 * (режим раскрытия результата) не меняется: политика работает поверх них.
 */

/** Кому показывается обратная связь. */
export type FeedbackAudience = 'AUTHOR' | 'STUDENT';

export interface FeedbackVisibilityInput {
  audience: FeedbackAudience;
  /** Версионный режим раскрытия результата (CREATOR_ONLY / IMMEDIATE / AFTER_COMPLETION). */
  answerFeedbackMode: AnswerFeedbackMode;
  /**
   * Подтверждённое завершение ВСЕГО задания.
   *
   * Факт проверки отдельного вопроса сюда не подставляется: отсутствие
   * подтверждения равносильно «не завершено» (fail-closed).
   */
  assignmentCompleted: boolean;
}

export interface FeedbackVisibility {
  /** Уровень 1: вердикт о правильности ответа. */
  showVerdict: boolean;
  /** Уровень 2: эталонный ответ. */
  showReferenceAnswer: boolean;
  /** Уровень 2: объяснение. */
  showExplanation: boolean;
}

/**
 * Политика раскрытия по продуктовому решению:
 *
 * - вердикт (уровень 1) виден сразу и всегда;
 * - авторская обратная связь (уровень 2) ученику — только после подтверждённого
 *   завершения всего задания и только если режим не `CREATOR_ONLY`;
 * - автору (создателю вопроса) уровень 2 виден всегда.
 */
export function resolveFeedbackVisibility(input: FeedbackVisibilityInput): FeedbackVisibility {
  const { audience, answerFeedbackMode, assignmentCompleted } = input;

  const showVerdict = true;

  if (audience === 'AUTHOR') {
    return { showVerdict, showReferenceAnswer: true, showExplanation: true };
  }

  const showLevelTwo = assignmentCompleted && answerFeedbackMode !== 'CREATOR_ONLY';
  return { showVerdict, showReferenceAnswer: showLevelTwo, showExplanation: showLevelTwo };
}
