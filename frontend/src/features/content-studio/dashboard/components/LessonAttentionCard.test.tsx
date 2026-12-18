import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LessonAttentionCard } from './LessonAttentionCard';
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
    readinessSummary: { systemReady: true, authorReady: false, required: 0, actual: 0 },
    updatedAt: new Date(now - DAY_MS).toISOString(),
    ...overrides,
  };
}

function renderCard(items: LessonDraftResponse[]) {
  return render(
    <MemoryRouter>
      <LessonAttentionCard items={items} />
    </MemoryRouter>,
  );
}

describe('LessonAttentionCard', () => {
  it('shows lesson 734 with system issue first even if older than 3 days', () => {
    const fresh = Array.from({ length: 5 }, (_, index) =>
      makeDraft({
        id: 800 + index,
        title: `Свежий черновик ${index + 1}`,
        updatedAt: new Date(now - (index + 1) * 60_000).toISOString(),
      }),
    );
    const lesson734 = makeDraft({
      id: 734,
      code: 'LES-000088',
      title: 'Первый урок по PS',
      topicId: 834,
      topicTitle: 'Present Simple',
      updatedAt: '2026-10-07T12:03:01.829349Z',
      readinessSummary: { systemReady: false, authorReady: false, required: 3, actual: 1 },
    });

    renderCard([...fresh, lesson734]);

    const priorityTitles = screen
      .getAllByText(/Первый урок по PS|Свежий черновик/)
      .map((el) => el.textContent);
    expect(priorityTitles[0]).toBe('Первый урок по PS');
    expect(screen.getByText('Прогресс: 1 / 3 · 33%')).toBeInTheDocument();
  });

  it('collapses old drafts without system issue and reveals them on click', async () => {
    const oldEmpty = makeDraft({
      id: 900,
      title: 'Старый пустой черновик',
      updatedAt: new Date(now - 10 * DAY_MS).toISOString(),
    });

    renderCard([oldEmpty]);

    expect(screen.queryByText('Старый пустой черновик')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Показать старые (1)' }));
    expect(screen.getByText('Старый пустой черновик')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Свернуть старые' })).toBeInTheDocument();
  });

  it('uses LinearProgress value 0 and no-requirements label for required=0', () => {
    renderCard([
      makeDraft({
        id: 901,
        readinessSummary: { systemReady: true, authorReady: false, required: 0, actual: 0 },
      }),
    ]);

    expect(screen.getByText('Вопросы: 0 / — · требования не заданы')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('does not show ready drafts without attention need', () => {
    renderCard([
      makeDraft({
        id: 910,
        title: 'Готовый черновик',
        readinessSummary: { systemReady: true, authorReady: true, required: 0, actual: 0 },
      }),
    ]);

    expect(screen.queryByText('Готовый черновик')).not.toBeInTheDocument();
    expect(screen.getByText('Нет уроков, требующих внимания.')).toBeInTheDocument();
  });

  it('renders Без названия for null title and keeps the all-lessons button', () => {
    renderCard([makeDraft({ id: 902, title: null })]);

    expect(screen.getByText('Без названия')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Все уроки →' })).toBeInTheDocument();
  });
});
