import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InteractiveCardAudioHeader } from './InteractiveCardAudioHeader';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import { usePdfFullscreenStore } from '../../model/pdfFullscreenStore';
import type { QuestionReferenceBlock } from '../../model/types';
import { requestAudioPick } from '../../../../shared/editor/audioPickRequest';

vi.mock('./../../../../shared/audio/SchoolPointAudioPlayer', () => ({
  SchoolPointAudioPlayer: ({ assetUuid, title }: { assetUuid: string; title?: string }) => (
    <div data-testid="audio-player" data-asset-uuid={assetUuid}>
      {title ?? ''}
    </div>
  ),
}));

vi.mock('../audio/LessonAudioPicker', () => ({
  LessonAudioPicker: ({
    open,
    lessonId,
    onAttach,
    onClose,
  }: {
    open: boolean;
    lessonId: number;
    onClose: () => void;
    onAttach: (r: { assetStorageKey: string; title: string | null; assetUuid: string }) => void;
  }) =>
    open ? (
      <div data-testid="audio-picker" role="dialog" aria-label="Выбрать существующее аудио" data-lesson-id={lessonId}>
        <button
          type="button"
          onClick={() =>
            onAttach({
              assetStorageKey: 'source-key',
              title: 'sen_001.mp3',
              assetUuid: '22222222-2222-2222-2222-222222222222',
            })
          }
        >
          Привязать
        </button>
        <button type="button" onClick={onClose}>
          Отмена
        </button>
      </div>
    ) : null,
}));

const CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 5,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function makeBlock(overrides: Partial<QuestionReferenceBlock['data']> = {}): QuestionReferenceBlock {
  return {
    id: 'qr-1',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 1, questionId: 'q-1', ...overrides },
  } as QuestionReferenceBlock;
}

function renderHeader(block: QuestionReferenceBlock, options: { readOnly?: boolean; withContext?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const tree = (
    <QueryClientProvider client={client}>
      <InteractiveCardAudioHeader block={block} readOnly={options.readOnly} />
    </QueryClientProvider>
  );
  return render(
    options.withContext === false ? tree : (
      <LessonEditorContext.Provider value={CONTEXT}>{tree}</LessonEditorContext.Provider>
    ),
  );
}

beforeEach(() => {
  useEditorStore.getState().setDocument({
    schemaVersion: 1,
    blocks: [makeBlock()],
  }, { force: true });
  useEditorStore.getState().setReadOnly(false);
  usePdfFullscreenStore.getState().updateAudio({ audioAssetId: null, audioTitle: null });
});

describe('InteractiveCardAudioHeader', () => {
  it('picks existing audio, commits lesson-owned UUID to block data and renders the player', async () => {
    renderHeader(makeBlock());
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    const picker = await screen.findByTestId('audio-picker');
    expect(picker).toHaveAttribute('data-lesson-id', '5');
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    await waitFor(() => {
      const stored = useEditorStore.getState().document.blocks.find((b) => b.id === 'qr-1') as QuestionReferenceBlock;
      expect(stored.data.audioAssetId).toBe('22222222-2222-2222-2222-222222222222');
      expect(stored.data.audioTitle).toBe('sen_001.mp3');
    });
    expect(screen.getByTestId('audio-player')).toHaveAttribute(
      'data-asset-uuid',
      '22222222-2222-2222-2222-222222222222',
    );
    expect(screen.queryByTestId('audio-picker')).toBeNull();
  });

  it('opens the picker from the shared toolbar audio request channel', async () => {
    renderHeader(makeBlock());
    act(() => {
      requestAudioPick('qr-1', 'existing');
    });
    expect(await screen.findByTestId('audio-picker')).toBeInTheDocument();
  });

  it('is playback-only in read-only mode and preview (no editor context)', () => {
    const block = makeBlock({
      audioAssetId: '11111111-1111-1111-1111-111111111111',
      audioTitle: 'Track',
    });
    renderHeader(block, { withContext: false });
    expect(screen.getByTestId('audio-player')).toHaveAttribute(
      'data-asset-uuid',
      '11111111-1111-1111-1111-111111111111',
    );
    expect(screen.queryByRole('button', { name: /Выбрать существующее аудио/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Загрузить с компьютера/i })).toBeNull();
  });

  it('syncs attach and remove into the fullscreen audio store', async () => {
    renderHeader(makeBlock());
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    await screen.findByTestId('audio-picker');
    fireEvent.click(screen.getByRole('button', { name: 'Привязать' }));

    await waitFor(() => {
      expect(usePdfFullscreenStore.getState().audioAssetId).toBe(
        '22222222-2222-2222-2222-222222222222',
      );
      expect(usePdfFullscreenStore.getState().audioTitle).toBe('sen_001.mp3');
    });

    fireEvent.click(screen.getByRole('button', { name: /Действия с аудио/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Удалить аудио/i }));
    await waitFor(() => {
      expect(usePdfFullscreenStore.getState().audioAssetId).toBeNull();
      expect(usePdfFullscreenStore.getState().audioTitle).toBeNull();
    });
  });
});
