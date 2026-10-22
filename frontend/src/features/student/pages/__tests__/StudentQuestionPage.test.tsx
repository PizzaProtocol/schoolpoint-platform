import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { NotifierProvider } from '../../../../app/providers/NotifierProvider';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import { StudentQuestionPage } from '../StudentQuestionPage';

const { getStudentQuestion, submitAnswer } = vi.hoisted(() => ({
  getStudentQuestion: vi.fn(),
  submitAnswer: vi.fn(),
}));

vi.mock('../../api/student-questions.api', () => ({
  studentQuestionsApi: {
    getStudentQuestion: (...args: unknown[]) => getStudentQuestion(...args),
    submitAnswer: (...args: unknown[]) => submitAnswer(...args),
  },
}));

const INPUT_QUESTION = {
  questionVersionId: 'qv-input',
  questionText: 'Сколько будет 2 + 2?',
  content: [
    { type: 'TEXT' as const, value: '2 + 2 = ' },
    { type: 'INPUT' as const, id: 'input_1' },
  ],
  inputs: [{ id: 'input_1', inputType: 'NUMBER' as const }],
  points: 1,
  answerFeedbackMode: 'IMMEDIATE' as const,
};

const FILL_GAPS_QUESTION = {
  questionVersionId: 'qv-gaps',
  questionText: 'Заполните пропуски',
  content: [
    { type: 'TEXT' as const, value: 'Кот ' },
    { type: 'INPUT' as const, id: 'gap_1' },
    { type: 'TEXT' as const, value: ' и ' },
    { type: 'INPUT' as const, id: 'gap_2' },
  ],
  inputs: [
    { id: 'gap_1', inputType: 'TEXT' as const },
    { id: 'gap_2', inputType: 'TEXT' as const },
  ],
  points: 2,
  answerFeedbackMode: 'IMMEDIATE' as const,
};

const EVALUATED_RESULT = {
  questionVersionId: 'qv-input',
  evaluationStatus: 'EVALUATED' as const,
  inputStatuses: { input_1: 'CORRECT' as const },
  correct: true,
  earnedPoints: 1,
  maxPoints: 1,
};

const SUBMIT_ERROR_NOTICE = 'Не удалось отправить ответ. Проверьте соединение и попробуйте ещё раз.';

/** The `<input>` element of a placeholder — the renderer marks it with `data-input-id`. */
function field(container: HTMLElement, id: string): HTMLInputElement {
  const element = container.querySelector(`input[data-input-id="${id}"]`);
  if (!element) throw new Error(`Поле ${id} не найдено`);
  return element as HTMLInputElement;
}

function fieldValue(container: HTMLElement, id: string): string {
  return field(container, id).value;
}

function renderPage(initialEntry = '/student/questions/q-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const Harness = () => {
    const navigate = useNavigate();
    const [tick, setTick] = useState(0);
    return (
      <>
        <button type="button" onClick={() => setTick((value) => value + 1)}>
          rerender
        </button>
        <button type="button" onClick={() => navigate('/student/questions/q-2')}>
          switch-question
        </button>
        <span data-testid="tick">{tick}</span>
        <Routes>
          <Route path="/student/questions/:questionId" element={<StudentQuestionPage />} />
        </Routes>
      </>
    );
  };

  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Harness />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

function lastPayload(): Record<string, string> {
  expect(submitAnswer).toHaveBeenCalled();
  const call = submitAnswer.mock.calls[submitAnswer.mock.calls.length - 1];
  return (call[0] as { answers: Record<string, string> }).answers;
}

