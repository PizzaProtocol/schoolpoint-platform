import { memo, useMemo, type ReactNode } from 'react';
import { Box } from '@mui/material';
import { renderLatex } from '../../../lesson-editor/blocks/math/renderLatex';

/**
 * DISPLAY view of a stored mathematical `correctAnswer` (composer «Правильный
 * ответ»), rendered through the project's single KaTeX path (`renderLatex`) —
 * the same helper the math editor, the computed result and the step solution
 * use. No second rendering mechanism, no hand-drawn fraction in CSS, no new
 * dependency, no `eval`/`Function`, and NO floating point: the value reaches
 * this component as LaTeX derived from the canonical text by
 * `canonicalAnswerToLatex`, and this component never rewrites it.
 *
 * EDIT vs DISPLAY are separate modes of the same field: the `TextField` stays
 * mounted and keeps owning the canonical value, and this view is laid over it
 * only while the field is not focused (see `AnswerPanel` in
 * `QuestionComposer.tsx`). Editing therefore still happens in the existing
 * input, while the resting state reads as real mathematics (`7/6` → a drawn
 * `\frac{7}{6}`).
 *
 * `surface` is the opaque fill drawn UNDER the formula. It belongs to the view
 * (not the input) so an unrenderable value can degrade safely: if KaTeX cannot
 * produce markup the component renders NOTHING, no opaque plate is painted, and
 * the canonical text underneath simply stays visible — never a crash, never a
 * blank field.
 */
export const MathAnswerDisplay = memo(function MathAnswerDisplay({
  latex,
  surface,
}: {
  latex: string;
  surface: string;
}): ReactNode {
  const html = useMemo(() => renderLatex(latex, false), [latex]);
  if (html == null) return null;
  return (
    <Box
      data-testid="math-answer-display"
      dangerouslySetInnerHTML={{ __html: html }}
      sx={{
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        height: '100%',
        // Matches the outlined `size="small"` input padding so the formula sits
        // exactly where the canonical text it covers was.
        px: 0.75,
        bgcolor: surface,
        overflowX: 'auto',
        '& .katex': { fontSize: '1.05em' },
      }}
    />
  );
});
