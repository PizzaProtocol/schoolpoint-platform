import React, { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import ContentStudioRoutes from './ContentStudioRoutes';
import { useAcademicContextStore } from '../../shared/context/academic/AcademicContextStore';
import type { Topic } from '../content-studio/topics/types/Topic';

const fixture = vi.hoisted(() => {
  const topic: Topic = {
    id: 307, code: 'TOP-307', title: 'Сложение и вычитание', sortOrder: 1,
    status: 'DRAFT', currentVersion: 1,
    createdAt: '2026-08-01T10:00:00Z', updatedAt: '2026-08-01T10:00:00Z',
    lessonCount: 1, activityCount: 0,
  };
  return { topic };
});

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: () => true }) }));
vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({ useProgramGradeSubjectId: () => ({ data: 501, isLoading: false }) }));
vi.mock('@/shared/context/academic/useActivePrograms', () => ({ useActivePrograms: () => ({ data: [] }) }));
vi.mock('@/features/content-studio/topics/api/topics.api', () => ({
  topicsApi: { getBySubject: async () => fixture.topic, listBySubject: async () => [fixture.topic] },
}));
vi.mock('@/features/content-studio/lessons/api/lessons.api', () => ({
  lessonsApi: { listByTopic: async () => [], getById: async () => fixture.topic as never },
}));
vi.mock('@/features/content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: [], isLoading: false }),
  useCreateActivity: () => ({ mutate: vi.fn() }),
  useDeleteActivity: () => ({ mutate: vi.fn() }),
}));

beforeEach(() => {
  useAcademicContextStore.setState({
    savedContext: { programId: 10, gradeId: 101, subjectId: 201, programStatus: 'DRAFT' },
    editingContext: { programId: 10, gradeId: 101, subjectId: 201, programStatus: 'DRAFT' },
  });
});

it('debug topics list content', async () => {
  const router = createMemoryRouter([{ path: 'content/*', element: <ContentStudioRoutes /> }], { initialEntries: ['/content/topics'] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ThemeProvider theme={createTheme()}>
        <Suspense fallback={<div>loading</div>}>
          <RouterProvider router={router} />
        </Suspense>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await new Promise((r) => setTimeout(r, 2500));
  const body = document.body.textContent ?? '';
  console.log('[BODY-FULL]', body.slice(0, 1200).replace(/\s+/g, ' '));
  console.log('[BODY-CHECK]', [
    ['caption', body.includes('Поиск и выбор темы')],
    ['context-not-selected', body.includes('Рабочий контекст не выбран')],
    ['no-structure', body.includes('Не удалось определить структуру')],
    ['no-topics', body.includes('В этом предмете пока нет тем')],
    ['topic-row', body.includes('Сложение и вычитание')],
    ['add-button', body.includes('Добавить тему')],
    ['loading', body.includes('loading content')],
  ].map(([k, v]) => `${k}=${v}`).join(' | '));
  expect(true).toBe(true);
});