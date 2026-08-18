import katex from 'katex';

/**
 * Single render path for every LaTeX string in the editor (live preview,
 * idle preview, command-reference previews): KaTeX with error tolerance.
 * Every consumer renders through this helper, so the command reference can
 * never show a command that the real renderer rejects.
 */
export function renderLatex(latex: string, displayMode = true): string | null {
  try {
    return katex.renderToString(latex, { throwOnError: false, displayMode });
  } catch {
    return null;
  }
}