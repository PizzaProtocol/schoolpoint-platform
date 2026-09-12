import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { ProgramGradeMultiSelect } from './ProgramGradeMultiSelect';

const mockGrades = [
  { id: 101, gradeLevel: { id: 1, name: '1 класс' } },
  { id: 102, gradeLevel: { id: 2, name: '2 класс' } },
  { id: 103, gradeLevel: { id: 3, name: '3 класс' } },
  { id: 104, gradeLevel: { id: 4, name: '4 класс' } },
];

const mockGet = vi.fn();

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

const fixture = vi.hoisted(() => {
  const onChange = vi.fn();
  return { onChange };
});

function renderComponent(props: {
  value?: number[];
  programId?: number | null;
  disabled?: boolean;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={createTheme()}>
        <ProgramGradeMultiSelect
          value={props.value ?? []}
          onChange={fixture.onChange}
          programId={props.programId === undefined ? 12 : props.programId}
          disabled={props.disabled}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGet.mockResolvedValue(mockGrades);
});

describe('ProgramGradeMultiSelect', () => {
  it('renders with label', () => {
    renderComponent();
    expect(screen.getByRole('combobox', { name: 'Классы' })).toBeInTheDocument();
  });

  it('shows placeholder when nothing selected', async () => {
    renderComponent({ value: [] });
    await waitFor(() => {
      expect(screen.getByText('Выберите классы')).toBeInTheDocument();
    });
  });

  it('shows selected grades as chips when closed', async () => {
    renderComponent({ value: [101, 102] });
    await waitFor(() => {
      expect(screen.getByText('1 класс')).toBeInTheDocument();
      expect(screen.getByText('2 класс')).toBeInTheDocument();
    });
  });

  it('shows summary text when more than 3 selected', async () => {
    renderComponent({ value: [101, 102, 103, 104] });
    await waitFor(() => {
      expect(screen.getByText('4 классов выбрано')).toBeInTheDocument();
    });
  });

  it('fetches grades from correct endpoint', async () => {
    renderComponent({ programId: 12 });
    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/api/v1/programs/12/grades');
    });
  });

  it('opens popover on click', async () => {
    const user = userEvent.setup();
    renderComponent();

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByRole('listbox', { name: 'Доступные классы' })).toBeInTheDocument();
    });
  });

  it('renders grid of class tiles inside popover', async () => {
    const user = userEvent.setup();
    renderComponent();

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText('1 класс')).toBeInTheDocument();
      expect(screen.getByText('2 класс')).toBeInTheDocument();
      expect(screen.getByText('3 класс')).toBeInTheDocument();
      expect(screen.getByText('4 класс')).toBeInTheDocument();
    });
  });

  it('calls onChange with added id when unselected tile clicked', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [101] });

    await user.click(screen.getByRole('combobox'));

    const tile = screen.getByRole('option', { name: '2 класс' });
    await user.click(tile);

    expect(fixture.onChange).toHaveBeenCalledWith([101, 102]);
  });

  it('calls onChange with removed id when selected tile clicked', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [101, 102] });

    await user.click(screen.getByRole('combobox'));

    const tile = screen.getByRole('option', { name: '1 класс' });
    await user.click(tile);

    expect(fixture.onChange).toHaveBeenCalledWith([102]);
  });

  it('allows empty selection', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [101] });

    await user.click(screen.getByRole('combobox'));

    const tile = screen.getByRole('option', { name: '1 класс' });
    await user.click(tile);

    expect(fixture.onChange).toHaveBeenCalledWith([]);
  });

  it('does not close popover after selection', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [] });

    await user.click(screen.getByRole('combobox'));

    const tile = screen.getByRole('option', { name: '1 класс' });
    await user.click(tile);

    expect(screen.getByRole('listbox', { name: 'Доступные классы' })).toBeInTheDocument();
  });

  it('shows disabled text when programId is null', async () => {
    renderComponent({ programId: null });
    await waitFor(() => {
      expect(screen.getByText('Сначала выберите программу')).toBeInTheDocument();
    });
  });

  it('shows selected count in popover', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [101, 102] });

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText('Выбрано: 2')).toBeInTheDocument();
    });
  });

  it('marks selected tiles with aria-selected', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [101] });

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      const tile1 = screen.getByRole('option', { name: '1 класс' });
      const tile2 = screen.getByRole('option', { name: '2 класс' });
      expect(tile1).toHaveAttribute('aria-selected', 'true');
      expect(tile2).toHaveAttribute('aria-selected', 'false');
    });
  });

  it('closes popover on Escape', async () => {
    const user = userEvent.setup();
    renderComponent();

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByRole('listbox', { name: 'Доступные классы' })).toBeInTheDocument();
    });

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('listbox', { name: 'Доступные классы' })).not.toBeInTheDocument();
    });
  });

  it('opens and closes popover with Enter key', async () => {
    const user = userEvent.setup();
    renderComponent();

    const field = screen.getByRole('combobox');
    field.focus();
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.getByRole('listbox', { name: 'Доступные классы' })).toBeInTheDocument();
    });

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('listbox', { name: 'Доступные классы' })).not.toBeInTheDocument();
    });
  });

  it('disables interaction when disabled prop is true', async () => {
    const user = userEvent.setup();
    renderComponent({ disabled: true });

    const field = screen.getByRole('combobox');
    expect(field).toHaveAttribute('tabindex', '-1');

    await user.click(field);

    expect(screen.queryByRole('listbox', { name: 'Доступные классы' })).not.toBeInTheDocument();
  });

  it('shows error message when request fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network error'));

    renderComponent({ programId: 12 });

    await userEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeInTheDocument();
    });
  });

  it('toggles selection via keyboard on focused tile', async () => {
    const user = userEvent.setup();
    renderComponent({ value: [] });

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: '1 класс' })).toBeInTheDocument();
    });

    const tile = screen.getByRole('option', { name: '1 класс' });
    tile.focus();
    await user.keyboard('{Enter}');

    expect(fixture.onChange).toHaveBeenCalledWith([101]);
  });
});
