import { Box, Button, Tooltip } from '@mui/material';

/**
 * Visual math constructor (Stage 1: evaluable arithmetic only).
 *
 * The constructor is the PRIMARY input: it inserts evaluable snippets
 * (`+`, `−`, `\times`, `\div`, `\frac{}{}`, `(...)`) at the caret via
 * `onInsert`. The `=` button completes the expression: a trailing `=` is the
 * explicit request to evaluate (no `=` → formula only, no result UI).
 * Raw LaTeX stays available as an advanced (collapsible) field —
 * LaTeX is a render format, never the compute model.
 */

export interface ConstructorTool {
  /** Exact LaTeX snippet inserted at the caret (compute-safe subset). */
  snippet: string;
  /** Visual symbol on the button (never raw LaTeX). */
  display: string;
  /** Accessible name / tooltip. */
  label: string;
}

export const CONSTRUCTOR_TOOLS: readonly ConstructorTool[] = [
  { snippet: '+', display: '+', label: 'Сложение' },
  { snippet: '−', display: '−', label: 'Вычитание' },
  { snippet: '\\times', display: '×', label: 'Умножение' },
  { snippet: '\\div', display: '÷', label: 'Деление' },
  { snippet: '\\frac{}{}', display: '½', label: 'Дробь' },
  { snippet: '()', display: '( )', label: 'Скобки' },
  { snippet: '=', display: '=', label: 'Равно — показать результат' },
];

export function MathConstructorToolbar({ onInsert, disabled = false }: {
  onInsert: (snippet: string) => void;
  disabled?: boolean;
}): React.ReactNode {
  return (
    <Box
      role="toolbar"
      aria-label="Математический конструктор"
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}
    >
      {CONSTRUCTOR_TOOLS.map((tool) => (
        <Tooltip key={tool.label} title={tool.label} arrow placement="top">
          <span>
            <Button
              size="small"
              variant="outlined"
              aria-label={tool.label}
              disabled={disabled}
              onClick={() => onInsert(tool.snippet)}
              sx={{ minWidth: 40, fontSize: '1rem', lineHeight: 1.2 }}
            >
              {tool.display}
            </Button>
          </span>
        </Tooltip>
      ))}
    </Box>
  );
}
