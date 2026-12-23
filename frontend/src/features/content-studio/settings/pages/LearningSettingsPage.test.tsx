import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import { LearningSettingsPage } from './LearningSettingsPage';

const DEFAULT_LESSONS_PER_TOPIC_INVALID_EN = 'Enter an integer between 1 and 50';

const mocks = vi.hoisted(() => ({
  useUserPreferences: vi.fn(),
  mutateAsync: vi.fn(),
}));

vi.mock('../hooks/useUserPreferences', () => ({
  useUserPreferences: mocks.useUserPreferences,
  useUpdateUserPreferences: () => ({
    mutateAsync: mocks.mutateAsync,
    isPending: false,
  }),
}));

function makeApiError(message: string): ApiError {
  return new ApiError({
    status: 400,
    code: 'VALIDATION_ERROR',
    message,
    timestamp: new Date().toISOString(),
  });
}

describe('LearningSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useUserPreferences.mockReturnValue({
      data: { defaultLessonsPerTopic: 5 },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mocks.mutateAsync.mockResolvedValue({ defaultLessonsPerTopic: 8 });
  });

  it('loads the current default lessons count and saves a valid value', async () => {
    const user = userEvent.setup();
    render(<LearningSettingsPage />);

    const input = screen.getByTestId('default-lessons-per-topic-input');
    expect(input).toHaveValue('5');

    await user.clear(input);
    await user.type(input, '8');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(mocks.mutateAsync).toHaveBeenCalledWith({ defaultLessonsPerTopic: 8 });
    expect(await screen.findByText('Настройки сохранены')).toBeInTheDocument();
  });

  it.each(['0', '51', '', 'abc', '1.5'])(
    'validates %j on the client and does not send it',
    async (value) => {
      const user = userEvent.setup();
      render(<LearningSettingsPage />);

      const input = screen.getByTestId('default-lessons-per-topic-input');
      await user.clear(input);
      if (value) await user.type(input, value);
      await user.click(screen.getByRole('button', { name: 'Сохранить' }));

      expect(mocks.mutateAsync).not.toHaveBeenCalled();
      expect(await screen.findByText(DEFAULT_LESSONS_PER_TOPIC_INVALID_EN)).toBeInTheDocument();
    },
  );

  it('surfaces localized backend 400 error instead of raw backend message', async () => {
    mocks.mutateAsync.mockRejectedValue(
      makeApiError('defaultLessonsPerTopic must be an integer between 1 and 50'),
    );
    const user = userEvent.setup();
    render(<LearningSettingsPage />);

    const input = screen.getByTestId('default-lessons-per-topic-input');
    await user.clear(input);
    await user.type(input, '7');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText(DEFAULT_LESSONS_PER_TOPIC_INVALID_EN)).toBeInTheDocument();
  });
});
