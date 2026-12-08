import katex from 'katex';

/**
 * Replaces literal `*` with `\cdot ` (with a trailing space) for display,
 * without touching escaped asterisks, `\ast`, `\times`, or text-command args.
 * Only replaces * when it appears to be a binary multiplication operator
 * (has something that looks like an operand on both sides).
 */
export function normalizeDisplayLatex(latex: string): string {
  if (!latex.includes('*')) return latex;

  // Skip replacement inside \text{...}, \mathrm{...}, \mathbf{...} and similar commands
  const textCommandRegex = /\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|operatorname)\{[^}]*\}/g;
  const protectedParts: string[] = [];
  let protectedLatex = latex.replace(textCommandRegex, (match) => {
    protectedParts.push(match);
    return `__PROTECTED_${protectedParts.length - 1}__`;
  });

  // Replace single * with \cdot (with a trailing space)
  // We need to find * that:
  // - Is not escaped: (?<!\\) 
  // - Is not part of **: (?!\*)
  // - Has an operand on the left (not at start, not after operator/whitespace-only)
  // - Has an operand on the right (not at end, not before operator/whitespace-only)
  //
  // An "operand" in LaTeX context can be:
  // - alphanumeric (variable/number)
  // - closing brace }, closing paren ), closing bracket ]
  // - a LaTeX command like \frac, \sqrt, etc. (but those would be on the right side)
  // - a unicode math symbol
  //
  // For the LEFT side: we look behind for something that ends an operand (skipping whitespace)
  // For the RIGHT side: we look ahead for something that starts an operand (skipping whitespace)
  
  protectedLatex = protectedLatex.replace(
    /(?<!\\)(\s*)\*(\s*)(?!\*)/g,
    (match, beforeSpace, afterSpace, offset, string) => {
      // The * is at position: offset + beforeSpace.length
      const starIndex = offset + beforeSpace.length;
      
      // Check if there's a valid operand BEFORE the * 
      // Look backwards, skipping whitespace, for an operand-ending character
      let beforeIndex = starIndex - 1;
      while (beforeIndex >= 0 && /\s/.test(string[beforeIndex])) {
        beforeIndex--;
      }
      if (beforeIndex < 0) return match; // * at start of string (or only whitespace before)
      
      const charBefore = string[beforeIndex];
      // Valid end-of-operand characters: alphanumeric, }, ), ], unicode math chars
      // Also valid if it's a backslash (start of a command like \frac)
      const hasLeftOperand = /[\w\}\]\)]/.test(charBefore) || charBefore === '\\';
      if (!hasLeftOperand) return match;
      
      // Check if there's a valid operand AFTER the * 
      // Look at the character after * and its whitespace (skipping any whitespace)
      let afterIndex = starIndex + 1 + afterSpace.length;
      while (afterIndex < string.length && /\s/.test(string[afterIndex])) {
        afterIndex++;
      }
      if (afterIndex >= string.length) return match; // * at end of string
      
      const charAfter = string[afterIndex];
      // Valid start-of-operand characters: alphanumeric, {, (, [, \, -, +, digit
      // Also valid if it's a unicode math symbol or backslash command
      const hasRightOperand = /[\w\{\[\(\\]/.test(charAfter) || /[\-+\d]/.test(charAfter);
      if (!hasRightOperand) return match;
      
      // Valid multiplication operator - replace with \cdot + single space
      // Preserve the whitespace before * verbatim, discard whitespace after *
      return beforeSpace + '\\cdot ';
    }
  );

  // Restore protected parts
  protectedLatex = protectedLatex.replace(/__PROTECTED_(\d+)__/g, (_, index) => {
    return protectedParts[Number(index)];
  });

  return protectedLatex;
}

/**
 * Single render path for every LaTeX string in the editor (live preview,
 * idle preview, command-reference previews): KaTeX with error tolerance.
 * Every consumer renders through this helper, so the command reference can
 * never show a command that the real renderer rejects.
 */
export function renderLatex(latex: string, displayMode = true): string | null {
  const normalizedLatex = normalizeDisplayLatex(latex);
  try {
    return katex.renderToString(normalizedLatex, { 
      throwOnError: false, 
      displayMode,
      output: 'html'  // Only output HTML to avoid duplicate glyphs in MathML+HTML
    });
  } catch {
    return null;
  }
}