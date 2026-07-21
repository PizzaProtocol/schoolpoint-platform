import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { DeveloperModeDialog } from '../DeveloperModeDialog';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('DeveloperModeDialog', () => {
  describe('enable mode', () => {
    it('renders enable dialog when open', () => {
      render(
        <DeveloperModeDialog
          mode="enable"
          open
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByText('Enable Developer Mode?')).toBeInTheDocument();
      expect(screen.getByText('Enable')).toBeInTheDocument();
    });

    it('calls onConfirm when Enable is clicked', async () => {
      const onConfirm = vi.fn();
      const user = userEvent.setup();

      render(
        <DeveloperModeDialog
          mode="enable"
          open
          onConfirm={onConfirm}
          onCancel={vi.fn()}
        />,
      );

      await user.click(screen.getByText('Enable'));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it('calls onCancel when Cancel is clicked', async () => {
      const onCancel = vi.fn();
      const user = userEvent.setup();

      render(
        <DeveloperModeDialog
          mode="enable"
          open
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

      await user.click(screen.getByText('common.cancel'));
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
  });

  describe('disable mode', () => {
    it('renders disable dialog when open', () => {
      render(
        <DeveloperModeDialog
          mode="disable"
          open
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByText('Disable Developer Mode?')).toBeInTheDocument();
      expect(screen.getByText('Disable')).toBeInTheDocument();
    });

    it('calls onConfirm when Disable is clicked', async () => {
      const onConfirm = vi.fn();
      const user = userEvent.setup();

      render(
        <DeveloperModeDialog
          mode="disable"
          open
          onConfirm={onConfirm}
          onCancel={vi.fn()}
        />,
      );

      await user.click(screen.getByText('Disable'));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  describe('not open', () => {
    it('does not render when open is false', () => {
      render(
        <DeveloperModeDialog
          mode="enable"
          open={false}
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.queryByText('Enable Developer Mode?')).not.toBeInTheDocument();
    });
  });
});
