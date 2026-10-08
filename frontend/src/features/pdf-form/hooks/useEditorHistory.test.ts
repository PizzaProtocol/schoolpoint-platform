import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { useEditorHistory } from './useEditorHistory';
import type { PdfExerciseField } from '../model/types';

function textField(id: string, x: number): PdfExerciseField {
  return {
    id,
    name: id,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x, y: 10, width: 100, height: 24 },
    value: '',
    required: false,
    readOnly: false,
  };
}

const EMPTY = { fields: [], annotations: [] };

describe('useEditorHistory', () => {
  it('undo restores the previous snapshot through onRestore', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    act(() => {
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
    let restored: unknown;
    act(() => {
      restored = result.current.undo();
    });
    expect(restored).toEqual(EMPTY);
    expect(onRestore).toHaveBeenCalledWith(EMPTY);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
  });

  it('redo restores the undone snapshot', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    const next = { fields: [textField('f1', 10)], annotations: [] };
    act(() => {
      result.current.commit(next);
    });
    act(() => {
      result.current.undo();
    });
    onRestore.mockClear();
    act(() => {
      result.current.redo();
    });
    expect(onRestore).toHaveBeenCalledWith(next);
    expect(result.current.canRedo).toBe(false);
  });

  it('a new commit after undo clears the redo stack', () => {
    const { result } = renderHook(() => useEditorHistory(EMPTY, {}));
    act(() => {
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.canRedo).toBe(true);
    act(() => {
      result.current.commit({ fields: [textField('f2', 20)], annotations: [] });
    });
    expect(result.current.canRedo).toBe(false);
  });

  it('reset drops history and reseeds the base snapshot', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    act(() => {
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    const fresh = { fields: [textField('f9', 90)], annotations: [] };
    act(() => {
      result.current.reset(fresh);
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    act(() => {
      result.current.commit({ fields: [...fresh.fields, textField('f10', 100)], annotations: [] });
    });
    act(() => {
      result.current.undo();
    });
    expect(onRestore).toHaveBeenCalledWith(fresh);
  });

  it('identical commits are skipped (no no-op undo steps)', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    const next = { fields: [textField('f1', 10)], annotations: [] };
    act(() => {
      result.current.commit(next);
    });
    act(() => {
      // Same content, fresh objects (e.g. a field click without movement).
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    act(() => {
      result.current.undo();
    });
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore).toHaveBeenCalledWith(EMPTY);
    expect(result.current.canUndo).toBe(false);
  });

  it('Ctrl+Z / Ctrl+Shift+Z trigger undo/redo, inputs keep native behavior', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    const next = { fields: [textField('f1', 10)], annotations: [] };
    act(() => {
      result.current.commit(next);
    });
    onRestore.mockClear();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(onRestore).toHaveBeenCalledWith(EMPTY);
    fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(onRestore).toHaveBeenCalledWith(next);
  });

  it('hotkeys do nothing inside editable controls and when disabled', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { onRestore }));
    act(() => {
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    onRestore.mockClear();
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'z', ctrlKey: true });
    expect(onRestore).not.toHaveBeenCalled();
    input.remove();
  });

  it('disabled hook ignores hotkeys', () => {
    const onRestore = vi.fn();
    const { result } = renderHook(() => useEditorHistory(EMPTY, { enabled: false, onRestore }));
    act(() => {
      result.current.commit({ fields: [textField('f1', 10)], annotations: [] });
    });
    onRestore.mockClear();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(onRestore).not.toHaveBeenCalled();
    // Buttons still work when called directly.
    act(() => {
      result.current.undo();
    });
    expect(onRestore).toHaveBeenCalledWith(EMPTY);
  });
});