describe('StudentQuestionPage — отправка и проверка ответов', () => {
  beforeEach(() => {
    getStudentQuestion.mockReset();
    submitAnswer.mockReset();
    getStudentQuestion.mockImplementation((questionId: string) =>
      Promise.resolve(questionId === 'q-2' ? FILL_GAPS_QUESTION : INPUT_QUESTION),
    );
    submitAnswer.mockResolvedValue(EVALUATED_RESULT);
  });

  it('INPUT: поля вопроса инициализированы пустыми ответами', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    expect(fieldValue(container, 'input_1')).toBe('');

    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(1));
    // Контракт API требует ровно те id, что есть у полей вопроса.
    expect(lastPayload()).toEqual({ input_1: '' });
  });

  it('FILL_GAPS: каждый идентификатор поля присутствует в ответах', async () => {
    const user = userEvent.setup();
    const { container } = renderPage('/student/questions/q-2');

    await waitFor(() => expect(field(container, 'gap_1')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(1));
    expect(Object.keys(lastPayload()).sort()).toEqual(['gap_1', 'gap_2']);
    expect(lastPayload()).toEqual({ gap_1: '', gap_2: '' });
  });

  it('введённые ответы попадают в payload по действующему контракту', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');

    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(1));
    const [request] = submitAnswer.mock.calls[0] as [
      { questionVersionId: string; answers: Record<string, string> },
    ];
    expect(request.questionVersionId).toBe(INPUT_QUESTION.questionVersionId);
    expect(request.answers).toEqual({ input_1: '4' });
  });

  it('после успешной отправки показан результат ответа сервера', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
    expect(screen.getByText('Баллы: 1 из 1')).toBeInTheDocument();
    expect(screen.getByText('Поле 1: верно')).toBeInTheDocument();
    // Ответ отправлен — повторная отправка недоступна.
    expect(screen.queryByRole('button', { name: 'Ответить' })).toBeNull();
  });

  it('при ошибке отправки показано уведомление, ответы сохранены, ложный результат отсутствует', async () => {
    const user = userEvent.setup();
    submitAnswer.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'BUSINESS_ERROR',
        message:
          'Submitted input ids must exactly match question input ids. Expected: [input_1], submitted: []',
        timestamp: new Date().toISOString(),
      }),
    );
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    expect(await screen.findByText(SUBMIT_ERROR_NOTICE)).toBeInTheDocument();

    // Внутренние детали ошибки не показываются.
    expect(screen.queryByText(/Submitted input ids must exactly match/)).toBeNull();
    // Ошибка не превращается в результат проверки.
    expect(screen.queryByText('Ответ верный')).toBeNull();
    expect(screen.queryByText('Ответ неверный')).toBeNull();
    expect(screen.queryByText('Ответ отправлен')).toBeNull();
    // Введённый ответ сохранён.
    expect(fieldValue(container, 'input_1')).toBe('4');
  });

  it('после ошибки состояние отправки завершено и повторная попытка возможна', async () => {
    const user = userEvent.setup();
    submitAnswer.mockRejectedValue(new Error('network down'));
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await screen.findByText(SUBMIT_ERROR_NOTICE);

    const button = screen.getByRole('button', { name: 'Ответить' });
    expect(button).toBeEnabled();

    submitAnswer.mockResolvedValue(EVALUATED_RESULT);
    await user.click(button);

    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
  });

  it('повторный клик во время отправки не приводит к дублирующему запросу', async () => {
    let release: (value: typeof EVALUATED_RESULT) => void = () => {};
    submitAnswer.mockImplementation(
      () => new Promise<typeof EVALUATED_RESULT>((resolve) => {
        release = resolve;
      }),
    );
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());

    const button = screen.getByRole('button', { name: 'Ответить' });
    // Два клика в одном кадре: кнопка ещё не успела стать disabled, поэтому
    // защиту от дубля даёт именно проверка «отправка уже выполняется».
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(submitAnswer).toHaveBeenCalledTimes(1);

    await act(async () => {
      release(EVALUATED_RESULT);
    });
    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
  });

  it('смена вопроса не переносит ответы несовместимого вопроса', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');

    await user.click(screen.getByRole('button', { name: 'switch-question' }));

    await waitFor(() => expect(field(container, 'gap_1')).toBeInTheDocument());
    expect(fieldValue(container, 'gap_1')).toBe('');
    expect(fieldValue(container, 'gap_2')).toBe('');

    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(1));

    const [request] = submitAnswer.mock.calls[0] as [
      { questionVersionId: string; answers: Record<string, string> },
    ];
    expect(request.questionVersionId).toBe(FILL_GAPS_QUESTION.questionVersionId);
    expect(Object.keys(request.answers).sort()).toEqual(['gap_1', 'gap_2']);
    expect(request.answers.gap_1).toBe('');
  });

  it('повторный рендер страницы не затирает введённые ответы', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');

    await user.click(screen.getByRole('button', { name: 'rerender' }));
    await waitFor(() => expect(screen.getByTestId('tick')).toHaveTextContent('1'));

    expect(fieldValue(container, 'input_1')).toBe('4');

    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ input_1: '4' });
  });

  it('ошибка загрузки вопроса показана на странице и не блокирует навигацию назад', async () => {
    getStudentQuestion.mockRejectedValue(new Error('boom'));
    renderPage();

    expect(
      await screen.findByText('Не удалось загрузить вопрос. Попробуйте позже.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Назад' })).toBeInTheDocument();
  });

  it('сброс очищает введённые ответы и удаляет результат предыдущей проверки', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');

    // Сначала показан результат сервера (предыдущая проверка).
    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();

    // Сброс доступен и при показанном результате.
    const resetButton = screen.getByRole('button', { name: 'Сбросить ответы' });
    expect(resetButton).toBeEnabled();

    await user.click(resetButton);

    // Поле очищено, результат удалён, отправка снова доступна.
    await waitFor(() => expect(fieldValue(container, 'input_1')).toBe(''));
    expect(screen.queryByText('Ответ верный')).toBeNull();
    expect(screen.queryByText('Баллы: 1 из 1')).toBeNull();
    expect(screen.queryByText('Поле 1: верно')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ответить' })).toBeInTheDocument();
  });

  it('кнопка сброса недоступна при пустых ответах и становится доступной после ввода', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());

    const resetButton = screen.getByRole('button', { name: 'Сбросить ответы' });
    expect(resetButton).toBeDisabled();

    await user.type(field(container, 'input_1'), '4');

    await waitFor(() => expect(resetButton).toBeEnabled());
  });

  it('результат предыдущего вопроса не показывается под другим вопросом', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();

    // Другой вопрос — другая работа: её вердикт ещё не получен.
    await user.click(screen.getByRole('button', { name: 'switch-question' }));

    await waitFor(() => expect(field(container, 'gap_1')).toBeInTheDocument());
    expect(screen.queryByText('Ответ верный')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ответить' })).toBeInTheDocument();
  });
});

