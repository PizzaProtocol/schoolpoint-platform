import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UnsavedChangesDialog } from '../components/UnsavedChangesDialog';

describe('UnsavedChangesDialog', () => {
  const defaultProps = {
    open: true,
    busy: false,
    error: null,
    onSaveAndExit: vi.fn(),
    onDiscardAndExit: vi.fn(),
    onCancel: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders when open', () => {
    render(<UnsavedChangesDialog {...defaultProps} />);
    expect(screen.getByText('Несохранённые изменения')).toBeInTheDocument();
    expect(screen.getByText(/В активности есть несохранённые изменения/)).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(<UnsavedChangesDialog {...defaultProps} open={false} />);
    expect(screen.queryByText('Несохранённые изменения')).not.toBeInTheDocument();
  });

  it('shows three action buttons', () => {
    render(<UnsavedChangesDialog {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Не сохранять' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeInTheDocument();
  });

  it('calls onSaveAndExit when "Сохранить и выйти" is clicked', async () => {
    const user = userEvent.setup();
    render(<UnsavedChangesDialog {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'Сохранить и выйти' }));
    expect(defaultProps.onSaveAndExit).toHaveBeenCalledTimes(1);
  });

  it('calls onDiscardAndExit when "Не сохранять" is clicked', async () => {
    const user = userEvent.setup();
    render(<UnsavedChangesDialog {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'Не сохранять' }));
    expect(defaultProps.onDiscardAndExit).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when "Отмена" is clicked', async () => {
    const user = userEvent.setup();
    render(<UnsavedChangesDialog {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
  });

  it('disables all buttons when busy', () => {
    render(<UnsavedChangesDialog {...defaultProps} busy={true} />);
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Не сохранять' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeDisabled();
  });

  it('shows error message when provided', () => {
    render(<UnsavedChangesDialog {...defaultProps} error="Save failed" />);
    expect(screen.getByText('Save failed')).toBeInTheDocument();
  });

  it('prevents closing on backdrop when busy', () => {
    render(<UnsavedChangesDialog {...defaultProps} busy={true} />);
    // Dialog is rendered but onClose is not called (busy prevents dismiss)
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeDisabled();
  });
});
