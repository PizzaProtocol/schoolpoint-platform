import React from 'react';
import { Typography } from '@mui/material';

interface StringRendererProps {
  details: Record<string, unknown>;
}

export const StringRenderer: React.FC<StringRendererProps> = ({ details }) => {
  const message = details.message as string | undefined;
  if (message && typeof message === 'string') {
    try {
      const parsed = JSON.parse(message);
      if (parsed && typeof parsed === 'object' && ('linkType' in parsed || 'targetEntityId' in parsed)) {
        return null;
      }
    } catch {
      // not JSON — check for structured legacy deletion message
      if (message.includes('reason=') && message.includes('explanation=') && message.includes(';')) {
        const pairs = message.split(';');
        let hasReason = false;
        let hasExplanation = false;
        for (const pair of pairs) {
          const idx = pair.indexOf('=');
          if (idx >= 0) {
            const k = pair.substring(0, idx).trim();
            if (k === 'reason') hasReason = true;
            if (k === 'explanation') hasExplanation = true;
          }
        }
        if (hasReason || hasExplanation) {
          return null; // already rendered by AuditEventDrawer
        }
      }
    }
  }
  return (
    <Typography variant="body2">
      {message ?? JSON.stringify(details)}
    </Typography>
  );
};
