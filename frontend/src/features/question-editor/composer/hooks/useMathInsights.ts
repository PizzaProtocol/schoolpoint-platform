/**
 * Custom hook for math insights (computed results display).
 * Memoizes math items for the right column display.
 * Extracted from the monolithic QuestionComposer component.
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import type { MathAnalysis } from '@/features/lesson-editor/model/math/mathEngine';
import type { ContentBlock } from '@/features/content-studio/questions/types/Question';
import type { MathInsightItem } from '../types';
import { hasStepsFor } from '@/features/lesson-editor/model/math/mathAnswerView';
import { clearUnavailableExampleSections } from '../utils/explanationSections';
import { mathExampleIndexOf } from '../utils/explanationSections';
import { setExampleSection } from '../utils/explanationSections';

interface UseMathInsightsOptions {
  contentBlocks: ContentBlock[];
  setExplanation: React.Dispatch<React.SetStateAction<string>>;
  explanationRef: React.MutableRefObject<string>;
}

export function useMathInsights({
  contentBlocks,
  setExplanation,
  explanationRef,
}: UseMathInsightsOptions) {
  const [mathInsights, setMathInsights] = useState<
    Record<string, { analysis: MathAnalysis; anchored: boolean }>
  >({});

  /**
   * Handles math analysis changes from BlockEditor components.
   * Lifts evaluation to parent for right-column display only.
   * The `=`-gate/stepping stays owned by the hook in BlockEditor;
   * unmount clears the entry so a removed block never leaves a stale result.
   */
  const handleMathAnalysisChange = useCallback(
    (blockId: string, info: { analysis: MathAnalysis; anchored: boolean } | null) => {
      setMathInsights((prev) => {
        if (info == null) {
          if (!(blockId in prev)) return prev;
          const next = { ...prev };
          delete next[blockId];
          return next;
        }
        const current = prev[blockId];
        if (current?.analysis === info.analysis && current.anchored === info.anchored) return prev;
        return { ...prev, [blockId]: info };
      });
    },
    []
  );

  /**
   * Handles math evaluation reset from the `=`-gate in BlockEditor.
   * Drops the matching per-example explanation section in the same tick.
   */
  const handleMathEvaluationReset = useCallback((blockId: string) => {
    const index = mathExampleIndexOf(contentBlocks, blockId);
    // Unknown block (already removed from canvas) → nothing is bound
    if (index == null) return;
    const next = setExampleSection(explanationRef.current, index, '');
    if (next !== explanationRef.current) {
      explanationRef.current = next;
      setExplanation(next);
    }
  }, [contentBlocks, explanationRef, setExplanation]);

  /**
   * Memoized math items for right-column display.
   * Only blocks that still exist on the canvas, in canvas order.
   * Stale insights (edited-away ids) can never leak upstairs.
   */
  const mathItems: MathInsightItem[] = useMemo(() => {
    const result: MathInsightItem[] = [];
    let index = 0;
    for (const b of contentBlocks) {
      if (b.type !== 'math') continue;
      index += 1;
      const insight = mathInsights[b.id];
      if (insight == null) continue;
      result.push({ blockId: b.id, index, analysis: insight.analysis, anchored: insight.anchored });
    }
    return result;
  }, [contentBlocks, mathInsights]);

  /**
   * Load-time guard: a stored `Пример N:` body is only valid while the N-th math
   * block can still produce steps. `hasStepsFor` reads the CURRENT analysis, so
   * this is correct on the very first render after loading — a question saved
   * with a `=`-less formula (or an edited one) drops its stale section instead
   * of restoring it. Deliberately NOT based on `anchored`: the anchor is
   * momentarily false on mount before the hook re-anchors, which would wipe
   * valid sections of every freshly opened question.
   *
   * This is the load-time half of the lifecycle; `handleMathEvaluationReset`
   * covers the interactive half (the `=`-gate dropping the sequence). Both go
   * through `setExampleSection(…, '')`, so the general section and every other
   * example are preserved.
   */
  useEffect(() => {
    if (mathItems.length === 0) return;
    setExplanation((prev) => {
      const next = clearUnavailableExampleSections(
        prev,
        mathItems.map((item) => ({ index: item.index, available: hasStepsFor(item.analysis) })),
      );
      if (next !== prev) {
        explanationRef.current = next;
        return next;
      }
      return prev;
    });
  }, [mathItems, setExplanation, explanationRef]);

  return {
    mathInsights,
    mathItems,
    handleMathAnalysisChange,
    handleMathEvaluationReset,
    removeMathInsight: useCallback((blockId: string) => {
      setMathInsights((prev) => {
        if (!(blockId in prev)) return prev;
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
    }, []),
  };
}