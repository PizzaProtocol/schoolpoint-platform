import { renderLatex } from '../../lesson-editor/blocks/math/renderLatex';

export type ExplanationSegment =
  | { type: 'text'; content: string }
  | { type: 'latex'; content: string; html: string; display: boolean };

/**
 * Parse a mixed text + LaTeX string into renderable segments.
 *
 * Handles:
 * - $$...$$  (display math, own line)
 * - $...$    (inline math)
 * - \[...\]  (display math, own line)
 * - \(...\)  (inline math)
 *
 * Text outside delimiters is passed through as-is.
 * Invalid KaTeX falls back to raw text segment.
 */
export function parseExplanation(raw: string): ExplanationSegment[] {
  if (raw.length === 0) return [];

  const segments: ExplanationSegment[] = [];
  // Capture groups: 1=display $$..$$, 2=display \[..\], 3=inline $..$, 4=inline \(..\) )
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])|(\$[^$\n]+? \$|\$(?!\$)[^$\n]+?\$|\\\([\s\S]+?\\\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      segments.push({ type: 'text', content: raw.slice(lastIndex, start) });
    }

    const full = match[0];
    const isDisplay = match[1] != null;

    // Strip delimiters
    let latex: string;
    if (full.startsWith('$$')) {
      latex = full.slice(2, -2).trim();
    } else if (full.startsWith('\\[')) {
      latex = full.slice(2, -2).trim();
    } else if (full.startsWith('\\(')) {
      latex = full.slice(2, -2).trim();
    } else {
      // $...$
      latex = full.slice(1, -1).trim();
    }

    const html = renderLatex(latex, isDisplay);
    if (html != null) {
      segments.push({ type: 'latex', content: latex, html, display: isDisplay });
    } else {
      // KaTeX failed — show raw text so user sees what they typed
      segments.push({ type: 'text', content: full });
    }

    lastIndex = start + full.length;
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', content: raw.slice(lastIndex) });
  }

  return segments;
}
