import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExerciseAudioPlaybackPanel } from './ExerciseAudioPlaybackPanel';
import type { ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';

/**
 * Read-only ученическая панель аудио интерактивного PDF.
 *
 * Контракт: только список аудио текущего упражнения (порядок сервера),
 * существующий `SchoolPointAudioPlayer`, student-safe endpoint. Никаких
 * авторских контролов (DnD, переименование, замена, удаление), никакого
 * второго плеера/транспорта. Пустой список → `null` (layout PDF нетронут).
 * Никогда не касается `FillValuesMap` / `buildSubmitAnswers`.
 */

const hooksHarness = vi.hoisted(() => ({
  listResult: {
    data: undefined as ExerciseAudioDocumentDto[] | undefined,
    isLoading: false,
    isError: false,
    error: null as unknown,
  },
}));

vi.mock('../hooks/useExerciseAudioDocuments', () => ({
  useStudentExerciseAudioDocuments: () => ({ ...hooksHarness.listResult }),
}));

const playerHarness = vi.hoisted(() => ({
  rendered: [] as Array<{ assetUuid: string; bridge: unknown }>,
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({
    assetUuid,
    onPlaybackHandleChange,
  }: {
    assetUuid: string;
    onPlaybackHandleChange?: (handle: unknown) => void;
  }) => {
    playerHarness.rendered.push({ assetUuid, bridge: onPlaybackHandleChange });
    return <div data-testid={`playback-player-${assetUuid}`}>player {assetUuid}</div>;
  },
}));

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

describe('ExerciseAudioPlaybackPanel — read-only ученическая панель', () => {
  beforeEach(() => {
    hooksHarness.listResult = { data: undefined, isLoading: false, isError: false, error: null };
    playerHarness.rendered = [];
    vi.clearAllMocks();
  });

  it('пустой список → null, layout PDF нетронут', () => {
    hooksHarness.listResult = { data: [], isLoading: false, isError: false, error: null };
    const { container } = render(<ExerciseAudioPlaybackPanel exerciseId={7} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('exercise-audio-playback-panel')).toBeNull();
  });

  it('рендерит треки в порядке сервера через общий плеер', () => {
    hooksHarness.listResult = {
      data: [
        audioDoc({ id: 'b', title: 'Вторая', sortOrder: 1, assetStorageKey: '22222222-2222-4222-8222-222222222222' }),
        audioDoc({ id: 'a', title: 'Первая', sortOrder: 0, assetStorageKey: '11111111-1111-4111-8111-111111111111' }),
      ],
      isLoading: false,
      isError: false,
      error: null,
    };
    render(<ExerciseAudioPlaybackPanel exerciseId={7} />);

    const rows = screen.getAllByTestId(/exercise-audio-playback-row-/);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Первая');
    expect(rows[1]).toHaveTextContent('Вторая');
    expect(playerHarness.rendered.map((p) => p.assetUuid)).toEqual([
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ]);
    // Каждый плеер получает bridge для single-playback координатора.
    expect(playerHarness.rendered.every((p) => typeof p.bridge === 'function')).toBe(true);
  });

  it('нет авторских контролов: rename/replace/delete/attach отсутствуют', () => {
    hooksHarness.listResult = { data: [audioDoc()], isLoading: false, isError: false, error: null };
    render(<ExerciseAudioPlaybackPanel exerciseId={7} />);

    expect(screen.queryByRole('button', { name: /переименовать/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /удалить/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /привязать/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /добавить аудио/i })).toBeNull();
  });

  it('загрузка — skeleton, ошибка — alert без падения панели', () => {
    hooksHarness.listResult = { data: undefined, isLoading: true, isError: false, error: null };
    const { rerender } = render(<ExerciseAudioPlaybackPanel exerciseId={7} />);
    expect(screen.getByTestId('exercise-audio-playback-panel')).toBeInTheDocument();

    hooksHarness.listResult = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('forbidden'),
    };
    rerender(<ExerciseAudioPlaybackPanel exerciseId={7} />);
    expect(screen.getByText(/не удалось загрузить аудио/i)).toBeInTheDocument();
  });
});
