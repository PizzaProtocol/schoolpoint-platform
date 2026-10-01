import { useMemo } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import 'katex/dist/katex.min.css';
import type { MathAnalysis, StepRepresentation } from '../../model/math';
import { rationalToLatex } from '../../model/math';
import { renderLatex } from './renderLatex';

/**
 * Inline KaTeX rendering of a derived result formula through the existing
 * single render path (`renderLatex`) — no new renderer, no hand-drawn HTML.
 */
function ResultFormula({ latex }: { latex: string }): React.ReactNode {
  const html = useMemo(() => renderLatex(latex, false), [latex]);
  if (html == null) return <Typography variant="body2">{latex}</Typography>;
  return (
    <Box
      data-testid="math-result-formula"
      dangerouslySetInnerHTML={{ __html: html }}
      sx={{ display: 'inline-flex', alignItems: 'center', overflowX: 'auto' }}
    />
  );
}

/**
 * Step indicator showing current evaluation phase.
 */
function StepIndicator({ step, isFinal }: { step: StepRepresentation; isFinal: boolean }): React.ReactNode {
  const phaseLabels: Record<string, string> = {
    first_step: 'Шаг 1: промежуточное выражение',
    reduced_fraction: 'Шаг 2: дробь',
    mixed_number: 'Шаг 3: смешанное число',
    integer: 'Шаг 3: целое число',
    final: 'Результат',
  };
  const label = phaseLabels[step.phase] || 'Результат';
  return (
    <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
      {label}{isFinal ? ' (окончательный)' : ''}
    </Typography>
  );
}

/**
 * Evaluator result panel (read-only view over `analyzeLatex`).
 *
 * Separation contract (`calculatedResult !== correctAnswer`):
 * - the panel NEVER writes to the answer state — it only displays
 *   `calculatedResult` and reports the explicit user action via
 *   `onUseAsAnswer`;
 * - `ok` without a stored answer → «Результат:» + KaTeX formula derived from
 *   the Rational (`\frac{20}{2}`, never plain text, never the numeric `value`)
 *   + «Использовать как ответ» (pure calculation, nothing is assigned yet);
 * - `ok` with `storedAnswer` equal to the result → formula +
 *   «✓ Ответ назначен: X»; the button stays for idempotent re-assignment;
 * - `ok` with a DIFFERENT `storedAnswer` → formula + «Ответ: Y» +
 *   the button, so a stale answer is never mistaken for the fresh result;
 * - `storedAnswer` is the FACTUAL stored answer text supplied by the parent
 *   (existing `correctAnswer` mechanism) — the panel only compares strings,
 *   it never guesses assignment from «any non-empty result»;
 * - `non-evaluable` → neutral hint (equation / variables / unsupported);
 *   explicitly NOT an error.
 * - `invalid` → warning (syntax / division by zero); no button is offered,
 *   so an invalid result can never become an answer.
 * - `empty` / `awaiting-equals` → renders nothing (no `=` means
 *   the formula is shown without any result UI).
 */
export function MathResultPanel({ analysis, onUseAsAnswer, storedAnswer = null }: {
  analysis: MathAnalysis;
  onUseAsAnswer?: (value: string) => void;
  /** Factual stored answer text for this block, or null when no answer is set. */
  storedAnswer?: string | null;
}): React.ReactNode {
  if (analysis.status === 'empty' || analysis.status === 'awaiting-equals') return null;

  if (analysis.status === 'ok') {
    const stored = storedAnswer?.trim() ? storedAnswer!.trim() : null;
    const isAssigned = stored != null && analysis.display != null && stored === analysis.display;

    // Use current step for display if available, otherwise fall back to final rational
    const step = analysis.currentStep;
    const displayLatex = step?.latex ?? (analysis.rational ? rationalToLatex(analysis.rational) : '');
    const isFinal = analysis.isFinalStep ?? true;

    return (
      <Box
        data-testid="math-result"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 0.5,
          px: 1,
          py: 0.75,
          borderRadius: 1,
          bgcolor: 'success.light',
          color: 'success.contrastText',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', width: '100%' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Результат:
          </Typography>
          {displayLatex && <ResultFormula latex={displayLatex} />}
          {step && !isFinal && <StepIndicator step={step} isFinal={isFinal} />}
          {isAssigned ? (
            <Typography data-testid="math-result-assigned" variant="body2" sx={{ fontWeight: 600 }}>
              ✓ Ответ назначен: {stored}
            </Typography>
          ) : stored != null ? (
            <Typography data-testid="math-result-stored" variant="body2" sx={{ fontWeight: 500 }}>
              Ответ: {stored}
            </Typography>
          ) : null}
          {onUseAsAnswer != null && analysis.display != null && (
            <Button
              size="small"
              variant="contained"
              color="success"
              onClick={() => onUseAsAnswer(analysis.display!)}
            >
              Использовать как ответ
            </Button>
          )}
        </Box>
        {step && !isFinal && step.description && (
          <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
            {step.description}
          </Typography>
        )}
      </Box>
    );
  }

  if (analysis.status === 'non-evaluable') {
    return (
      <Typography
        data-testid="math-result-hint"
        variant="caption"
        color="text.secondary"
        sx={{ display: 'block', px: 0.5 }}
      >
        {analysis.message ?? 'Выражение не вычисляется на этом этапе'}
      </Typography>
    );
  }

  return (
    <Alert data-testid="math-result-error" severity="warning" sx={{ py: 0.25 }}>
      {analysis.message ?? 'Не удалось вычислить выражение'}
    </Alert>
  );
}
