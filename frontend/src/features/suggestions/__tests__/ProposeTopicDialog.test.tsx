import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProposeTopicDialog } from '../components/ProposeTopicDialog';

const mockMutateAsync = vi.fn().mockResolvedValue(undefined);

vi.mock('../hooks/useTopicProposals', () => ({
  useCreateTopicProposal: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

const theme = createTheme();

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('ProposeTopicDialog', () => {
  const defaultProps = {
    open: true,
    onClose: vi.fn(),
    programGradeSubjectId: 50,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders dialog with title and required fields', () => {
    render(<ProposeTopicDialog {...defaultProps} />, { wrapper });

    expect(screen.getByText('Предложение новой темы')).toBeInTheDocument();
    expect(screen.getByLabelText(/Название темы/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Обоснование/)).toBeInTheDocument();
  });

  it('calls mutateAsync with form data when valid', async () => {
    render(<ProposeTopicDialog {...defaultProps} />, { wrapper });

    fireEvent.change(screen.getByLabelText(/Название темы/), { target: { value: 'Новая тема' } });
    fireEvent.change(screen.getByLabelText(/Обоснование/), { target: { value: 'Нужна для программы' } });

    fireEvent.click(screen.getByText('Отправить предложение'));

    expect(mockMutateAsync).toHaveBeenCalledWith({
      programGradeSubjectId: 50,
      title: 'Новая тема',
      description: undefined,
      reason: 'Нужна для программы',
    });
  });

  it('shows validation error when title is empty', async () => {
    render(<ProposeTopicDialog {...defaultProps} />, { wrapper });

    fireEvent.change(screen.getByLabelText(/Обоснование/), { target: { value: 'Причина' } });
    fireEvent.click(screen.getByText('Отправить предложение'));

    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it('shows validation error when reason is too short', async () => {
    render(<ProposeTopicDialog {...defaultProps} />, { wrapper });

    fireEvent.change(screen.getByLabelText(/Название темы/), { target: { value: 'Тема' } });
    fireEvent.change(screen.getByLabelText(/Обоснование/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByText('Отправить предложение'));

    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it('calls onClose when cancel is clicked', () => {
    const onClose = vi.fn();
    render(<ProposeTopicDialog {...defaultProps} onClose={onClose} />, { wrapper });

    fireEvent.click(screen.getByText('Отмена'));

    expect(onClose).toHaveBeenCalled();
  });
});
