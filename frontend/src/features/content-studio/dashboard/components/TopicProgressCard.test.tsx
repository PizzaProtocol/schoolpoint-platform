import type { ComponentProps } from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TopicProgressCard } from './TopicProgressCard';
import type { Topic } from '../../topics/types/Topic';

vi.mock('@/shared/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const templates: Record<string, string> = {
        'contentDashboard.progress.topicsTitle': 'Прогресс по темам',
        'contentDashboard.progress.topicsEmpty': 'Нет тем',
        'contentDashboard.progress.topicLessons': '{{actual}} / {{target}} уроков',
        'contentDashboard.progress.percent': '{{percent}}%',
      };
      const template = templates[key] ?? key;
      if (!params) return template;
      return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name]));
    },
  }),
}));

const makeTopic = (overrides: Partial<Topic>): Topic => ({
  id: 1,
  code: 'T1',
  title: 'Тема',
  sortOrder: 1,
  status: 'PUBLISHED',
  currentVersion: 1,
  publishedVersion: 1,
  createdAt: '2026-08-01T10:00:00Z',
  updatedAt: '2026-08-05T10:00:00Z',
  lessonCount: 0,
  targetLessonsCount: null,
  ...overrides,
});

const renderCard = (props: ComponentProps<typeof TopicProgressCard>) =>
  render(
    <MemoryRouter>
      <TopicProgressCard {...props} />
    </MemoryRouter>,
  );

describe('TopicProgressCard', () => {
  it('uses target override and defaultLessonsPerTopic for progress', () => {
    const topics = [
      makeTopic({ id: 1, title: 'С override', lessonCount: 2, targetLessonsCount: 4 }),
      makeTopic({ id: 2, title: 'Без override', lessonCount: 2, targetLessonsCount: null }),
    ];
    renderCard({ topics, defaultLessonsPerTopic: 5 });

    const overrideRow = screen.getByTestId('topic-progress-1');
    expect(within(overrideRow).getByText('С override')).toBeInTheDocument();
    expect(within(overrideRow).getByText('2 / 4 уроков · 50%')).toBeInTheDocument();
    expect(within(overrideRow).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');

    const defaultRow = screen.getByTestId('topic-progress-2');
    expect(within(defaultRow).getByText('Без override')).toBeInTheDocument();
    expect(within(defaultRow).getByText('2 / 5 уроков · 40%')).toBeInTheDocument();
    expect(within(defaultRow).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });

  it('falls back to 5 when user default is unavailable', () => {
    renderCard({
      topics: [makeTopic({ id: 1, title: 'Тема', lessonCount: 2, targetLessonsCount: null })],
    });

    expect(screen.getByText('2 / 5 уроков · 40%')).toBeInTheDocument();
  });

  it('shows empty state when there are no topics', () => {
    renderCard({ topics: [], defaultLessonsPerTopic: 5 });

    expect(screen.getByText('Прогресс по темам')).toBeInTheDocument();
    expect(screen.getByText('Нет тем')).toBeInTheDocument();
  });

  it('excludes topics already shown in another block', () => {
    renderCard({
      topics: [makeTopic({ id: 1, title: 'Скрытая тема', lessonCount: 1, targetLessonsCount: 4 })],
      defaultLessonsPerTopic: 5,
      excludeTopicIds: new Set([1]),
    });

    expect(screen.queryByText('Скрытая тема')).not.toBeInTheDocument();
    expect(screen.getByText('Нет тем')).toBeInTheDocument();
  });
});
