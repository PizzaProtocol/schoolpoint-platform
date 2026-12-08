import { Box } from '@mui/material';
import { StepRow } from './StepRow';
import type { CalculationStep } from '../../../model/math-engine/types';
import { getLocalizedExplanation } from './stepLocalization';

interface CalculationChainProps {
  steps: CalculationStep[];
  /** Optional max height for scrolling */
  maxHeight?: number;
}

/**
 * Renders the full chain of CalculationStep as a vertical list.
 * Each step is a separate row with its formula and localized explanation.
 * Does NOT compute — only renders provided steps.
 */
export function CalculationChain({ steps, maxHeight = 400 }: CalculationChainProps): React.ReactNode {
  if (!steps.length) return null;

  return (
    <Box
      data-testid="calculation-chain"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        width: '100%',
        maxHeight,
        overflowY: 'auto',
        px: 0.5,
        pr: 1.5,
      }}
    >
      {steps.map((step, index) => (
        <StepRow
          key={step.id}
          step={step}
          index={index}
          isFinal={index === steps.length - 1}
          localizedExplanation={getLocalizedExplanation(step)}
        />
      ))}
    </Box>
  );
}
