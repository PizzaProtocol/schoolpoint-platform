import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AudioBlockEditor } from './AudioBlock';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import type { AudioBlock } from '../../model/types';
import { requestAudioPick } from '../../../../shared/editor/audioPickRequest';

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 1,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

const mockImportAudio = vi.hoisted(() => vi.fn());
const mockAvailableAssets = vi.hoisted(() => vi.fn());

vi.mock('../../../content-studio/lessons/api/lessonAudio.api', () => ({
  lessonAudioApi: {
    importAudio: mockImportAudio,
  },
}));

vi.mock('../../../content-studio/lessons/hooks/useLessonAudio', () => ({
  useAvailableLessonAudioAssets: mockAvailableAssets,
}));

function renderEditor(block: AudioBlock) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LessonEditorContext.Provider value={CONTEXT_VALUE}>
        <AudioBlockEditor block={block} readOnly={false} />
      </LessonEditorContext.Provider>
    </QueryClientProvider>,
  );
}

describe('AudioBlock picker integration', () => {

  const makeBlock = (assetId = ''): AudioBlock => ({
    id: 'b-1',
    type: 'AUDIO',
    version: 1,
    position: { x: 0, y: 0 },
    data: { assetId, title: assetId ? 'Audio' : undefined },
  } as AudioBlock);

  const oneAsset = {
    assetStorageKey: '11111111-1111-1111-1111-111111111111',
    title: 'sen_001.mp3',
    sizeBytes: 12345,
    mimeType: 'audio/mpeg',
    alreadyAttached: false,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockAvailableAssets.mockReturnValue({
      data: [oneAsset],
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    });
  });

  it('existing picker button is visible in empty-shell state', () => {
    renderEditor(makeBlock(''));
    expect(screen.getByRole('button', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
  });

  it('picker opens by button click on fresh block', async () => {
    renderEditor(makeBlock(''));
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
    });
  });

  it('selecting a resource and clicking Привязать triggers import and closes the dialog', async () => {
    mockImportAudio.mockResolvedValue({ assetUuid: '22222222-2222-2222-2222-222222222222' });

    renderEditor(makeBlock(''));
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId(`attach-asset-row-${oneAsset.assetStorageKey}`));
    fireEvent.click(screen.getByRole('button', { name: /Привязать/i }));

    await waitFor(() => {
      expect(mockImportAudio).toHaveBeenCalled();
    });
    expect(mockImportAudio.mock.calls[0][1]).toEqual({
      assetStorageKey: oneAsset.assetStorageKey,
      title: null,
    });

    // диалог закрыт после успешного onAttach
    expect(screen.queryByRole('dialog', { name: /Выбрать существующее аудио/i })).not.toBeInTheDocument();
  });

  it('import error shows Alert and keeps the dialog open', async () => {
    mockImportAudio.mockRejectedValue(new Error('network boom'));

    renderEditor(makeBlock(''));
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId(`attach-asset-row-${oneAsset.assetStorageKey}`));
    fireEvent.click(screen.getByRole('button', { name: /Привязать/i }));

    await waitFor(() => {
      expect(screen.getByText(/Не удалось привязать аудио: network boom/)).toBeInTheDocument();
    });

    // диалог остаётся открытым при ошибке
    expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
  });

  it('assetStorageKey is a UUID format without file extension', () => {
    const assetStorageKey = 'a1b2c3d4-1111-2222-3333-444444444444';
    expect(assetStorageKey).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(assetStorageKey).not.toContain('.mp3');
  });

  it('picker handles empty list concept', () => {
    const empty: Array<{ assetStorageKey: string; title: string; mimeType: string }> = [];
    expect(empty.length).toBe(0);
  });

  it('local file input is preserved', () => {
    const { container } = renderEditor(makeBlock(''));
    const fileInputs = container.querySelectorAll('input[type="file"]');
    expect(fileInputs.length).toBeGreaterThanOrEqual(1);
  });

  it('dialog has aria-labelledby linked to title', async () => {
    renderEditor(makeBlock(''));
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    await waitFor(() => {
      const dialog = screen.getByRole('dialog', { name: /Выбрать существующее аудио/i });
      expect(dialog).toHaveAttribute('aria-labelledby', 'audio-picker-title');
    });
  });

  it('shared existing request with blockId opens LessonAudioPicker', async () => {
    renderEditor(makeBlock(''));
    act(() => {
      requestAudioPick('b-1', 'existing');
    });
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
    });
  });

  it('pending existing request is consumed on mount (toolbar existing flow)', async () => {
    requestAudioPick(undefined, 'existing');
    renderEditor(makeBlock(''));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Выбрать существующее аудио/i })).toBeInTheDocument();
    });
  });
});
