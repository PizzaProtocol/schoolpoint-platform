import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { VisibilityOff as HiddenIcon } from '@mui/icons-material';

export interface RetellHiddenPlaceholderProps {
  /** Stable test id for the placeholder of a specific surface. */
  testId?: string;
}

/**
 * Opaque placeholder shown in place of a TEXT/HEADING block that is hidden
 * in retell mode. The original content is NOT rendered at all (not merely
 * blurred), so a student cannot read, select or reveal it by a click.
 */
export function RetellHiddenPlaceholder({
  testId = 'retell-hidden-placeholder',
}: RetellHiddenPlaceholderProps): ReactNode {
  return (
    <Box
      data-testid={testId}
      data-retell-hidden-placeholder=""
      data-text-hide-content=""
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.75,
        width: '100%',
        minHeight: 48,
        px: 1.5,
        py: 1.25,
        borderRadius: 1.5,
        border: '1px dashed',
        borderColor: 'divider',
        bgcolor: 'action.hover',
        color: 'text.secondary',
        fontSize: '0.875rem',
        fontWeight: 500,
        textAlign: 'center',
        userSelect: 'none',
        cursor: 'default',
      }}
    >
      <HiddenIcon fontSize="small" aria-hidden="true" />
      Текст скрыт
    </Box>
  );
}
