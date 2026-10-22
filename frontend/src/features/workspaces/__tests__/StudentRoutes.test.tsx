import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { NotifierProvider } from '../../../app/providers/NotifierProvider';
import { PermissionCode } from '../../../shared/rbac';
import StudentRoutes from '../StudentRoutes';

const { authState, getStudentQuestion } = vi.hoisted(() => ({
  authState: {
    user: null as { permissions: string[] } | null,
    isLoading: false,
    isSystemAdmin: false,
    isAuthenticated: true,
  },
  getStudentQuestion: vi.fn(),
}));

vi.mock('../../../app/providers/AuthProvider', () => ({
  useAuth: () => authState,
  useAuthState: () => authState,
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../student/api/student-questions.api', () => ({
  studentQuestionsApi: {
    getStudentQuestion: (...args: unknown[]) => getStudentQuestion(...args),
    submitAnswer: vi.fn(),
  },
}));

const QUESTION = {
  questionVersionId: 'qv-1',
  questionText: 'Сколько будет 2 + 2?',
  content: [
    { type: 'TEXT' as const, value: '2 + 2 = ' },
    { type: 'INPUT' as const, id: 'input_1' },
  ],
  inputs: [{ id: 'input_1', inputType: 'NUMBER' as const }],
  points: 1,
  answerFeedbackMode: 'IMMEDIATE' as const,
};

function renderStudentRoutes() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={['/student/questions/q-1']}>
          <Routes>
            <Route path="/student/*" element={<StudentRoutes />} />
            <Route path="/access-denied" element={<span data-testid="denied">Отказано</span>} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

describe('StudentRoutes — доступ к странице вопроса ученика', () => {
  beforeEach(() => {
    authState.user = { permissions: [PermissionCode.QUESTION_ANSWER] };
    authState.isLoading = false;
    authState.isSystemAdmin = false;
    authState.isAuthenticated = true;
    getStudentQuestion.mockReset();
    getStudentQuestion.mockResolvedValue(QUESTION);
  });

  it('открывает страницу вопроса при наличии QUESTION_ANSWER', async () => {
    renderStudentRoutes();

    expect(await screen.findByText('Вопрос')).toBeInTheDocument();
    await waitFor(() => expect(getStudentQuestion).toHaveBeenCalledWith('q-1'));
    expect(screen.queryByTestId('denied')).toBeNull();
  });

  it('не открывает страницу вопроса без QUESTION_ANSWER', async () => {
    // QUIZ_VIEW относится к списку тестов, а не к ответу на вопрос.
    authState.user = { permissions: [PermissionCode.QUIZ_VIEW] };

    renderStudentRoutes();

    expect(await screen.findByTestId('denied')).toBeInTheDocument();
    expect(screen.queryByText('Вопрос')).toBeNull();
    expect(getStudentQuestion).not.toHaveBeenCalled();
  });

  it('не выполняет редирект, пока авторизация не подтверждена', async () => {
    authState.user = null;
    authState.isLoading = true;

    renderStudentRoutes();

    expect(screen.queryByTestId('denied')).toBeNull();
    expect(getStudentQuestion).not.toHaveBeenCalled();
  });
});
