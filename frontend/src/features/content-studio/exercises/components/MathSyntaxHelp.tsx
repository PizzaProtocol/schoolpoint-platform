import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Popover, TextField, Typography } from '@mui/material';
import { renderLatex } from '../../../lesson-editor/blocks/math/renderLatex';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

interface HelpExample {
  titleKey: string;
  syntax: string;
  preview: string;
}

interface HelpSection {
  titleKey: string;
  noteKey?: string;
  examples: readonly HelpExample[];
}

const SECTION_TITLES: Record<string, string> = {
  'mathHelp.sections.basicOperations': 'mathHelp.sections.basicOperations.title',
  'mathHelp.sections.powers': 'mathHelp.sections.powers.title',
  'mathHelp.sections.fractions': 'mathHelp.sections.fractions.title',
  'mathHelp.sections.roots': 'mathHelp.sections.roots.title',
  'mathHelp.sections.other': 'mathHelp.sections.other.title',
};

const SECTION_NOTES: Record<string, string | undefined> = {
  'mathHelp.sections.powers': 'mathHelp.sections.powers.note',
  'mathHelp.sections.fractions': 'mathHelp.sections.fractions.note',
};

const ALL_EXAMPLES: Record<string, readonly HelpExample[]> = {
  'mathHelp.sections.basicOperations': [
    { titleKey: 'mathHelp.sections.basicOperations.examples.addition', syntax: '+', preview: '+' },
    { titleKey: 'mathHelp.sections.basicOperations.examples.subtraction', syntax: '-', preview: '-' },
    { titleKey: 'mathHelp.sections.basicOperations.examples.multiplication', syntax: '\\times', preview: 'a \\times b' },
    { titleKey: 'mathHelp.sections.basicOperations.examples.division', syntax: '\\div', preview: 'a \\div b' },
    { titleKey: 'mathHelp.sections.basicOperations.examples.parentheses', syntax: '\\left( a + b \\right)', preview: '(a + b)' },
    { titleKey: 'mathHelp.sections.basicOperations.examples.negativeNumber', syntax: '\\left( -2 \\right)', preview: '(-2)' },
  ],
  'mathHelp.sections.powers': [
    { titleKey: 'mathHelp.sections.powers.examples.square', syntax: 'x^2', preview: 'x^2' },
    { titleKey: 'mathHelp.sections.powers.examples.cube', syntax: 'x^3', preview: 'x^3' },
    { titleKey: 'mathHelp.sections.powers.examples.genericPower', syntax: 'a^n', preview: 'a^n' },
    { titleKey: 'mathHelp.sections.powers.examples.powerOfExpression', syntax: '\\left( a + b \\right)^2', preview: '(a + b)^2' },
    { titleKey: 'mathHelp.sections.powers.examples.negativePower', syntax: 'a^{-2}', preview: 'a^{-2}' },
  ],
  'mathHelp.sections.fractions': [
    { titleKey: 'mathHelp.sections.fractions.examples.simple', syntax: '\\frac{a}{b}', preview: '\\frac{a}{b}' },
    { titleKey: 'mathHelp.sections.fractions.examples.fractionWithExpression', syntax: '\\frac{a + b}{c}', preview: '\\frac{a + b}{c}' },
    { titleKey: 'mathHelp.sections.fractions.examples.complexFraction', syntax: '\\frac{a + b}{c + d}', preview: '\\frac{a + b}{c + d}' },
  ],
  'mathHelp.sections.roots': [
    { titleKey: 'mathHelp.sections.roots.examples.squareRoot', syntax: '\\sqrt{x}', preview: '\\sqrt{x}' },
    { titleKey: 'mathHelp.sections.roots.examples.rootOfExpression', syntax: '\\sqrt{a + b}', preview: '\\sqrt{a + b}' },
  ],
  'mathHelp.sections.other': [
    { titleKey: 'mathHelp.sections.other.supported.powersOfExpressions', syntax: '\\left( x + y \\right)^2', preview: '(x + y)^2' },
    { titleKey: 'mathHelp.sections.other.supported.decimals', syntax: '3.14', preview: '3.14' },
    { titleKey: 'mathHelp.sections.other.supported.variables', syntax: 'x, y', preview: 'x' },
    { titleKey: 'mathHelp.sections.other.supported.coefficientVariablePairs', syntax: '2x, -3y, 12ab', preview: '2x, -3y, 12ab' },
    { titleKey: 'mathHelp.sections.other.supported.implicitMultiplication', syntax: '2xy, 3ab', preview: '2x, 3ab' },
    { titleKey: 'mathHelp.sections.other.supported.comparisons', syntax: 'a < b', preview: 'a < b' },
    { titleKey: 'mathHelp.sections.other.supported.equality', syntax: 'x = y', preview: 'x = y' },
  ],
};

const SECTION_ORDER: readonly string[] = [
  'mathHelp.sections.basicOperations',
  'mathHelp.sections.powers',
  'mathHelp.sections.fractions',
  'mathHelp.sections.roots',
  'mathHelp.sections.other',
];

