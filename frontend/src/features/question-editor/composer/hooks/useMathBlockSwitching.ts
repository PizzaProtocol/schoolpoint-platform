/**
 * Custom hook for math block switching (active example, focused block).
 * Simplified from the monolithic QuestionComposer component:
 * - Removed zombie checks, uses functional updates
 * - Uses refs for async callbacks to avoid stale closures
 * Extracted from the monolithic QuestionComposer component.
 */

import { useState, useCallback, useRef, useEffect, type RefObject } from 'react';
import type { ContentBlock } from '@/features/content-studio/questions/types/Question';
import { mathExampleIndexOf } from '../utils/explanationSections';

interface UseMathBlockSwitchingOptions {
  contentBlocks: ContentBlock[];
  explanation: string;
  mathExampleExplanationsRef: RefObject<{
    commitPendingEdits: () => Promise<void>;
  } | null>;
}

export function useMathBlockSwitching({
  contentBlocks,
  explanation,
  mathExampleExplanationsRef,
}: UseMathBlockSwitchingOptions) {
  const [activeExampleId, setActiveExampleId] = useState<string | null>(null);
  const [focusedMathBlockId, setFocusedMathBlockId] = useState<string | null>(null);

  // Refs to avoid stale closures in async callbacks
  const activeExampleIdRef = useRef<string | null>(null);
  const explanationRef = useRef<string>(explanation);
  const contentBlocksRef = useRef<ContentBlock[]>(contentBlocks);
  const questionGenRef = useRef(0);
  const switchLockRef = useRef<Promise<void>>(Promise.resolve());

  // Keep refs in sync
  useEffect(() => {
    contentBlocksRef.current = contentBlocks;
  }, [contentBlocks]);

  useEffect(() => {
    explanationRef.current = explanation;
  }, [explanation]);

  useEffect(() => {
    activeExampleIdRef.current = activeExampleId;
  }, [activeExampleId]);

  /**
   * Synchronously sets only the selected example (state + ref).
   * Guarantees ref and state are always in sync. Does not touch focus.
   */
  const setActiveExample = useCallback((id: string | null) => {
    activeExampleIdRef.current = id;
    setActiveExampleId(id);
  }, []);

  /**
   * Synchronously sets only the focused math block. Does not touch selection.
   */
  const setFocusedMathBlock = useCallback((id: string | null) => {
    setFocusedMathBlockId(id);
  }, []);

  /**
   * Flushes pending edits for a block before switching away from it.
   * Commits any pending formula edits in the explanation editor.
   */
  const flushDraft = useCallback(async (blockId: string | null) => {
    if (blockId == null) return;
    const index = mathExampleIndexOf(contentBlocksRef.current, blockId);
    if (index == null) return;
    await mathExampleExplanationsRef.current?.commitPendingEdits();
    // explanationRef is already up-to-date via synchronous onExplanationChange callbacks
  }, [mathExampleExplanationsRef]);

  /**
   * Serialized switch: awaits previous switch, flushes draft of previous block,
   * then sets new activeExampleId. Returns a promise that resolves when the
   * entire switch sequence is complete.
   */
  const switchActiveExample = useCallback(async (newBlockId: string | null) => {
    // Capture generation BEFORE queuing — invalidates if question reloads while waiting
    const scheduledGen = questionGenRef.current;

    // Chain onto the lock: wait for any in-flight switch to complete
    const currentLock = switchLockRef.current;
    const nextLock = currentLock
      .catch(() => {}) // Prevent rejected promise from blocking the queue forever
      .then(async () => {
        // Zombie check #1: question reloaded while we waited in queue
        if (scheduledGen !== questionGenRef.current) return;

        // Read CURRENT active block from ref (not stale closure)
        const currentId = activeExampleIdRef.current;
        if (currentId !== null && currentId !== newBlockId) {
          try {
            await flushDraft(currentId);
          } catch (err) {
            // Zombie check: question reloaded during flushDraft error handling
            if (scheduledGen !== questionGenRef.current) return;
            console.error('[switchActiveExample] flushDraft failed:', err);
            return; // Abort switch — do NOT change activeExampleId
          }
        }

        // Zombie check #2: question reloaded during flushDraft
        if (scheduledGen !== questionGenRef.current) return;

        // Verify newBlockId still exists in current blocks (math blocks only)
        let finalId = newBlockId;
        if (finalId !== null) {
          const blocks = contentBlocksRef.current;
          const exists = blocks.some((b) => b.id === finalId && b.type === 'math');
          if (!exists) {
            // Fallback: pick first available math block
            const firstMath = blocks.find((b) => b.type === 'math');
            finalId = firstMath?.id ?? null;
          }
        }
        setActiveExample(finalId);
        setFocusedMathBlock(finalId);
      });

    switchLockRef.current = nextLock;
    return nextLock;
  }, [flushDraft, setActiveExample, setFocusedMathBlock]);

  /**
   * Resets switch queue and active example (called on new question load).
   */
  const resetSwitchQueue = useCallback(() => {
    questionGenRef.current += 1;
    switchLockRef.current = Promise.resolve();
    setActiveExample(null);
    setFocusedMathBlock(null);
  }, [setActiveExample, setFocusedMathBlock]);

  return {
    activeExampleId,
    focusedMathBlockId,
    switchActiveExample,
    setActiveExample,
    setFocusedMathBlock,
    resetSwitchQueue,
   flushDraft,
    activeExampleIdRef,
    explanationRef,
    contentBlocksRef,
    questionGenRef,
    switchLockRef,
  };
}