import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { EducationSystem } from '../types/educationSystem';

interface Props {
  open: boolean;
  item: EducationSystem | null;
  onClose: () => void;
}

export const EducationSystemViewDialog = ({ open, item, onClose }: Props) => {
  const { t } = useTranslation();

  if (!item) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="education-system-view-title">
      <DialogTitle id="education-system-view-title" sx={{ fontWeight: 600 }}>
        {t('educationSystems.viewTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Row label={t('educationSystems.colCode')} value={item.code} />
          <Row label={t('educationSystems.colName')} value={item.name} />
          <Row label={t('educationSystems.colDescription')} value={item.description ?? '—'} />
          <Row label={t('educationSystems.colStatus')} value={item.active ? t('educationSystems.statusActive') : t('educationSystems.statusInactive')} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('educationSystems.closeButton')}</Button>
      </DialogActions>
    </Dialog>
  );
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="body1">{value}</Typography>
  </Box>
);
