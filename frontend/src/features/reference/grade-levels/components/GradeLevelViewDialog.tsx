import React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
  Box,
  Divider,
  Chip,
  CircularProgress,
  Alert,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import { GradeLevelStatusChip } from './GradeLevelStatusChip';
import { useGradeLevelStatistics } from '../hooks/useGradeLevels';

interface GradeLevelViewDialogProps {
  open: boolean;
  gradeLevelId: number | null;
  onClose: () => void;
}

interface RowProps {
  label: string;
  value: React.ReactNode;
}

const Row: React.FC<RowProps> = ({ label, value }) => {
  const isElement = React.isValidElement(value);

  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, gap: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 140, flexShrink: 0 }}>
        {label}
      </Typography>
      {isElement ? (
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>{value}</Box>
      ) : (
        <Typography variant="body2" sx={{ fontWeight: 500, textAlign: 'right' }}>
          {value}
        </Typography>
      )}
    </Box>
  );
};

export const GradeLevelViewDialog: React.FC<GradeLevelViewDialogProps> = ({
  open, gradeLevelId, onClose,
}) => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { data, isLoading, isError } = useGradeLevelStatistics(gradeLevelId);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('gradeLevels.dialogs.viewTitle')}
      </DialogTitle>
      <DialogContent>
        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        )}
        {isError && (
          <Alert severity="error" sx={{ borderRadius: 1.5 }}>
            {t('gradeLevels.messages.errorLoad')}
          </Alert>
        )}
        {data && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
              {t('gradeLevels.detail.gradeLevelInfo')}
            </Typography>
            <Row label="ID" value={data.gradeLevel.id} />
            <Row label={t('gradeLevels.fields.code')} value={data.gradeLevel.code} />
            <Row label={t('gradeLevels.fields.name')} value={data.gradeLevel.name} />
            <Row
              label={t('gradeLevels.fields.description')}
              value={data.gradeLevel.description ?? '—'}
            />
            <Row
              label={t('gradeLevels.fields.educationSystem')}
              value={data.gradeLevel.educationSystem.name}
            />
            <Row label={t('gradeLevels.fields.sortOrder')} value={data.gradeLevel.sortOrder} />
            <Row
              label={t('gradeLevels.columns.status')}
              value={<GradeLevelStatusChip active={data.gradeLevel.isActive} />}
            />

            <Divider sx={{ my: 2 }} />

            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
              {t('gradeLevels.detail.usageStats')}
            </Typography>
            <Row label={t('gradeLevels.detail.programsCount')} value={data.programCount} />
            <Row label={t('gradeLevels.detail.subjectsCount')} value={data.subjectCount} />
            <Row
              label={t('gradeLevels.detail.canDelete')}
              value={
                <Chip
                  size="small"
                  label={data.canDelete ? t('common.yes') : t('common.no')}
                  color={data.canDelete ? 'success' : 'error'}
                  variant="outlined"
                  sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
                />
              }
            />

            <Divider sx={{ my: 2 }} />

            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
              {t('gradeLevels.detail.auditInfo')}
            </Typography>
            <Row label={t('gradeLevels.detail.createdAt')} value={formatDate(data.gradeLevel.createdAt)} />
            <Row label={t('gradeLevels.detail.updatedAt')} value={formatDate(data.gradeLevel.updatedAt)} />
            <Row label={t('gradeLevels.detail.createdBy')} value={data.createdBy} />
            <Row label={t('gradeLevels.detail.updatedBy')} value={data.updatedBy} />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};