const EXPLANATION = '10 + 2 = 12';

/** The question response of a work the server has already confirmed as completed. */
const COMPLETED_QUESTION = {
  ...INPUT_QUESTION,
  assignmentCompleted: true,
  explanation: EXPLANATION,
};

/** The question response of a work that is not completed yet. */
const UNCOMPLETED_QUESTION = {
  ...INPUT_QUESTION,
  assignmentCompleted: false,
};

/** The answer result of the attempt that finishes the whole work. */
const COMPLETING_RESULT = {
  ...EVALUATED_RESULT,
  assignmentCompleted: true,
  explanation: EXPLANATION,
};

describe('StudentQuestionPage — раскрытие второго уровня обратной связи', () => {
  beforeEach(() => {
    getStudentQuestion.mockReset();
    submitAnswer.mockReset();
    getStudentQuestion.mockImplementation((questionId: string) =>
      Promise.resolve(questionId === 'q-2' ? FILL_GAPS_QUESTION : INPUT_QUESTION),
    );
    submitAnswer.mockResolvedValue(EVALUATED_RESULT);
  });

  it('до завершения работы второй уровень закрыт: вердикт есть, объяснения нет', async () => {
    const user = userEvent.setup();
    getStudentQuestion.mockResolvedValue(UNCOMPLETED_QUESTION);
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    // Уровень 1 (вердикт) доступен сразу.
    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
    // Уровень 2 скрыт.
    expect(screen.queryByText('Объяснение')).toBeNull();
    expect(screen.queryByText(EXPLANATION)).toBeNull();
  });

  it('объяснение из ответа сервера скрыто, пока работа не подтверждена как завершённая', async () => {
    const user = userEvent.setup();
    // Объяснение пришло в ответе, но завершение не подтверждено — клиент
    // не раскрывает уровень 2 (fail-closed).
    submitAnswer.mockResolvedValue({ ...EVALUATED_RESULT, explanation: EXPLANATION });
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '4');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
    expect(screen.queryByText('Объяснение')).toBeNull();
    expect(screen.queryByText(EXPLANATION)).toBeNull();
  });

  it('ответ, завершающий работу, раскрывает второй уровень сразу — без перезагрузки', async () => {
    const user = userEvent.setup();
    getStudentQuestion.mockResolvedValue(UNCOMPLETED_QUESTION);
    submitAnswer.mockResolvedValue(COMPLETING_RESULT);
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '2');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
    expect(screen.getByText('Объяснение')).toBeInTheDocument();
    expect(screen.getByText(EXPLANATION)).toBeInTheDocument();
  });

  it('после перезагрузки страницы завершённая работа открывает второй уровень по данным сервера', async () => {
    const user = userEvent.setup();
    // Свежая загрузка страницы — состояние берётся из ответа сервера.
    getStudentQuestion.mockResolvedValue(COMPLETED_QUESTION);
    submitAnswer.mockResolvedValue(COMPLETING_RESULT);
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '2');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    expect(await screen.findByText('Ответ верный')).toBeInTheDocument();
    expect(screen.getByText(EXPLANATION)).toBeInTheDocument();
  });

  it('CREATOR_ONLY: авторская обратная связь не показывается даже после завершения', async () => {
    const user = userEvent.setup();
    getStudentQuestion.mockResolvedValue({
      ...INPUT_QUESTION,
      answerFeedbackMode: 'CREATOR_ONLY' as const,
      assignmentCompleted: true,
    });
    // Сервер маскирует вердикт и не раскрывает объяснение в режиме CREATOR_ONLY.
    submitAnswer.mockResolvedValue({
      ...EVALUATED_RESULT,
      evaluationStatus: 'PENDING' as const,
      inputStatuses: { input_1: 'HIDDEN' as const },
      correct: null,
      earnedPoints: null,
      assignmentCompleted: true,
    });
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '2');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    // Уровень 1 замаскирован сервером, уровень 2 не раскрыт.
    expect(await screen.findByText('Ответ отправлен')).toBeInTheDocument();
    expect(screen.queryByText('Ответ верный')).toBeNull();
    expect(screen.queryByText('Объяснение')).toBeNull();
    expect(screen.queryByText(EXPLANATION)).toBeNull();
  });

  it('CREATOR_ONLY: объяснение не показывается, даже если попало в ответ клиенту', async () => {
    const user = userEvent.setup();
    getStudentQuestion.mockResolvedValue({
      ...INPUT_QUESTION,
      answerFeedbackMode: 'CREATOR_ONLY' as const,
    });
    // Защита глубины: клиентская политика не раскрывает уровень 2 в CREATOR_ONLY
    // даже при наличии данных в ответе.
    submitAnswer.mockResolvedValue(COMPLETING_RESULT);
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '2');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));

    await screen.findByText('Ответ верный');
    expect(screen.queryByText('Объяснение')).toBeNull();
    expect(screen.queryByText(EXPLANATION)).toBeNull();
  });

  it('состояние завершения одного вопроса не открывает уровень 2 у другого вопроса', async () => {
    const user = userEvent.setup();
    getStudentQuestion.mockResolvedValue(COMPLETED_QUESTION);
    submitAnswer.mockResolvedValue(COMPLETING_RESULT);
    const { container } = renderPage();

    await waitFor(() => expect(field(container, 'input_1')).toBeInTheDocument());
    await user.type(field(container, 'input_1'), '2');
    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    expect(await screen.findByText(EXPLANATION)).toBeInTheDocument();

    // Переход к другому вопросу: его работа не завершена, состояние первого
    // вопроса не переносится.
    getStudentQuestion.mockResolvedValue({ ...FILL_GAPS_QUESTION, assignmentCompleted: false });
    submitAnswer.mockResolvedValue(EVALUATED_RESULT);
    await user.click(screen.getByRole('button', { name: 'switch-question' }));

    await waitFor(() => expect(field(container, 'gap_1')).toBeInTheDocument());
    expect(screen.queryByText(EXPLANATION)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    await waitFor(() => expect(submitAnswer).toHaveBeenCalledTimes(2));
    await screen.findByText('Ответ верный');
    expect(screen.queryByText('Объяснение')).toBeNull();
    expect(screen.queryByText(EXPLANATION)).toBeNull();
  });
});
