import React from 'react';
import { Box, Typography, Alert, AlertTitle } from '@mui/material';
import { Info as InfoIcon, Warning as WarningIcon } from '@mui/icons-material';
import type { Recommendation } from '../types/StudentQuestion';

interface RecommendationBlockProps {
  /** List of recommendations to display. Empty or undefined → nothing rendered. */
  recommendations?: Recommendation[];
  /** Optional title for the block. Default: "Рекомендации" */
  title?: string;
}

export const RecommendationBlock: React.FC<RecommendationBlockProps> = ({
  recommendations,
  title = 'Рекомендации',
}) => {
  // If no recommendations, render nothing (not even the container)
  if (!recommendations || recommendations.length === 0) {
    return null;
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1, color: 'text.secondary' }}>
        {title}
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {recommendations.map((rec, index) => (
          <Alert
            key={`${rec.type}-${index}`}
            severity={rec.severity === 'WARNING' ? 'warning' : 'info'}
            variant="standard"
            sx={{
              p: 1.5,
              borderRadius: 1,
              // Visually separate from verdict block
              border: rec.severity === 'WARNING' 
                ? '1px solid' 
                : '1px solid',
              borderColor: rec.severity === 'WARNING' 
                ? 'warning.main' 
                : 'info.main',
            }}
            icon={rec.severity === 'WARNING' ? <WarningIcon /> : <InfoIcon />}
          >
            <AlertTitle sx={{ fontWeight: 600, mb: 0.5, fontSize: '0.875rem' }}>
              {rec.type === 'EXTRACT_WHOLE_PART' ? 'Выделить целую часть' :
               rec.type === 'REDUCE_FRACTION' ? 'Сократить дробь' :
               rec.type === 'BOTH' ? 'Сократить и выделить целую часть' :
               'Рекомендация'}
            </AlertTitle>
            <Typography variant="body2" color="text.primary">
              {rec.text}
            </Typography>
          </Alert>
        ))}
      </Box>
    </Box>
  );
};

export default RecommendationBlock;
