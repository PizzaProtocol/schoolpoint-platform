import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PdfComposerAudioStrip } from './PdfComposerAudioStrip';
import type { ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';

/**
 * Стрип аудиоплееров на странице PDF авторского композера.
 *
 * Контракт: только названия треков и плееры — отдельного заголовка нет,
 * действие «Управление» живёт в строке вкладок композера (не здесь).
 * Пусто/загрузка/нет прав/ошибка → `null` (никакой пустой или сломанной
 * панели на странице PDF; ошибка видна в полном виде на вкладке «Аудио»).
 * Никакого второго плеера/транспорта/endpoint.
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
  useStudentExerciseAudioDocuments: (exerciseId: number | null) => {
    if (exerciseId == null) {
      return { data: undefined, isLoading: false, isError: false, error: null };
    }
    return { ...hooksHarness.listResult };
  },
}));

vi.mock('./ExerciseAudioPlaybackPanel', () => ({
  ExerciseAudioPlaybackPanel: ({ exerciseId }: { exerciseId: number }) => (
    <div data-testid={`strip-panel-${exerciseId}`}>panel {exerciseId}</div>
  ),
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

describe('PdfComposerAudioStrip — плееры на странице PDF', () => {
  beforeEach(() => {
    hooksHarness.listResult = { data: undefined, isLoading: false, isError: false, error: null };
    vi.clearAllMocks();
  });

  it('пустой список → null, сломанной панели нет', () => {
    hooksHarness.listResult = { data: [], isLoading: false, isError: false, error: null };
    const { container } = render(<PdfComposerAudioStrip exerciseId={7} canView={true} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('pdf-composer-audio-strip')).toBeNull();
  });

  it('загрузка и отсутствие прав → null', () => {
    hooksHarness.listResult = { data: undefined, isLoading: true, isError: false, error: null };
    const { container, rerender } = render(<PdfComposerAudioStrip exerciseId={7} canView={true} />);
    expect(container.firstChild).toBeNull();

    hooksHarness.listResult = { data: [audioDoc()], isLoading: false, isError: false, error: null };
    rerender(<PdfComposerAudioStrip exerciseId={7} canView={false} />);
    expect(screen.queryByTestId('pdf-composer-audio-strip')).toBeNull();
  });

  it('треки есть → только панель того же упражнения, без заголовка и кнопки', () => {
    hooksHarness.listResult = { data: [audioDoc()], isLoading: false, isError: false, error: null };
    render(<PdfComposerAudioStrip exerciseId={7} canView={true} />);

    expect(screen.getByTestId('pdf-composer-audio-strip')).toBeInTheDocument();
    expect(screen.getByTestId('strip-panel-7')).toBeInTheDocument();
    expect(screen.queryByText('Аудио задания')).toBeNull();
    expect(screen.queryByRole('button', { name: /управлять аудиоматериалами/i })).toBeNull();
  });

  it('ошибка списка → null (полная ошибка видна на вкладке «Аудио»)', () => {
    hooksHarness.listResult = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('forbidden'),
    };
    const { container } = render(<PdfComposerAudioStrip exerciseId={7} canView={true} />);
    expect(container.firstChild).toBeNull();
  });
});
