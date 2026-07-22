import React from 'react';
import {
  Drawer, Box, Typography, IconButton, Divider, Stack, Chip, Button,
} from '@mui/material';
import { Close, OpenInNew, ContentCopy } from '@mui/icons-material';
import type { AuditEventDto } from '../api/models/AuditEventDto';
import { AuditDetailsRenderer } from './AuditDetailsRenderer';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { AUDIT_CATEGORY_CONFIG } from '../config/categories';
import { RISK_LEVEL_CONFIG } from '../config/riskLevels';
import { AUDIT_EVENT_LABELS } from '../i18n/generated/auditEventLabels';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { getEventIcon } from '../config/icons';

interface AuditEventDrawerProps {
  event: AuditEventDto | null;
  onClose: () => void;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 600, letterSpacing: 0.5 }}>
      {children}
    </Typography>
  );
}

function FieldRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 100 }}>{label}</Typography>
      <Typography
        variant="body2"
        sx={{
          textAlign: 'right',
          fontFamily: mono ? 'monospace' : 'inherit',
          maxWidth: 280,
          wordBreak: 'break-word',
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

export const AuditEventDrawer: React.FC<AuditEventDrawerProps> = ({ event, onClose }) => {
  const { t } = useTranslation();

  if (!event) return null;

  const categoryConfig = AUDIT_CATEGORY_CONFIG[event.category];
  const riskConfig = RISK_LEVEL_CONFIG[event.riskLevel];
  const eventLabelKey = AUDIT_EVENT_LABELS[event.eventType];
  const eventLabel = eventLabelKey ? t(eventLabelKey as 'audit.eventLoginSuccess') : event.eventType;

  return (
    <Drawer
      anchor="right"
      open={!!event}
      onClose={onClose}
      PaperProps={{
        sx: { width: { xs: '100%', sm: 440, md: 480 }, p: 0, overflow: 'hidden' },
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Header */}
        <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              {t('audit.eventDetails')}
            </Typography>
            <IconButton size="small" onClick={onClose}>
              <Close fontSize="small" />
            </IconButton>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <MaterialSymbol name={getEventIcon(event.eventType)} size={20} style={{ color: categoryConfig?.color }} />
            <Box>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>{eventLabel}</Typography>
              <Typography variant="caption" color="text.secondary">
                {event.eventDisplayName ?? eventLabel}
              </Typography>
            </Box>
          </Box>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            {categoryConfig && (
              <Chip
                size="small"
                icon={<MaterialSymbol name={categoryConfig.icon} size={14} />}
                label={t(categoryConfig.labelKey as 'audit.categoryAuthentication')}
                sx={{ backgroundColor: `${categoryConfig.color}1A`, color: categoryConfig.color }}
              />
            )}
            {riskConfig && (
              <Chip
                size="small"
                label={t(riskConfig.labelKey as 'audit.riskLow')}
                sx={{ backgroundColor: `${riskConfig.color}1A`, color: riskConfig.color }}
                variant="outlined"
              />
            )}
          </Stack>
        </Box>

        {/* Content */}
        <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
          {/* General */}
          <SectionTitle>{t('audit.sectionEventInfo')}</SectionTitle>
          <Box sx={{ mb: 2 }}>
            <FieldRow label={t('audit.eventId')} value={`#${event.id}`} mono />
            <FieldRow label={t('audit.tableCorrelationId')} value={event.eventId} mono />
            <FieldRow label={t('audit.ipAddress')} value={event.ipAddress ?? '—'} />
            <FieldRow label={t('audit.tableResult')} value={event.resultDisplay ?? event.result} />
            {event.httpMethod && <FieldRow label="HTTP" value={`${event.httpMethod} ${event.requestPath ?? ''}`} />}
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Actor */}
          <SectionTitle>{t('audit.sectionActor')}</SectionTitle>
          <Box sx={{ mb: 2 }}>
            <FieldRow label={t('audit.tableActor')} value={event.actorDisplay ?? '—'} />
            <FieldRow label={t('audit.actorId')} value={event.actor?.id != null ? `#${event.actor.id}` : '—'} mono />
            <FieldRow label={t('audit.actorType')} value={event.actorType ?? '—'} />
            {event.actor?.roles && event.actor.roles.length > 0 && (
              <FieldRow label={t('audit.roles')} value={event.actor.roles.join(', ')} />
            )}
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Target */}
          <SectionTitle>{t('audit.sectionTarget')}</SectionTitle>
          <Box sx={{ mb: 2 }}>
            <FieldRow label={t('audit.filterTargetType')} value={event.resourceType ?? event.target?.type ?? '—'} />
            <FieldRow label={t('audit.targetName')} value={event.targetDisplay ?? event.target?.name ?? '—'} />
            <FieldRow label={t('audit.targetId')} value={event.target?.id ?? '—'} mono />
            <FieldRow label={t('audit.targetCode')} value={event.target?.code ?? '—'} mono />
            {event.target?.id && (
              <Button
                size="small"
                startIcon={<OpenInNew fontSize="small" />}
                sx={{ mt: 0.5 }}
              >
                {t('audit.viewInContext')}
              </Button>
            )}
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Details */}
          <SectionTitle>{t('audit.sectionAdditional')}</SectionTitle>
          <Box sx={{ mb: 2 }}>
            <AuditDetailsRenderer details={event.details} />
            {event.errorDescription && (
              <FieldRow label={t('audit.reason')} value={event.errorDescription} />
            )}
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Technical */}
          <SectionTitle>{t('audit.sectionTechnical')}</SectionTitle>
          <Box sx={{ mb: 2 }}>
            <FieldRow label={t('audit.tableCorrelationId')} value={event.correlationId ?? '—'} mono />
            <FieldRow label={t('audit.ipAddress')} value={event.ipAddress ?? '—'} />
            <FieldRow label={t('audit.technicalUserAgent')} value={event.userAgent ?? '—'} />
            <FieldRow label={t('audit.technicalPath')} value={event.requestPath ?? '—'} mono />
            <FieldRow label={t('audit.technicalMethod')} value={event.httpMethod ?? '—'} />
          </Box>
        </Box>

        {/* Footer */}
        <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button
            fullWidth
            variant="outlined"
            size="small"
            startIcon={<ContentCopy fontSize="small" />}
            onClick={() => navigator.clipboard.writeText(String(event.id))}
          >
            {t('audit.copyId')}
          </Button>
        </Box>
      </Box>
    </Drawer>
  );
};
