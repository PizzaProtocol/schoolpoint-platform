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
  expect(true).toBe(true);
});