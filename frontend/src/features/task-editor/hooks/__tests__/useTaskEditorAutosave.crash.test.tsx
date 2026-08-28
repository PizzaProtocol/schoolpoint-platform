import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import React, { StrictMode } from 'react';
import { useTaskEditorAutosave } from '../useTaskEditorAutosave';
import { useTaskEditorStore } from '../../model/editorStore';

describe('useTaskEditorAutosave - crash regression', () => {
  beforeEach(() => {
    cleanup();
    useTaskEditorStore.getState().resetDocument('test');
  });

  it('should mount and re-render without getSnapshot null crash', () => {
    const { result, rerender } = renderHook(
      () => useTaskEditorAutosave(1, 1),
      { wrapper: ({ children }) => <StrictMode>{children}</StrictMode> }
    );

    expect(result.current).toBeDefined();
    expect(typeof result.current.flush).toBe('function');
    expect(typeof result.current.scheduleSave).toBe('function');
    expect(typeof result.current.discardChanges).toBe('function');

    rerender();
    rerender();
    rerender();

    expect(result.current).toBeDefined();
  });

  it('should not crash when store state changes between renders', () => {
    const { result, rerender } = renderHook(
      () => useTaskEditorAutosave(1, 1),
      { wrapper: ({ children }) => <StrictMode>{children}</StrictMode> }
    );

    act(() => {
      useTaskEditorStore.getState().setTitle('Updated');
    });

    rerender();

    expect(result.current).toBeDefined();
    expect(result.current.hasUnsavedChanges).toBe(true);
  });

  it('should handle rapid store mutations without hook order corruption', () => {
    const { result } = renderHook(
      () => useTaskEditorAutosave(1, 1),
      { wrapper: ({ children }) => <StrictMode>{children}</StrictMode> }
    );

    act(() => {
      useTaskEditorStore.getState().setTitle('Edit 1');
      useTaskEditorStore.getState().setSaveState('unsaved');
      useTaskEditorStore.getState().setTitle('Edit 2');
      useTaskEditorStore.getState().setSaveState('saving');
      useTaskEditorStore.getState().setSaveState('saved');
    });

    expect(result.current).toBeDefined();
  });
});
