import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Tooltip,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DeleteIcon from '@mui/icons-material/Delete';
import { buildStepsExplanationText } from '../../../lesson-editor/model/math/mathAnswerView';
import { ExplanationVisualEditor } from '../../../task-editor/components/ExplanationVisualEditor';
import {
  buildMathExamples,
  setExampleSection,
  setGeneralSection,
  splitExplanationSections,
  type MathExampleTarget,
  type MathInsightEntry,
} from './explanationSections';
import type { ContentBlock } from '../../questions/types/Question';

export interface MathExampleExplanationsProps {
  contentBlocks: ContentBlock[];
  mathInsights: Record<string, MathInsightEntry>;
  /** The single stored ОБЪЯСНЕНИЕ string (sections live inside it). */
  explanation: string;
  onExplanationChange: (value: string) => void;
  /** Canvas-focused math block id → expand + reveal its accordion. */
  focusedBlockId: string | null;
  /** Tab click also focuses the canvas block (shared highlight). */
  onSelectBlock: (blockId: string) => void;
  prefersReducedMotion?: boolean;
  readOnly?: boolean;
}

/** Drop the generator title line — the accordion header already labels the section. */
function stripInsertHeader(text: string): string {
  const lines = text.split('\n');
  if (lines.length > 0 && lines[0]?.trim() === 'Пошаговое решение:') lines.shift();
  return lines.join('\n');
}

const GENERAL_KEY = 'general';

