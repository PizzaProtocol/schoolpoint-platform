import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { TopicMultiSelect } from './TopicMultiSelect';

const fixture = vi.hoisted(() => {
  const onChange = vi.fn();
  return { onChange };
});

const mockGet = vi.fn();

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

function renderSelect(props: { value?: number[]; subjectId?: number | null; programId?: number | null; disabled?: boolean } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={createTheme()}>
        <TopicMultiSelect
          value={props.value ?? []}
          onChange={fixture.onChange}
          subjectId={props.subjectId !== undefined ? props.subjectId : 10}
          programId={props.programId !== undefined ? props.programId : 1}
          disabled={props.disabled}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGet.mockImplementation(async (url: string) => {
    if (url.includes('/program-grade-subjects') && !url.includes('/topics')) {
      return { content: [{ id: 501, subjectId: 10 }] };
    }
    if (url.includes('/topics')) {
      return [];
    }
    return { content: [] };
  });
});

describe('TopicMultiSelect', () => {
  it('renders label', () => {
    renderSelect();
    const labels = screen.getAllByText('Темы');
    expect(labels.length).toBeGreaterThanOrEqual(1);
  });

  it('loads topics when subjectId and programId are provided', async () => {
    mockGet.mockImplementation(async (url: string) => {
      if (url.includes('/program-grade-subjects') && !url.includes('/topics')) {
        return { content: [{ id: 501, subjectId: 10 }] };
      }
      if (url.includes('/topics')) {
        return [{ id: 1, title: 'Алгебра', code: 'T-1' }];
      }
      return { content: [] };
    });

    renderSelect({ subjectId: 10, programId: 1 });

    await userEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Алгебра/ })).toBeInTheDocument();
    });
  });

  it('selecting a topic calls onChange', async () => {
    mockGet.mockImplementation(async (url: string) => {
      if (url.includes('/program-grade-subjects') && !url.includes('/topics')) {
        return { content: [{ id: 501, subjectId: 10 }] };
      }
      if (url.includes('/topics')) {
        return [{ id: 1, title: 'Алгебра', code: 'T-1' }];
      }
      return { content: [] };
    });

    renderSelect({ subjectId: 10, programId: 1 });

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: /Алгебра/ }));

    expect(fixture.onChange).toHaveBeenCalledWith([1]);
  });

  it('shows disabled state when no subjectId', () => {
    renderSelect({ subjectId: null });
    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveAttribute('disabled');
  });

  it('shows disabled state when disabled prop is true', () => {
    renderSelect({ disabled: true });
    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveAttribute('disabled');
  });

  it('shows empty state when no topics found', async () => {
    renderSelect({ subjectId: 10, programId: 1 });

    await userEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText('Темы не найдены')).toBeInTheDocument();
    });
  });

  it('search input triggers debounced search', async () => {
    mockGet.mockImplementation(async (url: string) => {
      if (url.includes('/program-grade-subjects') && !url.includes('/topics')) {
        return { content: [{ id: 501, subjectId: 10 }] };
      }
      if (url.includes('/topics')) {
        return [
          { id: 1, title: 'Алгебра', code: 'T-1' },
          { id: 2, title: 'Геометрия', code: 'T-2' },
        ];
      }
      return { content: [] };
    });

    renderSelect({ subjectId: 10, programId: 1 });

    // Поиск дебаунсится (~300мс) и фильтруется на клиенте:
    // запрос уходит без search-параметра, фильтр применяется к загруженному списку.
    const combobox = screen.getByRole('combobox');
    await userEvent.type(combobox, 'алг');

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Алгебра/ })).toBeInTheDocument();
    });
    // После срабатывания дебаунса (~300мс) несовпадающая опция отфильтровывается
    await waitFor(() => {
      expect(screen.queryByRole('option', { name: /Геометрия/ })).not.toBeInTheDocument();
    });

    // Несовпадающий запрос — пустое состояние
    await userEvent.clear(combobox);
    await userEvent.type(combobox, 'xyz');
    await waitFor(() => {
      expect(screen.getByText('Темы не найдены')).toBeInTheDocument();
    });
  });
});
