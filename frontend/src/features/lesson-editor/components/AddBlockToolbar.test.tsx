import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AddBlockToolbar, ENABLED_CANVAS_TYPES } from './AddBlockToolbar';
import { resetRegistry } from '../registry/blockRegistry';
import { registerAllBlocks } from '../registry';
import { useEditorStore } from '../model/editorStore';
import type { LessonBlockType } from '../model/types';

beforeEach(() => {
  resetRegistry();
  registerAllBlocks();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

/** Render the toolbar with a detached anchor so the menu is open (Task 5.3.1). */
function renderToolbar(onCreateBlock: (type: LessonBlockType) => void = vi.fn()) {
  const onClose = vi.fn();
  render(
    <AddBlockToolbar
      anchorEl={document.createElement('button')}
      onClose={onClose}
      onCreateBlock={onCreateBlock}
    />,
  );
  return { onClose };
}

describe('AddBlockToolbar', () => {
  it('marks TEXT, MATH and HEADING as the enabled canvas types', () => {
    expect(ENABLED_CANVAS_TYPES).toEqual(new Set(['TEXT', 'MATH', 'HEADING']));
  });

  it('no longer renders the old «Добавить» CTA and stays closed without an anchor', () => {
    render(<AddBlockToolbar anchorEl={null} onClose={vi.fn()} onCreateBlock={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Добавить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens the menu when anchorEl is provided', () => {
    renderToolbar();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('enables «Текст», «Математика» and «Заголовок» and disables every other palette type', () => {
    renderToolbar();
    const textItem = screen.getByRole('menuitem', { name: /Текст/ });
    expect(textItem.getAttribute('aria-disabled')).not.toBe('true');
    const mathItem = screen.getByRole('menuitem', { name: /Математика/ });
    expect(mathItem.getAttribute('aria-disabled')).not.toBe('true');
    const headingItem = screen.getByRole('menuitem', { name: /Заголовок/ });
    expect(headingItem.getAttribute('aria-disabled')).not.toBe('true');

    for (const label of ['Цитата', 'Важно', 'Разделитель', 'YouTube', 'Изображение', 'Файл']) {
      const item = screen.getByRole('menuitem', { name: new RegExp(label) });
      expect(item.getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('inserts a HEADING block into the canonical document on click', async () => {
    const user = userEvent.setup();
    renderToolbar((type) => useEditorStore.getState().insertBlockAt(type, 0));
    await user.click(screen.getByRole('menuitem', { name: /Заголовок/ }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('HEADING');
    expect(useEditorStore.getState().revision).toBe(1);
  });

  it('inserts a TEXT block into the canonical document on click', async () => {
    const user = userEvent.setup();
    renderToolbar((type) => useEditorStore.getState().insertBlockAt(type, 0));
    await user.click(screen.getByRole('menuitem', { name: /Текст/ }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('TEXT');
    expect(useEditorStore.getState().revision).toBe(1);
  });

  it('selecting a type calls onCreateBlock and closes the menu', async () => {
    const user = userEvent.setup();
    const onCreateBlock = vi.fn();
    const { onClose } = renderToolbar(onCreateBlock);
    await user.click(screen.getByRole('menuitem', { name: /Текст/ }));

    expect(onCreateBlock).toHaveBeenCalledWith('TEXT');
    expect(onClose).toHaveBeenCalled();
  });

  it('does not create a block when a disabled type is clicked', () => {
    const onCreateBlock = vi.fn();
    renderToolbar(onCreateBlock);
    const dividerItem = screen.getByRole('menuitem', { name: /Разделитель/ });
    fireEvent.click(dividerItem);

    expect(onCreateBlock).not.toHaveBeenCalled();
  });

  it('closing the menu calls onClose', () => {
    const { onClose } = renderToolbar();
    const backdrop = document.querySelector('.MuiBackdrop-root') as HTMLElement | null;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop as HTMLElement);

    expect(onClose).toHaveBeenCalled();
  });
});