export interface MathSyntaxHelpProps {
  /** Anchor element that triggers the popover (the help icon in QuestionComposer). */
  anchorEl?: HTMLElement | null;
  /** Closes the popover (e.g. Escape / outside click via MUI). */
  onClose?: () => void;
}

/**
 * Interactive math syntax reference for the content-studio math editor.
 *
 * Renders only the Popover content. The trigger button is owned by the parent
 * (QuestionComposer) and placed next to the "Математический редактор" title.
 * The parent passes `anchorEl` and `onClose` to control visibility.
 *
 * Every preview goes through the single shared `renderLatex` (KaTeX with
 * error tolerance) — the reference can never advertise a construct the real
 * renderer rejects; failed renders are skipped by the caller.
 */
export function MathSyntaxHelp({ anchorEl, onClose }: MathSyntaxHelpProps): ReactNode {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = SECTION_ORDER.map((sectionKey) => {
      const examples = ALL_EXAMPLES[sectionKey] ?? [];
      const matches = q
        ? examples.filter((e) => {
            const haystack = `${t(SECTION_TITLES[sectionKey])} ${t(`${e.titleKey}.title`)} ${e.syntax} ${e.preview}`.toLowerCase();
            return haystack.includes(q);
          })
        : examples;
      return {
        titleKey: sectionKey,
        noteKey: SECTION_NOTES[sectionKey],
        examples: matches,
      } as HelpSection;
    });
    return filtered.filter((section) => section.examples.length > 0);
  }, [query, t]);

  const closeHelp = (): void => {
    if (onClose) onClose();
    setQuery('');
  };

  return (
    <Popover
      open={Boolean(anchorEl)}
      anchorEl={anchorEl ?? null}
      onClose={closeHelp}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      disableEnforceFocus
      disableRestoreFocus
      slotProps={{ paper: { sx: { width: 400, maxWidth: 'min(90vw, 420px)', overflowX: 'hidden' } } }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', maxHeight: '70vh' }}>
        {/* Шапка (заголовок и поиск) */}
        <Box sx={{ px: 1.25, pt: 1, pb: 0.5, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Typography variant="subtitle2">{t('mathHelp.title')}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mb: 0.5, ml: 0.25 }}>
            {t('mathHelp.shortHint')}
          </Typography>
          <TextField
            size="small"
            placeholder={t('mathHelp.searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            slotProps={{ htmlInput: { 'aria-label': t('mathHelp.searchAriaLabel') } }}
            sx={{ minWidth: 0, width: '100%' }}
          />
        </Box>

        {/* Скроллируемый список (карточки примеров) */}
        <Box sx={{ overflowY: 'auto', flex: 1, px: 1.25, pb: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {filteredSections.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              {t('mathHelp.noMatches')}
            </Typography>
          ) : (
            filteredSections.map((section) => (
              <Box key={section.titleKey}>
                <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                  {t(SECTION_TITLES[section.titleKey])}
                </Typography>
                {section.noteKey != null && (
                  <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 600, mb: 0.5, ml: 0.25 }}>
                    {t(section.noteKey)}
                  </Typography>
                )}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mt: 0.75 }}>
                  {section.examples.map((example) => (
                    <HelpExampleCard key={String(section.titleKey) + example.syntax} titleKey={example.titleKey} syntax={example.syntax} preview={example.preview} t={t} />
                  ))}
                </Box>
              </Box>
            ))
          )}
        </Box>

        {/* Футер */}
        <Box sx={{ px: 1.25, py: 1, flexShrink: 0, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', mt: 'auto' }}>
          <Typography variant="caption" color="text.secondary" sx={{ boxSizing: 'border-box', width: '100%', component: 'div' }}>
            {t('mathHelp.notes.allExamplesMatchParser')}
          </Typography>
        </Box>
      </Box>
    </Popover>
  );
}

function HelpExampleCard({ titleKey, syntax, preview, t }: { titleKey: string; syntax: string; preview: string; t: (key: string) => string }): ReactNode {
  const html = useMemo(() => renderLatex(preview, false), [preview]);
  if (html == null) return null;
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        p: 0.75,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        minWidth: 0,
        boxSizing: 'border-box',
        maxWidth: '100%',
      }}
    >
      <Typography variant="subtitle2" sx={{ minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
        {t(`${titleKey}.title`)}
      </Typography>
      <Box
        component="code"
        sx={{
          fontSize: 12,
          fontFamily: MONO,
          minWidth: 0,
          maxWidth: '100%',
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
      >
        {syntax}
      </Box>
      <Box
        dangerouslySetInnerHTML={{ __html: html }}
        sx={{
          minWidth: 0,
          maxWidth: '100%',
          '& .katex': { fontSize: '1.05em' },
          display: 'flex',
          justifyContent: 'flex-start',
          minHeight: 24,
          overflowX: 'auto',
        }}
      />
    </Box>
  );
}