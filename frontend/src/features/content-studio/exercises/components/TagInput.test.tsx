import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { TagInput } from './TagInput';

const mockTags = [
  { id: 'tag-1', name: 'Математика', color: '#FF5722' },
  { id: 'tag-2', name: 'Физика', color: null },
  { id: 'tag-3', name: 'Химия', color: '#4CAF50' },
];

const mockGet = vi.fn();

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuthState: () => ({
    isAuthenticated: true,
    user: { id: 1, username: 'test', roles: ['CONTENT_MANAGER'] },
    isLoading: false,
    isSystemAdmin: false,
    isPasswordChangeRequired: false,
    accessToken: 'test-token',
  }),
}));

const fixture = vi.hoisted(() => {
  const onChange = vi.fn();
  const onCreateTag = vi.fn();
  return { onChange, onCreateTag };
});

function renderComponent(props: {
  value?: string[];
  canCreate?: boolean;
  disabled?: boolean;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={createTheme()}>
        <TagInput
          value={props.value ?? []}
          onChange={fixture.onChange}
          canCreate={props.canCreate}
          onCreateTag={fixture.onCreateTag}
          disabled={props.disabled}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGet.mockResolvedValue(mockTags);
});

describe('TagInput', () => {
  it('renders with label Теги', () => {
    renderComponent();
    expect(screen.getByLabelText('Теги')).toBeInTheDocument();
  });

  it('does not show + button when canCreate is false', () => {
    renderComponent({ canCreate: false });
    expect(screen.queryByRole('button', { name: 'Создать тег' })).not.toBeInTheDocument();
  });

  it('does not show + button when canCreate is not provided', () => {
    renderComponent();
    expect(screen.queryByRole('button', { name: 'Создать тег' })).not.toBeInTheDocument();
  });

  it('shows + button when canCreate is true', () => {
    renderComponent({ canCreate: true });
    expect(screen.getByRole('button', { name: 'Создать тег' })).toBeInTheDocument();
  });

  it('calls onCreateTag when + button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent({ canCreate: true });

    await user.click(screen.getByRole('button', { name: 'Создать тег' }));

    expect(fixture.onCreateTag).toHaveBeenCalledTimes(1);
  });

  it('does not call onChange when + button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent({ canCreate: true });

    await user.click(screen.getByRole('button', { name: 'Создать тег' }));

    expect(fixture.onChange).not.toHaveBeenCalled();
  });

  it('+ button is disabled when TagInput is disabled', () => {
    renderComponent({ canCreate: true, disabled: true });
    const button = screen.getByRole('button', { name: 'Создать тег' });
    expect(button).toBeDisabled();
  });

  it('fetches tags from the correct endpoint', async () => {
    renderComponent();
    expect(mockGet).toHaveBeenCalledWith('/api/v1/tags');
  });

  it('shows selected tags as chips', async () => {
    renderComponent({ value: ['tag-1', 'tag-2'] });
    await waitFor(() => {
      expect(screen.getByText('Математика')).toBeInTheDocument();
      expect(screen.getByText('Физика')).toBeInTheDocument();
    });
  });

  it('renders color swatch in selected chip for tag with color', async () => {
    renderComponent({ value: ['tag-1'] });
    await waitFor(() => {
      expect(screen.getByText('Математика')).toBeInTheDocument();
    });
    const chips = document.querySelectorAll('.MuiChip-root');
    const chip = Array.from(chips).find((c) => c.textContent?.includes('Математика'));
    const swatch = chip?.querySelector('[aria-hidden="true"]');
    expect(swatch).toBeInTheDocument();
    expect(swatch).toHaveStyle({ backgroundColor: '#FF5722' });
  });

  it('renders fallback swatch for tag without color', async () => {
    renderComponent({ value: ['tag-2'] });
    await waitFor(() => {
      expect(screen.getByText('Физика')).toBeInTheDocument();
    });
    const chips = document.querySelectorAll('.MuiChip-root');
    const chip = Array.from(chips).find((c) => c.textContent?.includes('Физика'));
    const swatch = chip?.querySelector('[aria-hidden="true"]');
    expect(swatch).toBeInTheDocument();
    expect(swatch).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.26)' });
  });

  it('renders color swatch in dropdown options', async () => {
    const user = userEvent.setup();
    renderComponent();
    await waitFor(() => {
      expect(screen.getByLabelText('Теги')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Теги'));

    await waitFor(() => {
      const options = document.querySelectorAll('[role="option"]');
      expect(options.length).toBe(3);
    });

    const options = document.querySelectorAll('[role="option"]');
    const mathOption = Array.from(options).find((o) => o.textContent?.includes('Математика'));
    const swatch = mathOption?.querySelector('[aria-hidden="true"]');
    expect(swatch).toBeInTheDocument();
    expect(swatch).toHaveStyle({ backgroundColor: '#FF5722' });
  });

  it('shows fallback swatch in dropdown for tag without color', async () => {
    const user = userEvent.setup();
    renderComponent();
    await waitFor(() => {
      expect(screen.getByLabelText('Теги')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Теги'));

    await waitFor(() => {
      const options = document.querySelectorAll('[role="option"]');
      expect(options.length).toBe(3);
    });

    const options = document.querySelectorAll('[role="option"]');
    const physOption = Array.from(options).find((o) => o.textContent?.includes('Физика'));
    const swatch = physOption?.querySelector('[aria-hidden="true"]');
    expect(swatch).toBeInTheDocument();
    expect(swatch).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.26)' });
  });

  it('delete behavior remains unchanged after color addition', async () => {
    const user = userEvent.setup();
    renderComponent({ value: ['tag-1'] });
    await waitFor(() => {
      expect(screen.getByText('Математика')).toBeInTheDocument();
    });

    const chip = screen.getByText('Математика').closest('.MuiChip-root')!;
    const deleteBtn = chip.querySelector('[data-testid="CancelIcon"]')!;
    await user.click(deleteBtn);

    expect(fixture.onChange).toHaveBeenCalledWith([]);
  });
});
