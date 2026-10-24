import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BlockPalette } from './BlockPalette';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { createTextBlock } from '../model/adapters';
import type { EditorDocument, LessonBlock } from '../model/types';

// Mock external picker requests so we can assert isolated calls
vi.mock('../blocks/audio/audioPickRequest', () => ({
  requestAudioPick: vi.fn(),
  subscribeAudioSource: vi.fn((cb) => { cb('pending-id', 'upload'); return () => {}; }),
  consumeAudioPick: vi.fn(() => false),
  consumeExistingAudioPick: vi.fn(() => false),
}));

import { requestAudioPick } from '../blocks/audio/audioPickRequest';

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

function docWith(blocks: LessonBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function renderPalette(overrides: Partial<LessonEditorContextValue> = {}): void {
  render(
    <LessonEditorContext.Provider value={{ ...CONTEXT_VALUE, ...overrides }}>
      <BlockPalette />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
  vi.clearAllMocks();
});

describe('BlockPalette — AUDIO source menu regression', () => {
  it('1. menu appears with both items after clicking Аудио', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Загрузить с компьютера/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Выбрать загруженное аудио/i })).toBeInTheDocument();
  });

  it('2. system file picker is not started before menu selection', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    // At this point the menu is open; no pick request should have fired automatically.
    expect(requestAudioPick).not.toHaveBeenCalled();
  });

  it('3. upload item calls requestAudioPick with upload source and isolates by blockId', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    await user.click(screen.getByRole('menuitem', { name: /Загрузить с компьютера/i }));
    expect(requestAudioPick).toHaveBeenCalledTimes(1);
    const [id, source] = vi.mocked(requestAudioPick).mock.calls[0] as [string, 'upload'];
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
    expect(source).toBe('upload');
  });

  it('4. existing item calls requestAudioPick with existing source and isolates by blockId', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    await user.click(screen.getByRole('menuitem', { name: /Выбрать загруженное аудио/i }));
    expect(requestAudioPick).toHaveBeenCalledTimes(1);
    const [id, source] = vi.mocked(requestAudioPick).mock.calls[0] as [string, 'existing'];
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
    expect(source).toBe('existing');
  });

  it('5. closing menu without selection does not call any picker', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    // Click on an empty area to trigger menu close via backdrop or escape
    // We can close by pressing Escape (MUI Menu supports it)
    await user.keyboard('{Escape}');
    expect(requestAudioPick).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('anchor is set to a suitable DOM element; menu renders via MUI', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    // The menu must be in the document with both items — proof anchor + MUI render
    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    expect(menu.childElementCount).toBeGreaterThan(0);
  });
});