export function MathExampleExplanations({
  contentBlocks,
  mathInsights,
  explanation,
  onExplanationChange,
  focusedBlockId,
  onSelectBlock,
  prefersReducedMotion = false,
  readOnly = false,
}: MathExampleExplanationsProps): React.JSX.Element {
  // Positional binding (section N ↔ N-th math block): canvas block ids are
  // regenerated on every load, so they cannot key stored sections.
  const examples = useMemo(
    () => buildMathExamples(contentBlocks, mathInsights),
    [contentBlocks, mathInsights],
  );
  const sections = useMemo(() => splitExplanationSections(explanation), [explanation]);

  // Single open accordion. One example → open it right away (common case);
  // several → all collapsed until the teacher picks one.
  const [expanded, setExpanded] = useState<string | null>(() =>
    examples.length === 1 ? examples[0]!.blockId : null,
  );

  const refs = useRef(new Map<string, HTMLDivElement>());
  const setRef = useCallback(
    (key: string) => (el: HTMLDivElement | null) => {
      if (el != null) refs.current.set(key, el);
      else refs.current.delete(key);
    },
    [],
  );

  // Canvas → sidebar: reveal + smoothly scroll to the picked example.
  useEffect(() => {
    if (focusedBlockId == null) return;
    if (!examples.some((example) => example.blockId === focusedBlockId)) return;
    setExpanded(focusedBlockId);
    refs.current
      .get(focusedBlockId)
      ?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest' });
  }, [focusedBlockId, examples, prefersReducedMotion]);

  const handleInsertSteps = useCallback(
    (example: MathExampleTarget) => {
      if (example.analysis == null) return;
      const text = buildStepsExplanationText([{ index: example.index, analysis: example.analysis }]);
      if (text == null) return;
      onExplanationChange(setExampleSection(explanation, example.index, stripInsertHeader(text)));
    },
    [explanation, onExplanationChange],
  );

  const renderInsertButton = (example: MathExampleTarget, sectionBody: string): React.JSX.Element | null => {
    if (readOnly || example.analysis == null || !example.anchored) return null;
    const text = buildStepsExplanationText([{ index: example.index, analysis: example.analysis }]);
    // Nothing to offer (not anchored / error / no steps) or already inserted.
    if (text == null || sectionBody.trim().length > 0) return null;
    return (
      <Button
        size="small"
        variant="outlined"
        onClick={() => handleInsertSteps(example)}
        sx={{ alignSelf: 'flex-start', textTransform: 'none', color: '#4ADE80', borderColor: 'rgba(255,255,255,0.10)', '&:hover': { borderColor: '#4ADE80', bgcolor: 'rgba(74, 222, 128, 0.12)' } }}
      >
        {`Вставить шаги Примера ${example.index}`}
      </Button>
    );
  };

  /* Explicit manual reset of ONE example's explanation section — the exact
     counterpart of `handleInsertSteps`, and the same existing removal
     mechanism (`setExampleSection(…, '')` drops the section with its marker).

     Scope, deliberately narrow: it touches only this example's section body.
     The formula block, the `correctAnswer`, the computed result, the
     `Общее объяснение` section and every other example's section are left
     alone — this is not a "clear the whole explanation" action. A no-op click
     (already empty) cannot reach it: the button renders only when the body is
     non-empty, and `setExampleSection` is idempotent. */
  const handleResetSteps = useCallback(
    (example: MathExampleTarget) => {
      onExplanationChange(setExampleSection(explanation, example.index, ''));
    },
    [explanation, onExplanationChange],
  );

  const renderResetButton = (example: MathExampleTarget, sectionBody: string): React.JSX.Element | null => {
    if (readOnly || sectionBody.trim().length === 0) return null;
    return (
      <Tooltip title="Удалить пошаговое решение этого примера. Формула и правильный ответ останутся." arrow placement="top">
        <Button
          size="small"
          variant="outlined"
          onClick={() => handleResetSteps(example)}
          aria-label={`Сбросить объяснение Примера ${example.index}`}
          startIcon={<DeleteIcon sx={{ fontSize: 14 }} />}
          sx={{ alignSelf: 'flex-start', textTransform: 'none', color: '#F87171', borderColor: 'rgba(255,255,255,0.10)', '&:hover': { borderColor: '#F87171', bgcolor: 'rgba(248, 113, 113, 0.12)' } }}
        >
          Сбросить объяснение
        </Button>
      </Tooltip>
    );
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {examples.map((example) => {
        const key = example.blockId;
        const sectionBody = sections.byExample.get(example.index) ?? '';
        const isOpen = expanded === key;
        return (
          <Accordion
            key={key}
            ref={setRef(key)}
            data-testid="math-example-explanation"
            data-example-index={example.index}
            expanded={isOpen}
            onChange={(_, isExpanded) => {
              setExpanded(isExpanded ? key : null);
              if (isExpanded) onSelectBlock(key);
            }}
            disableGutters
            sx={{
              bgcolor: '#0D0E12',
              border: '1px solid',
              borderColor: isOpen ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.06)',
              borderRadius: '8px',
              '&::before': { display: 'none' },
            }}
          >
            <AccordionSummary
              expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
              aria-label={`Объяснение для Примера ${example.index}`}
              sx={{ minHeight: 40, '& .MuiAccordionSummary-content': { my: 0.75, minWidth: 0 } }}
            >
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#F8FAFC', whiteSpace: 'nowrap' }}>
                  {`Пример ${example.index}`}
                </Typography>
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ color: '#64748B', fontSize: '0.72rem', fontFamily: "'JetBrains Mono', monospace", minWidth: 0 }}
                >
                  {example.latex}
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 1, pt: 0 }}>
              {renderInsertButton(example, sectionBody)}
              {renderResetButton(example, sectionBody)}
              <ExplanationVisualEditor
                value={sectionBody}
                onChange={(next) => onExplanationChange(setExampleSection(explanation, example.index, next))}
                readOnly={readOnly}
              />
            </AccordionDetails>
          </Accordion>
        );
      })}
      <Accordion
        ref={setRef(GENERAL_KEY)}
        data-testid="math-example-explanation"
        data-general="true"
        expanded={expanded === GENERAL_KEY}
        onChange={(_, isExpanded) => setExpanded(isExpanded ? GENERAL_KEY : null)}
        disableGutters
        sx={{
          bgcolor: '#0D0E12',
          border: '1px solid',
          borderColor: expanded === GENERAL_KEY ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.06)',
          borderRadius: '8px',
          '&::before': { display: 'none' },
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
          aria-label="Общее объяснение"
          sx={{ minHeight: 40, '& .MuiAccordionSummary-content': { my: 0.75, minWidth: 0 } }}
        >
          <Typography variant="body2" sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#94A3B8' }}>
            Общее объяснение
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          <ExplanationVisualEditor
            value={sections.general}
            onChange={(next) => onExplanationChange(setGeneralSection(explanation, next))}
            readOnly={readOnly}
          />
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
