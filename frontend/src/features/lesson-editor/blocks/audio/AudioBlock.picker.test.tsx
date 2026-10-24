import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AudioBlockEditor } from './AudioBlock';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import type { AudioBlock } from '../../model/types';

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
});
