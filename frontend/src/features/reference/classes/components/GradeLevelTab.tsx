import React from 'react';
import { Box, CircularProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { LoadErrorState } from '../../../../shared/design-system';

export const GradeLevelTab: React.FC = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useGradeLevels();

  if (isLoading) return <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>;
  if (isError) return <LoadErrorState onRetry={refetch} />;
  if (!data?.length) return <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>{t('classReference.noData')}</Typography>;

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.gradeLevelLevel')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.gradeLevelName')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {data.map((gl) => (
            <TableRow key={gl.id} hover>
              <TableCell><Typography variant="body2">{gl.level}</Typography></TableCell>
              <TableCell><Typography variant="body2">{gl.name}</Typography></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
