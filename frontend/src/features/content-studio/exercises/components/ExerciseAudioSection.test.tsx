import React from 'react';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExerciseAudioSection } from './ExerciseAudioSection';
import type { ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';
import type { AudioPlaybackHandle, AudioPlaybackSnapshot } from '../../../../shared/audio';

/**
 * Phase 6.2 — ExerciseAudioSection contract.
 *
 * The data hooks and the audio player are mocked: this suite verifies the
 * section's own wiring (states, actions, permission gating, player lifecycle)
 * without a backend. Hook-level cache behaviour lives in
 * `useExerciseAudioDocuments.test.ts`, endpoint mapping in
 * `exerciseAudioDocument.api.test.ts`.
 */

const hooksHarness = vi.hoisted(() => ({
  listResult: {
    data: undefined as ExerciseAudioDocumentDto[] | undefined,
    isLoading: false,
    isError: false,
    error: null as unknown,
  },
  createMutate: vi.fn(),
  createState: { isPending: false, isError: false },
  attachMutate: vi.fn(),
  attachState: { isPending: false, isError: false },
  replaceMutate: vi.fn(),
  replaceState: { isPending: false },
  renameMutate: vi.fn(),
  renameState: { isPending: false },
  reorderMutate: vi.fn(),
  reorderState: { isPending: false },
  deleteMutate: vi.fn(),
  deleteState: { isPending: false },
  availableResult: {
    data: undefined as
      | Array<{
        assetStorageKey: string;
        title: string;
        sizeBytes: number;
        mimeType: string;
        alreadyAttached: boolean;
      }>
      | undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  availableArgs: null as null | { exerciseId: number | null; search: string; enabled: boolean },
  playbackHandles: new Map<string, AudioPlaybackHandle>(),
}));

vi.mock('../hooks/useExerciseAudioDocuments', () => ({
  useExerciseAudioDocuments: () => ({ ...hooksHarness.listResult }),
  useCreateExerciseAudio: () => ({
    mutate: hooksHarness.createMutate,
    ...hooksHarness.createState,
  }),
  useAttachExerciseAudio: () => ({
    mutate: hooksHarness.attachMutate,
    ...hooksHarness.attachState,
  }),
  useReplaceExerciseAudioFile: () => ({
    mutate: hooksHarness.replaceMutate,
    ...hooksHarness.replaceState,
  }),
  useUpdateExerciseAudioTitle: () => ({
    mutate: hooksHarness.renameMutate,
    ...hooksHarness.renameState,
  }),
  useReorderExerciseAudio: () => ({
    mutate: hooksHarness.reorderMutate,
    ...hooksHarness.reorderState,
  }),
  useDeleteExerciseAudio: () => ({
    mutate: hooksHarness.deleteMutate,
    ...hooksHarness.deleteState,
  }),
  useAvailableAudioAssets: (exerciseId: number | null, search: string, enabled: boolean) => {
    hooksHarness.availableArgs = { exerciseId, search, enabled };
    return { ...hooksHarness.availableResult };
  },
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({
    assetUuid,
    onPlaybackHandleChange,
  }: {
    assetUuid: string;
    onPlaybackHandleChange?: (handle: AudioPlaybackHandle | null) => void;
  }) => {
    React.useEffect(() => {
      onPlaybackHandleChange?.(hooksHarness.playbackHandles.get(assetUuid) ?? null);
      return () => onPlaybackHandleChange?.(null);
    }, [assetUuid, onPlaybackHandleChange]);
    return <div data-testid={`player-${assetUuid}`}>player {assetUuid}</div>;
  },
}));

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const dndHarness = vi.hoisted(() => ({
  onDragEnd: null as null | ((event: { active: { id: string }; over: { id: string } | null }) => void),
}));

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children, onDragEnd }: { children: React.ReactNode; onDragEnd?: typeof dndHarness.onDragEnd }) => {
    dndHarness.onDragEnd = onDragEnd ?? null;
    return <>{children}</>;
  },
  PointerSensor: vi.fn(),
  closestCenter: vi.fn(),
  useSensor: vi.fn(),
  useSensors: (...args: unknown[]) => args,
}));

vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useSortable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => {},
      transform: null,
      transition: undefined,
      isDragging: false,
    }),
  };
});

