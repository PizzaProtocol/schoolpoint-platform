import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ContinueWorkingCard } from './ContinueWorkingCard';
import { contentLessonEditRoute } from '../../../../app/router/routes';
import type { LessonDraftResponse } from '../../lessons/types/LessonDraftResponse';

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.now();

function makeDraft(overrides: Partial<LessonDraftResponse>): LessonDraftResponse {
  return {
    id: 1,
    code: 'LES-1',
    title: 'Урок',
    status: 'DRAFT',
    topicId: 1,
    topicTitle: 'Тема',
    readinessSummary: { systemReady: true, authorReady: true, required: 0, actual: 0 },
    updatedAt: new Date(now - DAY_MS).toISOString(),
    ...overrides,
  };
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function renderCard(items: LessonDraftResponse[]) {
  return render(
    <MemoryRouter>
      <ContinueWorkingCard items={items} />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('ContinueWorkingCard', () => {
  it('shows lesson 734 with system issue first even if older than 3 days and includes authorReady=false', () => {
    const ready = makeDraft({
      id: 101,
      title: 'Обычный черновик',
    });
    const lesson734 = makeDraft({
      id: 734,
      code: 'LES-000088',
      title: 'Первый урок по PS',
      topicId: 834,
      topicTitle: 'Present Simple',
      updatedAt: '2026-10-07T12:03:01.829349Z',
      readinessSummary: { systemReady: false, authorReady: false, required: 3, actual: 1 },
    });
    const authorWaiting = makeDraft({
      id: 849,
      title: 'Черновик 849',
      readinessSummary: { systemReady: true, authorReady: false, required: 0, actual: 0 },
    });

    renderCard([ready, lesson734, authorWaiting]);

    const titles = screen
      .getAllByText(/Первый урок по PS|Обычный черновик/)
      .map((el) => el.textContent);
    expect(titles[0]).toBe('Первый урок по PS');
    expect(screen.getByText('Прогресс: 1 / 3 · 33%')).toBeInTheDocument();
    expect(screen.getByText('Не хватает упражнений')).toBeInTheDocument();
    expect(screen.getByText('Следующий шаг: Добавить ещё 2 упражнения')).toBeInTheDocument();
    expect(screen.getByText('Черновик 849')).toBeInTheDocument();
    expect(screen.getByText('Следующий шаг: Подтвердить готовность автором')).toBeInTheDocument();
    expect(screen.getByText('Обычный черновик')).toBeInTheDocument();
  });

  it('navigates to lesson editor from card click and action button', async () => {
    const draft = makeDraft({ id: 555, topicId: 777, title: 'Урок для перехода' });
    const expectedRoute = contentLessonEditRoute(777, 555);

    renderCard([draft]);
    await userEvent.click(screen.getByText('Урок для перехода'));
    expect(screen.getByTestId('location')).toHaveTextContent(expectedRoute);
  });

  it('navigates to lesson editor from Продолжить button', async () => {
    const draft = makeDraft({ id: 556, topicId: 778, title: 'Урок с кнопкой' });
    const expectedRoute = contentLessonEditRoute(778, 556);

    renderCard([draft]);
    await userEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
    expect(screen.getByTestId('location')).toHaveTextContent(expectedRoute);
  });

  it('collapses old drafts without attention need and reveals them on click', async () => {
    const oldEmpty = makeDraft({
      id: 900,
      title: 'Старый пустой черновик',
      updatedAt: new Date(now - 10 * DAY_MS).toISOString(),
    });

    renderCard([oldEmpty]);

    expect(screen.queryByText('Старый пустой черновик')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Показать старые (1)' });
    await userEvent.click(toggle);
    expect(screen.getByText('Старый пустой черновик')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Свернуть старые' })).toBeInTheDocument();
  });

  it('uses LinearProgress value 0 and no-requirements label for required=0', () => {
    renderCard([
      makeDraft({
        id: 901,
        readinessSummary: { systemReady: true, authorReady: true, required: 0, actual: 0 },
      }),
    ]);

    expect(screen.getByText('Вопросы: 0 / — · требования не заданы')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('renders Без названия for null title', () => {
    renderCard([makeDraft({ id: 902, title: null })]);

    expect(screen.getByText('Без названия')).toBeInTheDocument();
  });
});
