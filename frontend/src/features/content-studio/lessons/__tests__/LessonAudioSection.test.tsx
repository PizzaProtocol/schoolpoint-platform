import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LessonAudioSection } from '../components/LessonAudioSection';
import type {
  AvailableLessonAudioAssetDto,
  LessonAudioAssetDto,
} from '../api/lessonAudio.api';

const harness = vi.hoisted(() => ({
  listResult: {
    data: undefined as LessonAudioAssetDto[] | undefined,
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  availableResult: {
    data: undefined as AvailableLessonAudioAssetDto[] | undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  availableArgs: null as null | { lessonId: number | null; search: string; enabled: boolean },
  attachMutate: vi.fn(),
  attachState: { isPending: false, isError: false },
}));

vi.mock('../hooks/useLessonAudio', () => ({
  useLessonAudioAssets: () => ({ ...harness.listResult }),
  useAvailableLessonAudioAssets: (lessonId: number | null, search: string, enabled: boolean) => {
    harness.availableArgs = { lessonId, search, enabled };
    return { ...harness.availableResult };
  },
  useAttachLessonAudio: () => ({
    mutate: harness.attachMutate,
    ...harness.attachState,
  }),
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({ assetUuid }: { assetUuid: string }) => (
    <div data-testid={`player-${assetUuid}`}>player {assetUuid}</div>
  ),
}));

function lessonAudio(overrides: Partial<LessonAudioAssetDto> = {}): LessonAudioAssetDto {
  return {
    id: 1,
    lessonId: 734,
    assetUuid: 'key-attached',
    title: 'sen_001.mp3',
    originalName: 'sen_001.mp3',
    mimeType: 'audio/mpeg',
    sizeBytes: 2048,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function availableAsset(
  overrides: Partial<AvailableLessonAudioAssetDto> = {},
): AvailableLessonAudioAssetDto {
  return {
    assetStorageKey: 'key-exercise',
    title: 'Лекция 1',
    sizeBytes: 4096,
    mimeType: 'audio/mpeg',
    alreadyAttached: false,
    lessonOwned: false,
    ...overrides,
  };
}

function renderSection(canEdit = true) {
  return render(<LessonAudioSection lessonId={734} canEdit={canEdit} />);
}

function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Привязать аудио из упражнений' }));
}

describe('LessonAudioSection — lesson audio attach flow', () => {
  beforeEach(() => {
    harness.listResult.data = [];
    harness.listResult.isLoading = false;
    harness.listResult.isError = false;
    harness.listResult.error = null;
    harness.listResult.refetch.mockReset();
    harness.availableResult.data = undefined;
    harness.availableResult.isLoading = false;
    harness.availableResult.isFetching = false;
    harness.availableResult.isError = false;
    harness.availableResult.error = null;
    harness.availableResult.refetch.mockReset();
    harness.availableArgs = null;
    harness.attachMutate.mockReset();
    harness.attachState.isPending = false;
    harness.attachState.isError = false;
  });

  it('hides the attach button for read-only users', () => {
    renderSection(false);
    expect(screen.getByTestId('lesson-audio-section')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Привязать аудио из упражнений' }),
    ).not.toBeInTheDocument();
  });

  it('shows the attach button for editors and opens the picker dialog', () => {
    harness.availableResult.data = [
      availableAsset({ assetStorageKey: 'key-exercise', title: 'Лекция 1' }),
      availableAsset({
        assetStorageKey: 'key-owned',
        title: 'Уже в уроке',
        alreadyAttached: true,
        lessonOwned: true,
      }),
    ];
    renderSection(true);

    const button = screen.getByRole('button', { name: 'Привязать аудио из упражнений' });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);

    expect(screen.getByText('Привязать аудиоресурс к уроку')).toBeInTheDocument();
    expect(screen.getByTestId('attach-asset-row-key-exercise')).toBeInTheDocument();
    expect(screen.getByTestId('attach-asset-row-key-owned')).toBeInTheDocument();
    expect(screen.getByText('Уже привязано')).toBeInTheDocument();
    expect(harness.availableArgs).toEqual({ lessonId: 734, search: '', enabled: true });
  });

  it('filters available audio by the search query', async () => {
    harness.availableResult.data = [
      availableAsset({ assetStorageKey: 'key-exercise', title: 'Лекция 1' }),
      availableAsset({ assetStorageKey: 'key-song', title: 'Песня о числах' }),
    ];
    renderSection(true);
    openDialog();

    fireEvent.change(screen.getByLabelText('Поиск по названию'), {
      target: { value: 'Лекция' },
    });

    expect(screen.getByTestId('attach-asset-row-key-exercise')).toBeInTheDocument();
    expect(screen.queryByTestId('attach-asset-row-key-song')).not.toBeInTheDocument();
    await waitFor(() => expect(harness.availableArgs?.search).toBe('Лекция'));
  });

  it('confirms attach with assetStorageKey and title', async () => {
    harness.availableResult.data = [
      availableAsset({ assetStorageKey: 'key-exercise', title: 'Лекция 1' }),
    ];
    harness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.(),
    );
    renderSection(true);
    openDialog();

    fireEvent.click(screen.getByTestId('attach-asset-row-key-exercise'));
    fireEvent.change(screen.getByLabelText('Название (необязательно)'), {
      target: { value: '  Аудиолекция  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    expect(harness.attachMutate).toHaveBeenCalledWith(
      { assetStorageKey: 'key-exercise', title: 'Аудиолекция' },
      expect.anything(),
    );
    await waitFor(() =>
      expect(screen.queryByText('Привязать аудиоресурс к уроку')).not.toBeInTheDocument(),
    );
  });

  it('supports the manual UUID path and rejects malformed keys before the mutation', () => {
    renderSection(true);
    openDialog();

    fireEvent.click(screen.getByText('Указать UUID вручную'));
    fireEvent.change(screen.getByLabelText('Ключ ресурса'), {
      target: { value: 'not-a-uuid' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    expect(screen.getByText(/Укажите ключ ресурса/i)).toBeInTheDocument();
    expect(harness.attachMutate).not.toHaveBeenCalled();

    const validKey = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    fireEvent.change(screen.getByLabelText('Ключ ресурса'), {
      target: { value: validKey },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    expect(harness.attachMutate).toHaveBeenCalledWith(
      { assetStorageKey: validKey, title: null },
      expect.anything(),
    );
  });

  it('renders attached lesson audio and its player', () => {
    harness.listResult.data = [lessonAudio()];
    renderSection(true);

    expect(screen.getByText('sen_001.mp3')).toBeInTheDocument();
    expect(screen.getByTestId('player-key-attached')).toBeInTheDocument();
    expect(screen.getByTestId('lesson-audio-row-key-attached')).toBeInTheDocument();
  });

  it('surfaces an attach failure and keeps the dialog open', () => {
    harness.availableResult.data = [availableAsset()];
    harness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onError?: (err: Error) => void }) =>
        opts?.onError?.(new Error('forbidden')),
    );
    renderSection(true);
    openDialog();

    fireEvent.click(screen.getByTestId('attach-asset-row-key-exercise'));
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    expect(screen.getByText(/Не удалось привязать аудио/i)).toBeInTheDocument();
    expect(screen.getByText('Привязать аудиоресурс к уроку')).toBeInTheDocument();
  });
});
