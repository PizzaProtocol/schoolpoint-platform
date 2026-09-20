import { useEffect, useRef, useState, useCallback } from 'react';
import { useTaskEditorStore } from '../model/editorStore';
import type { EditorTool } from '../../../shared/editor/toolbar/EditorToolbar';

interface UseCanvasHotkeysOptions {
  toolMode: EditorTool;
  setEditorTool: (mode: EditorTool) => void;
}

export function useCanvasHotkeys({
  toolMode,
  setEditorTool,
}: UseCanvasHotkeysOptions) {
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const previousToolRef = useRef<EditorTool>(toolMode);
  const toolSwitchedDuringSpaceRef = useRef(false);

  const deleteNode = useTaskEditorStore((s) => s.deleteNode);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);
  const clearSelection = useTaskEditorStore((s) => s.clearSelection);
  const selectAll = useTaskEditorStore((s) => s.selectAll);
  const focusedNodeId = useTaskEditorStore((s) => s.focusedNodeId);

  // Stable reference to the latest setEditorTool for the event listener.
  const setEditorToolRef = useRef(setEditorTool);
  useEffect(() => {
    setEditorToolRef.current = setEditorTool;
  }, [setEditorTool]);

  const handleToolSwitch = useCallback((mode: EditorTool) => {
    if (isSpacePressed) {
      toolSwitchedDuringSpaceRef.current = true;
    }
    setEditorToolRef.current(mode);
  }, [isSpacePressed]);

  useEffect(() => {
    const isActivelyEditingText = (): boolean => {
      if (focusedNodeId !== null) return true;
      const activeEl = document.activeElement as HTMLElement | null;
      if (!activeEl) return false;
      if (activeEl.isContentEditable) return true;
      const tagName = activeEl.tagName.toLowerCase();
      return tagName === 'input' || tagName === 'textarea';
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl combos
      if (isCmdOrCtrl) {
        if (e.code === 'KeyA') {
          if (!isActivelyEditingText()) {
            e.preventDefault();
            e.stopPropagation();
            selectAll();
            return;
          }
        }
        if (e.code === 'KeyZ' || e.code === 'KeyY') {
          // Text Edit Guard: while editing text (focused node / input /
          // textarea / contenteditable) let the browser run its NATIVE
          // inline undo/redo — do not hijack Cmd/Ctrl+Z here. Document-level
          // undo/redo only fires when the canvas owns the focus.
          if (isActivelyEditingText()) return;
          const state = useTaskEditorStore.getState();
          if (!state.readOnly) {
            if (e.shiftKey || e.code === 'KeyY') state.redo();
            else state.undo();
          }
          e.preventDefault();
          return;
        }
        return;
      }

      // Single-key hotkeys blocked while editing text
      if (isActivelyEditingText()) return;

      // Space — temporary hand tool
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        previousToolRef.current = toolMode;
        toolSwitchedDuringSpaceRef.current = false;
        setIsSpacePressed(true);
        return;
      }

      // V — select tool
      if (e.code === 'KeyV') {
        e.preventDefault();
        setEditorToolRef.current('select');
        return;
      }

      // H — hand tool
      if (e.code === 'KeyH') {
        e.preventDefault();
        setEditorToolRef.current('hand');
        return;
      }

      // N — open add-block menu
      if (e.code === 'KeyN') {
        e.preventDefault();
        const addBtn = document.getElementById('task-add-block-button');
        if (addBtn) addBtn.click();
        return;
      }

      // Esc — reset
      if (e.code === 'Escape') {
        e.preventDefault();
        clearSelection();
        selectNode(null);
        selectAnswer(null);
        setEditorToolRef.current('select');
        return;
      }

      // Delete / Backspace — remove selected node(s)
      if (e.code === 'Delete' || e.code === 'Backspace') {
        const state = useTaskEditorStore.getState();
        if (state.readOnly) return;
        const ids = state.selectedNodeIds;
        if (ids.length > 0) {
          e.preventDefault();
          for (const nid of ids) {
            deleteNode(nid);
          }
        } else if (state.selectedNodeId) {
          e.preventDefault();
          deleteNode(state.selectedNodeId);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        // Restore previous tool unless user explicitly switched while Space was held
        if (!toolSwitchedDuringSpaceRef.current) {
          setEditorToolRef.current(previousToolRef.current);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
    };
  }, [toolMode, focusedNodeId, deleteNode, selectNode, selectAnswer, clearSelection, selectAll]);

  const activeEditorTool: EditorTool = isSpacePressed ? 'hand' : toolMode;

  return { activeEditorTool, isSpacePressed, handleToolSwitch };
}