function audioDoc(overrides: Partial<ExerciseAudioDocumentDto> = {}): ExerciseAudioDocumentDto {
  return {
    id: 'audio-1',
    exerciseId: 7,
    mediaAssetId: 101,
    assetStorageKey: '11111111-1111-4111-8111-111111111111',
    title: 'Лекция 1',
    sortOrder: 0,
    ...overrides,
  };
}

function playbackSnapshot(overrides: Partial<AudioPlaybackSnapshot> = {}): AudioPlaybackSnapshot {
  return {
    status: 'ready',
    currentTime: 0,
    duration: 120,
    canPlay: true,
    waveformLoading: false,
    waveformReady: false,
    failure: null,
    volume: 1,
    muted: false,
    rate: 1,
    ...overrides,
  };
}

/**
 * In-memory AudioPlaybackHandle double with the real shared/audio contract:
 * snapshot via getSnapshot()/subscribe(), transport via play/pause and
 * absolute seeking via seekToSeconds().
 */
function createPlaybackHandle(initial: Partial<AudioPlaybackSnapshot> = {}) {
  let snapshot = playbackSnapshot(initial);
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };

  const handle = {
    getSnapshot: vi.fn(() => snapshot),
    subscribe: vi.fn((listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }),
    play: vi.fn(() => {
      snapshot = { ...snapshot, status: 'playing' };
      emit();
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      snapshot = { ...snapshot, status: 'paused' };
      emit();
    }),
    toggle: vi.fn(),
    seekToRatio: vi.fn(),
    seekToSeconds: vi.fn((seconds: number) => {
      snapshot = { ...snapshot, currentTime: seconds };
      emit();
    }),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    setRate: vi.fn(),
    destroy: vi.fn(),
  } satisfies AudioPlaybackHandle;

  return handle;
}

function resetHarness() {
  hooksHarness.listResult.data = undefined;
  hooksHarness.listResult.isLoading = false;
  hooksHarness.listResult.isError = false;
  hooksHarness.listResult.error = null;
  hooksHarness.createMutate.mockReset();
  hooksHarness.createState.isPending = false;
  hooksHarness.createState.isError = false;
  hooksHarness.attachMutate.mockReset();
  hooksHarness.attachState.isPending = false;
  hooksHarness.attachState.isError = false;
  hooksHarness.replaceMutate.mockReset();
  hooksHarness.replaceState.isPending = false;
  hooksHarness.renameMutate.mockReset();
  hooksHarness.renameState.isPending = false;
  hooksHarness.reorderMutate.mockReset();
  hooksHarness.reorderState.isPending = false;
  hooksHarness.deleteMutate.mockReset();
  hooksHarness.deleteState.isPending = false;
  hooksHarness.availableResult.data = undefined;
  hooksHarness.availableResult.isLoading = false;
  hooksHarness.availableResult.isFetching = false;
  hooksHarness.availableResult.isError = false;
  hooksHarness.availableResult.error = null;
  hooksHarness.availableResult.refetch.mockReset();
  hooksHarness.availableArgs = null;
  hooksHarness.playbackHandles.clear();
  dndHarness.onDragEnd = null;
}

function renderSection(props: { exerciseId?: number; canView?: boolean; canEdit?: boolean } = {}) {
  return render(
    <ExerciseAudioSection exerciseId={props.exerciseId ?? 7} canView={props.canView ?? true} canEdit={props.canEdit ?? true} />,
  );
}

function audioFile(name = 'track.mp3'): File {
  return new File(['bytes'], name, { type: 'audio/mpeg' });
}

