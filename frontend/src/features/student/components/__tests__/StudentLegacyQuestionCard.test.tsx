import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../../shared/api/errors/ApiError';
import { ServerError } from '../../../../shared/api/errors/ServerError';
import type { StudentLegacyQuestionResponse } from '../../types/StudentLegacyActivity';
import type { StudentAnswerResult } from '../../types/StudentQuestion';
import { StudentLegacyQuestionCard } from '../StudentLegacyQuestionCard';

const { mutateAsync, notifyError } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock('../../hooks/useSubmitAnswer', () => ({
  useSubmitAnswer: () => ({ mutateAsync, isPending: false }),
}));

vi.mock('../../../../app/providers/NotifierProvider', () => ({
  useNotifier: () => ({ notifyError }),
}));

const EXPRESSION_QUESTION: StudentLegacyQuestionResponse = {
  questionVersionId: 'qv-expression',
  questionId: 'q-expression',
  questionText: 'Simplify 4/6',
  questionType: 'EXPRESSION',
  points: 5,
  content: [{ type: 'INPUT', id: 'answer' }],
  inputs: [{ id: 'answer', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' }],
  answerFeedbackMode: 'IMMEDIATE',
};

const SHORT_TEXT_QUESTION: StudentLegacyQuestionResponse = {
  ...EXPRESSION_QUESTION,
  questionVersionId: 'qv-short-text',
  questionType: 'SHORT_TEXT',
  content: [],
};

function makeResult(overrides: Partial<StudentAnswerResult> = {}): StudentAnswerResult {
  return {
    questionVersionId: EXPRESSION_QUESTION.questionVersionId,
    evaluationStatus: 'EVALUATED',
    inputStatuses: { answer: 'CORRECT' },
    correct: true,
    earnedPoints: 5,
    maxPoints: 5,
    ...overrides,
  };
}

function renderCard(question: StudentLegacyQuestionResponse = EXPRESSION_QUESTION) {
  return render(<StudentLegacyQuestionCard question={question} />);
}

function answerInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[data-input-id="answer"]');
  if (!input) throw new Error('Поле answer не найдено');
  return input as HTMLInputElement;
}

function expectAlert(severity: 'success' | 'warning' | 'info', text: string) {
  const alert = screen.getByRole('alert');
  expect(alert.className).toContain(`MuiAlert-standard${severity.charAt(0).toUpperCase()}${severity.slice(1)}`);
  expect(alert.textContent).toContain(text);
}

async function submitWithResult(
  overrides: Partial<StudentAnswerResult>,
  question: StudentLegacyQuestionResponse = EXPRESSION_QUESTION,
) {
  mutateAsync.mockResolvedValueOnce(makeResult(overrides));
  const user = userEvent.setup();
  const { container } = renderCard(question);
  await user.click(screen.getByRole('button', { name: 'Ответить' }));
  await waitFor(() => expect(screen.getByRole('alert')).toBeDefined());
  return container;
}

async function submitWithError(error: unknown) {
  mutateAsync.mockRejectedValueOnce(error);
  const user = userEvent.setup();
  const { container } = renderCard();
  await user.type(answerInput(container), '2/3');
  await user.click(screen.getByRole('button', { name: 'Ответить' }));
  await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
  return container;
}

function apiError(code: string, status = 400): ApiError {
  return new ApiError({
    status,
    code,
    message: 'backend error',
    timestamp: '2026-01-01T00:00:00.000Z',
  });
}

describe('StudentLegacyQuestionCard — EXPRESSION', () => {
  beforeEach(() => {
    mutateAsync.mockReset();
    notifyError.mockClear();
    mutateAsync.mockResolvedValue(makeResult());
  });

  it('renders the expression condition and the answer field', () => {
    const { container } = renderCard();

    expect(screen.getByText('Simplify 4/6')).toBeDefined();
    expect(answerInput(container)).not.toBeNull();
    expect(screen.getByText('EXPRESSION')).toBeDefined();
  });

  it('submits the answer through the Legacy submit mechanism with the "answer" key', async () => {
    const user = userEvent.setup();
    const { container } = renderCard();

    await user.type(answerInput(container), '2/3');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledWith({
      questionVersionId: 'qv-expression',
      answers: { answer: '2/3' },
    });
  });

  it('VERIFIED (CORRECT) keeps the previous verdict', async () => {
    await submitWithResult({ inputStatuses: { answer: 'CORRECT' }, correct: true });
    expectAlert('success', 'Ответ принят (верно)');
  });

  it('NOT_VERIFIED (INCORRECT) keeps the previous verdict', async () => {
    await submitWithResult({
      inputStatuses: { answer: 'INCORRECT' },
      correct: false,
      earnedPoints: 0,
    });
    expectAlert('warning', 'Ответ принят (неверно)');
  });

  it.each([
    ['EMPTY_ANSWER', 'Ответ не засчитан: поле ответа пустое.'],
    [
      'INVALID_FORMAT',
      'Ответ не засчитан: некорректная запись выражения. Проверьте скобки, дроби и знаки операций.',
    ],
    ['EXPRESSION_TOO_LONG', 'Ответ не засчитан: выражение слишком длинное.'],
    [null, 'Ответ не засчитан: не удалось распознать математическое выражение.'],
  ] as const)('INVALID_SYNTAX with publicErrorCode=%s', async (code, text) => {
    await submitWithResult({
      inputStatuses: { answer: 'INVALID_SYNTAX' },
      correct: false,
      earnedPoints: 0,
      publicErrorCode: code,
    });
    expectAlert('warning', text);
    expect(screen.getByRole('alert').textContent).not.toContain('Ответ принят (неверно)');
  });

  it.each(['NON_EVALUABLE', null] as const)('NON_EVALUABLE with publicErrorCode=%s', async (code) => {
    await submitWithResult({
      inputStatuses: { answer: 'NON_EVALUABLE' },
      correct: false,
      earnedPoints: 0,
      publicErrorCode: code,
    });
    expectAlert(
      'warning',
      'Ответ не засчитан: выражение невозможно вычислить (например, деление на ноль или неподдерживаемая операция).',
    );
  });

  it.each([
    makeResult({
      correct: null,
      earnedPoints: null,
      evaluationStatus: 'PENDING',
      inputStatuses: { answer: 'HIDDEN' },
      publicErrorCode: 'INVALID_FORMAT',
    }),
    makeResult({
      correct: null,
      earnedPoints: null,
      evaluationStatus: 'PENDING',
      inputStatuses: { answer: 'HIDDEN' },
      publicErrorCode: 'NON_EVALUABLE',
    }),
  ])('masked result shows only generic text', async (result) => {
    mutateAsync.mockResolvedValueOnce(result);
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeDefined());

    expectAlert('info', 'Ответ принят');
    const alertText = screen.getByRole('alert').textContent ?? '';
    expect(alertText).not.toContain('Ответ не засчитан');
    expect(alertText).not.toContain('INVALID_FORMAT');
    expect(alertText).not.toContain('NON_EVALUABLE');
  });

  it.each(['INVALID_SYNTAX', 'NON_EVALUABLE'] as const)(
    'lifecycle after HTTP 200 for %s keeps input disabled and buttons hidden',
    async (status) => {
      const container = await submitWithResult({
        inputStatuses: { answer: status },
        correct: false,
        earnedPoints: 0,
      });

      expect(answerInput(container).disabled).toBe(true);
      expect(screen.queryByRole('button', { name: 'Ответить' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Сбросить ответы' })).toBeNull();
    },
  );

  it.each([
    [new ServerError('Internal server error', 500), 'Ошибка проверки задания на сервере. Попробуйте позже или сообщите преподавателю.'],
    [apiError('MISSING_STUDENT_ANSWER'), 'Не удалось передать ответ. Проверьте поле ввода и попробуйте отправить ещё раз.'],
    [apiError('VALIDATION_ERROR'), 'Не удалось передать ответ. Проверьте поле ввода и попробуйте отправить ещё раз.'],
    [apiError('BUSINESS_ERROR'), 'Не удалось обработать запрос. Попробуйте ещё раз. Если ошибка повторится, сообщите преподавателю.'],
    [new Error('network down'), 'Не удалось отправить ответ. Проверьте соединение и попробуйте ещё раз.'],
  ])('catch branch for %s', async (error, expectedMessage) => {
    const container = await submitWithError(error);

    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(notifyError).toHaveBeenCalledWith(expectedMessage);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(answerInput(container).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Ответить' })).toBeDefined();
  });

  it('keeps non-EXPRESSION verdicts unchanged', async () => {
    await submitWithResult(
      { inputStatuses: { answer: 'INCORRECT' }, correct: false, earnedPoints: 0 },
      SHORT_TEXT_QUESTION,
    );

    expectAlert('warning', 'Ответ принят (неверно)');
  });
});
