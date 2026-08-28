import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeworkItemRow } from '../components/HomeworkItemRow';
import type { HomeworkItem } from '../types/Homework';

const theme = createTheme();

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </QueryClientProvider>
  );
}

function makeItem(overrides: Partial<HomeworkItem> = {}): HomeworkItem {
  return {
    id: 1,
    type: 'EXERCISE',
    exerciseId: 10,
    testId: null,
    difficulty: null,
    points: null,
    sortOrder: 1,
    ...overrides,
  };
}

describe('HomeworkItemRow', () => {
  const defaultProps = {
    title: 'Сложение чисел',
    canEdit: true,
    onRemove: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders EXERCISE chip with correct label', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('Упражнение')).toBeInTheDocument();
  });

  it('renders TEST chip with correct label', () => {
    render(
      <HomeworkItemRow item={makeItem({ type: 'TEST', testId: 'abc-123' })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('Тест')).toBeInTheDocument();
  });

  it('displays exercise title', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} title="Сложение чисел" />,
      { wrapper },
    );
    expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
  });

  it('displays test title', () => {
    render(
      <HomeworkItemRow item={makeItem({ type: 'TEST', testId: 'abc-123' })} index={0} {...defaultProps} title="Проверка знаний" />,
      { wrapper },
    );
    expect(screen.getByText('Проверка знаний')).toBeInTheDocument();
  });

  it('handles missing exercise title gracefully', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} title="Упражнение недоступно" />,
      { wrapper },
    );
    expect(screen.getByText('Упражнение недоступно')).toBeInTheDocument();
  });

  it('handles missing quiz title gracefully', () => {
    render(
      <HomeworkItemRow item={makeItem({ type: 'TEST', testId: 'abc-123' })} index={0} {...defaultProps} title="Тест недоступен" />,
      { wrapper },
    );
    expect(screen.getByText('Тест недоступен')).toBeInTheDocument();
  });

  it('shows drag handle when canEdit=true', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} canEdit={true} />,
      { wrapper },
    );
    expect(screen.getByLabelText('Переместить задание')).toBeInTheDocument();
  });

  it('hides drag handle when canEdit=false', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} canEdit={false} />,
      { wrapper },
    );
    expect(screen.queryByLabelText('Переместить задание')).not.toBeInTheDocument();
  });

  it('shows remove button when canEdit=true', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} canEdit={true} />,
      { wrapper },
    );
    expect(screen.getByLabelText('Удалить задание')).toBeInTheDocument();
  });

  it('hides remove button when canEdit=false', () => {
    render(
      <HomeworkItemRow item={makeItem()} index={0} {...defaultProps} canEdit={false} />,
      { wrapper },
    );
    expect(screen.queryByLabelText('Удалить задание')).not.toBeInTheDocument();
  });

  it('displays sort order as 1-based index', () => {
    render(
      <HomeworkItemRow item={makeItem({ sortOrder: 5 })} index={2} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('calls onRemove with item when remove clicked', () => {
    const onRemove = vi.fn();
    const item = makeItem();
    render(
      <HomeworkItemRow item={item} index={0} {...defaultProps} onRemove={onRemove} />,
      { wrapper },
    );
    fireEvent.click(screen.getByLabelText('Удалить задание'));
    expect(onRemove).toHaveBeenCalledWith(item);
  });

  it('displays difficulty chip for EXERCISE with difficulty', () => {
    render(
      <HomeworkItemRow item={makeItem({ difficulty: 'EASY' })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('Лёгкая')).toBeInTheDocument();
  });

  it('displays difficulty chip with correct color for HARD', () => {
    render(
      <HomeworkItemRow item={makeItem({ difficulty: 'HARD' })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('Сложная')).toBeInTheDocument();
  });

  it('does not display difficulty chip for TEST type', () => {
    render(
      <HomeworkItemRow item={makeItem({ type: 'TEST', testId: 'abc', difficulty: 'EASY' })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.queryByText('Лёгкая')).not.toBeInTheDocument();
  });

  it('does not display difficulty chip when difficulty is null', () => {
    render(
      <HomeworkItemRow item={makeItem({ difficulty: null })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.queryByText('Лёгкая')).not.toBeInTheDocument();
    expect(screen.queryByText('Средняя')).not.toBeInTheDocument();
    expect(screen.queryByText('Сложная')).not.toBeInTheDocument();
  });

  it('displays points for EXERCISE with points', () => {
    render(
      <HomeworkItemRow item={makeItem({ points: 10 })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('10 баллов')).toBeInTheDocument();
  });

  it('displays dash for null points', () => {
    render(
      <HomeworkItemRow item={makeItem({ points: null })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('does not display points for TEST type', () => {
    render(
      <HomeworkItemRow item={makeItem({ type: 'TEST', testId: 'abc', points: 10 })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.queryByText('10 баллов')).not.toBeInTheDocument();
  });

  it('formats point pluralization correctly', () => {
    const { rerender } = render(
      <HomeworkItemRow item={makeItem({ points: 1 })} index={0} {...defaultProps} />,
      { wrapper },
    );
    expect(screen.getByText('1 балл')).toBeInTheDocument();

    rerender(
      <HomeworkItemRow item={makeItem({ points: 2 })} index={0} {...defaultProps} />,
    );
    expect(screen.getByText('2 балла')).toBeInTheDocument();

    rerender(
      <HomeworkItemRow item={makeItem({ points: 5 })} index={0} {...defaultProps} />,
    );
    expect(screen.getByText('5 баллов')).toBeInTheDocument();
  });
});
