import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

describe('UnsavedChangesDialog', () => {
  it('renders the guard prompt and the three actions', () => {
    render(
      <UnsavedChangesDialog
        open
        busy={false}
        error={null}
        onSaveAndExit={vi.fn()}
        onDiscardAndExit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText('Сохранить изменения?')).toBeInTheDocument();
    expect(screen.getByText('У вас есть несохранённые изменения в уроке.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выйти без сохранения' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeInTheDocument();
  });

  it('fires the save-and-exit callback on the primary action', async () => {
    const user = userEvent.setup();
    const onSaveAndExit = vi.fn();
    render(
      <UnsavedChangesDialog
        open
        busy={false}
        error={null}
        onSaveAndExit={onSaveAndExit}
        onDiscardAndExit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Сохранить и выйти' }));
    expect(onSaveAndExit).toHaveBeenCalledTimes(1);
  });

  it('fires the discard-and-exit callback', async () => {
    const user = userEvent.setup();
    const onDiscardAndExit = vi.fn();
    render(
      <UnsavedChangesDialog
        open
        busy={false}
        error={null}
        onSaveAndExit={vi.fn()}
        onDiscardAndExit={onDiscardAndExit}
        onCancel={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Выйти без сохранения' }));
    expect(onDiscardAndExit).toHaveBeenCalledTimes(1);
  });

  it('fires the cancel callback on Отмена', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <UnsavedChangesDialog
        open
        busy={false}
        error={null}
        onSaveAndExit={vi.fn()}
        onDiscardAndExit={vi.fn()}
        onCancel={onCancel}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows the save error and disables actions while busy', () => {
    render(
      <UnsavedChangesDialog
        open
        busy
        error="Не удалось сохранить изменения."
        onSaveAndExit={vi.fn()}
        onDiscardAndExit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText('Не удалось сохранить изменения.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Выйти без сохранения' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeDisabled();
  });
});