describe('ExerciseAudioSection — Phase 6.2', () => {
  beforeEach(() => {
    resetHarness();
  });

  it('renders nothing when the user cannot view exercise audio', () => {
    renderSection({ canView: false, canEdit: false });
    expect(screen.queryByTestId('exercise-audio-section')).toBeNull();
  });

  it('shows loading skeletons on initial load', () => {
    hooksHarness.listResult.isLoading = true;
    renderSection();
    expect(screen.getByTestId('exercise-audio-section')).toBeTruthy();
    expect(screen.queryByTestId('player-11111111-1111-4111-8111-111111111111')).toBeNull();
  });

  it('shows an error state when the list fails to load', () => {
    hooksHarness.listResult.isError = true;
    hooksHarness.listResult.error = new Error('network');
    renderSection();
    expect(screen.getByText(/Не удалось загрузить аудио упражнения/i)).toBeTruthy();
  });

  it('shows the empty state with a CTA for editors', () => {
    hooksHarness.listResult.data = [];
    renderSection({ canEdit: true });
    expect(screen.getByText(/пока нет аудио/i)).toBeTruthy();
    expect(screen.getAllByText('Добавить аудио').length).toBeGreaterThan(0);
  });

  it('shows a read-only empty state without a CTA for viewers', () => {
    hooksHarness.listResult.data = [];
    renderSection({ canEdit: false });
    expect(screen.getByText(/пока нет аудио/i)).toBeTruthy();
    expect(screen.queryByText('Добавить аудио')).toBeNull();
  });

  it('renders audios in sortOrder with a player per document', () => {
    hooksHarness.listResult.data = [
      audioDoc({ id: 'b', title: 'Вторая', sortOrder: 1, assetStorageKey: 'key-b' }),
      audioDoc({ id: 'a', title: 'Первая', sortOrder: 0, assetStorageKey: 'key-a' }),
    ];
    const { container } = renderSection();
    const rows = container.querySelectorAll('[data-testid^="exercise-audio-row-"]');
    expect(rows[0].getAttribute('data-testid')).toBe('exercise-audio-row-a');
    expect(rows[1].getAttribute('data-testid')).toBe('exercise-audio-row-b');
    expect(screen.getByTestId('player-key-a')).toBeTruthy();
    expect(screen.getByTestId('player-key-b')).toBeTruthy();
  });

  it('hides edit actions for view-only users', () => {
    hooksHarness.listResult.data = [audioDoc()];
    renderSection({ canEdit: false });
    expect(screen.queryByText('Добавить аудио')).toBeNull();
    expect(screen.queryByLabelText('Переименовать аудио 1')).toBeNull();
    expect(screen.queryByLabelText('Заменить файл аудио 1')).toBeNull();
    expect(screen.queryByLabelText('Удалить аудио 1')).toBeNull();
  });

  it('rejects an invalid file before upload and never calls the API', () => {
    hooksHarness.listResult.data = [];
    const { container } = renderSection();
    const input = container.querySelectorAll('input[type="file"]')[0];
    fireEvent.change(input, { target: { files: [audioFile('notes.txt')] } });
    expect(screen.getByText(/должен быть аудио/i)).toBeTruthy();
    expect(hooksHarness.createMutate).not.toHaveBeenCalled();
  });

  it('rejects an oversized file before upload', () => {
    hooksHarness.listResult.data = [];
    const { container } = renderSection();
    const file = audioFile();
    Object.defineProperty(file, 'size', { value: 51 * 1024 * 1024 });
    const input = container.querySelectorAll('input[type="file"]')[0];
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByText(/не должен превышать 50/i)).toBeTruthy();
    expect(hooksHarness.createMutate).not.toHaveBeenCalled();
  });

  it('uploads a valid file via the create mutation', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.createMutate.mockImplementation((_vars: unknown, opts?: { onError?: () => void }) => opts?.onError?.());
    const { container } = renderSection();
    const file = audioFile();
    const input = container.querySelectorAll('input[type="file"]')[0];
    fireEvent.change(input, { target: { files: [file] } });
    expect(hooksHarness.createMutate).toHaveBeenCalledWith({ file }, expect.anything());
  });

  it('surfaces an upload failure without claiming success', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.createMutate.mockImplementation((_vars: unknown, opts?: { onError?: () => void }) => opts?.onError?.());
    const { container } = renderSection();
    const input = container.querySelectorAll('input[type="file"]')[0];
    fireEvent.change(input, { target: { files: [audioFile()] } });
    expect(screen.getByText(/Не удалось загрузить аудио/i)).toBeTruthy();
  });

  it('renames via PATCH semantics: trimmed title sent, server value rendered', () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.renameMutate.mockImplementation(
      (_vars: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.(),
    );
    renderSection();
    fireEvent.click(screen.getByLabelText('Переименовать аудио 1'));
    const field = screen.getByPlaceholderText('Название записи');
    fireEvent.change(field, { target: { value: '  Новое название  ' } });
    fireEvent.click(screen.getByText('OK'));
    expect(hooksHarness.renameMutate).toHaveBeenCalledWith(
      { audioId: 'audio-1', title: 'Новое название' },
      expect.anything(),
    );
    // Editor closes on server confirmation.
    expect(screen.queryByPlaceholderText('Название записи')).toBeNull();
  });

  it('refuses an empty rename and never calls the API', () => {
    hooksHarness.listResult.data = [audioDoc()];
    renderSection();
    fireEvent.click(screen.getByLabelText('Переименовать аудио 1'));
    fireEvent.change(screen.getByPlaceholderText('Название записи'), { target: { value: '   ' } });
    fireEvent.click(screen.getByText('OK'));
    expect(screen.getByText(/не должно быть пустым/i)).toBeTruthy();
    expect(hooksHarness.renameMutate).not.toHaveBeenCalled();
  });

  it('clamps the rename draft to 255 characters', () => {
    hooksHarness.listResult.data = [audioDoc()];
    renderSection();
    fireEvent.click(screen.getByLabelText('Переименовать аудио 1'));
    fireEvent.change(screen.getByPlaceholderText('Название записи'), { target: { value: 'x'.repeat(300) } });
    expect((screen.getByPlaceholderText('Название записи') as HTMLInputElement).value).toHaveLength(255);
  });

  it('replaces the file of the existing document (same id, title kept)', () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.replaceMutate.mockImplementation(
      (_vars: unknown, opts?: { onError?: () => void; onSettled?: () => void }) => opts?.onSettled?.(),
    );
    const { container } = renderSection();
    fireEvent.click(screen.getByLabelText('Заменить файл аудио 1'));
    const replaceInput = container.querySelectorAll('input[type="file"]')[1];
    const file = audioFile('take2.mp3');
    fireEvent.change(replaceInput, { target: { files: [file] } });
    expect(hooksHarness.replaceMutate).toHaveBeenCalledWith({ audioId: 'audio-1', file }, expect.anything());
  });

  it('rejects an invalid replacement file without touching the player', () => {
    hooksHarness.listResult.data = [audioDoc()];
    const { container } = renderSection();
    fireEvent.click(screen.getByLabelText('Заменить файл аудио 1'));
    const replaceInput = container.querySelectorAll('input[type="file"]')[1];
    fireEvent.change(replaceInput, { target: { files: [audioFile('notes.txt')] } });
    expect(hooksHarness.replaceMutate).not.toHaveBeenCalled();
    expect(screen.getByTestId('player-11111111-1111-4111-8111-111111111111')).toBeTruthy();
  });

  it('mounts the player against the new storage key after replace (no stale instance)', () => {
    hooksHarness.listResult.data = [audioDoc({ assetStorageKey: 'key-old' })];
    const view = renderSection();
    expect(screen.getByTestId('player-key-old')).toBeTruthy();
    // Server confirms the same document id linked to a new asset.
    hooksHarness.listResult.data = [audioDoc({ assetStorageKey: 'key-new' })];
    view.rerender(
      <ExerciseAudioSection exerciseId={7} canView canEdit />,
    );
    expect(screen.queryByTestId('player-key-old')).toBeNull();
    expect(screen.getByTestId('player-key-new')).toBeTruthy();
  });

  it('deletes only after confirmation and removes the row on success', () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.deleteMutate.mockImplementation(
      (_audioId: unknown, opts?: { onSuccess?: () => void; onSettled?: () => void }) => {
        opts?.onSuccess?.();
        opts?.onSettled?.();
      },
    );
    const view = renderSection();
    fireEvent.click(screen.getByLabelText('Удалить аудио 1'));
    expect(screen.getByText(/Вы уверены, что хотите удалить аудио/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Удалить', { selector: 'button' }));
    expect(hooksHarness.deleteMutate).toHaveBeenCalledWith('audio-1', expect.anything());
    // Server-confirmed removal: the row is gone from the rendered list.
    hooksHarness.listResult.data = [];
    view.rerender(<ExerciseAudioSection exerciseId={7} canView canEdit />);
    expect(screen.queryByTestId('exercise-audio-row-audio-1')).toBeNull();
  });

  it('surfaces a delete failure and keeps the row', () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.deleteMutate.mockImplementation(
      (_audioId: unknown, opts?: { onError?: () => void; onSettled?: () => void }) => {
        opts?.onError?.();
        opts?.onSettled?.();
      },
    );
    renderSection();
    fireEvent.click(screen.getByLabelText('Удалить аудио 1'));
    fireEvent.click(screen.getByText('Удалить', { selector: 'button' }));
    expect(screen.getByText(/Не удалось удалить аудио/i)).toBeTruthy();
    expect(screen.getByTestId('exercise-audio-row-audio-1')).toBeTruthy();
  });

  it('sends the full ordered UUID array on reorder and does not optimistically diverge', () => {
    hooksHarness.listResult.data = [
      audioDoc({ id: 'id1', title: 'A', sortOrder: 0, assetStorageKey: 'key-1' }),
      audioDoc({ id: 'id2', title: 'B', sortOrder: 1, assetStorageKey: 'key-2' }),
    ];
    hooksHarness.reorderMutate.mockImplementation(
      (_ids: unknown, _opts?: { onError?: () => void }) => undefined,
    );
    const { container } = renderSection();
    expect(dndHarness.onDragEnd).not.toBeNull();
    act(() => {
      dndHarness.onDragEnd?.({ active: { id: 'id2' }, over: { id: 'id1' } });
    });
    // Full UUID array in the new visual order; backend assigns dense positions.
    expect(hooksHarness.reorderMutate).toHaveBeenCalledWith(['id2', 'id1'], expect.anything());
    // No optimistic update: without server confirmation the DOM order is unchanged.
    const rows = container.querySelectorAll('[data-testid^="exercise-audio-row-"]');
    expect(rows[0].getAttribute('data-testid')).toBe('exercise-audio-row-id1');
  });

  it('surfaces a reorder failure without leaving a divergent order', () => {
    hooksHarness.listResult.data = [
      audioDoc({ id: 'id1', title: 'A', sortOrder: 0, assetStorageKey: 'key-1' }),
      audioDoc({ id: 'id2', title: 'B', sortOrder: 1, assetStorageKey: 'key-2' }),
    ];
    hooksHarness.reorderMutate.mockImplementation(
      (_ids: unknown, opts?: { onError?: () => void }) => opts?.onError?.(),
    );
    renderSection();
    act(() => {
      dndHarness.onDragEnd?.({ active: { id: 'id2' }, over: { id: 'id1' } });
    });
    expect(screen.getByText(/Не удалось сохранить порядок/i)).toBeTruthy();
  });

  it('closes the delete dialog on exercise switch so no cross-exercise DELETE is possible', async () => {
    hooksHarness.listResult.data = [audioDoc()];
    const view = renderSection({ exerciseId: 7 });
    fireEvent.click(screen.getByLabelText('Удалить аудио 1'));
    expect(screen.getByText(/Вы уверены, что хотите удалить аудио/i)).toBeTruthy();

    view.rerender(<ExerciseAudioSection exerciseId={8} canView canEdit />);

    // MUI unmounts dialog children after the exit transition (async).
    await waitFor(() =>
      expect(screen.queryByText(/Вы уверены, что хотите удалить аудио/i)).toBeNull(),
    );
    expect(hooksHarness.deleteMutate).not.toHaveBeenCalled();
  });

  it('resets rename draft and row error on exercise switch', () => {
    hooksHarness.listResult.data = [audioDoc()];
    const view = renderSection({ exerciseId: 7 });
    fireEvent.click(screen.getByLabelText('Переименовать аудио 1'));
    fireEvent.change(screen.getByPlaceholderText('Название записи'), { target: { value: '   ' } });
    fireEvent.click(screen.getByText('OK'));
    expect(screen.getByText(/не должно быть пустым/i)).toBeTruthy();

    view.rerender(<ExerciseAudioSection exerciseId={8} canView canEdit />);

    expect(screen.queryByPlaceholderText('Название записи')).toBeNull();
    expect(screen.queryByText(/не должно быть пустым/i)).toBeNull();
    expect(hooksHarness.renameMutate).not.toHaveBeenCalled();
  });

  it('clears the upload error on exercise switch', () => {
    hooksHarness.listResult.data = [];
    const view = renderSection({ exerciseId: 7 });
    const input = view.container.querySelectorAll('input[type="file"]')[0];
    fireEvent.change(input, { target: { files: [audioFile('notes.txt')] } });
    expect(screen.getByText(/должен быть аудио/i)).toBeTruthy();

    view.rerender(<ExerciseAudioSection exerciseId={8} canView canEdit />);

    expect(screen.queryByText(/должен быть аудио/i)).toBeNull();
    expect(hooksHarness.createMutate).not.toHaveBeenCalled();
  });

  function availableAsset(
    overrides: Partial<{
      assetStorageKey: string;
      title: string;
      sizeBytes: number;
      mimeType: string;
      alreadyAttached: boolean;
    }> = {},
  ) {
    return {
      assetStorageKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      title: 'Лекция.mp3',
      sizeBytes: 2048,
      mimeType: 'audio/mpeg',
      alreadyAttached: false,
      ...overrides,
    };
  }

  function openAttachDialog() {
    fireEvent.click(screen.getByLabelText('Привязать существующий аудиоресурс'));
  }

  it('attaches the selected asset from the picker with optional title', async () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.availableResult.data = [availableAsset()];
    hooksHarness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
    renderSection();
    openAttachDialog();
    fireEvent.click(screen.getByTestId('attach-asset-row-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
    fireEvent.change(screen.getByLabelText(/Название/), { target: { value: 'Дубль' } });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));
    expect(hooksHarness.attachMutate).toHaveBeenCalledWith(
      { assetStorageKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', title: 'Дубль' },
      expect.anything(),
    );
    // Dialog closes on success (children unmount after the exit transition).
    await waitFor(() =>
      expect(screen.queryByText('Привязать существующий аудиоресурс')).toBeNull(),
    );
  });

  it('requires a selection before attach and blocks submit while pending', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [availableAsset()];
    const view = renderSection();
    openAttachDialog();
    const confirm = () => screen.getByRole('button', { name: 'Привязать' });
    expect(confirm()).toBeDisabled();

    fireEvent.click(screen.getByTestId('attach-asset-row-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
    expect(confirm()).not.toBeDisabled();

    hooksHarness.attachState.isPending = true;
    view.rerender(<ExerciseAudioSection exerciseId={7} canView canEdit />);
    expect(screen.getByRole('button', { name: 'Привязка…' })).toBeDisabled();
    expect(hooksHarness.attachMutate).not.toHaveBeenCalled();
  });

  it('shows an empty picker state and a no-results state with clear search', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [];
    renderSection();
    openAttachDialog();
    expect(screen.getByText(/Нет доступных аудиоресурсов/i)).toBeTruthy();

    hooksHarness.availableResult.data = [];
    fireEvent.change(screen.getByLabelText('Поиск по названию'), { target: { value: 'zzz' } });
    expect(screen.getByText(/Ничего не найдено/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Очистить поиск'));
    expect((screen.getByLabelText('Поиск по названию') as HTMLInputElement).value).toBe('');
  });

  it('marks already-attached assets without blocking re-attach', async () => {
    hooksHarness.listResult.data = [audioDoc()];
    hooksHarness.availableResult.data = [availableAsset({ alreadyAttached: true })];
    hooksHarness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
    renderSection();
    openAttachDialog();
    expect(screen.getByText('Уже привязано')).toBeTruthy();
    fireEvent.click(screen.getByTestId('attach-asset-row-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));
    expect(hooksHarness.attachMutate).toHaveBeenCalledWith(
      { assetStorageKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', title: null },
      expect.anything(),
    );
    await waitFor(() =>
      expect(screen.queryByText('Привязать существующий аудиоресурс')).toBeNull(),
    );
  });

  it('surfaces a picker load error with retry', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.isError = true;
    hooksHarness.availableResult.error = new Error('network');
    renderSection();
    openAttachDialog();
    expect(screen.getByText(/Не удалось загрузить доступные аудиоресурсы/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Повторить'));
    expect(hooksHarness.availableResult.refetch).toHaveBeenCalled();
  });

  it('keeps the manual UUID path as a secondary action', async () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [availableAsset()];
    hooksHarness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
    renderSection();
    openAttachDialog();
    fireEvent.click(screen.getByText('Указать UUID вручную'));
    fireEvent.change(screen.getByLabelText('Ключ ресурса'), {
      target: { value: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));
    expect(hooksHarness.attachMutate).toHaveBeenCalledWith(
      { assetStorageKey: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', title: null },
      expect.anything(),
    );
    await waitFor(() =>
      expect(screen.queryByText('Привязать существующий аудиоресурс')).toBeNull(),
    );
  });

  it('rejects a malformed storage key in the manual path without calling the API', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [];
    renderSection();
    openAttachDialog();
    fireEvent.click(screen.getByText('Указать UUID вручную'));
    fireEvent.change(screen.getByLabelText('Ключ ресурса'), { target: { value: 'not-a-uuid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));
    expect(hooksHarness.attachMutate).not.toHaveBeenCalled();
    expect(screen.getByText(/Укажите ключ ресурса/i)).toBeTruthy();
  });

  it('surfaces an attach failure and keeps the dialog open', () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [availableAsset()];
    hooksHarness.attachMutate.mockImplementation(
      (_payload: unknown, opts?: { onError?: (e: Error) => void }) => {
        opts?.onError?.(new Error('Forbidden'));
      },
    );
    renderSection();
    openAttachDialog();
    fireEvent.click(screen.getByTestId('attach-asset-row-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));
    expect(screen.getByText(/Не удалось привязать ресурс/i)).toBeTruthy();
    expect(screen.getByText('Привязать существующий аудиоресурс')).toBeTruthy();
  });

  it('resets the attach dialog on exercise switch', async () => {
    hooksHarness.listResult.data = [];
    hooksHarness.availableResult.data = [availableAsset()];
    const view = renderSection({ exerciseId: 7 });
    openAttachDialog();
    fireEvent.click(screen.getByTestId('attach-asset-row-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
    expect(screen.getByRole('button', { name: 'Привязать' })).not.toBeDisabled();

    view.rerender(<ExerciseAudioSection exerciseId={8} canView canEdit />);

    await waitFor(() =>
      expect(screen.queryByText('Привязать существующий аудиоресурс')).toBeNull(),
    );
    expect(hooksHarness.attachMutate).not.toHaveBeenCalled();
  });

  it('collapses and expands an audio player while keeping the compact title row', () => {
    hooksHarness.listResult.data = [audioDoc({ id: 'sen_001', title: 'sen_001.mp3' })];
    renderSection();

    const toggle = screen.getByTestId('exercise-audio-collapse-sen_001');
    const expandedPanel = screen.getByTestId('exercise-audio-player-panel-sen_001');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-label', 'Свернуть плеер');
    expect(expandedPanel).not.toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('exercise-audio-mini-play-sen_001')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-label', 'Развернуть плеер');
    // The full player stays mounted but hidden; the compact mini-player is visible.
    expect(screen.getByTestId('exercise-audio-full-player-sen_001')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-sen_001')).toBeVisible();
    expect(screen.getByTestId('exercise-audio-mini-play-sen_001')).toBeTruthy();
    expect(screen.getByText('sen_001.mp3')).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-label', 'Свернуть плеер');
    expect(screen.getByTestId('exercise-audio-player-panel-sen_001')).not.toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('exercise-audio-mini-play-sen_001')).toBeNull();
  });

  it('keeps collapse state independent for each audio item', () => {
    hooksHarness.listResult.data = [
      audioDoc({ id: 'a', title: 'sen_001.mp3', sortOrder: 0, assetStorageKey: 'key-a' }),
      audioDoc({ id: 'b', title: 'sen_002.mp3', sortOrder: 1, assetStorageKey: 'key-b' }),
    ];
    renderSection();

    const toggleA = screen.getByTestId('exercise-audio-collapse-a');
    const toggleB = screen.getByTestId('exercise-audio-collapse-b');

    fireEvent.click(toggleA);
    expect(toggleA).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('exercise-audio-full-player-a')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-a')).toBeVisible();
    expect(screen.queryByTestId('exercise-audio-mini-play-a')).toBeTruthy();

    expect(toggleB).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-b')).not.toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('exercise-audio-mini-play-b')).toBeNull();

    fireEvent.click(toggleB);
    fireEvent.click(toggleA);
    expect(toggleA).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-a')).not.toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('exercise-audio-mini-play-a')).toBeNull();
    expect(toggleB).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('exercise-audio-full-player-b')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-b')).toBeVisible();
  });

  it('shows a mini player whose play/pause and seek controls drive the shared handle', () => {
    const handle = createPlaybackHandle({ currentTime: 30, duration: 120, status: 'paused' });
    hooksHarness.playbackHandles.set('key-a', handle);
    hooksHarness.listResult.data = [
      audioDoc({ id: 'sen_001', title: 'sen_001.mp3', assetStorageKey: 'key-a' }),
    ];
    renderSection();

    fireEvent.click(screen.getByTestId('exercise-audio-collapse-sen_001'));

    // Visible compact controls with live snapshot values.
    expect(screen.getByTestId('exercise-audio-player-panel-sen_001')).toBeVisible();
    const playButton = screen.getByLabelText('Воспроизвести');
    const slider = screen.getByRole('slider');
    expect(playButton).toBeTruthy();
    expect(slider).toBeTruthy();
    expect(screen.getByText('0:30 / 2:00')).toBeTruthy();
    expect((slider as HTMLInputElement).value).toBe('30');

    // Play -> same handle; the mocked transport switches the snapshot to playing.
    fireEvent.click(playButton);
    expect(handle.play).toHaveBeenCalledTimes(1);
    const pauseButton = screen.getByLabelText('Пауза');
    fireEvent.click(pauseButton);
    expect(handle.pause).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Воспроизвести')).toBeTruthy();

    // Seek -> handle.seekToSeconds (absolute seconds from the actual interface).
    fireEvent.change(screen.getByRole('slider'), { target: { value: '75' } });
    expect(handle.seekToSeconds).toHaveBeenCalledWith(75);
    expect(screen.getByText('1:15 / 2:00')).toBeTruthy();
  });

  it('drives each mini player through its own handle when multiple audios exist', () => {
    const handleA = createPlaybackHandle({ currentTime: 10, duration: 100, status: 'paused' });
    const handleB = createPlaybackHandle({ currentTime: 20, duration: 200, status: 'paused' });
    hooksHarness.playbackHandles.set('key-a', handleA);
    hooksHarness.playbackHandles.set('key-b', handleB);
    hooksHarness.listResult.data = [
      audioDoc({ id: 'a', title: 'sen_001.mp3', sortOrder: 0, assetStorageKey: 'key-a' }),
      audioDoc({ id: 'b', title: 'sen_002.mp3', sortOrder: 1, assetStorageKey: 'key-b' }),
    ];
    renderSection();

    fireEvent.click(screen.getByTestId('exercise-audio-collapse-a'));
    fireEvent.click(screen.getByTestId('exercise-audio-collapse-b'));

    const miniA = screen.getByTestId('exercise-audio-player-panel-a');
    const miniB = screen.getByTestId('exercise-audio-player-panel-b');
    expect(within(miniA).getByText('0:10 / 1:40')).toBeTruthy();
    expect(within(miniB).getByText('0:20 / 3:20')).toBeTruthy();

    fireEvent.click(within(miniA).getByLabelText('Воспроизвести'));
    expect(handleA.play).toHaveBeenCalledTimes(1);
    expect(handleB.play).not.toHaveBeenCalled();

    fireEvent.change(within(miniB).getByRole('slider'), { target: { value: '90' } });
    expect(handleB.seekToSeconds).toHaveBeenCalledWith(90);
    expect(handleA.seekToSeconds).not.toHaveBeenCalled();
  });

  it('resets collapse state when the exercise changes', () => {
    hooksHarness.listResult.data = [audioDoc({ id: 'a' })];
    const view = renderSection({ exerciseId: 7 });
    fireEvent.click(screen.getByTestId('exercise-audio-collapse-a'));
    expect(screen.getByTestId('exercise-audio-collapse-a')).toHaveAttribute('aria-expanded', 'false');

    view.rerender(<ExerciseAudioSection exerciseId={8} canView canEdit />);
    expect(screen.getByTestId('exercise-audio-collapse-a')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('exercise-audio-player-panel-a')).not.toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('exercise-audio-mini-play-a')).toBeNull();
  });

});
