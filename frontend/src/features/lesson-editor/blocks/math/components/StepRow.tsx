import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { renderLatex } from '../renderLatex';
import type { CalculationStep } from '../../../model/math-engine/types';
import { getCalculationStepLatex } from '../../../model/math/mathAnswerView';

interface StepRowProps {
  step: CalculationStep;
  index: number;
  isFinal: boolean;
  /** Localized explanation text (RU) — injected by UI layer */
  localizedExplanation?: string;
}

/**
 * Single step row in the calculation chain.
 * Displays localized explanation and the resulting formula.
 * Reduction steps show the source numerator and denominator divided by the divisor.
 * Does NOT compute — only renders provided step data.
 */
export function StepRow({ step, index, isFinal, localizedExplanation }: StepRowProps): React.ReactNode {
  const isReduction = step.rule === 'REDUCE_FRACTION';
  const formulaLatex = useMemo(() => getCalculationStepLatex(step), [step]);
  const html = useMemo(() => renderLatex(formulaLatex, false), [formulaLatex]);

  return (
    <Box
      data-testid={`step-row-${index}`}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        width: '100%',
        px: 1.5,
        py: 1,
        borderRadius: 1,
        bgcolor: isFinal ? 'grey.50' : 'transparent',
        borderLeft: isReduction ? '3px solid' : '3px solid transparent',
        borderLeftColor: isReduction ? 'success.main' : 'transparent',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
        <Box
          component="span"
          aria-hidden="true"
          sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: 'text.disabled', flexShrink: 0, mt: 0.25 }}
        />
        <Box
          data-testid={`step-formula-${index}`}
          sx={{
            display: 'inline-flex',
            alignItems: 'flex-start',
            overflowX: 'auto',
            fontSize: isFinal ? '1.75rem' : '1.25rem',
            fontWeight: isFinal ? 600 : 400,
            lineHeight: 1.2, // Normalize line height for KaTeX output
          }}
        >
          {html ? (
            <Box
              dangerouslySetInnerHTML={{ __html: html }}
              sx={{
                // Normalize KaTeX vertical spacing, especially for \cancel commands
                '& .katex': {
                  lineHeight: 1.2,
                  verticalAlign: 'baseline',
                },
                '& .katex .cancel': {
                  // Reduce extra spacing from \cancel
                  verticalAlign: 'baseline',
                },
              }}
            />
          ) : (
            <Typography variant="body2" fontFamily="monospace">
              {formulaLatex}
            </Typography>
          )}
        </Box>
      </Box>

      {localizedExplanation && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ pl: 1.5, fontSize: '0.75rem', lineHeight: 1.4 }}
        >
          {localizedExplanation}
        </Typography>
      )}
    </Box>
  );
}
