import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import { MaterialSymbol } from '../../../../shared/design-system';

interface EmptyReferenceStateProps {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}

export const EmptyReferenceState: React.FC<EmptyReferenceStateProps> = ({
  title, description, actionLabel, onAction,
}) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.5,
      px: 1.5,
      py: 1.25,
      border: 1,
      borderColor: 'divider',
      borderRadius: 1,
      bgcolor: 'action.hover',
    }}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 1.3 }}>
        {title}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3, mt: 0.25 }}>
        {description}
      </Typography>
    </Box>
    <Button
      size="small"
      variant="outlined"
      startIcon={<MaterialSymbol name="add" />}
      onClick={onAction}
      sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
    >
      {actionLabel}
    </Button>
  </Box>
);
